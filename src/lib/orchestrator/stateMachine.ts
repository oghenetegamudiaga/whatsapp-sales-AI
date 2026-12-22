import type { ChannelAdapter, InboundMessage } from "@/lib/channels/types";
import type {
  Business,
  Conversation,
  Customer,
  DraftCartItem,
  FulfillmentType,
  Order,
  OrderStatus,
} from "@/lib/db/types";
import {
  addItemToCart,
  calculateCartTotals,
  formatCartReceipt,
  type CartItem,
} from "@/lib/services/cartService";
import type { MenuRepository } from "@/lib/services/menuService";
import {
  createOrder,
  getLatestActiveOrder,
  type OrderRepository,
  type OrderWithItems,
} from "@/lib/services/orderService";
import { formatCents } from "@/lib/utils/currency";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/orchestrator/stateMachine.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export interface ConversationSessionStore {
  updateConversation(
    conversationId: string,
    patch: Partial<Pick<Conversation, "state" | "draft_cart" | "handoff_active">>
  ): Promise<Conversation>;
  updateCustomerAddress(customerId: string, address: string): Promise<Customer>;
  getPendingFulfillment?(
    conversationId: string
  ): Promise<FulfillmentType | undefined>;
  setPendingFulfillment?(
    conversationId: string,
    fulfillmentType: FulfillmentType
  ): Promise<void>;
}

export interface FreeTextHookParams {
  conversation: Conversation;
  customer: Customer;
  business: Business;
  inbound: InboundMessage;
  cart: CartItem[];
  adapter: ChannelAdapter;
  menuRepository: MenuRepository;
  orderRepository: OrderRepository;
  sessionStore: ConversationSessionStore;
}

export type FreeTextHandler = (params: FreeTextHookParams) => Promise<boolean>;

export type CreatePaymentLinkHook = (order: Order) => Promise<string | null>;

export interface StateMachineContext {
  conversation: Conversation;
  customer: Customer;
  business: Business;
  inbound: InboundMessage;
  adapter: ChannelAdapter;
  menuRepository: MenuRepository;
  orderRepository: OrderRepository;
  sessionStore: ConversationSessionStore;
  onFreeText?: FreeTextHandler;
  createPaymentLink?: CreatePaymentLinkHook;
}

export interface StateMachineResult {
  conversation: Conversation;
  customer: Customer;
  createdOrder?: OrderWithItems;
  handoffSilenced: boolean;
}

export function draftCartToCartItems(
  draftCart: readonly DraftCartItem[] | null | undefined
): CartItem[] {
  if (!Array.isArray(draftCart)) {
    return [];
  }

  return draftCart.map((item) => ({
    menuItemId: item.menu_item_id,
    name: item.name,
    unitPriceCents: item.unit_price_cents,
    quantity: item.quantity,
    modifiers: Array.isArray(item.modifiers) ? [...item.modifiers] : [],
  }));
}

export function cartItemsToDraftCart(
  cart: readonly CartItem[]
): DraftCartItem[] {
  return cart.map((item) => ({
    menu_item_id: item.menuItemId,
    name: item.name,
    unit_price_cents: item.unitPriceCents,
    quantity: item.quantity,
    modifiers: [...item.modifiers],
  }));
}

function formatOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case "AWAITING_PAYMENT":
      return "Awaiting payment";
    case "NEW":
      return "Confirmed — sent to the kitchen";
    case "PREPARING":
      return "Being prepared in the kitchen";
    case "READY":
      return "Ready";
    case "OUT_FOR_DELIVERY":
      return "Out for delivery";
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
  }
}

async function sendWelcomePrompt(ctx: StateMachineContext): Promise<void> {
  await ctx.adapter.sendButtons(ctx.conversation.id, ctx.inbound.customerPhone, {
    body: `Welcome to ${ctx.business.name} 🍔\nWhat would you like to do?`,
    buttons: [
      { id: "btn_view_menu", title: "View menu" },
      { id: "btn_track_order", title: "Track my order" },
      { id: "btn_talk_to_team", title: "Talk to our team" },
    ],
  });
}

async function sendCategoryList(ctx: StateMachineContext): Promise<void> {
  const categories = await ctx.menuRepository.getCategories(ctx.business.id);
  if (categories.length === 0) {
    await ctx.adapter.sendText(
      ctx.conversation.id,
      ctx.inbound.customerPhone,
      "Our menu is currently being updated. Please check back shortly!"
    );
    return;
  }

  await ctx.adapter.sendList(ctx.conversation.id, ctx.inbound.customerPhone, {
    header: "Our Menu",
    body: "Choose a category to browse:",
    buttonLabel: "Browse menu",
    sections: [
      {
        title: "Menu Categories",
        rows: categories.slice(0, 10).map((cat) => ({
          id: `cat_${cat.id}`,
          title: cat.name.slice(0, 24),
          description: cat.description ? cat.description.slice(0, 72) : undefined,
        })),
      },
    ],
  });
}

async function sendFulfillmentPrompt(ctx: StateMachineContext): Promise<void> {
  const deliveryFeeLabel = formatCents(
    ctx.business.delivery_fee_cents,
    ctx.business.currency
  );
  const deliveryTitle = `Delivery (${deliveryFeeLabel})`.slice(0, 20);

  await ctx.adapter.sendButtons(ctx.conversation.id, ctx.inbound.customerPhone, {
    body: "How would you like to get your order?",
    buttons: [
      { id: "btn_delivery", title: deliveryTitle },
      { id: "btn_pickup", title: "Pickup" },
    ],
  });
}

async function sendPaymentPrompt(
  ctx: StateMachineContext,
  cart: readonly CartItem[],
  fulfillmentType: FulfillmentType
): Promise<void> {
  const totals = calculateCartTotals(
    cart,
    fulfillmentType,
    ctx.business.delivery_fee_cents
  );
  const receipt = formatCartReceipt({
    cart,
    totals,
    fulfillmentType,
    currency: ctx.business.currency,
  });

  await ctx.adapter.sendButtons(ctx.conversation.id, ctx.inbound.customerPhone, {
    body: `${receipt}\n\nHow would you like to pay?`,
    buttons: [
      { id: "btn_pay_card", title: "Pay by card" },
      { id: "btn_pay_cash", title: "Cash on delivery" },
    ],
  });
}

async function proceedToUpsellOrFulfillment(
  ctx: StateMachineContext,
  conversation: Conversation,
  customer: Customer,
  cart: CartItem[]
): Promise<Conversation> {
  const upsellItem = await ctx.menuRepository.getUpsellItem(ctx.business.id);
  const hasUpsellAlready =
    upsellItem !== null &&
    cart.some((item) => item.menuItemId === upsellItem.id);

  if (upsellItem && !hasUpsellAlready) {
    const updated = await ctx.sessionStore.updateConversation(conversation.id, {
      draft_cart: cartItemsToDraftCart(cart),
      state: "UPSELL_OFFERED",
    });

    const cartSummary = cart
      .map((item) => `${item.quantity} × ${item.name}`)
      .join(", ");
    const upsellPrice = formatCents(
      upsellItem.price_cents,
      ctx.business.currency
    );

    await ctx.adapter.sendButtons(updated.id, ctx.inbound.customerPhone, {
      body: `Got it: ${cartSummary}.\nAdd ${upsellItem.name} for ${upsellPrice}?`,
      buttons: [
        { id: "btn_upsell_yes", title: "Yes, add it" },
        { id: "btn_upsell_no", title: "No thanks" },
      ],
    });

    return updated;
  }

  const updated = await ctx.sessionStore.updateConversation(conversation.id, {
    draft_cart: cartItemsToDraftCart(cart),
    state: "AWAITING_FULFILLMENT",
  });
  await sendFulfillmentPrompt({ ...ctx, conversation: updated, customer });
  return updated;
}

export async function handleInboundMessage(
  ctx: StateMachineContext
): Promise<StateMachineResult> {
  assertServerContext();

  let conversation = ctx.conversation;
  let customer = ctx.customer;

  // 1. Human handoff lock: silence bot completely until staff resumes
  if (conversation.handoff_active) {
    return {
      conversation,
      customer,
      handoffSilenced: true,
    };
  }

  let cart = draftCartToCartItems(conversation.draft_cart);
  const interactiveId = ctx.inbound.interactiveId?.trim();

  // 2. Structured button/list actions
  if (interactiveId === "btn_talk_to_team") {
    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      handoff_active: true,
      state: "HANDOFF",
    });

    await ctx.adapter.sendText(
      conversation.id,
      ctx.inbound.customerPhone,
      "I've notified our team. A staff member will reply to you here shortly!"
    );

    return { conversation, customer, handoffSilenced: false };
  }

  if (interactiveId === "btn_track_order") {
    const activeOrder = await getLatestActiveOrder(
      customer.id,
      ctx.orderRepository
    );

    if (!activeOrder) {
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        "You don't have any active orders right now. Tap View menu whenever you're ready to order!"
      );
      await sendWelcomePrompt({ ...ctx, conversation, customer });
    } else {
      const statusLabel = formatOrderStatusLabel(activeOrder.status);
      const etaLine = activeOrder.eta_minutes
        ? ` Estimated time: ~${activeOrder.eta_minutes} min.`
        : "";
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        `Order #${activeOrder.order_number}: ${statusLabel}.${etaLine}`
      );
    }

    return { conversation, customer, handoffSilenced: false };
  }

  if (interactiveId === "btn_view_menu" || interactiveId === "btn_add_more") {
    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      state: "BROWSING_MENU",
    });
    await sendCategoryList({ ...ctx, conversation, customer });
    return { conversation, customer, handoffSilenced: false };
  }

  if (interactiveId && interactiveId.startsWith("item_")) {
    const menuItemId = interactiveId.slice("item_".length);
    const menuItem = await ctx.menuRepository.getItemById(menuItemId);

    if (!menuItem || !menuItem.is_available) {
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        "Sorry, that item is currently unavailable. Please pick another item from the menu."
      );
      await sendCategoryList({ ...ctx, conversation, customer });
      return { conversation, customer, handoffSilenced: false };
    }

    cart = addItemToCart(cart, menuItem, 1);
    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      draft_cart: cartItemsToDraftCart(cart),
      state: "CART_REVIEW",
    });

    const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);
    const priceLabel = formatCents(
      menuItem.price_cents,
      ctx.business.currency
    );

    await ctx.adapter.sendButtons(conversation.id, ctx.inbound.customerPhone, {
      body: `Added 1 × ${menuItem.name} (${priceLabel}). Your cart has ${totalQty} ${totalQty === 1 ? "item" : "items"}.`,
      buttons: [
        { id: "btn_checkout", title: "Checkout" },
        { id: "btn_view_menu", title: "Add more items" },
      ],
    });

    return { conversation, customer, handoffSilenced: false };
  }

  if (interactiveId === "btn_checkout") {
    if (cart.length === 0) {
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        "Your cart is empty. Let's pick something from the menu first!"
      );
      await sendCategoryList({ ...ctx, conversation, customer });
      return { conversation, customer, handoffSilenced: false };
    }

    conversation = await proceedToUpsellOrFulfillment(
      ctx,
      conversation,
      customer,
      cart
    );
    return { conversation, customer, handoffSilenced: false };
  }

  if (interactiveId && interactiveId.startsWith("cat_")) {
    const categoryId = interactiveId.slice("cat_".length);
    const categories = await ctx.menuRepository.getCategories(ctx.business.id);
    const matchedCategory = categories.find((cat) => cat.id === categoryId);
    const items = await ctx.menuRepository.getItemsByCategory(categoryId);

    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      state: "BROWSING_MENU",
    });

    if (items.length === 0) {
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        "Sorry, there are no available items in that category right now."
      );
      await sendCategoryList({ ...ctx, conversation, customer });
    } else {
      const header = matchedCategory?.name ?? "Menu Items";
      await ctx.adapter.sendProductCards(
        conversation.id,
        ctx.inbound.customerPhone,
        header,
        items.map((item) => ({
          menuItemId: item.id,
          name: item.name,
          description: item.description ?? "",
          priceCents: item.price_cents,
          currency: ctx.business.currency,
          imageUrl: item.image_url,
        }))
      );
    }

    return { conversation, customer, handoffSilenced: false };
  }

  // 3. Cart submission
  if (ctx.inbound.type === "cart_submit") {
    const incoming = ctx.inbound.cartItems ?? [];
    if (incoming.length === 0) {
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        "Your cart is empty. Please select at least one item from the menu."
      );
      return { conversation, customer, handoffSilenced: false };
    }

    const rejectedItems: string[] = [];
    for (const entry of incoming) {
      const menuItem = await ctx.menuRepository.getItemById(entry.menuItemId);
      if (!menuItem || !menuItem.is_available) {
        rejectedItems.push(menuItem?.name ?? entry.menuItemId);
        continue;
      }
      cart = addItemToCart(cart, menuItem, entry.quantity);
    }

    if (cart.length === 0) {
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        `Sorry, the selected items are currently unavailable (${rejectedItems.join(", ")}).`
      );
      await sendCategoryList({ ...ctx, conversation, customer });
      return { conversation, customer, handoffSilenced: false };
    }

    conversation = await proceedToUpsellOrFulfillment(
      ctx,
      conversation,
      customer,
      cart
    );

    return { conversation, customer, handoffSilenced: false };
  }

  // 4. Upsell response buttons
  if (interactiveId === "btn_upsell_yes" || interactiveId === "btn_upsell_no") {
    if (interactiveId === "btn_upsell_yes") {
      const upsellItem = await ctx.menuRepository.getUpsellItem(ctx.business.id);
      if (upsellItem && upsellItem.is_available) {
        const alreadyInCart = cart.some(
          (item) => item.menuItemId === upsellItem.id
        );
        if (!alreadyInCart) {
          cart = addItemToCart(cart, upsellItem, 1);
        }
      }
    }

    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      draft_cart: cartItemsToDraftCart(cart),
      state: "AWAITING_FULFILLMENT",
    });

    await sendFulfillmentPrompt({ ...ctx, conversation, customer });
    return { conversation, customer, handoffSilenced: false };
  }

  // 5. Fulfillment selection
  if (interactiveId === "btn_delivery") {
    if (ctx.sessionStore.setPendingFulfillment) {
      await ctx.sessionStore.setPendingFulfillment(conversation.id, "DELIVERY");
    }
    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      state: "AWAITING_ADDRESS",
    });

    await ctx.adapter.sendText(
      conversation.id,
      ctx.inbound.customerPhone,
      "Great! What's your delivery address?"
    );

    return { conversation, customer, handoffSilenced: false };
  }

  if (interactiveId === "btn_pickup") {
    if (ctx.sessionStore.setPendingFulfillment) {
      await ctx.sessionStore.setPendingFulfillment(conversation.id, "PICKUP");
    }
    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      state: "AWAITING_PAYMENT",
    });

    await sendPaymentPrompt({ ...ctx, conversation, customer }, cart, "PICKUP");
    return { conversation, customer, handoffSilenced: false };
  }

  // 6. Payment selection
  if (interactiveId === "btn_pay_cash" || interactiveId === "btn_pay_card") {
    if (cart.length === 0) {
      conversation = await ctx.sessionStore.updateConversation(conversation.id, {
        state: "WELCOME",
      });
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        "Your cart is empty. Let's start a fresh order!"
      );
      await sendWelcomePrompt({ ...ctx, conversation, customer });
      return { conversation, customer, handoffSilenced: false };
    }

    const storedFulfillment = ctx.sessionStore.getPendingFulfillment
      ? await ctx.sessionStore.getPendingFulfillment(conversation.id)
      : undefined;
    const fulfillmentType: FulfillmentType =
      storedFulfillment ?? (customer.last_address ? "DELIVERY" : "PICKUP");

    const paymentMethod = interactiveId === "btn_pay_cash" ? "CASH" : "CARD";

    const createdOrder = await createOrder(
      {
        business: ctx.business,
        customerId: customer.id,
        cart,
        fulfillmentType,
        deliveryAddress:
          fulfillmentType === "DELIVERY" ? customer.last_address : null,
        paymentMethod,
      },
      ctx.orderRepository
    );

    const formattedTotal = formatCents(
      createdOrder.order.total_cents,
      ctx.business.currency
    );

    if (paymentMethod === "CASH") {
      conversation = await ctx.sessionStore.updateConversation(conversation.id, {
        draft_cart: [],
        state: "ORDER_PLACED",
      });

      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        `✅ Order #${createdOrder.order.order_number} confirmed! Total: ${formattedTotal} (Cash). Sending it to the kitchen now.`
      );
    } else {
      conversation = await ctx.sessionStore.updateConversation(conversation.id, {
        draft_cart: [],
        state: "AWAITING_PAYMENT",
      });

      const paymentUrl = ctx.createPaymentLink
        ? await ctx.createPaymentLink(createdOrder.order)
        : null;

      if (paymentUrl) {
        await ctx.adapter.sendText(
          conversation.id,
          ctx.inbound.customerPhone,
          `Order #${createdOrder.order.order_number} (${formattedTotal}) is reserved. Complete your card payment here: ${paymentUrl}`
        );
      } else {
        await ctx.adapter.sendText(
          conversation.id,
          ctx.inbound.customerPhone,
          `Order #${createdOrder.order.order_number} (${formattedTotal}) is awaiting card payment. Paystack is not configured yet—please try Cash on delivery instead.`
        );
      }
    }

    return {
      conversation,
      customer,
      createdOrder,
      handoffSilenced: false,
    };
  }

  // 7. Address capture in AWAITING_ADDRESS
  if (
    conversation.state === "AWAITING_ADDRESS" &&
    ctx.inbound.type === "text"
  ) {
    const address = ctx.inbound.text?.trim() ?? "";
    if (address.length < 5) {
      await ctx.adapter.sendText(
        conversation.id,
        ctx.inbound.customerPhone,
        "Please share a complete delivery address (at least 5 characters)."
      );
      return { conversation, customer, handoffSilenced: false };
    }

    customer = await ctx.sessionStore.updateCustomerAddress(
      customer.id,
      address
    );
    if (ctx.sessionStore.setPendingFulfillment) {
      await ctx.sessionStore.setPendingFulfillment(conversation.id, "DELIVERY");
    }
    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      state: "AWAITING_PAYMENT",
    });

    await sendPaymentPrompt(
      { ...ctx, conversation, customer },
      cart,
      "DELIVERY"
    );
    return { conversation, customer, handoffSilenced: false };
  }

  // 8. Free-text AI hook (for Step 2.4 Gemini integration)
  if (ctx.inbound.type === "text" && ctx.onFreeText) {
    const handled = await ctx.onFreeText({
      conversation,
      customer,
      business: ctx.business,
      inbound: ctx.inbound,
      cart,
      adapter: ctx.adapter,
      menuRepository: ctx.menuRepository,
      orderRepository: ctx.orderRepository,
      sessionStore: ctx.sessionStore,
    });
    if (handled) {
      return { conversation, customer, handoffSilenced: false };
    }
  }

  // 9. Deterministic fallback for unhandled text / initial greeting
  if (
    conversation.state === "IDLE" ||
    conversation.state === "WELCOME" ||
    conversation.state === "ORDER_PLACED"
  ) {
    conversation = await ctx.sessionStore.updateConversation(conversation.id, {
      state: "WELCOME",
    });
    await sendWelcomePrompt({ ...ctx, conversation, customer });
    return { conversation, customer, handoffSilenced: false };
  }

  if (conversation.state === "UPSELL_OFFERED") {
    const upsellItem = await ctx.menuRepository.getUpsellItem(ctx.business.id);
    if (upsellItem) {
      const upsellPrice = formatCents(
        upsellItem.price_cents,
        ctx.business.currency
      );
      await ctx.adapter.sendButtons(
        conversation.id,
        ctx.inbound.customerPhone,
        {
          body: `Would you like to add ${upsellItem.name} for ${upsellPrice}?`,
          buttons: [
            { id: "btn_upsell_yes", title: "Yes, add it" },
            { id: "btn_upsell_no", title: "No thanks" },
          ],
        }
      );
      return { conversation, customer, handoffSilenced: false };
    }
  }

  if (conversation.state === "AWAITING_FULFILLMENT") {
    await sendFulfillmentPrompt({ ...ctx, conversation, customer });
    return { conversation, customer, handoffSilenced: false };
  }

  if (conversation.state === "AWAITING_PAYMENT" && cart.length > 0) {
    const storedFulfillment = ctx.sessionStore.getPendingFulfillment
      ? await ctx.sessionStore.getPendingFulfillment(conversation.id)
      : undefined;
    const fulfillmentType: FulfillmentType =
      storedFulfillment ?? (customer.last_address ? "DELIVERY" : "PICKUP");
    await sendPaymentPrompt(
      { ...ctx, conversation, customer },
      cart,
      fulfillmentType
    );
    return { conversation, customer, handoffSilenced: false };
  }

  await sendCategoryList({ ...ctx, conversation, customer });
  return { conversation, customer, handoffSilenced: false };
}
