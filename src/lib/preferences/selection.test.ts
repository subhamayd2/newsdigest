import assert from "node:assert/strict";
import test from "node:test";

import {
  ONBOARDING_MAX_TOPICS,
  SELECTION_ERRORS,
  countSelectedTopics,
  createSelectionState,
  normalizeSelection,
  serializeSelection,
  type CatalogTopic,
} from "./selection";

function makeTopic(id: string, subtopicIds: string[]): CatalogTopic {
  return {
    id,
    name: id,
    description: "",
    subtopics: subtopicIds.map((subtopicId) => ({
      id: subtopicId,
      name: subtopicId,
      description: "",
    })),
  };
}

const catalog: CatalogTopic[] = [
  makeTopic("technology", [
    "technology-cybersecurity",
    "technology-consumer-tech",
    "technology-software",
  ]),
  makeTopic("india", ["india-politics", "india-economy"]),
  makeTopic("world", ["world-conflicts"]),
  makeTopic("business", ["business-markets"]),
  makeTopic("science", ["science-space"]),
  makeTopic("health", ["health-medicine"]),
];

function expectError(result: ReturnType<typeof normalizeSelection>, message: string): void {
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.error, message);
  }
}

test("rejects an empty selection", () => {
  expectError(normalizeSelection({ topicIds: [], subtopicIds: [] }, catalog), SELECTION_ERRORS.min);
});

test("keeps whole topics and narrowed subtopics separate", () => {
  const result = normalizeSelection(
    { topicIds: ["technology"], subtopicIds: ["india-politics"] },
    catalog,
  );

  assert.deepEqual(result, {
    ok: true,
    selection: { topicIds: ["technology"], subtopicIds: ["india-politics"] },
  });
});

test("collapses a fully selected topic into a whole topic", () => {
  const result = normalizeSelection(
    { topicIds: [], subtopicIds: ["india-politics", "india-economy"] },
    catalog,
  );

  assert.deepEqual(result, {
    ok: true,
    selection: { topicIds: ["india"], subtopicIds: [] },
  });
});

test("collapses a single-subtopic topic into a whole topic", () => {
  const result = normalizeSelection({ topicIds: [], subtopicIds: ["world-conflicts"] }, catalog);

  assert.deepEqual(result, {
    ok: true,
    selection: { topicIds: ["world"], subtopicIds: [] },
  });
});

test("drops explicit subtopics when the parent topic is already followed", () => {
  const result = normalizeSelection(
    {
      topicIds: ["technology", "technology"],
      subtopicIds: ["technology-cybersecurity", "india-politics", "india-politics"],
    },
    catalog,
  );

  assert.deepEqual(result, {
    ok: true,
    selection: { topicIds: ["technology"], subtopicIds: ["india-politics"] },
  });
});

test("dedupes topics and returns them in catalog order", () => {
  const result = normalizeSelection(
    { topicIds: ["science", "technology"], subtopicIds: ["india-politics"] },
    catalog,
  );

  assert.deepEqual(result, {
    ok: true,
    selection: {
      topicIds: ["technology", "science"],
      subtopicIds: ["india-politics"],
    },
  });
});

test("allows exactly five parent topics", () => {
  const result = normalizeSelection(
    {
      topicIds: ["technology", "india", "world", "business", "science"],
      subtopicIds: [],
    },
    catalog,
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(
      countSelectedTopics(createSelectionState(catalog, result.selection)),
      ONBOARDING_MAX_TOPICS,
    );
  }
});

test("allows more than five parent topics in Settings when the cap is the full catalog", () => {
  const result = normalizeSelection(
    {
      topicIds: ["technology", "india", "world", "business", "science", "health"],
      subtopicIds: [],
    },
    catalog,
    { maxTopics: catalog.length },
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(countSelectedTopics(createSelectionState(catalog, result.selection)), 6);
  }
});

test("rejects more than five parent topics during onboarding, including narrowed ones", () => {
  expectError(
    normalizeSelection(
      {
        topicIds: ["technology", "india", "world", "business", "science"],
        subtopicIds: ["health-medicine"],
      },
      catalog,
    ),
    SELECTION_ERRORS.max,
  );
});

test("counts a whole topic and its narrowed siblings once", () => {
  const result = normalizeSelection(
    {
      topicIds: ["technology", "india", "world", "business"],
      subtopicIds: ["technology-cybersecurity", "health-medicine"],
    },
    catalog,
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(countSelectedTopics(createSelectionState(catalog, result.selection)), 5);
  }
});

test("rejects unknown or inactive topics", () => {
  expectError(
    normalizeSelection({ topicIds: ["missing"], subtopicIds: [] }, catalog),
    SELECTION_ERRORS.unavailableTopic,
  );
});

test("rejects unknown or inactive subtopics", () => {
  expectError(
    normalizeSelection({ topicIds: [], subtopicIds: ["missing"] }, catalog),
    SELECTION_ERRORS.unavailableSubtopic,
  );
});

test("rejects malformed input", () => {
  expectError(
    normalizeSelection({ topicIds: "technology", subtopicIds: [] }, catalog),
    SELECTION_ERRORS.invalid,
  );
  expectError(
    normalizeSelection({ topicIds: ["technology", 7], subtopicIds: [] }, catalog),
    SELECTION_ERRORS.invalid,
  );
});

test("rebuilds picker state and ignores unavailable IDs", () => {
  const state = createSelectionState(catalog, {
    topicIds: ["technology", "missing"],
    subtopicIds: ["india-politics", "missing"],
  });

  assert.deepEqual(state, {
    technology: {
      whole: true,
      subtopicIds: ["technology-cybersecurity", "technology-consumer-tech", "technology-software"],
    },
    india: { whole: false, subtopicIds: ["india-politics"] },
  });
  assert.equal(countSelectedTopics(state), 2);
  assert.deepEqual(serializeSelection(catalog, state), {
    topicIds: ["technology"],
    subtopicIds: ["india-politics"],
  });
});

test("initializes a full subtopic selection as a whole topic", () => {
  const state = createSelectionState(catalog, {
    topicIds: [],
    subtopicIds: ["india-politics", "india-economy", "world-conflicts"],
  });

  assert.deepEqual(state, {
    india: { whole: true, subtopicIds: ["india-politics", "india-economy"] },
    world: { whole: true, subtopicIds: ["world-conflicts"] },
  });
  assert.deepEqual(serializeSelection(catalog, state), {
    topicIds: ["india", "world"],
    subtopicIds: [],
  });
});
