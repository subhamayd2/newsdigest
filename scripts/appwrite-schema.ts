/**
 * Declarative Appwrite TablesDB schema for News Digest (see PLAN.md §7).
 *
 * This is the single source of truth used by scripts/setup-appwrite.ts.
 * It targets the TablesDB API exposed by node-appwrite 33.x
 * (tables, rows, columns, indexes).
 */

export type ColumnSpec =
  | {
      key: string;
      type: "string";
      size: number;
      required: boolean;
      array?: boolean;
      description?: string;
    }
  | {
      key: string;
      type: "integer";
      required: boolean;
      min?: number;
      max?: number;
      array?: boolean;
      description?: string;
    }
  | {
      key: string;
      type: "double";
      required: boolean;
      min?: number;
      max?: number;
      array?: boolean;
      description?: string;
    }
  | {
      key: string;
      type: "boolean";
      required: boolean;
      array?: boolean;
      description?: string;
    }
  | {
      key: string;
      type: "datetime";
      required: boolean;
      array?: boolean;
      description?: string;
    }
  | {
      key: string;
      type: "enum";
      elements: readonly string[];
      required: boolean;
      array?: boolean;
      description?: string;
    };

export type IndexSpec = {
  key: string;
  type: "unique" | "key";
  columns: readonly string[];
  orders?: readonly ("asc" | "desc")[];
  /** Prefix lengths for string columns; Appwrite requires one for long indexed strings. */
  lengths?: readonly number[];
  description?: string;
};

/**
 * - public-read: table-level read for anyone, no client writes.
 * - user-create: authenticated users may create rows; rowSecurity must be true
 *   so the contents of each row are controlled by row-level permissions.
 * - private: no table-level client permissions; server/function keys only.
 */
export type AccessMode = "public-read" | "user-create" | "public-create" | "private";

export type TableSpec = {
  name: string;
  description?: string;
  access: AccessMode;
  rowSecurity: boolean;
  columns: readonly ColumnSpec[];
  indexes: readonly IndexSpec[];
};

export type TableKey =
  "topics" | "subtopics" | "interests" | "sources" | "stories" | "preferences" | "bookmarks";

export const TABLE_KEYS: readonly TableKey[] = [
  "topics",
  "subtopics",
  "interests",
  "sources",
  "stories",
  "preferences",
  "bookmarks",
];

export const TABLE_SPECS: Record<TableKey, TableSpec> = {
  topics: {
    name: "Topics",
    description: "Curated top-level topics shown during onboarding and settings.",
    access: "public-read",
    rowSecurity: false,
    columns: [
      { key: "name", type: "string", size: 80, required: true },
      { key: "slug", type: "string", size: 80, required: true },
      { key: "description", type: "string", size: 500, required: false },
      { key: "color", type: "string", size: 20, required: false },
      { key: "sortOrder", type: "integer", required: true, min: 0 },
      { key: "active", type: "boolean", required: true },
    ],
    indexes: [
      { key: "slug_unique", type: "unique", columns: ["slug"] },
      {
        key: "active_sort",
        type: "key",
        columns: ["active", "sortOrder"],
        orders: ["asc", "asc"],
      },
    ],
  },

  subtopics: {
    name: "Subtopics",
    description: "Subtopics under each topic; used for narrowing interests and feed filtering.",
    access: "public-read",
    rowSecurity: false,
    columns: [
      { key: "name", type: "string", size: 80, required: true },
      { key: "slug", type: "string", size: 80, required: true },
      { key: "topicId", type: "string", size: 36, required: true },
      { key: "description", type: "string", size: 500, required: false },
      { key: "keywords", type: "string", size: 80, required: false, array: true },
      { key: "sortOrder", type: "integer", required: true, min: 0 },
      { key: "active", type: "boolean", required: true },
    ],
    indexes: [
      { key: "slug_unique", type: "unique", columns: ["slug"] },
      {
        key: "topic_sort",
        type: "key",
        columns: ["topicId", "sortOrder"],
        orders: ["asc", "asc"],
      },
      {
        key: "active_sort",
        type: "key",
        columns: ["active", "sortOrder"],
        orders: ["asc", "asc"],
      },
    ],
  },

  interests: {
    name: "Interests",
    description: "Shared canonical catalog of reader-defined custom interests (M9).",
    access: "public-create",
    rowSecurity: true,
    columns: [
      { key: "slug", type: "string", size: 60, required: true },
      { key: "label", type: "string", size: 80, required: true },
      { key: "query", type: "string", size: 200, required: false },
      { key: "sourceId", type: "string", size: 36, required: false },
      {
        key: "status",
        type: "enum",
        elements: ["active", "disabled"],
        required: true,
      },
      { key: "createdBy", type: "string", size: 36, required: false },
      { key: "createdAt", type: "datetime", required: true },
      { key: "updatedAt", type: "datetime", required: true },
    ],
    indexes: [
      { key: "slug_unique", type: "unique", columns: ["slug"] },
      {
        key: "status_created",
        type: "key",
        columns: ["status", "createdAt"],
        orders: ["asc", "asc"],
      },
    ],
  },

  sources: {
    name: "Sources",
    description:
      "Free feeds ingested by the ingest-feeds Function (Google News, Hacker News Algolia, RSS).",
    access: "private",
    rowSecurity: false,
    columns: [
      { key: "name", type: "string", size: 120, required: true },
      { key: "feedUrl", type: "string", size: 2048, required: true },
      {
        key: "kind",
        type: "enum",
        elements: ["rss", "google_news", "hn_algolia"],
        required: true,
        description: "Selects the ingestion adapter.",
      },
      { key: "siteUrl", type: "string", size: 2048, required: true },
      {
        key: "defaultSubtopicId",
        type: "string",
        size: 36,
        required: true,
        description: "Classifier prior and fallback when classification fails.",
      },
      {
        key: "region",
        type: "string",
        size: 40,
        required: false,
        description: "Local News region slug for region-scoped local sources.",
      },
      {
        key: "interestSlug",
        type: "string",
        size: 60,
        required: false,
        description: "Custom-interest slug for M9 on-demand interest sources.",
      },
      { key: "logoUrl", type: "string", size: 2048, required: false },
      { key: "active", type: "boolean", required: true },
      { key: "lastFetchedAt", type: "datetime", required: false },
      { key: "lastError", type: "string", size: 500, required: false },
      {
        key: "maxAgeHours",
        type: "integer",
        required: false,
        min: 1,
        description: "Optional per-source freshness override in hours.",
      },
      {
        key: "itemLimit",
        type: "integer",
        required: false,
        min: 1,
        description: "Optional per-source candidates-per-run override.",
      },
    ],
    indexes: [
      {
        key: "feed_url_unique",
        type: "unique",
        columns: ["feedUrl"],
        lengths: [191],
      },
      { key: "active", type: "key", columns: ["active"], orders: ["asc"] },
    ],
  },

  stories: {
    name: "Stories",
    description: "Ingested candidates and published bite-sized digests.",
    access: "public-read",
    rowSecurity: false,
    columns: [
      { key: "url", type: "string", size: 2048, required: true },
      {
        key: "urlHash",
        type: "string",
        size: 64,
        required: true,
        description: "SHA-256 of the canonicalized article URL.",
      },
      { key: "sourceId", type: "string", size: 36, required: true },
      { key: "sourceName", type: "string", size: 120, required: true },
      {
        key: "region",
        type: "string",
        size: 40,
        required: false,
        description: "Local News region slug copied from the source, when region-scoped.",
      },
      {
        key: "interestSlug",
        type: "string",
        size: 60,
        required: false,
        description: "Custom-interest slug copied from an M9 interest source.",
      },
      { key: "title", type: "string", size: 300, required: true },
      { key: "rawExcerpt", type: "string", size: 1000, required: false },
      { key: "imageUrl", type: "string", size: 2048, required: false },
      { key: "publishedAt", type: "datetime", required: true },
      { key: "ingestedAt", type: "datetime", required: true },
      {
        key: "status",
        type: "enum",
        elements: ["pending", "processing", "ready", "failed"],
        required: true,
      },
      { key: "attempts", type: "integer", required: true, min: 0 },
      { key: "nextAttemptAt", type: "datetime", required: false },
      { key: "processingStartedAt", type: "datetime", required: false },
      { key: "lastError", type: "string", size: 500, required: false },
      { key: "summary", type: "string", size: 300, required: false },
      {
        key: "keyPoints",
        type: "string",
        size: 200,
        required: false,
        array: true,
        description: "2-3 bite-sized bullets, each <= 120 chars.",
      },
      { key: "topicId", type: "string", size: 36, required: false },
      { key: "subtopicId", type: "string", size: 36, required: false },
      {
        key: "summarySource",
        type: "enum",
        elements: ["llm", "excerpt"],
        required: false,
      },
      {
        key: "classificationSource",
        type: "enum",
        elements: ["llm", "source_default"],
        required: false,
      },
      {
        key: "classificationConfidence",
        type: "double",
        required: false,
        min: 0,
        max: 1,
        description: "Jev classification confidence (0-1) returned for the story.",
      },
      { key: "llmModel", type: "string", size: 80, required: false },
      { key: "promptVersion", type: "string", size: 20, required: false },
      { key: "contentHash", type: "string", size: 64, required: false },
      { key: "processedAt", type: "datetime", required: false },
      { key: "llmInputTokens", type: "integer", required: false, min: 0 },
      { key: "llmOutputTokens", type: "integer", required: false, min: 0 },
    ],
    indexes: [
      { key: "url_hash_unique", type: "unique", columns: ["urlHash"] },
      {
        key: "status_published",
        type: "key",
        columns: ["status", "publishedAt"],
        orders: ["asc", "desc"],
      },
      {
        key: "status_subtopic_published",
        type: "key",
        columns: ["status", "subtopicId", "publishedAt"],
        orders: ["asc", "asc", "desc"],
      },
      {
        key: "status_subtopic_region_published",
        type: "key",
        columns: ["status", "subtopicId", "region", "publishedAt"],
        orders: ["asc", "asc", "asc", "desc"],
      },
      {
        key: "status_source_published",
        type: "key",
        columns: ["status", "sourceId", "publishedAt"],
        orders: ["asc", "asc", "desc"],
      },
      {
        key: "status_next_attempt",
        type: "key",
        columns: ["status", "nextAttemptAt"],
        orders: ["asc", "asc"],
      },
    ],
  },

  preferences: {
    name: "Preferences",
    description: "Per-user topic and subtopic selections (row ID = Appwrite user ID).",
    access: "user-create",
    rowSecurity: true,
    columns: [
      { key: "topicIds", type: "string", size: 36, required: false, array: true },
      { key: "subtopicIds", type: "string", size: 36, required: false, array: true },
      {
        key: "localRegion",
        type: "string",
        size: 40,
        required: false,
        description: "Reader's Local News region slug; defaults to india.",
      },
      {
        key: "localRegionLabel",
        type: "string",
        size: 120,
        required: false,
        description: "Reader's Local News place name (e.g. Coimbatore, Tamil Nadu).",
      },
      {
        key: "customInterestSlugs",
        type: "string",
        size: 60,
        required: false,
        array: true,
        description: "M9 custom-interest slugs; max 5, separate from curated topics.",
      },
      { key: "onboardingCompletedAt", type: "datetime", required: false },
      { key: "updatedAt", type: "datetime", required: true },
    ],
    indexes: [],
  },

  bookmarks: {
    name: "Bookmarks",
    description: "Per-user saved stories, newest first per user.",
    access: "user-create",
    rowSecurity: true,
    columns: [
      { key: "userId", type: "string", size: 36, required: true },
      { key: "storyId", type: "string", size: 36, required: true },
      { key: "createdAt", type: "datetime", required: true },
    ],
    indexes: [
      { key: "user_story_unique", type: "unique", columns: ["userId", "storyId"] },
      {
        key: "user_created",
        type: "key",
        columns: ["userId", "createdAt"],
        orders: ["asc", "desc"],
      },
    ],
  },
};

const IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]*$/;
const MAX_IDENTIFIER_LENGTH = 32;

/** Catches typos in the declarative schema before any API call is made. */
export function validateTableSpecs(specs: Record<string, TableSpec> = TABLE_SPECS): void {
  for (const [tableKey, spec] of Object.entries(specs)) {
    const columnKeys = new Set<string>();

    for (const column of spec.columns) {
      if (!IDENTIFIER.test(column.key) || column.key.length > MAX_IDENTIFIER_LENGTH) {
        throw new Error(`Invalid column key "${column.key}" in table spec "${tableKey}".`);
      }

      if (columnKeys.has(column.key)) {
        throw new Error(`Duplicate column key "${column.key}" in table spec "${tableKey}".`);
      }

      columnKeys.add(column.key);

      if (column.type === "string" && (!Number.isInteger(column.size) || column.size < 1)) {
        throw new Error(`Invalid string size for "${tableKey}.${column.key}".`);
      }

      if (column.type === "enum" && column.elements.length === 0) {
        throw new Error(`Enum column "${tableKey}.${column.key}" needs at least one element.`);
      }
    }

    const indexKeys = new Set<string>();

    for (const index of spec.indexes) {
      if (!IDENTIFIER.test(index.key) || index.key.length > MAX_IDENTIFIER_LENGTH) {
        throw new Error(`Invalid index key "${index.key}" in table spec "${tableKey}".`);
      }

      if (indexKeys.has(index.key)) {
        throw new Error(`Duplicate index key "${index.key}" in table spec "${tableKey}".`);
      }

      indexKeys.add(index.key);

      if (index.columns.length === 0) {
        throw new Error(`Index "${tableKey}.${index.key}" needs at least one column.`);
      }

      for (const columnKey of index.columns) {
        if (!columnKeys.has(columnKey)) {
          throw new Error(
            `Index "${tableKey}.${index.key}" references unknown column "${columnKey}".`,
          );
        }
      }

      if (index.orders && index.orders.length !== index.columns.length) {
        throw new Error(
          `Index "${tableKey}.${index.key}" must define one order per indexed column.`,
        );
      }

      if (
        index.lengths &&
        (index.lengths.length !== index.columns.length ||
          index.lengths.some((length) => !Number.isInteger(length) || length < 1))
      ) {
        throw new Error(
          `Index "${tableKey}.${index.key}" must define one positive length per indexed column.`,
        );
      }
    }

    if (spec.access === "user-create" && !spec.rowSecurity) {
      throw new Error(`Table "${tableKey}" allows user creation and must enable rowSecurity.`);
    }
  }
}
