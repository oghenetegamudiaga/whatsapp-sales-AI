import {
  createGeminiClient,
  type AIConversationTurn,
  type AIModelClient,
} from "@/lib/ai/client";
import { buildSalesSystemPrompt } from "@/lib/ai/systemPrompt";
import {
  AcceptUpsellArgsSchema,
  AddItemModifierArgsSchema,
  AddItemToCartArgsSchema,
  DeclineUpsellArgsSchema,
  RemoveItemFromCartArgsSchema,
  RequestHumanHandoffArgsSchema,
  SetFulfillmentArgsSchema,
} from "@/lib/ai/tools";
import type { ConversationState, FulfillmentType } from "@/lib/db/types";
import {
  cartItemsToDraftCart,
  type FreeTextHandler,
} from "@/lib/orchestrator/stateMachine";
import {
  addItemModifier,
  addItemToCart,
  calculateCartTotals,
  formatCartReceipt,
  removeItemFromCart,
  type CartItem,
} from "@/lib/services/cartService";
import { formatCents } from "@/lib/utils/currency";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/ai/agent.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export interface AIFreeTextHandlerOptions {
  getHistory?: (conversationId: string) => Promise<AIConversationTurn[]>;
}

export function createAIFreeTextHandler(
  aiClient?: AIModelClient,
  options: AIFreeTextHandlerOptions = {}
): FreeTextHandler {
  assertServerContext();

  return async (params) => {
    assertServerContext();

    const userMessage = params.inbound.text?.trim() ?? "";
    if (!userMessage) {
      return false;
    }

    try {
      const client = aiClient ?? createGeminiClient();
      const [menuItems, upsellItem, history] = await Promise.all([
        params.menuRepository.getAllAvailableItems(params.business.id),
        params.menuRepository.getUpsellItem(params.business.id),
        options.getHistory
          ? options.getHistory(params.conversation.id)
          : Promise.resolve<AIConversationTurn[]>([]),
      ]);

      const systemPrompt = buildSalesSystemPrompt({
        business: params.business,
        menuItems,
        cart: params.cart,
        state: params.conversation.state,
        upsellItem,
      });

      const turn = await client.generateTurn({
        systemPrompt,
        history,
        userMessage,
      });

      let cart: CartItem[] = params.cart.map((item) => ({
        ...item,
        modifiers: [...item.modifiers],
      }));

      let cartMutated = false;
      let upsellResolved = false;
      let handoffRequested = false;
      let fulfillmentAction: {
        type: FulfillmentType;
        address?: string;
      } | null = null;

      for (const call of turn.toolCalls) {
        switch (call.name) {
          case "add_item_to_cart": {
            const parsed = AddItemToCartArgsSchema.safeParse(call.args);
            if (!parsed.success) {
              break;
            }
            const item = await params.menuRepository.getItemById(
              parsed.data.menu_item_id
            );
            if (!item || !item.is_available) {
              break;
            }
            try {
              cart = addItemToCart(
                cart,
                item,
                parsed.data.quantity,
                parsed.data.modifiers ?? []
              );
              cartMutated = true;
            } catch {
              // Safely ignore invalid cart mutation from model output
            }
            break;
          }

          case "remove_item_from_cart": {
            const parsed = RemoveItemFromCartArgsSchema.safeParse(call.args);
            if (!parsed.success) {
              break;
            }
            const nextCart = removeItemFromCart(cart, parsed.data.menu_item_id);
            if (nextCart.length !== cart.length) {
              cart = nextCart;
              cartMutated = true;
            }
            break;
          }

          case "add_item_modifier": {
            const parsed = AddItemModifierArgsSchema.safeParse(call.args);
            if (!parsed.success) {
              break;
            }
            try {
              cart = addItemModifier(
                cart,
                parsed.data.menu_item_id,
                parsed.data.modifier
              );
              cartMutated = true;
            } catch {
              // Reject unknown item IDs or invalid modifiers safely
            }
            break;
          }

          case "accept_upsell": {
            const parsed = AcceptUpsellArgsSchema.safeParse(call.args);
            if (!parsed.success) {
              break;
            }
            const item = await params.menuRepository.getItemById(
              parsed.data.upsell_item_id
            );
            if (!item || !item.is_available) {
              break;
            }
            try {
              const alreadyInCart = cart.some(
                (existing) => existing.menuItemId === item.id
              );
              if (!alreadyInCart) {
                cart = addItemToCart(cart, item, 1);
                cartMutated = true;
              }
              upsellResolved = true;
            } catch {
              // Safely ignore invalid upsell mutation
            }
            break;
          }

          case "decline_upsell": {
            const parsed = DeclineUpsellArgsSchema.safeParse(call.args);
            if (!parsed.success) {
              break;
            }
            upsellResolved = true;
            break;
          }

          case "set_fulfillment": {
            const parsed = SetFulfillmentArgsSchema.safeParse(call.args);
            if (!parsed.success) {
              break;
            }
            fulfillmentAction = {
              type: parsed.data.type,
              address: parsed.data.address?.trim(),
            };
            break;
          }

          case "request_human_handoff": {
            const parsed = RequestHumanHandoffArgsSchema.safeParse(call.args);
            if (!parsed.success) {
              break;
            }
            handoffRequested = true;
            break;
          }

          default:
            break;
        }
      }

      if (handoffRequested) {
        await params.sessionStore.updateConversation(params.conversation.id, {
          handoff_active: true,
          state: "HANDOFF",
          draft_cart: cartItemsToDraftCart(cart),
        });

        await params.adapter.sendText(
          params.conversation.id,
          params.inbound.customerPhone,
          turn.replyText ||
            "I've notified our team. A staff member will reply to you here shortly!"
        );
        return true;
      }

      let nextState: ConversationState = params.conversation.state;
      let shouldPromptFulfillment = false;
      let shouldPromptPayment: FulfillmentType | null = null;

      if (fulfillmentAction) {
        if (params.sessionStore.setPendingFulfillment) {
          await params.sessionStore.setPendingFulfillment(
            params.conversation.id,
            fulfillmentAction.type
          );
        }

        if (fulfillmentAction.type === "PICKUP") {
          nextState = "AWAITING_PAYMENT";
          shouldPromptPayment = "PICKUP";
        } else if (
          fulfillmentAction.address &&
          fulfillmentAction.address.length >= 5
        ) {
          await params.sessionStore.updateCustomerAddress(
            params.customer.id,
            fulfillmentAction.address
          );
          nextState = "AWAITING_PAYMENT";
          shouldPromptPayment = "DELIVERY";
        } else {
          nextState = "AWAITING_ADDRESS";
        }
      } else if (
        upsellResolved &&
        params.conversation.state === "UPSELL_OFFERED"
      ) {
        nextState = "AWAITING_FULFILLMENT";
        shouldPromptFulfillment = true;
      }

      const hasAnyAction =
        cartMutated ||
        upsellResolved ||
        fulfillmentAction !== null ||
        turn.replyText.length > 0;

      if (!hasAnyAction) {
        return false;
      }

      if (cartMutated || nextState !== params.conversation.state) {
        await params.sessionStore.updateConversation(params.conversation.id, {
          draft_cart: cartItemsToDraftCart(cart),
          state: nextState,
        });
      }

      const confirmationText =
        turn.replyText ||
        (cartMutated
          ? "Done ✅ I've updated your order."
          : upsellResolved
            ? "Got it! Let's finish up your order."
            : "");

      if (confirmationText) {
        await params.adapter.sendText(
          params.conversation.id,
          params.inbound.customerPhone,
          confirmationText
        );
      }

      if (shouldPromptFulfillment) {
        const feeLabel = formatCents(
          params.business.delivery_fee_cents,
          params.business.currency
        );
        await params.adapter.sendButtons(
          params.conversation.id,
          params.inbound.customerPhone,
          {
            body: "How would you like to get your order?",
            buttons: [
              { id: "btn_delivery", title: `Delivery (${feeLabel})`.slice(0, 20) },
              { id: "btn_pickup", title: "Pickup" },
            ],
          }
        );
      } else if (shouldPromptPayment && cart.length > 0) {
        const totals = calculateCartTotals(
          cart,
          shouldPromptPayment,
          params.business.delivery_fee_cents
        );
        const receipt = formatCartReceipt({
          cart,
          totals,
          fulfillmentType: shouldPromptPayment,
          currency: params.business.currency,
        });
        await params.adapter.sendButtons(
          params.conversation.id,
          params.inbound.customerPhone,
          {
            body: `${receipt}\n\nHow would you like to pay?`,
            buttons: [
              { id: "btn_pay_card", title: "Pay by card" },
              { id: "btn_pay_cash", title: "Cash on delivery" },
            ],
          }
        );
      }

      return true;
    } catch (error) {
      console.error(
        "[AI Agent] Error handling free text; falling back to deterministic flow:",
        error instanceof Error ? error.message : "Unknown error"
      );
      return false;
    }
  };
}
