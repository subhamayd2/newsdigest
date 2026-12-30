import type { TablesDB } from "node-appwrite";

export type ProcessTables = Pick<TablesDB, "listRows" | "getRow" | "updateRow">;

export type LlmUsage = {
  inputTokens: number;
  outputTokens: number;
};

export type LlmMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type LlmCompletion = {
  content: string;
  usage: LlmUsage;
  model: string;
};

export type LlmClient = {
  complete: (request: {
    model: string;
    messages: LlmMessage[];
    maxTokens: number;
    temperature: number;
    responseFormat?: "json_object";
  }) => Promise<LlmCompletion>;
};

export type JevChoiceResult = {
  choice: string | null;
  confidence: number;
  usage: LlmUsage;
  model: string;
};

export type JevClient = {
  choose: (request: {
    model: string;
    state: string;
    instructions: string;
    criteria: Record<string, string>;
  }) => Promise<JevChoiceResult>;
};

export type StoryRow = {
  $id: string;
  url: string;
  urlHash: string;
  sourceId: string;
  sourceName: string;
  region?: string | null;
  title: string;
  rawExcerpt?: string | null;
  imageUrl?: string | null;
  publishedAt: string;
  status: string;
  attempts: number;
  nextAttemptAt?: string | null;
  processingStartedAt?: string | null;
  lastError?: string | null;
  summary?: string | null;
  keyPoints?: string[] | null;
  topicId?: string | null;
  subtopicId?: string | null;
  summarySource?: string | null;
  classificationSource?: string | null;
  classificationConfidence?: number | null;
  llmModel?: string | null;
  promptVersion?: string | null;
  contentHash?: string | null;
  processedAt?: string | null;
  llmInputTokens?: number | null;
  llmOutputTokens?: number | null;
};

export type SourceRef = {
  id: string;
  name: string;
  defaultSubtopicId: string;
  active: boolean;
};

export type TaxonomySubtopic = {
  id: string;
  name: string;
  description: string;
  keywords: string[];
  topicId: string;
};

export type TaxonomyTopic = {
  id: string;
  name: string;
  description: string;
  subtopics: TaxonomySubtopic[];
};

export type Taxonomy = {
  topics: TaxonomyTopic[];
  topicById: Map<string, TaxonomyTopic>;
  subtopicById: Map<string, TaxonomySubtopic>;
};

export function emptyUsage(): LlmUsage {
  return { inputTokens: 0, outputTokens: 0 };
}

export function addUsage(left: LlmUsage, right: LlmUsage): LlmUsage {
  return {
    inputTokens: left.inputTokens + right.inputTokens,
    outputTokens: left.outputTokens + right.outputTokens,
  };
}
