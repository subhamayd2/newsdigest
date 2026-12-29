export type SeedSource = {
  id: string;
  name: string;
  feedUrl: string;
  kind: "google_news" | "hn_algolia" | "rss";
  siteUrl: string;
  defaultSubtopicId: string;
  /** Local News region slug for region-scoped local sources. */
  region?: string;
  /** Optional per-source freshness override; defaults to MAX_AGE_HOURS. */
  maxAgeHours?: number;
  /** Optional per-source candidates-per-run override; defaults to FEED_ITEM_LIMIT. */
  itemLimit?: number;
};

function googleNewsFeed(query: string): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
}

const HACKER_NEWS_SITE = "https://news.ycombinator.com/";

function cityNewsQuery(label: string): string {
  return `${label} (local OR city OR civic OR police OR municipal) news when:2d`;
}

const KOLKATA_FEEDS = [
  {
    id: "google-local-kolkata-civic",
    name: "Google News · Kolkata · Civic",
    query: "Kolkata (KMC OR municipal OR corporation OR ward OR civic) news when:2d",
  },
  {
    id: "google-local-kolkata-police",
    name: "Google News · Kolkata · Police",
    query: "Kolkata (police OR crime OR court OR arrests) news when:2d",
  },
  {
    id: "google-local-kolkata-city",
    name: "Google News · Kolkata · City life",
    query: "Kolkata (metro OR traffic OR roads OR water OR weather OR services) news when:2d",
  },
] as const;

const LOCAL_CITY_FEEDS = [
  { slug: "bengaluru", label: "Bengaluru" },
  { slug: "delhi", label: "Delhi NCR" },
  { slug: "mumbai", label: "Mumbai" },
  { slug: "chennai", label: "Chennai" },
  { slug: "kolkata", label: "Kolkata" },
  { slug: "hyderabad", label: "Hyderabad" },
  { slug: "pune", label: "Pune" },
  { slug: "ahmedabad", label: "Ahmedabad" },
] as const;

/**
 * Free ingestion sources for M3. Local News has an All India feed plus
 * region-scoped city feeds; readers choose their region in Settings and the
 * For You feed filters Local News stories by that region. Reddit was dropped
 * after its unauthenticated RSS endpoints returned 404/429 from both local and
 * Appwrite Cloud networks.
 */
export const SOURCE_SEED: SeedSource[] = [
  {
    id: "google-local-news",
    name: "Google News · Local News",
    feedUrl: googleNewsFeed("local news India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "local-news-city",
    region: "india",
    itemLimit: 20,
  },
  ...LOCAL_CITY_FEEDS.map((feed) => ({
    id: `google-local-${feed.slug}`,
    name: `Google News · Local · ${feed.label}`,
    feedUrl: googleNewsFeed(cityNewsQuery(feed.label)),
    kind: "google_news" as const,
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "local-news-city",
    region: feed.slug,
    itemLimit: 20,
  })),
  ...KOLKATA_FEEDS.map((feed) => ({
    id: feed.id,
    name: feed.name,
    feedUrl: googleNewsFeed(feed.query),
    kind: "google_news" as const,
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "local-news-city",
    region: "kolkata",
    itemLimit: 15,
  })),
  {
    id: "google-india",
    name: "Google News · India",
    feedUrl: googleNewsFeed("India news"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "india-politics",
  },
  {
    id: "google-world",
    name: "Google News · World",
    feedUrl: googleNewsFeed("world news"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "world-geopolitics",
  },
  {
    id: "google-business",
    name: "Google News · Business",
    feedUrl: googleNewsFeed("business news India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "business-markets",
  },
  {
    id: "google-personal-finance",
    name: "Google News · Personal Finance",
    feedUrl: googleNewsFeed("personal finance India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "personal-finance-investing",
  },
  {
    id: "google-technology",
    name: "Google News · Technology",
    feedUrl: googleNewsFeed("technology news"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "technology-consumer-tech",
  },
  {
    id: "google-ai",
    name: "Google News · AI",
    feedUrl: googleNewsFeed("artificial intelligence news"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "ai-models-research",
  },
  {
    id: "google-startups",
    name: "Google News · Startups",
    feedUrl: googleNewsFeed("startups India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "startups-funding",
  },
  {
    id: "google-science",
    name: "Google News · Science",
    feedUrl: googleNewsFeed("science news"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "science-research",
  },
  {
    id: "google-health",
    name: "Google News · Health",
    feedUrl: googleNewsFeed("health news India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "health-public-health",
  },
  {
    id: "google-climate-environment",
    name: "Google News · Climate & Environment",
    feedUrl: googleNewsFeed("climate environment news India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "climate-environment-climate",
  },
  {
    id: "google-sports",
    name: "Google News · Sports",
    feedUrl: googleNewsFeed("sports news India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "sports-cricket",
  },
  {
    id: "google-entertainment",
    name: "Google News · Entertainment",
    feedUrl: googleNewsFeed("entertainment news India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "entertainment-movies",
  },
  {
    id: "google-education",
    name: "Google News · Education",
    feedUrl: googleNewsFeed("education news India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "education-schools",
  },
  {
    id: "google-lifestyle",
    name: "Google News · Lifestyle",
    feedUrl: googleNewsFeed("lifestyle news India"),
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "lifestyle-travel",
  },
  {
    id: "hn-algolia-react",
    name: "Hacker News · React",
    feedUrl:
      "https://hn.algolia.com/api/v1/search_by_date?query=react&numericFilters=points%3E80&hitsPerPage=20",
    kind: "hn_algolia",
    siteUrl: HACKER_NEWS_SITE,
    defaultSubtopicId: "technology-software-platforms",
    maxAgeHours: 720,
  },
  {
    id: "hn-algolia-top",
    name: "Hacker News · Top stories",
    feedUrl:
      "https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points%3E80&hitsPerPage=20",
    kind: "hn_algolia",
    siteUrl: HACKER_NEWS_SITE,
    defaultSubtopicId: "technology-software-platforms",
  },
  {
    id: "rss-bbc-world",
    name: "BBC News · World",
    feedUrl: "https://feeds.bbci.co.uk/news/world/rss.xml",
    kind: "rss",
    siteUrl: "https://www.bbc.com/news/world",
    defaultSubtopicId: "world-geopolitics",
  },
  {
    id: "rss-guardian-world",
    name: "The Guardian · World",
    feedUrl: "https://www.theguardian.com/world/rss",
    kind: "rss",
    siteUrl: "https://www.theguardian.com/world",
    defaultSubtopicId: "world-geopolitics",
  },
  {
    id: "rss-bbc-business",
    name: "BBC News · Business",
    feedUrl: "https://feeds.bbci.co.uk/news/business/rss.xml",
    kind: "rss",
    siteUrl: "https://www.bbc.com/business",
    defaultSubtopicId: "business-markets",
  },
  {
    id: "rss-livemint",
    name: "Mint · News",
    feedUrl: "https://www.livemint.com/rss/news",
    kind: "rss",
    siteUrl: "https://www.livemint.com/",
    defaultSubtopicId: "business-markets",
  },
  {
    id: "rss-the-hindu",
    name: "The Hindu · National",
    feedUrl: "https://www.thehindu.com/news/national/feeder/default.rss",
    kind: "rss",
    siteUrl: "https://www.thehindu.com/news/national/",
    defaultSubtopicId: "india-politics",
  },
  {
    id: "rss-hackerrank-blog",
    name: "HackerRank · Blog",
    feedUrl: "https://www.hackerrank.com/blog/feed/",
    kind: "rss",
    siteUrl: "https://www.hackerrank.com/blog/",
    defaultSubtopicId: "education-skills",
    maxAgeHours: 1440,
  },
  {
    id: "rss-medium-technology",
    name: "Medium · Technology",
    feedUrl: "https://medium.com/feed/tag/technology",
    kind: "rss",
    siteUrl: "https://medium.com/tag/technology",
    defaultSubtopicId: "technology-software-platforms",
  },
  {
    id: "rss-medium-ai",
    name: "Medium · Artificial Intelligence",
    feedUrl: "https://medium.com/feed/tag/artificial-intelligence",
    kind: "rss",
    siteUrl: "https://medium.com/tag/artificial-intelligence",
    defaultSubtopicId: "ai-industry-adoption",
  },
  {
    id: "rss-medium-startups",
    name: "Medium · Startups",
    feedUrl: "https://medium.com/feed/tag/startups",
    kind: "rss",
    siteUrl: "https://medium.com/tag/startups",
    defaultSubtopicId: "startups-founders",
  },
  {
    id: "rss-devto-technology",
    name: "DEV Community · Technology",
    feedUrl: "https://dev.to/feed/tag/technology",
    kind: "rss",
    siteUrl: "https://dev.to/t/technology",
    defaultSubtopicId: "technology-software-platforms",
  },
  {
    id: "rss-techcrunch",
    name: "TechCrunch",
    feedUrl: "https://techcrunch.com/feed/",
    kind: "rss",
    siteUrl: "https://techcrunch.com/",
    defaultSubtopicId: "startups-funding",
  },
  {
    id: "rss-the-verge",
    name: "The Verge",
    feedUrl: "https://www.theverge.com/rss/index.xml",
    kind: "rss",
    siteUrl: "https://www.theverge.com/",
    defaultSubtopicId: "technology-consumer-tech",
  },
  {
    id: "rss-arstechnica",
    name: "Ars Technica",
    feedUrl: "https://feeds.arstechnica.com/arstechnica/index",
    kind: "rss",
    siteUrl: "https://arstechnica.com/",
    defaultSubtopicId: "technology-enterprise-tech",
  },
  {
    id: "rss-mit-technology-review",
    name: "MIT Technology Review",
    feedUrl: "https://www.technologyreview.com/feed/",
    kind: "rss",
    siteUrl: "https://www.technologyreview.com/",
    defaultSubtopicId: "science-research",
  },
  {
    id: "rss-producthunt",
    name: "Product Hunt · Today",
    feedUrl: "https://www.producthunt.com/feed",
    kind: "rss",
    siteUrl: "https://www.producthunt.com/",
    defaultSubtopicId: "startups-products",
  },
  {
    id: "rss-npr-world",
    name: "NPR · World",
    feedUrl: "https://feeds.npr.org/1004/rss.xml",
    kind: "rss",
    siteUrl: "https://www.npr.org/sections/world/",
    defaultSubtopicId: "world-geopolitics",
  },
  {
    id: "rss-livemint-politics",
    name: "Mint · Politics",
    feedUrl: "https://www.livemint.com/rss/politics",
    kind: "rss",
    siteUrl: "https://www.livemint.com/politics",
    defaultSubtopicId: "india-politics",
  },
  {
    id: "rss-thehindu-cities",
    name: "The Hindu · Cities",
    feedUrl: "https://www.thehindu.com/news/cities/feeder/default.rss",
    kind: "rss",
    siteUrl: "https://www.thehindu.com/news/cities/",
    defaultSubtopicId: "local-news-city",
    region: "india",
  },
  {
    id: "rss-guardian-business",
    name: "The Guardian · Business",
    feedUrl: "https://www.theguardian.com/business/rss",
    kind: "rss",
    siteUrl: "https://www.theguardian.com/business",
    defaultSubtopicId: "business-companies",
  },
  {
    id: "rss-guardian-money",
    name: "The Guardian · Money",
    feedUrl: "https://www.theguardian.com/money/rss",
    kind: "rss",
    siteUrl: "https://www.theguardian.com/money",
    defaultSubtopicId: "personal-finance-investing",
  },
  {
    id: "rss-bbc-health",
    name: "BBC News · Health",
    feedUrl: "https://feeds.bbci.co.uk/news/health/rss.xml",
    kind: "rss",
    siteUrl: "https://www.bbc.com/news/health",
    defaultSubtopicId: "health-public-health",
  },
  {
    id: "rss-guardian-science",
    name: "The Guardian · Science",
    feedUrl: "https://www.theguardian.com/science/rss",
    kind: "rss",
    siteUrl: "https://www.theguardian.com/science",
    defaultSubtopicId: "science-research",
  },
  {
    id: "rss-guardian-environment",
    name: "The Guardian · Environment",
    feedUrl: "https://www.theguardian.com/environment/rss",
    kind: "rss",
    siteUrl: "https://www.theguardian.com/environment",
    defaultSubtopicId: "climate-environment-climate",
  },
  {
    id: "rss-bbc-sport",
    name: "BBC Sport",
    feedUrl: "https://feeds.bbci.co.uk/sport/rss.xml",
    kind: "rss",
    siteUrl: "https://www.bbc.com/sport",
    defaultSubtopicId: "sports-other-sports",
  },
  {
    id: "rss-guardian-culture",
    name: "The Guardian · Culture",
    feedUrl: "https://www.theguardian.com/culture/rss",
    kind: "rss",
    siteUrl: "https://www.theguardian.com/culture",
    defaultSubtopicId: "entertainment-movies",
  },
  {
    id: "rss-bbc-education",
    name: "BBC News · Education",
    feedUrl: "https://feeds.bbci.co.uk/news/education/rss.xml",
    kind: "rss",
    siteUrl: "https://www.bbc.com/news/education",
    defaultSubtopicId: "education-schools",
  },
  {
    id: "rss-guardian-lifeandstyle",
    name: "The Guardian · Life and style",
    feedUrl: "https://www.theguardian.com/lifeandstyle/rss",
    kind: "rss",
    siteUrl: "https://www.theguardian.com/lifeandstyle",
    defaultSubtopicId: "lifestyle-style",
  },
  {
    id: "rss-thehindu-business",
    name: "The Hindu · Business",
    feedUrl: "https://www.thehindu.com/business/feeder/default.rss",
    kind: "rss",
    siteUrl: "https://www.thehindu.com/business/",
    defaultSubtopicId: "business-markets",
  },
  {
    id: "rss-thehindu-entertainment",
    name: "The Hindu · Entertainment",
    feedUrl: "https://www.thehindu.com/entertainment/feeder/default.rss",
    kind: "rss",
    siteUrl: "https://www.thehindu.com/entertainment/",
    defaultSubtopicId: "entertainment-movies",
  },
  {
    id: "rss-thehindu-sport",
    name: "The Hindu · Sport",
    feedUrl: "https://www.thehindu.com/sport/feeder/default.rss",
    kind: "rss",
    siteUrl: "https://www.thehindu.com/sport/",
    defaultSubtopicId: "sports-cricket",
  },
];
