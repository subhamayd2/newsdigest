import type { CatalogTopic } from "@/lib/preferences/selection";
import { DEFAULT_LOCAL_REGION } from "@/lib/preferences/regions";

export type FollowedSelection = {
  topicIds: readonly string[];
  subtopicIds: readonly string[];
};

/**
 * Expands stored preferences into the active subtopic IDs a personalized feed
 * may show: a followed topic includes all of its active subtopics, and a
 * narrowed topic contributes only its explicit subtopic IDs.
 */
export function resolveFollowedSubtopicIds(
  catalog: readonly CatalogTopic[],
  selection: FollowedSelection,
): string[] {
  const followedTopicIds = new Set(selection.topicIds);
  const followedSubtopicIds = new Set(selection.subtopicIds);
  const subtopicIds: string[] = [];
  const seen = new Set<string>();

  for (const topic of catalog) {
    const wholeTopic = followedTopicIds.has(topic.id);

    for (const subtopic of topic.subtopics) {
      if (!wholeTopic && !followedSubtopicIds.has(subtopic.id)) {
        continue;
      }

      if (!seen.has(subtopic.id)) {
        seen.add(subtopic.id);
        subtopicIds.push(subtopic.id);
      }
    }
  }

  return subtopicIds;
}

/**
 * Local News stories are tagged with the region of the source that produced
 * them; legacy/untagged local stories belong to the default All India edition.
 */
export function matchesLocalNewsRegion(
  storyRegion: string | null | undefined,
  readerRegion: string | null | undefined,
): boolean {
  const storyValue =
    typeof storyRegion === "string" && storyRegion.trim() !== ""
      ? storyRegion.trim()
      : DEFAULT_LOCAL_REGION;
  const readerValue =
    typeof readerRegion === "string" && readerRegion.trim() !== ""
      ? readerRegion.trim()
      : DEFAULT_LOCAL_REGION;

  return storyValue === readerValue;
}
