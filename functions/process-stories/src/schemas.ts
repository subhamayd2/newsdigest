import { z } from "zod";

import type { Taxonomy } from "./types.js";

export const MAX_SUMMARY_CHARS = 240;
export const MAX_KEY_POINT_CHARS = 120;
export const MIN_KEY_POINTS = 2;
export const MAX_KEY_POINTS = 3;

export type Classification = {
  topicId: string;
  subtopicId: string;
  confidence: number;
};

export type StorySummary = {
  summary: string;
  keyPoints: string[];
};

const classificationShape = z.object({
  topicId: z.string().trim().min(1),
  subtopicId: z.string().trim().min(1),
  confidence: z.number().finite(),
});

const summaryShape = z.object({
  summary: z.string(),
  keyPoints: z.array(z.string()),
});

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function parseJsonObject(
  raw: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  let text = raw.trim();

  if (!text) {
    return { ok: false, error: "The response was empty." };
  }

  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);

  if (fenced) {
    text = fenced[1].trim();
  }

  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    // Fall through to extracting the outermost JSON object.
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start >= 0 && end > start) {
    try {
      return { ok: true, value: JSON.parse(text.slice(start, end + 1)) };
    } catch {
      // Fall through to the error below.
    }
  }

  return { ok: false, error: "The response was not valid JSON." };
}

export function validateClassificationOutput(
  data: unknown,
  taxonomy: Taxonomy,
): { ok: true; value: Classification } | { ok: false; errors: string[] } {
  const parsed = classificationShape.safeParse(data);

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join(".") || "output"}: ${issue.message}`,
      ),
    };
  }

  const errors: string[] = [];
  const topic = taxonomy.topicById.get(parsed.data.topicId);
  const subtopic = taxonomy.subtopicById.get(parsed.data.subtopicId);

  if (!topic) {
    errors.push(`Unknown topicId "${parsed.data.topicId}".`);
  }

  if (!subtopic) {
    errors.push(`Unknown subtopicId "${parsed.data.subtopicId}".`);
  }

  if (topic && subtopic && subtopic.topicId !== topic.id) {
    errors.push(`Subtopic "${subtopic.id}" does not belong to topic "${topic.id}".`);
  }

  if (parsed.data.confidence < 0 || parsed.data.confidence > 1) {
    errors.push("confidence must be between 0 and 1.");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, value: parsed.data };
}

export function validateSummaryOutput(
  data: unknown,
): { ok: true; value: StorySummary } | { ok: false; errors: string[] } {
  const parsed = summaryShape.safeParse(data);

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join(".") || "output"}: ${issue.message}`,
      ),
    };
  }

  const summary = normalizeText(parsed.data.summary);
  const keyPoints = parsed.data.keyPoints.map(normalizeText);
  const errors: string[] = [];

  if (!summary) {
    errors.push("summary must not be empty.");
  }

  if (summary.length > MAX_SUMMARY_CHARS) {
    errors.push(`summary is ${summary.length} characters; maximum is ${MAX_SUMMARY_CHARS}.`);
  }

  if (keyPoints.length < MIN_KEY_POINTS || keyPoints.length > MAX_KEY_POINTS) {
    errors.push(`keyPoints must contain ${MIN_KEY_POINTS} or ${MAX_KEY_POINTS} bullets.`);
  }

  keyPoints.forEach((point, index) => {
    if (!point) {
      errors.push(`keyPoints[${index}] must not be empty.`);
    } else if (point.length > MAX_KEY_POINT_CHARS) {
      errors.push(
        `keyPoints[${index}] is ${point.length} characters; maximum is ${MAX_KEY_POINT_CHARS}.`,
      );
    }
  });

  const normalizedSet = new Set(keyPoints.map((point) => point.toLowerCase()));

  if (normalizedSet.size !== keyPoints.length) {
    errors.push("keyPoints must not contain duplicates.");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, value: { summary, keyPoints } };
}
