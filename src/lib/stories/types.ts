export type FeedView = "for-you" | "top";

export type FeedStory = {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
  url: string;
  sourceName: string;
  imageUrl: string | null;
  topicName: string;
  subtopicName: string;
  interestName?: string | null;
  publishedAt: string;
};

export type FeedPage = {
  stories: FeedStory[];
  nextCursor: string | null;
};

export const FEED_PAGE_SIZE = 10;
export const FEED_LIMIT_MIN = 1;
export const FEED_LIMIT_MAX = 20;
