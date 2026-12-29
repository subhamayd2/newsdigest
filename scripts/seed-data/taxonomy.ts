export type SeedSubtopic = {
  name: string;
  slug: string;
  description: string;
  keywords: string[];
};

export type SeedTopic = {
  name: string;
  slug: string;
  description: string;
  subtopics: SeedSubtopic[];
};

export const TAXONOMY_SEED: SeedTopic[] = [
  {
    name: "Local News",
    slug: "local-news",
    description: "The city, region and civic life around you.",
    subtopics: [
      {
        name: "City",
        slug: "city",
        description: "Local government, services and daily life in the city.",
        keywords: ["city", "municipal", "civic", "local government"],
      },
      {
        name: "Region",
        slug: "region",
        description: "News from the wider region and neighbouring districts.",
        keywords: ["region", "district", "state", "local"],
      },
      {
        name: "Civic",
        slug: "civic",
        description: "Civic participation, public services and community decisions.",
        keywords: ["civic", "public services", "council", "community"],
      },
      {
        name: "Community",
        slug: "community",
        description: "Neighbourhood stories, events and local people.",
        keywords: ["neighbourhood", "community", "local events", "residents"],
      },
    ],
  },
  {
    name: "India",
    slug: "india",
    description: "National news, policy and the shape of the country.",
    subtopics: [
      {
        name: "Politics",
        slug: "politics",
        description: "Elections, parties and the business of government.",
        keywords: ["politics", "election", "parliament", "government"],
      },
      {
        name: "Economy",
        slug: "economy",
        description: "Growth, jobs, prices and national economic policy.",
        keywords: ["economy", "gdp", "jobs", "inflation"],
      },
      {
        name: "States",
        slug: "states",
        description: "News from India's states and union territories.",
        keywords: ["state", "state government", "union territory", "regional"],
      },
      {
        name: "Society",
        slug: "society",
        description: "Communities, culture and social change across India.",
        keywords: ["society", "community", "culture", "social"],
      },
      {
        name: "Judiciary",
        slug: "judiciary",
        description: "Courts, rulings and the rule of law.",
        keywords: ["court", "supreme court", "high court", "judiciary", "law"],
      },
    ],
  },
  {
    name: "World",
    slug: "world",
    description: "Global affairs and how they reach home.",
    subtopics: [
      {
        name: "Geopolitics",
        slug: "geopolitics",
        description: "Power, alliances and international relations.",
        keywords: ["geopolitics", "diplomacy", "alliance", "foreign policy"],
      },
      {
        name: "Conflicts",
        slug: "conflicts",
        description: "Wars, security crises and peace efforts.",
        keywords: ["conflict", "war", "security", "ceasefire"],
      },
      {
        name: "Diplomacy",
        slug: "diplomacy",
        description: "Summits, treaties and diplomatic exchanges.",
        keywords: ["diplomacy", "summit", "treaty", "foreign minister"],
      },
      {
        name: "Global Economy",
        slug: "global-economy",
        description: "Trade, global markets and cross-border finance.",
        keywords: ["global economy", "trade", "tariffs", "world markets"],
      },
    ],
  },
  {
    name: "Business",
    slug: "business",
    description: "Companies, markets and the economy at work.",
    subtopics: [
      {
        name: "Markets",
        slug: "markets",
        description: "Stocks, bonds, currencies and commodities.",
        keywords: ["markets", "stocks", "bonds", "commodities", "sensex"],
      },
      {
        name: "Companies",
        slug: "companies",
        description: "Corporate news, earnings and leadership.",
        keywords: ["company", "earnings", "corporate", "merger"],
      },
      {
        name: "Finance",
        slug: "finance",
        description: "Banking, investment and capital flows.",
        keywords: ["finance", "banking", "investment", "capital"],
      },
      {
        name: "Economy",
        slug: "economy",
        description: "Macroeconomic policy, growth and business climate.",
        keywords: ["economy", "gdp", "policy", "growth"],
      },
    ],
  },
  {
    name: "Personal Finance",
    slug: "personal-finance",
    description: "Money decisions for everyday life.",
    subtopics: [
      {
        name: "Investing",
        slug: "investing",
        description: "Mutual funds, stocks and long-term investing.",
        keywords: ["investing", "mutual fund", "portfolio", "returns"],
      },
      {
        name: "Tax",
        slug: "tax",
        description: "Income tax, filing and tax-saving rules.",
        keywords: ["tax", "income tax", "filing", "deduction"],
      },
      {
        name: "Retirement",
        slug: "retirement",
        description: "Pensions, retirement planning and savings.",
        keywords: ["retirement", "pension", "nps", "savings"],
      },
      {
        name: "Insurance",
        slug: "insurance",
        description: "Health, life and general insurance.",
        keywords: ["insurance", "health cover", "policy", "claim"],
      },
    ],
  },
  {
    name: "Technology",
    slug: "technology",
    description: "The systems and tools reshaping daily life.",
    subtopics: [
      {
        name: "Cybersecurity",
        slug: "cybersecurity",
        description: "Data breaches, privacy and digital security.",
        keywords: ["cybersecurity", "breach", "privacy", "ransomware"],
      },
      {
        name: "Consumer Tech",
        slug: "consumer-tech",
        description: "Phones, laptops, gadgets and apps.",
        keywords: ["gadgets", "smartphone", "laptop", "apps"],
      },
      {
        name: "Software & Platforms",
        slug: "software-platforms",
        description: "Operating systems, cloud and internet platforms.",
        keywords: ["software", "cloud", "platform", "operating system"],
      },
      {
        name: "Enterprise Tech",
        slug: "enterprise-tech",
        description: "Enterprise software, data centres and IT services.",
        keywords: ["enterprise", "data centre", "it services", "cloud"],
      },
    ],
  },
  {
    name: "AI",
    slug: "ai",
    description: "Artificial intelligence, its makers and its effects.",
    subtopics: [
      {
        name: "Models & Research",
        slug: "models-research",
        description: "New models, benchmarks and AI research.",
        keywords: ["ai model", "research", "benchmark", "machine learning"],
      },
      {
        name: "Products",
        slug: "products",
        description: "AI features, assistants and consumer products.",
        keywords: ["ai product", "assistant", "chatbot", "launch"],
      },
      {
        name: "Policy & Safety",
        slug: "policy-safety",
        description: "AI regulation, ethics and safety.",
        keywords: ["ai policy", "regulation", "safety", "ethics"],
      },
      {
        name: "Industry Adoption",
        slug: "industry-adoption",
        description: "How businesses are using AI.",
        keywords: ["adoption", "enterprise ai", "automation", "productivity"],
      },
    ],
  },
  {
    name: "Startups",
    slug: "startups",
    description: "New companies, founders and the money behind them.",
    subtopics: [
      {
        name: "Funding",
        slug: "funding",
        description: "Venture rounds, investors and valuations.",
        keywords: ["funding", "seed round", "venture capital", "valuation"],
      },
      {
        name: "Founders",
        slug: "founders",
        description: "Founder stories, moves and lessons.",
        keywords: ["founder", "co-founder", "entrepreneur", "leadership"],
      },
      {
        name: "Products",
        slug: "products",
        description: "Launches, pricing and product-market fit.",
        keywords: ["startup product", "launch", "pricing", "product-market fit"],
      },
      {
        name: "Policy",
        slug: "policy",
        description: "Startup regulation, incentives and ecosystem policy.",
        keywords: ["startup policy", "regulation", "incentives", "ecosystem"],
      },
    ],
  },
  {
    name: "Science",
    slug: "science",
    description: "Research, discovery and the natural world.",
    subtopics: [
      {
        name: "Space",
        slug: "space",
        description: "Space missions, astronomy and exploration.",
        keywords: ["space", "isro", "nasa", "astronomy", "mission"],
      },
      {
        name: "Physics",
        slug: "physics",
        description: "Particle physics, materials and fundamental science.",
        keywords: ["physics", "particle", "materials", "experiment"],
      },
      {
        name: "Biotech",
        slug: "biotech",
        description: "Genomics, drug discovery and life-science research.",
        keywords: ["biotech", "genomics", "drug discovery", "life sciences"],
      },
      {
        name: "Research",
        slug: "research",
        description: "Studies, papers and scientific institutions.",
        keywords: ["research", "study", "journal", "scientists"],
      },
    ],
  },
  {
    name: "Health",
    slug: "health",
    description: "Medicine, public health and well-being.",
    subtopics: [
      {
        name: "Public Health",
        slug: "public-health",
        description: "Disease outbreaks, health systems and prevention.",
        keywords: ["public health", "outbreak", "vaccination", "health system"],
      },
      {
        name: "Medicine",
        slug: "medicine",
        description: "Treatments, clinical trials and medical practice.",
        keywords: ["medicine", "treatment", "clinical trial", "doctors"],
      },
      {
        name: "Wellness",
        slug: "wellness",
        description: "Fitness, nutrition and everyday well-being.",
        keywords: ["wellness", "fitness", "nutrition", "mental health"],
      },
      {
        name: "Health Policy",
        slug: "health-policy",
        description: "Healthcare funding, regulation and access.",
        keywords: ["health policy", "insurance", "regulation", "healthcare"],
      },
    ],
  },
  {
    name: "Climate & Environment",
    slug: "climate-environment",
    description: "The changing climate and the natural world.",
    subtopics: [
      {
        name: "Climate",
        slug: "climate",
        description: "Climate science, warming and extreme weather.",
        keywords: ["climate", "warming", "extreme weather", "emissions"],
      },
      {
        name: "Energy",
        slug: "energy",
        description: "Clean energy, grids and transition policy.",
        keywords: ["energy", "solar", "wind", "renewables", "grid"],
      },
      {
        name: "Nature",
        slug: "nature",
        description: "Biodiversity, wildlife and conservation.",
        keywords: ["biodiversity", "wildlife", "conservation", "forests"],
      },
      {
        name: "Pollution",
        slug: "pollution",
        description: "Air, water and waste pollution.",
        keywords: ["pollution", "air quality", "waste", "water"],
      },
    ],
  },
  {
    name: "Sports",
    slug: "sports",
    description: "Results, rivalries and the stories around the game.",
    subtopics: [
      {
        name: "Cricket",
        slug: "cricket",
        description: "Matches, series and cricket news.",
        keywords: ["cricket", "test match", "ipl", "series"],
      },
      {
        name: "Football",
        slug: "football",
        description: "Club and international football.",
        keywords: ["football", "league", "world cup", "club"],
      },
      {
        name: "Tennis",
        slug: "tennis",
        description: "Grand slams, tours and tennis news.",
        keywords: ["tennis", "grand slam", "atp", "wta"],
      },
      {
        name: "Other Sports",
        slug: "other-sports",
        description: "Olympics, athletics and every other sport.",
        keywords: ["olympics", "athletics", "hockey", "badminton"],
      },
    ],
  },
  {
    name: "Entertainment",
    slug: "entertainment",
    description: "Film, music, streaming and games.",
    subtopics: [
      {
        name: "Movies",
        slug: "movies",
        description: "Releases, reviews and the film industry.",
        keywords: ["movie", "film", "box office", "review"],
      },
      {
        name: "Streaming",
        slug: "streaming",
        description: "Shows, platforms and what to watch.",
        keywords: ["streaming", "series", "ott", "show"],
      },
      {
        name: "Music",
        slug: "music",
        description: "Albums, artists and the music business.",
        keywords: ["music", "album", "artist", "concert"],
      },
      {
        name: "Gaming",
        slug: "gaming",
        description: "Video games, studios and esports.",
        keywords: ["gaming", "video game", "esports", "console"],
      },
    ],
  },
  {
    name: "Education",
    slug: "education",
    description: "Schools, universities and learning.",
    subtopics: [
      {
        name: "Schools",
        slug: "schools",
        description: "Schooling, teachers and K-12 education.",
        keywords: ["school", "k-12", "teachers", "students"],
      },
      {
        name: "Higher Education",
        slug: "higher-education",
        description: "Colleges, universities and research education.",
        keywords: ["university", "college", "higher education", "admissions"],
      },
      {
        name: "Exams",
        slug: "exams",
        description: "Entrance tests, results and exam policy.",
        keywords: ["exam", "entrance test", "results", "board exam"],
      },
      {
        name: "Skills",
        slug: "skills",
        description: "Vocational training, upskilling and careers.",
        keywords: ["skills", "training", "upskilling", "careers"],
      },
    ],
  },
  {
    name: "Lifestyle",
    slug: "lifestyle",
    description: "Food, travel, style and everyday life.",
    subtopics: [
      {
        name: "Food",
        slug: "food",
        description: "Recipes, restaurants and food culture.",
        keywords: ["food", "recipe", "restaurant", "cuisine"],
      },
      {
        name: "Travel",
        slug: "travel",
        description: "Destinations, trips and travel news.",
        keywords: ["travel", "destination", "trip", "tourism"],
      },
      {
        name: "Style",
        slug: "style",
        description: "Fashion, design and personal style.",
        keywords: ["fashion", "style", "design", "trends"],
      },
      {
        name: "Relationships",
        slug: "relationships",
        description: "Family, friendships and modern relationships.",
        keywords: ["relationships", "family", "friendship", "dating"],
      },
    ],
  },
];
