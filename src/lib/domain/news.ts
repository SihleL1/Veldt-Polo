import type { NewsArticle } from "@/lib/domain/types";

export const SAMPLE_NEWS_ARTICLES: NewsArticle[] = [
  {
    id: "news-1",
    slug: "sacs-bishops-derby-thriller-2026",
    title: "SACS 1st VII Clinch Dramatic 9–8 Derby Victory Over Bishops in Newlands",
    subtitle: "A fourth-quarter man-up strike with 42 seconds remaining seals an epic Western Cape clash.",
    category: "Western Cape",
    author: "Veldt Analytics Editorial",
    published_at: "2026-10-24T18:30:00Z",
    read_time: "4 min read",
    summary:
      "In one of the most anticipated school water polo derbies on the South African calendar, SACS edged past fierce rivals Bishops 9-8 in a gripping battle of defensive discipline and clutch perimeter shooting.",
    content: `In a packed aquatic center in Newlands, SACS 1st VII and Bishops delivered another instant classic in Western Province school water polo.

From the opening swim-off, defensive intensity set the tone. SACS jumped to an early 3-1 advantage in the first chukker behind clinical hole-set play from their number 9 center-forward. However, Bishops rallied aggressively in the second period, with their goalkeeper recording four point-blank stops against the counter-attack to keep the deficit to just one goal at the half (4-3).

The second half proved to be an exchange of tactical heavyweights. Bishops capitalized on two consecutive exclusion opportunities to take a 7-6 lead heading into the final quarter. 

With under two minutes remaining and the scores deadlocked at 8-8, SACS drew a 20-second exclusion on the 5-meter perimeter. Working the ball patiently around the umbrella, the home side found the open wing for the decisive winner with 42 seconds left on the game clock.

The result solidifies SACS' position at the pinnacle of the First Team Boys National Rankings, while Bishops earn high rating strength credits for a fierce road performance.`,
    tags: ["SACS", "Bishops", "Western Cape", "Derby", "1st Team Boys"],
    featured: true,
  },
  {
    id: "news-2",
    slug: "clifton-water-polo-tournament-preview-2026",
    title: "Clifton Water Polo Tournament: Pools Announced for South Africa's Premier Festival",
    subtitle: "Sixteen leading national teams prepare to descend on Durban for four days of elite water polo.",
    category: "KZN",
    author: "Veldt Analytics Editorial",
    published_at: "2026-10-20T10:00:00Z",
    read_time: "3 min read",
    summary:
      "The pool draws for the Clifton Tournament have been finalized, grouping powerhouse programs from across Gauteng, the Western Cape, Eastern Cape and KZN into four intensely competitive sections.",
    content: `The Clifton Water Polo Tournament remains one of the crown jewels of South African school sport. Tournament organizers today announced the official seedings and pool groups for the 2026 edition.

Pool A is highlighted by host school Clifton alongside St John's College and Selborne College, promising high-tempo physical encounters. Pool B brings together reigning champions Rondebosch, St Stithians, and Westville Boys' High.

Pool C features SACS, Grey High, and Hilton College, while Pool D includes Paul Roos, Michaelhouse, and KES.

All pool matches will feature live shot-clock tracking and real-time statistics recorded on the Veldt Polo scoring console, with national ranking snapshots updated following the championship final.`,
    tags: ["Clifton", "Tournaments", "Durban", "Pool Draw"],
    featured: false,
  },
  {
    id: "news-3",
    slug: "national-rankings-methodology-deep-dive",
    title: "How Veldt Analytics' Strength-of-Schedule Model Rewards Tough Fixture Lists",
    subtitle: "A transparent breakdown of how the national ranking index calculates score, goal differential and quality of opposition.",
    category: "National Rankings",
    author: "Veldt Analytics Data Science",
    published_at: "2026-10-15T14:00:00Z",
    read_time: "5 min read",
    summary:
      "Traditional win-loss records often fail to reflect the true hierarchy of school water polo. Veldt Analytics outlines the mathematics behind the national rankings model.",
    content: `In high school water polo, not all wins are created equal. A hard-fought 8-7 road victory against a top-three opponent demonstrates vastly greater performance calibre than a 15-goal runaway against unranked opposition.

The Veldt Polo National Ranking index solves this challenge through three mathematical principles:

1. Opponent Strength Weighting: Every match result is weighted directly by the opponent's prevailing rating. Defeating a highly-ranked rival awards significantly higher score increments.

2. Goal Differential Moderation: To discourage running up extreme scores while preserving the importance of decisive victories, goal differentials are compressed using a logarithmic dampening curve past a 5-goal margin.

3. Tournaments & Neutral Venues: Matches contested at recognized national tournaments carry elevated game importance multipliers, reflecting the heightened pressure and neutral pool conditions of knockout water polo.

All ranking runs undergo automated data reconciliation before publication, ensuring verified integrity across every province.`,
    tags: ["Rankings", "Data Science", "Analytics", "Methodology"],
    featured: false,
  },
  {
    id: "news-4",
    slug: "st-stithians-girls-gauteng-championship",
    title: "St Stithians Girls 1st Team Dominates Opening Round of Gauteng League",
    subtitle: "Superb counter-attack speed and 78% penalty kill efficiency anchor back-to-back weekend wins.",
    category: "Gauteng",
    author: "Veldt Analytics Editorial",
    published_at: "2026-10-10T11:15:00Z",
    read_time: "3 min read",
    summary:
      "St Stithians demonstrated why they hold the #1 ranking in First Team Girls with commanding performances against Roedean and St Andrew's School for Girls.",
    content: `St Stithians College Girls 1st VII set an emphatic standard in the opening round of the Gauteng School Water Polo League, recording consecutive victories over Roedean (12-5) and St Andrew's (14-7).

Coached with clinical tactical discipline, Saints forced 18 turnovers across the two fixtures, converting 64% of fast-break counter-attacks. Defensively, their 5-on-6 penalty kill stood out, denying 11 of 14 man-down situations.

With the national girls tournaments scheduled for next month, St Stithians has established an early benchmark for contenders nationwide.`,
    tags: ["St Stithians", "Gauteng", "Girls Water Polo", "1st Team Girls"],
    featured: false,
  },
];
