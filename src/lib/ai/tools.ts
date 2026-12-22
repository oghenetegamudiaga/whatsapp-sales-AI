import { Type, type FunctionDeclaration } from "@google/genai";
import { z } from "zod";

export const AddItemToCartArgsSchema = z.object({
  menu_item_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50),
  modifiers: z.array(z.string().min(1).max(40)).max(5).optional(),
});

export const RemoveItemFromCartArgsSchema = z.object({
  menu_item_id: z.string().min(1),
});

export const AddItemModifierArgsSchema = z.object({
  menu_item_id: z.string().min(1),
  modifier: z.string().min(1).max(40),
});

export const AcceptUpsellArgsSchema = z.object({
  upsell_item_id: z.string().min(1),
});

export const DeclineUpsellArgsSchema = z.object({});

export const SetFulfillmentArgsSchema = z.object({
  type: z.enum(["DELIVERY", "PICKUP"]),
  address: z.string().min(5).optional(),
});

export const RequestHumanHandoffArgsSchema = z.object({
  reason: z.string().min(1).max(200),
});

export const AI_TOOL_SCHEMAS = {
  add_item_to_cart: AddItemToCartArgsSchema,
  remove_item_from_cart: RemoveItemFromCartArgsSchema,
  add_item_modifier: AddItemModifierArgsSchema,
  accept_upsell: AcceptUpsellArgsSchema,
  decline_upsell: DeclineUpsellArgsSchema,
  set_fulfillment: SetFulfillmentArgsSchema,
  request_human_handoff: RequestHumanHandoffArgsSchema,
} as const;

export type AIToolName = keyof typeof AI_TOOL_SCHEMAS;

export const GEMINI_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "add_item_to_cart",
    description:
      "Add an available item from the verified menu catalog to the customer's cart.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        menu_item_id: {
          type: Type.STRING,
          description: "Exact UUID of the menu item from VERIFIED_MENU_CATALOG.",
        },
        quantity: {
          type: Type.INTEGER,
          description: "Number of units to add (1 to 50).",
        },
        modifiers: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            "Optional preparation or dietary modifiers, e.g. ['NO ONIONS'].",
        },
      },
      required: ["menu_item_id", "quantity"],
    },
  },
  {
    name: "remove_item_from_cart",
    description: "Remove an item from the customer's current cart.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        menu_item_id: {
          type: Type.STRING,
          description: "Exact UUID of the menu item to remove.",
        },
      },
      required: ["menu_item_id"],
    },
  },
  {
    name: "add_item_modifier",
    description:
      "Attach a preparation or dietary modifier (e.g. 'NO ONIONS', 'EXTRA CHEESE') to an item already in the cart.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        menu_item_id: {
          type: Type.STRING,
          description: "Exact UUID of the item in CURRENT_CART.",
        },
        modifier: {
          type: Type.STRING,
          description: "Short modifier text, e.g. 'NO ONIONS'.",
        },
      },
      required: ["menu_item_id", "modifier"],
    },
  },
  {
    name: "accept_upsell",
    description:
      "Accept the active upsell offer and add the upsell item to the cart.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        upsell_item_id: {
          type: Type.STRING,
          description: "Exact UUID of the upsell item from ACTIVE_UPSELL_OFFER.",
        },
      },
      required: ["upsell_item_id"],
    },
  },
  {
    name: "decline_upsell",
    description:
      "Decline the active upsell offer and proceed to fulfillment selection.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "set_fulfillment",
    description:
      "Set whether the customer wants DELIVERY or PICKUP, with optional delivery address.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        type: {
          type: Type.STRING,
          enum: ["DELIVERY", "PICKUP"],
          description: "Fulfillment method chosen by the customer.",
        },
        address: {
          type: Type.STRING,
          description: "Delivery street address if provided by the customer.",
        },
      },
      required: ["type"],
    },
  },
  {
    name: "request_human_handoff",
    description:
      "Escalate the conversation to a human staff member and pause automated AI replies.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: {
          type: Type.STRING,
          description: "Brief reason for escalating to a human staff member.",
        },
      },
      required: ["reason"],
    },
  },
];
