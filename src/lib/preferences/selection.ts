export const MIN_TOPICS = 1;
export const ONBOARDING_MAX_TOPICS = 5;

export type CatalogSubtopic = {
  id: string;
  name: string;
  description: string;
};

export type CatalogTopic = {
  id: string;
  name: string;
  description: string;
  subtopics: readonly CatalogSubtopic[];
};

export type NormalizedSelection = {
  topicIds: string[];
  subtopicIds: string[];
};

export type SelectionResult =
  { ok: true; selection: NormalizedSelection } | { ok: false; error: string };

export const SELECTION_ERRORS = {
  invalid: "Invalid selection. Refresh and try again.",
  unavailableTopic: "Some selected topics are no longer available. Refresh and try again.",
  unavailableSubtopic: "Some selected subtopics are no longer available. Refresh and try again.",
  min: "Choose at least one topic.",
  max: "Choose up to five topics.",
} as const;

export type TopicSelection = {
  whole: boolean;
  subtopicIds: string[];
};

export type SelectionState = Record<string, TopicSelection>;

export type SelectionInput = {
  topicIds: readonly string[];
  subtopicIds: readonly string[];
};

function readIdList(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const seen = new Set<string>();
  const ids: string[] = [];

  for (const item of value) {
    if (typeof item !== "string") {
      return null;
    }

    const id = item.trim();

    if (id.length === 0 || id.length > 36) {
      return null;
    }

    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }

  return ids;
}

export type NormalizeSelectionOptions = {
  /** Maximum distinct parent topics; defaults to the onboarding cap of five. */
  maxTopics?: number;
};

/**
 * Validates a selection against the active catalog and canonicalizes it:
 * following every active subtopic of a topic is stored as a whole-topic follow,
 * so the payload never contains both a topic and its subtopics.
 */
export function normalizeSelection(
  input: { topicIds: unknown; subtopicIds: unknown },
  catalog: readonly CatalogTopic[],
  options: NormalizeSelectionOptions = {},
): SelectionResult {
  const maxTopics = options.maxTopics ?? ONBOARDING_MAX_TOPICS;
  const rawTopicIds = readIdList(input.topicIds);
  const rawSubtopicIds = readIdList(input.subtopicIds);

  if (!rawTopicIds || !rawSubtopicIds) {
    return { ok: false, error: SELECTION_ERRORS.invalid };
  }

  const topicById = new Map(catalog.map((topic) => [topic.id, topic]));
  const subtopicParentById = new Map<string, string>();

  for (const topic of catalog) {
    for (const subtopic of topic.subtopics) {
      subtopicParentById.set(subtopic.id, topic.id);
    }
  }

  const selectedTopicIds = new Set<string>();

  for (const topicId of rawTopicIds) {
    if (!topicById.has(topicId)) {
      return { ok: false, error: SELECTION_ERRORS.unavailableTopic };
    }
    selectedTopicIds.add(topicId);
  }

  const explicitSubtopicIds = new Set<string>();

  for (const subtopicId of rawSubtopicIds) {
    if (!subtopicParentById.has(subtopicId)) {
      return { ok: false, error: SELECTION_ERRORS.unavailableSubtopic };
    }
    explicitSubtopicIds.add(subtopicId);
  }

  const wholeTopicIds = new Set<string>();
  const narrowedByTopic = new Map<string, Set<string>>();

  for (const topic of catalog) {
    const activeSubtopicIds = new Set(topic.subtopics.map((subtopic) => subtopic.id));
    const explicitIds = new Set(
      [...activeSubtopicIds].filter((subtopicId) => explicitSubtopicIds.has(subtopicId)),
    );

    const isWholeTopic =
      selectedTopicIds.has(topic.id) ||
      (activeSubtopicIds.size > 0 && explicitIds.size === activeSubtopicIds.size);

    if (isWholeTopic) {
      wholeTopicIds.add(topic.id);
    } else if (explicitIds.size > 0) {
      narrowedByTopic.set(topic.id, explicitIds);
    }
  }

  const selectedParents = new Set([...wholeTopicIds, ...narrowedByTopic.keys()]);

  if (selectedParents.size < MIN_TOPICS) {
    return { ok: false, error: SELECTION_ERRORS.min };
  }

  if (selectedParents.size > maxTopics) {
    return { ok: false, error: SELECTION_ERRORS.max };
  }

  const topicIds: string[] = [];
  const subtopicIds: string[] = [];

  for (const topic of catalog) {
    if (wholeTopicIds.has(topic.id)) {
      topicIds.push(topic.id);
      continue;
    }

    const narrowed = narrowedByTopic.get(topic.id);

    if (narrowed) {
      for (const subtopic of topic.subtopics) {
        if (narrowed.has(subtopic.id)) {
          subtopicIds.push(subtopic.id);
        }
      }
    }
  }

  return { ok: true, selection: { topicIds, subtopicIds } };
}

/**
 * Rebuilds picker state from stored preferences, ignoring IDs that are no
 * longer active in the catalog.
 */
export function createSelectionState(
  catalog: readonly CatalogTopic[],
  input: SelectionInput,
): SelectionState {
  const topicIds = new Set(input.topicIds);
  const subtopicIds = new Set(input.subtopicIds);
  const state: SelectionState = {};

  for (const topic of catalog) {
    const allSubtopicIds = topic.subtopics.map((subtopic) => subtopic.id);
    const pickedSubtopicIds = allSubtopicIds.filter((subtopicId) => subtopicIds.has(subtopicId));
    const whole =
      topicIds.has(topic.id) ||
      (allSubtopicIds.length > 0 && pickedSubtopicIds.length === allSubtopicIds.length);

    if (whole) {
      state[topic.id] = { whole: true, subtopicIds: allSubtopicIds };
    } else if (pickedSubtopicIds.length > 0) {
      state[topic.id] = { whole: false, subtopicIds: pickedSubtopicIds };
    }
  }

  return state;
}

export function serializeSelection(
  catalog: readonly CatalogTopic[],
  state: SelectionState,
): NormalizedSelection {
  const topicIds: string[] = [];
  const subtopicIds: string[] = [];

  for (const topic of catalog) {
    const selection = state[topic.id];

    if (!selection) {
      continue;
    }

    const activeSubtopicIds = topic.subtopics.map((subtopic) => subtopic.id);
    const pickedSubtopicIds = activeSubtopicIds.filter((subtopicId) =>
      selection.subtopicIds.includes(subtopicId),
    );
    const whole =
      selection.whole ||
      (activeSubtopicIds.length > 0 && pickedSubtopicIds.length === activeSubtopicIds.length);

    if (whole) {
      topicIds.push(topic.id);
    } else if (pickedSubtopicIds.length > 0) {
      subtopicIds.push(...pickedSubtopicIds);
    }
  }

  return { topicIds, subtopicIds };
}

export function countSelectedTopics(state: SelectionState): number {
  return Object.values(state).filter(
    (selection) => selection.whole || selection.subtopicIds.length > 0,
  ).length;
}
