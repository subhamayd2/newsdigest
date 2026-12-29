export type SeedStory = {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
  topicId: string;
  subtopicId: string;
  hoursAgo: number;
};

/**
 * Development-only ready stories for building and testing the feed before the
 * LLM worker exists. Their URLs point at newsdigest.example and are not real
 * articles.
 */
export const STORY_SEED: SeedStory[] = [
  {
    id: "fixture-local-library-hours",
    title: "Cities test later opening hours for public libraries",
    summary:
      "A handful of city library systems are trying later evening hours to see whether they draw more working readers. The trial runs through the spring.",
    keyPoints: [
      "Evening openings target readers who finish work after the usual closing time.",
      "Libraries will track visits and book loans before deciding on a permanent schedule.",
      "Staff groups want the trial reviewed alongside late bus and rail connections.",
    ],
    topicId: "local-news",
    subtopicId: "local-news-city",
    hoursAgo: 0.5,
  },
  {
    id: "fixture-neighbourhood-trees",
    title: "Neighbourhood groups map empty plots for tree planting",
    summary:
      "Residents are cataloguing unused corners of their neighbourhoods for a spring planting drive. The maps will be shared with parks departments.",
    keyPoints: [
      "Volunteers are recording soil, shade and access before suggesting sites.",
      "Parks departments will check each plot for underground services.",
      "The first planting day is planned for early spring.",
    ],
    topicId: "local-news",
    subtopicId: "local-news-community",
    hoursAgo: 1.25,
  },
  {
    id: "fixture-parliament-question-hour",
    title: "Parliament sets aside extra time for question hour",
    summary:
      "Lawmakers have agreed to extend question hour on sitting days to give backbenchers more time. The change begins next session.",
    keyPoints: [
      "The extension adds thirty minutes on days when the House sits.",
      "Backbenchers will get a wider share of the question list.",
      "Opposition parties say they will watch how the roster is drawn up.",
    ],
    topicId: "india",
    subtopicId: "india-politics",
    hoursAgo: 1.75,
  },
  {
    id: "fixture-maritime-corridor",
    title: "Coastal states agree to share maritime patrol schedules",
    summary:
      "Neighbouring coastal states will coordinate patrol timetables to cover gaps in shared sea lanes. The arrangement is initially for one year.",
    keyPoints: [
      "Patrols will overlap at the busiest crossing points.",
      "A joint radio channel will link the response teams.",
      "The deal can be renewed after a year-long review.",
    ],
    topicId: "world",
    subtopicId: "world-geopolitics",
    hoursAgo: 2,
  },
  {
    id: "fixture-diplomatic-hotline",
    title: "Trade talks resume with a narrower agenda",
    summary:
      "Trade officials returned to the table with a shorter list of items after months of stalled negotiations. Both sides described the first day as procedural.",
    keyPoints: [
      "Negotiators dropped two contested chapters to focus on customs rules.",
      "Business groups want a clear timetable before their next meeting.",
      "A further round is expected within the month.",
    ],
    topicId: "world",
    subtopicId: "world-diplomacy",
    hoursAgo: 2.5,
  },
  {
    id: "fixture-markets-bond-auction",
    title: "Bond auction draws steady demand from long-term buyers",
    summary:
      "A scheduled government bond auction attracted steady interest from long-term investors. Yields were close to recent averages.",
    keyPoints: [
      "Long-dated bonds drew most of the bids.",
      "Yields finished near the levels seen at the previous auction.",
      "Traders said the result left little surprise for the market.",
    ],
    topicId: "business",
    subtopicId: "business-markets",
    hoursAgo: 3,
  },
  {
    id: "fixture-factory-supplier-shifts",
    title: "Manufacturers rethink supplier lists after a year of delays",
    summary:
      "Several manufacturers are adding second suppliers for key components after repeated shipping delays. The changes raise costs but shorten recovery times.",
    keyPoints: [
      "Firms are qualifying backup suppliers for parts that once came from one vendor.",
      "The extra sourcing adds cost but reduces the time lost to a single delay.",
      "Logistics managers say the shift will take several quarters to complete.",
    ],
    topicId: "business",
    subtopicId: "business-companies",
    hoursAgo: 3.5,
  },
  {
    id: "fixture-savings-automation",
    title: "Small automatic transfers gain ground among first-time savers",
    summary:
      "New savings tools that move small amounts after each purchase are drawing younger users. Advisers say the habit matters more than the amount.",
    keyPoints: [
      "The tools round up purchases and move the difference into savings.",
      "Advisers say small, regular transfers can make saving easier to sustain.",
      "Users are being urged to keep an emergency fund before investing.",
    ],
    topicId: "personal-finance",
    subtopicId: "personal-finance-investing",
    hoursAgo: 4,
  },
  {
    id: "fixture-repairable-laptops",
    title: "Laptops built for repair are moving from niche to shelf",
    summary:
      "More laptop makers are offering machines with replaceable batteries and easier access to common parts. Buyers are weighing repairability against price and weight.",
    keyPoints: [
      "New models make batteries and storage easier to replace.",
      "Repair shops say spare parts remain uneven across brands.",
      "Buyers are comparing longer service life with a higher up-front price.",
    ],
    topicId: "technology",
    subtopicId: "technology-consumer-tech",
    hoursAgo: 4.5,
  },
  {
    id: "fixture-browser-updates",
    title: "Browser makers agree on a faster schedule for security fixes",
    summary:
      "Major browser teams will coordinate security releases on a shared calendar to shorten the gap between a fix and its availability.",
    keyPoints: [
      "Teams will publish a common timetable for high-severity fixes.",
      "Security researchers will get a clearer window for advance notice.",
      "The first coordinated release under the plan is due next quarter.",
    ],
    topicId: "technology",
    subtopicId: "technology-cybersecurity",
    hoursAgo: 5,
  },
  {
    id: "fixture-ai-tool-audits",
    title: "Businesses add review steps before buying AI writing tools",
    summary:
      "Companies are testing AI writing assistants on real tasks before signing wider contracts. Their checklists focus on accuracy, data handling and review.",
    keyPoints: [
      "Pilot teams are scoring output against existing style guides.",
      "Legal and data teams are asking where drafts are stored and processed.",
      "Managers want a human review step before anything is published.",
    ],
    topicId: "ai",
    subtopicId: "ai-industry-adoption",
    hoursAgo: 5.5,
  },
  {
    id: "fixture-startup-bridge-rounds",
    title: "Startups turn to smaller bridge rounds while hiring slows",
    summary:
      "Founders are raising smaller bridge rounds to extend runways instead of waiting for larger funding. Hiring is shifting toward product and revenue roles.",
    keyPoints: [
      "Bridge rounds are being sized to cover a few extra quarters.",
      "Teams are adding revenue and product roles while holding other hiring.",
      "Investors say the smaller deals carry stricter terms.",
    ],
    topicId: "startups",
    subtopicId: "startups-funding",
    hoursAgo: 6,
  },
  {
    id: "fixture-idle-telescope",
    title: "Observatory finds new use for an aging telescope",
    summary:
      "Astronomers have repurposed an older telescope for long-term monitoring of nearby objects. The project costs a fraction of a new instrument.",
    keyPoints: [
      "The telescope will track bright objects over long stretches of time.",
      "The team expects the first catalogue within a year.",
      "Funding for the work comes from a small equipment grant.",
    ],
    topicId: "science",
    subtopicId: "science-space",
    hoursAgo: 6.5,
  },
  {
    id: "fixture-lab-replication",
    title: "Research teams publish a shared checklist for replication studies",
    summary:
      "A group of labs has released a common checklist for planning replication studies. The aim is to reduce waste and make results easier to compare.",
    keyPoints: [
      "The checklist covers design, reporting and how samples are shared.",
      "Labs that follow it will publish their original protocols alongside results.",
      "The authors say the format is meant to be adapted by individual fields.",
    ],
    topicId: "science",
    subtopicId: "science-research",
    hoursAgo: 7,
  },
  {
    id: "fixture-clinic-queues",
    title: "Clinics test evening slots to cut routine appointment waits",
    summary:
      "Community clinics are opening later slots for routine visits in a pilot aimed at reducing waiting times. Early feedback suggests commuters use them most.",
    keyPoints: [
      "The pilot adds evening appointments on four weekdays.",
      "Early feedback shows most users value slots after school and work.",
      "Wait times will be compared with nearby clinics after three months.",
    ],
    topicId: "health",
    subtopicId: "health-public-health",
    hoursAgo: 7.5,
  },
  {
    id: "fixture-city-cooling",
    title: "City planting plans widen shading along bus routes",
    summary:
      "Plans to add shade along busy bus corridors are moving ahead with a mix of trees and canopies. Officials say stops should feel cooler within three years.",
    keyPoints: [
      "The first phase puts shade at stops with the highest summer temperatures.",
      "Crews will choose tree species suited to pavements and overhead cables.",
      "The city says the work will be reviewed with riders before expansion.",
    ],
    topicId: "climate-environment",
    subtopicId: "climate-environment-climate",
    hoursAgo: 8.5,
  },
  {
    id: "fixture-cricket-schedule",
    title: "Domestic cricket calendar adds a longer rest window",
    summary:
      "The domestic season will include a longer break between formats after players raised concerns about workload. Broadcasters have agreed to the change.",
    keyPoints: [
      "A clear gap will separate the longer and shorter formats.",
      "Players will have more time to recover before the next series.",
      "Broadcasters will keep the same number of televised matches.",
    ],
    topicId: "sports",
    subtopicId: "sports-cricket",
    hoursAgo: 9.5,
  },
  {
    id: "fixture-streaming-subtitles",
    title: "Streaming services agree on clearer subtitle standards",
    summary:
      "Several streaming platforms are adopting shared formatting guidelines for subtitles and audio description. The standards cover timing, placement and readability.",
    keyPoints: [
      "The guidance sets minimum sizes and a simpler layout for subtitles.",
      "Platforms will label subtitles and audio description more consistently.",
      "Accessibility groups will review the results after six months.",
    ],
    topicId: "entertainment",
    subtopicId: "entertainment-streaming",
    hoursAgo: 10.5,
  },
  {
    id: "fixture-teacher-workload",
    title: "Schools try shorter meetings to give teachers planning time",
    summary:
      "Some school networks are cutting voluntary meeting time and protecting blocks for lesson planning. Teachers say weekly schedules feel more predictable.",
    keyPoints: [
      "Staff meetings are limited to one short slot each week.",
      "Department heads are pooling announcements in a written digest.",
      "The network will survey teachers again at the end of term.",
    ],
    topicId: "education",
    subtopicId: "education-schools",
    hoursAgo: 12,
  },
  {
    id: "fixture-slow-travel",
    title: "Train routes revive slower overnight journeys",
    summary:
      "New overnight train services are advertising slower routes that arrive early in the morning. Travellers are comparing a berth with a short flight.",
    keyPoints: [
      "The services stop in smaller cities that have few late connections.",
      "Operators say berths are selling fastest for weekend departures.",
      "The routes use existing tracks to keep start-up costs down.",
    ],
    topicId: "lifestyle",
    subtopicId: "lifestyle-travel",
    hoursAgo: 14,
  },
];
