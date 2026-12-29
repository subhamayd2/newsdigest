import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogTopic } from "@/lib/preferences/selection";
import { resolveFollowedSubtopicIds } from "@/lib/stories/selection";

const catalog: CatalogTopic[] = [
  {
    id: "tech",
    name: "Technology",
    description: "",
    subtopics: [
      { id: "tech-ai", name: "AI", description: "" },
      { id: "tech-security", name: "Cybersecurity", description: "" },
    ],
  },
  {
    id: "science",
    name: "Science",
    description: "",
    subtopics: [
      { id: "science-space", name: "Space", description: "" },
      { id: "science-biotech", name: "Biotech", description: "" },
    ],
  },
  {
    id: "sports",
    name: "Sports",
    description: "",
    subtopics: [{ id: "sports-cricket", name: "Cricket", description: "" }],
  },
];

test("expands whole-topic follows to every active subtopic", () => {
  assert.deepEqual(resolveFollowedSubtopicIds(catalog, { topicIds: ["tech"], subtopicIds: [] }), [
    "tech-ai",
    "tech-security",
  ]);
});

test("keeps narrowed topics to their explicit subtopics", () => {
  assert.deepEqual(
    resolveFollowedSubtopicIds(catalog, { topicIds: [], subtopicIds: ["science-space"] }),
    ["science-space"],
  );
});

test("unions whole topics with narrowed subtopics, dedupes, and ignores unknown IDs", () => {
  assert.deepEqual(
    resolveFollowedSubtopicIds(catalog, {
      topicIds: ["tech", "missing"],
      subtopicIds: ["tech-ai", "science-biotech", "missing", "sports-cricket"],
    }),
    ["tech-ai", "tech-security", "science-biotech", "sports-cricket"],
  );
});

test("returns no subtopics for an empty selection", () => {
  assert.deepEqual(resolveFollowedSubtopicIds(catalog, { topicIds: [], subtopicIds: [] }), []);
});
