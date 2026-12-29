import { LlmError } from "../errors.js";
import type { JevChoiceResult, JevClient, LlmUsage } from "../types.js";
import { classifyFailureStatus, readErrorMessage, toTokenCount } from "./openrouter.js";

type DecisionAnswer = {
  type?: unknown;
  choice?: unknown;
  confidence?: unknown;
};

type DecisionsResponse = {
  answers?: Record<string, DecisionAnswer>;
  usage?: {
    input_tokens?: unknown;
    output_tokens?: unknown;
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    cost?: unknown;
  };
  model?: unknown;
  error?: unknown;
};

export type OpenRouterJevClientOptions = {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  referer?: string;
  title?: string;
  fetchImpl?: typeof fetch;
};

export function isJevDecisionModel(model: string): boolean {
  return (
    (model.startsWith("typesafe/jev-") && model !== "typesafe/jev-router") ||
    model === "~typesafe/jev-latest"
  );
}

export class OpenRouterJevClient implements JevClient {
  private readonly options: OpenRouterJevClientOptions;

  constructor(options: OpenRouterJevClientOptions) {
    this.options = options;
  }

  async choose(request: {
    model: string;
    state: string;
    instructions: string;
    criteria: Record<string, string>;
  }): Promise<JevChoiceResult> {
    const fetchImpl = this.options.fetchImpl ?? fetch;
    const url = `${this.options.baseUrl.replace(/\/+$/, "")}/decisions`;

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
          state: request.state,
          questions: {
            subtopic: {
              type: "choice",
              instructions: request.instructions,
              criteria: request.criteria,
            },
          },
        }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (error) {
      const timedOut =
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

      throw new LlmError(timedOut ? "Jev request timed out" : "Jev request failed", {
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

      throw new LlmError("Could not read OpenRouter decisions response", {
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
      throw new LlmError("OpenRouter returned an invalid decisions response", {
        kind: "transient",
        code: "llm_provider_invalid_response",
      });
    }

    const data = payload as DecisionsResponse;

    if (data.error) {
      throw new LlmError(readErrorMessage(data, "OpenRouter returned an error"), {
        kind: "transient",
        code: "llm_provider_error",
      });
    }

    if (typeof data.answers !== "object" || data.answers === null) {
      throw new LlmError("OpenRouter decisions response has no answers", {
        kind: "transient",
        code: "llm_provider_invalid_response",
      });
    }

    const answer = data.answers.subtopic;

    if (typeof answer !== "object" || answer === null) {
      throw new LlmError("OpenRouter decisions response has no subtopic answer", {
        kind: "transient",
        code: "llm_provider_invalid_response",
      });
    }

    const usage: LlmUsage = {
      inputTokens: toTokenCount(data.usage?.input_tokens ?? data.usage?.prompt_tokens),
      outputTokens: toTokenCount(data.usage?.output_tokens ?? data.usage?.completion_tokens),
    };
    const model = typeof data.model === "string" ? data.model : request.model;

    if (answer.type === "refusal") {
      return { choice: null, confidence: 0, usage, model };
    }

    if (answer.type !== "choice" || typeof answer.choice !== "string") {
      throw new LlmError("OpenRouter decisions response has an invalid choice answer", {
        kind: "transient",
        code: "llm_provider_invalid_response",
      });
    }

    const confidence =
      typeof answer.confidence === "number" && Number.isFinite(answer.confidence)
        ? Math.max(0, Math.min(1, answer.confidence))
        : 1;

    return {
      choice: answer.choice,
      confidence,
      usage,
      model,
    };
  }
}
