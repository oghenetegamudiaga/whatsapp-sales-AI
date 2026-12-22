import { GoogleGenAI, type Content } from "@google/genai";
import { GEMINI_TOOL_DECLARATIONS } from "@/lib/ai/tools";
import { requireServerEnv } from "@/lib/env.server";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/ai/client.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export interface AIConversationTurn {
  role: "user" | "model";
  text: string;
}

export interface AIToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface GenerateTurnInput {
  systemPrompt: string;
  history: AIConversationTurn[];
  userMessage: string;
}

export interface GenerateTurnResult {
  replyText: string;
  toolCalls: AIToolCall[];
}

export interface AIModelClient {
  generateTurn(input: GenerateTurnInput): Promise<GenerateTurnResult>;
}

export interface GeminiClientOptions {
  model?: string;
  timeoutMs?: number;
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const DEFAULT_TIMEOUT_MS = 10_000;

export function createGeminiClient(
  options: GeminiClientOptions = {}
): AIModelClient {
  assertServerContext();

  const model = options.model ?? DEFAULT_GEMINI_MODEL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let cachedSdkClient: GoogleGenAI | null = null;

  function getSdkClient(): GoogleGenAI {
    if (!cachedSdkClient) {
      const apiKey = requireServerEnv("GEMINI_API_KEY");
      cachedSdkClient = new GoogleGenAI({ apiKey });
    }
    return cachedSdkClient;
  }

  return {
    async generateTurn(input: GenerateTurnInput): Promise<GenerateTurnResult> {
      assertServerContext();

      const sdk = getSdkClient();
      const contents: Content[] = [
        ...input.history.map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        })),
        {
          role: "user",
          parts: [{ text: input.userMessage }],
        },
      ];

      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error(`Gemini request timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      });

      try {
        const response = await Promise.race([
          sdk.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction: input.systemPrompt,
              temperature: 0.2,
              tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }],
            },
          }),
          timeoutPromise,
        ]);

        const toolCalls: AIToolCall[] = (response.functionCalls ?? [])
          .filter((call): call is typeof call & { name: string } =>
            Boolean(call.name)
          )
          .map((call) => ({
            name: call.name,
            args:
              call.args && typeof call.args === "object"
                ? (call.args as Record<string, unknown>)
                : {},
          }));

        return {
          replyText: (response.text ?? "").trim(),
          toolCalls,
        };
      } finally {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }
      }
    },
  };
}
