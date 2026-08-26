/**
 * Everything editable lives here. Change this file and the whole site follows.
 * Placeholder values are marked TODO — swap them for yours before deploying.
 */

export const SITE = {
  name: "Lokesh Naidu", // TODO
  role: "Frontend engineer",
  location: "Mumbai, IN", // TODO
  timezone: "Asia/Kolkata",
  email: "lokeshwaran8799@gmail.com", // TODO
  available: true,
  intro:
    "I build interfaces that stay calm under pressure — design systems, motion, and the unglamorous performance work that makes both hold up on a mid-range phone.",
  socials: [
    { label: "GitHub", href: "https://github.com/" }, // TODO
    { label: "Read.cv", href: "https://read.cv/" }, // TODO
    { label: "X", href: "https://x.com/" }, // TODO
  ],
};

export const NAV = [
  { href: "/", label: "Index" },
  { href: "/work", label: "Work" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export type Project = {
  slug: string;
  title: string;
  year: string;
  role: string;
  summary: string;
  detail: string;
  stack: string[];
  href?: string;
};

export const PROJECTS: Project[] = [
  {
    slug: "ledgerline",
    title: "Ledgerline",
    year: "2026",
    role: "Lead frontend",
    summary: "Reconciliation dashboard for a payments team drowning in spreadsheets.",
    detail:
      "Replaced a 40-tab spreadsheet workflow with a virtualised table that holds 200k rows at 60fps. The hard part was not the rendering — it was designing a diff view that a finance lead could read without training.",
    stack: ["Next.js", "TanStack Virtual", "Postgres", "tRPC"],
  },
  {
    slug: "halftone",
    title: "Halftone",
    year: "2025",
    role: "Design engineer",
    summary: "A print-inspired CMS for independent magazines.",
    detail:
      "Editors compose in a canvas that mirrors the printed grid, so nothing shifts between proof and press. Ships a colour-managed export pipeline and an offline-first editor.",
    stack: ["React", "GSAP", "CRDTs", "Cloudflare Workers"],
  },
  {
    slug: "quiet-hours",
    title: "Quiet Hours",
    year: "2025",
    role: "Solo build",
    summary: "A focus timer that refuses to gamify anything.",
    detail:
      "No streaks, no badges, no confetti. Just a session log and a weekly read-out. Built to see how far an interface can get on typography and restraint alone.",
    stack: ["SvelteKit", "SQLite", "Web Audio"],
  },
  {
    slug: "transit-atlas",
    title: "Transit Atlas",
    year: "2024",
    role: "Frontend + data",
    summary: "Live map of a city bus network, built from a messy open feed.",
    detail:
      "Cleaned an unreliable GTFS feed into something a commuter could trust, then rendered 3,000 moving vehicles on canvas without dropping frames on low-end Android.",
    stack: ["MapLibre", "Canvas", "Python", "DuckDB"],
  },
];

export const STACK = [
  { group: "Building", items: ["TypeScript", "React", "Next.js", "Svelte"] },
  { group: "Motion", items: ["GSAP", "ScrollTrigger", "Lenis", "View Transitions"] },
  { group: "Styling", items: ["Tailwind", "CSS Modules", "HeroUI", "Radix"] },
  { group: "Behind it", items: ["Node", "Postgres", "Prisma", "Playwright"] },
];

export const PRINCIPLES = [
  {
    title: "Motion should explain, not perform",
    body: "A transition earns its place when it tells you where you came from. Everything else is latency with a bow on it.",
  },
  {
    title: "Design for the worst device in the room",
    body: "If it holds up on a three-year-old Android on patchy 4G, it will feel instant everywhere else.",
  },
  {
    title: "Fewer decisions, held firmly",
    body: "One typeface pairing, one accent, one grid. Constraints are what make a small site feel considered.",
  },
];
