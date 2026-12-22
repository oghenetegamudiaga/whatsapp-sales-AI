import type { ChannelType } from "@/lib/db/types";
import type { MessageRepository } from "@/lib/services/messageService";
import {
  SimulatorAdapter,
  type SaveOutboundFn,
} from "@/lib/channels/simulatorAdapter";
import type { ChannelAdapter } from "@/lib/channels/types";
import { WhatsAppCloudAdapter } from "@/lib/channels/whatsappCloudAdapter";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/channels/factory.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export interface ChannelAdapterFactoryDeps {
  repository?: MessageRepository;
  saveOutbound?: SaveOutboundFn;
  fetchFn?: typeof fetch;
  accessToken?: string;
  phoneNumberId?: string;
}

export function getChannelAdapter(
  channel: ChannelType,
  deps: ChannelAdapterFactoryDeps = {}
): ChannelAdapter {
  assertServerContext();

  if (channel === "whatsapp") {
    return new WhatsAppCloudAdapter({
      repository: deps.repository,
      saveOutbound: deps.saveOutbound,
      fetchFn: deps.fetchFn,
      accessToken: deps.accessToken,
      phoneNumberId: deps.phoneNumberId,
    });
  }

  return new SimulatorAdapter({
    repository: deps.repository,
    saveOutbound: deps.saveOutbound,
  });
}
