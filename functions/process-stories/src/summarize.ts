import { StoryError } from "./errors.js";
import { buildSummaryMessages, buildSummaryRepairMessages } from "./prompts.js";
import { parseJsonObject, validateSummaryOutput } from "./schemas.js";
import type { LlmClient, LlmMessage, LlmUsage } from "./types.js";
import { addUsage, emptyUsage } from "./types.js";

export type SummaryOutcome = {
  summary: string;
  keyPoints: string[];
  usage: LlmUsage;
};

export async function summarizeStory(args: {
  llm: LlmClient;
  model: string;
  maxOutputTokens: number;
  title: string;
  sourceName: string;
  topicName: string;
  subtopicName: string;
  content: string;
}): Promise<SummaryOutcome> {
  const originalMessages: LlmMessage[] = buildSummaryMessages({
    title: args.title,
    sourceName: args.sourceName,
    topicName: args.topicName,
    subtopicName: args.subtopicName,
    content: args.content,
  });
  let messages = originalMessages;
  let usage = emptyUsage();
  let lastErrors: string[] = [];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await args.llm.complete({
      model: args.model,
      messages,
      maxTokens: args.maxOutputTokens,
      temperature: 0.1,
      responseFormat: "json_object",
    });

    usage = addUsage(usage, response.usage);

    const parsed = parseJsonObject(response.content);
    let errors: string[] = [];

    if (!parsed.ok) {
      errors = [parsed.error];
    } else {
      const validated = validateSummaryOutput(parsed.value);

      if (validated.ok) {
        return { ...validated.value, usage };
      }

      errors = validated.errors;
    }

    lastErrors = errors;

    if (attempt === 0) {
      messages = buildSummaryRepairMessages(originalMessages, response.content, errors);
    }
  }

  throw new StoryError("invalid_output", {
    permanent: true,
    message: lastErrors.join(" "),
  });
}
