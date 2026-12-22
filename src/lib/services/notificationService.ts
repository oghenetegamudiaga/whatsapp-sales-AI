import type { ChannelAdapter } from "@/lib/channels/types";
import type { KitchenOrder } from "@/lib/services/orderService";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/services/notificationService.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export function formatOrderStatusMessage(order: KitchenOrder): string {
  switch (order.status) {
    case "PREPARING": {
      if (order.eta_minutes) {
        return `👨‍🍳 The kitchen has your order #${order.order_number}! Ready in about ${order.eta_minutes} min.`;
      }
      return `👨‍🍳 The kitchen has your order #${order.order_number}! We're preparing it now.`;
    }
    case "READY":
      return `🛍️ Your order #${order.order_number} is ready!`;
    case "OUT_FOR_DELIVERY": {
      if (order.delivery_address) {
        return `🛵 Your rider is on the way to ${order.delivery_address}!`;
      }
      return `🛵 Your rider is on the way with order #${order.order_number}!`;
    }
    case "DELIVERED":
      return `✅ Order #${order.order_number} delivered. Enjoy your meal!`;
    case "CANCELLED":
      return `❌ Order #${order.order_number} was cancelled. Tap 'Talk to our team' if you need help.`;
    default:
      return `Order #${order.order_number} status updated: ${order.status}.`;
  }
}

export async function notifyCustomerOrderStatus(
  order: KitchenOrder,
  adapter: ChannelAdapter,
  conversationId: string
): Promise<boolean> {
  assertServerContext();

  try {
    const body = formatOrderStatusMessage(order);
    await adapter.sendText(conversationId, order.customer.phone_number, body);
    return true;
  } catch (error) {
    console.error(
      `[NotificationService] Failed to notify customer for order ${order.order_number}:`,
      error instanceof Error ? error.message : "Unknown error"
    );
    return false;
  }
}
