import { LlmError } from "../errors.js";
import type { LlmClient, LlmCompletion, LlmMessage, LlmUsage } from "../types.js";

type ChatCompletionResponse = {
  choices?: { message?: { content?: unknown } }[];
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    input_tokens?: unknown;
    output_tokens?: unknown;
  };
  model?: unknown;
  error?: unknown;
};

export type OpenRouterClientOptions = {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  referer?: string;
  title?: string;
  fetchImpl?: typeof fetch;
};

export function toTokenCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

export function readErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "object" && payload !== null && "error" in payload) {
    const error = (payload as { error?: unknown }).error;

    if (typeof error === "string") {
      return error;
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      typeof (error as { message?: unknown }).message === "string"
    ) {
      return (error as { message: string }).message;
    }
  }

  return fallback;
}

function readMessageContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }

        if (
          typeof part === "object" &&
          part !== null &&
          "text" in part &&
          typeof (part as { text?: unknown }).text === "string"
        ) {
          return (part as { text: string }).text;
        }

        return "";
      })
      .join("");
  }

  return "";
}

export function classifyFailureStatus(status: number): {
  kind: "config" | "transient";
  code: string;
} {
  if (status === 429) {
    return { kind: "transient", code: "llm_rate_limit" };
  }

  if (status === 408 || status === 425 || status >= 500) {
    return { kind: "transient", code: "llm_provider_error" };
  }

  if (status === 401) {
    return { kind: "config", code: "llm_auth_error" };
  }

  if (status === 402) {
    return { kind: "config", code: "llm_insufficient_credits" };
  }

  if (status === 403) {
    return { kind: "config", code: "llm_forbidden" };
  }

  if (status === 404) {
    return { kind: "config", code: "llm_model_not_found" };
  }

  if (status === 400 || status === 422) {
    return { kind: "config", code: "llm_bad_request" };
  }

  return { kind: "transient", code: `llm_http_${status}` };
}

export class OpenRouterClient implements LlmClient {
  private readonly options: OpenRouterClientOptions;

  constructor(options: OpenRouterClientOptions) {
    this.options = options;
  }

  async complete(request: {
    model: string;
    messages: LlmMessage[];
    maxTokens: number;
    temperature: number;
    responseFormat?: "json_object";
  }): Promise<LlmCompletion> {
    const fetchImpl = this.options.fetchImpl ?? fetch;
    const url = `${this.options.baseUrl.replace(/\/+$/, "")}/chat/completions`;

    let response: Response;

    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.options.apiKey}`,
          "content-type": "application/json",
          "http-referer": this.options.referer ?? "https://newsdigest.example",
          "x-title": this.options.title ?? "News Digest",
        },
        body: JSON.stringify({
          model: request.model,
          messages: request.messages,
          temperature: request.temperature,
          max_tokens: request.maxTokens,
          ...(request.responseFormat ? { response_format: { type: request.responseFormat } } : {}),
        }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (error) {
      const timedOut =
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

      throw new LlmError(timedOut ? "OpenRouter request timed out" : "OpenRouter request failed", {
        kind: "transient",
        code: timedOut ? "llm_timeout" : "llm_network_error",
      });
    }

    let bodyText = "";

    try {
      bodyText = await response.text();
    } catch {
      if (!response.ok) {
        const failure = classifyFailureStatus(response.status);
        throw new LlmError(`OpenRouter returned HTTP ${response.status}`, {
          ...failure,
          status: response.status,
        });
      }

      throw new LlmError("Could not read OpenRouter response", {
        kind: "transient",
        code: "llm_provider_invalid_response",
      });
    }

    let payload: unknown = null;

    try {
      payload = bodyText ? JSON.parse(bodyText) : null;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const failure = classifyFailureStatus(response.status);
      const message = readErrorMessage(
        payload,
        bodyText.slice(0, 300) || `OpenRouter returned HTTP ${response.status}`,
      );

      throw new LlmError(message, {
        ...failure,
        status: response.status,
      });
    }

    if (typeof payload !== "object" || payload === null) {
      throw new LlmError("OpenRouter returned an invalid response", {
        kind: "transient",
        code: "llm_provider_invalid_response",
      });
    }

    const data = payload as ChatCompletionResponse;

    if (data.error) {
      throw new LlmError(readErrorMessage(data, "OpenRouter returned an error"), {
        kind: "transient",
        code: "llm_provider_error",
      });
    }

    const message = data.choices?.[0]?.message;
    const content = readMessageContent(message?.content);
    const usage: LlmUsage = {
      inputTokens: toTokenCount(data.usage?.prompt_tokens ?? data.usage?.input_tokens),
      outputTokens: toTokenCount(data.usage?.completion_tokens ?? data.usage?.output_tokens),
    };

    return {
      content,
      usage,
      model: typeof data.model === "string" ? data.model : request.model,
    };
  }
}
