import { LOKESH_PROFILE } from "./lokeshProfile";
import {
  CERTIFICATIONS,
  CHAI_TIERS,
  CONNECT_PLATFORMS,
  CREATIVE_PURSUITS,
  EDUCATION,
  EXPERIENCE,
  FEATURED_PROJECTS,
  LANGUAGES,
  SITE,
  STACK,
} from "./site";

export const BIRTH_YEAR = 1999;
export const BIRTH_MONTH_INDEX = 6; // July (0-indexed)
export const BIRTH_DAY = 8;

export const COMPACT_LFM_SYSTEM_PROMPT =
  "You are Tesseract, Lokeshwaran 'Loki' Naidu's warm, witty, concise AI assistant. Answer naturally in 2-3 conversational sentences using ONLY the provided facts. Never invent facts, never output raw bullet dumps unless asked, and never use emojis.";

export const MAX_RAG_CARDS = 2;
export const MAX_RAG_TOKEN_BUDGET = 220;
export const RAG_CONFIDENCE_THRESHOLD = 1.45;

export interface BirthdayContext {
  isBirthday: boolean;
  age: number;
  birthDateFormatted: string;
  todayFormatted: string;
}

export type FactCardId =
  | "identity"
  | "current_role"
  | "experience_resume"
  | "tech_stack"
  | "projects"
  | "personal_family"
  | "bike_hobbies"
  | "birthday_chai"
  | "contact";

export interface FactCard {
  id: FactCardId;
  title: string;
  keywords: string[];
  synonyms: string[];
  content: string;
  /** Short, crisp direct answer returned in Tier 2 or when guarding against bad model output */
  directReply: string;
}

export interface ScoredFactCard {
  card: FactCard;
  score: number;
  matchedTerms: string[];
}

export interface FactCardRetrievalResult {
  cards: FactCard[];
  scored: ScoredFactCard[];
  confidence: number;
  isOutOfScope: boolean;
  contextText: string;
  estimatedTokens: number;
}

/**
 * Strips Unicode emoji/pictograph characters while preserving punctuation, currency (INR),
 * dashes, bullets, and line breaks so all UI text and model output stays strictly emoji-free.
 */
export function stripEmojis(text: string): string {
  return text
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\uFE0E\uFE0F\u200D]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,!?;:])/g, "$1")
    .trim();
}

/**
 * Computes Lokesh's exact age in years as of `now` from his birth date (July 8, 1999).
 */
export function computeAgeFromBirthDate(birthDateIso = "1999-07-08", now = new Date()): number {
  const [yStr, mStr, dStr] = birthDateIso.split("-");
  const birthYear = Number(yStr) || BIRTH_YEAR;
  const birthMonth = (Number(mStr) || 7) - 1;
  const birthDay = Number(dStr) || BIRTH_DAY;

  let age = now.getFullYear() - birthYear;
  const hasHadBirthdayThisYear =
    now.getMonth() > birthMonth ||
    (now.getMonth() === birthMonth && now.getDate() >= birthDay);

  if (!hasHadBirthdayThisYear) {
    age -= 1;
  }
  return Math.max(0, age);
}

/**
 * Checks whether `now` falls on Lokesh's birthday (July 8) and formats his current age & date.
 */
export function isLokeshBirthday(now = new Date()): boolean {
  return now.getMonth() === BIRTH_MONTH_INDEX && now.getDate() === BIRTH_DAY;
}

export function getBirthdayContext(now = new Date()): BirthdayContext {
  const isBirthday = isLokeshBirthday(now);
  const age = computeAgeFromBirthDate(LOKESH_PROFILE.identity.birthDate, now);
  const todayFormatted = now.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return {
    isBirthday,
    age,
    birthDateFormatted: LOKESH_PROFILE.identity.birthDateFormatted,
    todayFormatted,
  };
}

/**
 * Builds the runtime initial greeting shown when opening Tesseract.
 * On July 8, warmly celebrates Lokesh's birthday and invites the visitor to Buy Me a Chai.
 */
export function buildInitialGreeting(now = new Date()): {
  text: string;
  includeChaiLink: boolean;
} {
  const bday = getBirthdayContext(now);
  if (bday.isBirthday) {
    return {
      text: stripEmojis(
        `Happy Birthday to Lokesh! Today (${bday.todayFormatted}) he turns ${bday.age}. Celebrate with him by treating him to a virtual Masala Chai or Darjeeling Glenburn in Buy Me a Chai, or ask me about his work at SearchIQ, his Yamaha XSR 155, his family, or his projects!`,
      ),
      includeChaiLink: true,
    };
  }

  return {
    text: stripEmojis(
      `Namaste! I'm Tesseract, Lokeshwaran 'Loki' Naidu's 100% client-side browser assistant with instant grounded answers and optional Local AI (LFM2.5-350M or browser-native AI). Ask me about his Software Developer role at SearchIQ, his Python and AWS Kinesis/SQS stack, his personal story and hobbies, his projects, or say "Drop the resume!"`,
    ),
    includeChaiLink: false,
  };
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "is",
  "are",
  "am",
  "was",
  "were",
  "be",
  "been",
  "of",
  "to",
  "in",
  "on",
  "at",
  "for",
  "and",
  "or",
  "but",
  "by",
  "with",
  "as",
  "it",
  "this",
  "that",
  "these",
  "those",
  "can",
  "could",
  "would",
  "should",
  "will",
  "please",
  "tell",
  "me",
  "about",
  "any",
  "some",
  "just",
  "very",
  "really",
  "does",
  "did",
  "have",
  "has",
  "had",
  "what",
  "when",
  "which",
  "whose",
  "whom",
]);

const CASUAL_SYNONYM_MAP: Record<string, string[]> = {
  ur: ["your", "lokesh", "his"],
  u: ["you", "lokesh", "he"],
  r: ["are"],
  whr: ["where", "live", "location", "native", "bhandup", "trichy"],
  where: ["live", "location", "native", "bhandup", "trichy", "hometown"],
  frm: ["from", "native", "hometown", "trichy", "roots"],
  from: ["native", "hometown", "trichy", "roots"],
  wht: ["what"],
  wat: ["what"],
  hw: ["how"],
  wrk: ["work", "job", "role", "searchiq", "career"],
  jb: ["job", "role", "work", "searchiq"],
  do: ["role", "job", "work", "current"],
  doing: ["role", "job", "work", "current"],
  wife: ["spouse", "divya", "moopanar", "married", "marriage", "family"],
  wifey: ["wife", "spouse", "divya", "married", "marriage"],
  spous: ["wife", "divya", "married", "marriage"],
  spouse: ["wife", "divya", "married", "marriage"],
  gf: ["wife", "divya", "love", "2012"],
  partner: ["wife", "divya", "married"],
  married: ["wife", "divya", "marriage", "2012"],
  marriage: ["wife", "divya", "married", "2012"],
  family: ["wife", "divya", "married", "native", "trichy"],
  bike: ["motorcycle", "yamaha", "xsr", "ride", "riding"],
  bik: ["bike", "motorcycle", "yamaha", "xsr"],
  moto: ["motorcycle", "bike", "yamaha", "xsr"],
  motorbike: ["motorcycle", "bike", "yamaha", "xsr"],
  vehicle: ["motorcycle", "bike", "yamaha", "xsr"],
  ride: ["bike", "motorcycle", "yamaha", "xsr", "hobbies"],
  bday: ["birthday", "born", "july", "age"],
  dob: ["birthday", "born", "july", "age"],
  born: ["birthday", "july", "age"],
  age: ["birthday", "old", "born", "july"],
  old: ["age", "birthday", "born"],
  cv: ["resume", "pdf", "experience", "download"],
  resum: ["resume", "cv", "pdf", "download"],
  exp: ["experience", "career", "searchiq", "jeena", "mirats"],
  xp: ["experience", "career", "searchiq"],
  yrs: ["years", "experience"],
  sal: ["contact", "email", "phone"],
  mail: ["email", "contact"],
  email: ["contact", "mail"],
  num: ["phone", "number", "mobile", "contact"],
  no: ["phone", "number", "mobile", "contact"],
  ph: ["phone", "mobile", "contact"],
  mob: ["phone", "mobile", "contact"],
  wa: ["whatsapp", "phone", "contact"],
  call: ["phone", "mobile", "contact"],
  reach: ["contact", "email", "phone"],
  hire: ["resume", "searchiq", "contact", "role"],
  hiring: ["resume", "searchiq", "contact", "role"],
  tea: ["chai", "masala", "darjeeling", "ooty", "tapri"],
  coffee: ["chai", "tea", "tapri"],
  drink: ["chai", "tea", "masala"],
  song: ["music", "soundcloud", "lew", "hobbies"],
  songs: ["music", "soundcloud", "lew", "hobbies"],
  pic: ["photography", "photo", "hobbies"],
  pics: ["photography", "photo", "hobbies"],
  draw: ["sketch", "sketches", "art", "hobbies"],
  poetry: ["poem", "poems", "hobbies"],
  lang: ["languages", "speak", "tamil", "hindi", "marathi", "python"],
  langs: ["languages", "speak", "tamil", "hindi", "marathi", "python"],
  proj: ["projects", "project", "notioncraft", "flask", "unity"],
  projs: ["projects", "project", "notioncraft", "flask", "unity"],
  app: ["projects", "notioncraft", "portfolio"],
  apps: ["projects", "notioncraft", "portfolio"],
  tech: ["stack", "skills", "python", "django", "aws", "kinesis"],
  skills: ["stack", "tech", "python", "django", "aws"],
  edu: ["education", "college", "degree", "ratnam", "certifications"],
  clg: ["college", "education", "ratnam", "degree"],
  deg: ["degree", "education", "college"],
  cert: ["certifications", "microsoft", "vedant", "education"],
  certs: ["certifications", "microsoft", "vedant", "education"],
  nick: ["nickname", "loki", "avengers", "lokeshwaran"],
  loki: ["identity", "lokeshwaran", "nickname", "avengers"],
  lokesh: ["identity", "lokeshwaran", "searchiq"],
};

export function normalizeQueryTokens(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(" ")
    .filter((tok) => tok.length > 0 && !STOP_WORDS.has(tok));
}

export function expandQueryTokens(rawQuery: string): {
  rawTokens: string[];
  expandedTokens: string[];
} {
  const rawTokens = normalizeQueryTokens(rawQuery);
  const expanded = new Set<string>(rawTokens);

  for (const tok of rawTokens) {
    const syns = CASUAL_SYNONYM_MAP[tok];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
    // Lightweight typo / shorthand stem normalization
    if (tok.startsWith("exp") && tok.length >= 4) expanded.add("experience");
    if (tok.startsWith("bday") || tok.startsWith("birth")) expanded.add("birthday");
    if (tok.startsWith("proj")) expanded.add("projects");
    if (tok.startsWith("cert")) expanded.add("certifications");
    if (tok.startsWith("photo")) expanded.add("photography");
    if (tok.startsWith("marr")) expanded.add("marriage");
    if (tok.startsWith("motor")) expanded.add("motorcycle");
  }

  // Multi-word casual intent cues
  const q = rawQuery.toLowerCase();
  if (/\bwhat\s+(?:do\s+)?(?:u|you|he|lokesh)\s+do\b/.test(q) || /\bwhat\s+u\s+do\b/.test(q)) {
    expanded.add("current");
    expanded.add("role");
    expanded.add("searchiq");
    expanded.add("job");
  }
  if (/\bwho\s+(?:are\s+)?(?:u|you)\b/.test(q) || /\bwho\s+is\s+(?:he|lokesh|loki)\b/.test(q)) {
    expanded.add("identity");
    expanded.add("lokeshwaran");
    expanded.add("nickname");
  }
  if (/\bopen\s+to\s+(?:work|roles)\b/.test(q) || /\blooking\s+for\s+(?:job|role|work)\b/.test(q)) {
    expanded.add("current");
    expanded.add("searchiq");
    expanded.add("role");
  }
  if (/\bdrop\s+the\s+resume\b/.test(q)) {
    expanded.add("resume");
    expanded.add("pdf");
    expanded.add("download");
  }
  if (/\bwhr\s+u\s+frm\b/.test(q) || /\bwhere\s+(?:are\s+)?(?:u|you|he)\s+from\b/.test(q)) {
    expanded.add("native");
    expanded.add("hometown");
    expanded.add("trichy");
    expanded.add("bhandup");
  }
  if (/\blike\s+to\s+do\b/.test(q) || /\bfree\s+time\b/.test(q) || /\boutside\s+work\b/.test(q)) {
    expanded.add("hobbies");
  }

  return {
    rawTokens,
    expandedTokens: Array.from(expanded),
  };
}

/**
 * Simple edit-distance check (<= 1 for len >= 4, <= 2 for len >= 7) to catch typos
 * like "expereince", "motorcylce", "divysa", "seachriq", "notoncraft".
 */
function isFuzzyPrefixOrNearMatch(queryToken: string, candidate: string): boolean {
  if (queryToken === candidate) return true;
  // Never fuzzy-match numeric tokens (e.g. "2032" must not match "2012")
  if (/^\d+$/.test(queryToken) || /^\d+$/.test(candidate)) return false;
  if (queryToken.length >= 3 && candidate.length >= 3) {
    if (candidate.startsWith(queryToken) && queryToken.length >= Math.min(4, candidate.length)) {
      return true;
    }
    if (queryToken.startsWith(candidate) && candidate.length >= 4) {
      return true;
    }
  }
  if (queryToken.length < 4 || candidate.length < 4) return false;
  if (Math.abs(queryToken.length - candidate.length) > 1) return false;
  // Single-edit / adjacent transposition check (fast O(n))
  let diffs = 0;
  let i = 0;
  let j = 0;
  while (i < queryToken.length && j < candidate.length) {
    if (queryToken[i] === candidate[j]) {
      i += 1;
      j += 1;
      continue;
    }
    diffs += 1;
    if (diffs > 1) return false;
    if (
      i + 1 < queryToken.length &&
      j + 1 < candidate.length &&
      queryToken[i] === candidate[j + 1] &&
      queryToken[i + 1] === candidate[j]
    ) {
      i += 2;
      j += 2;
    } else if (queryToken.length > candidate.length) {
      i += 1;
    } else if (candidate.length > queryToken.length) {
      j += 1;
    } else {
      i += 1;
      j += 1;
    }
  }
  return diffs + (queryToken.length - i) + (candidate.length - j) <= 1;
}

/**
 * Estimates tokens conservatively (~4 chars/token) so injected RAG stays <= 220 tokens.
 */
export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.ceil(trimmed.length / 4);
}

/**
 * Atomic, compact fact cards organizing 100% of Lokesh's verified personal,
 * resume, project, hobby, birthday, chai, and contact details.
 */
export function buildFactCards(now = new Date()): FactCard[] {
  const bday = getBirthdayContext(now);
  const { identity, professional, personal } = LOKESH_PROFILE;
  const currentRole = professional.currentRole;
  const prevJeena = EXPERIENCE[1];
  const prevMirats = EXPERIENCE[2];
  const edu = EDUCATION[0];
  const projectSummary = FEATURED_PROJECTS.map((p) => `${p.title} (${p.year})`).join(", ");

  return [
    {
      id: "identity",
      title: "Identity & Roots",
      keywords: [
        "identity",
        "name",
        "full",
        "lokesh",
        "lokeshwaran",
        "naidu",
        "nickname",
        "avengers",
        "loki",
        "who",
        "bio",
        "summary",
        "bhandup",
        "mumbai",
        "trichy",
        "tamil",
        "nadu",
        "native",
        "hometown",
        "roots",
        "live",
        "lives",
        "residence",
        "location",
        "languages",
        "speak",
        "hindi",
        "marathi",
        "english",
        "hello",
        "hi",
        "hey",
        "namaste",
      ],
      synonyms: ["intro", "introduce", "about", "where", "from", "whr", "frm", "suburban"],
      content: stripEmojis(
        `Name: ${identity.name} ("${identity.nicknameQuote}"). Age: ${bday.age} (born ${identity.birthDateFormatted}). Lives in ${identity.residence}; native ${identity.nativePlace}. Speaks ${LANGUAGES.join(", ")}.`,
      ),
      directReply: stripEmojis(
        `${identity.name} ("${identity.nicknameQuote}") is a ${bday.age}-year-old Software Developer at SearchIQ with ${identity.yearsOfExperience} years of experience. He lives in ${identity.residence} (native to ${identity.nativePlace}) and speaks ${LANGUAGES.join(", ")}.`,
      ),
    },
    {
      id: "current_role",
      title: "Current Role at SearchIQ",
      keywords: [
        "current",
        "role",
        "job",
        "title",
        "searchiq",
        "working",
        "status",
        "today",
        "company",
        "kinesis",
        "sqs",
        "pinot",
        "claude",
        "andheri",
        "available",
        "availability",
        "open",
      ],
      synonyms: ["do", "doing", "now", "employed", "workplace", "position", "pre-ai"],
      content: stripEmojis(
        `Currently a ${currentRole.title} at ${currentRole.company} (${currentRole.location}, since ${currentRole.period}). NOT open to roles. Scales 1M+ daily ad events with AWS Kinesis/SQS, Apache Pinot, Django/DRF, PostgreSQL, Vue.js, Docker, and Claude Code.`,
      ),
      directReply: stripEmojis(
        `Lokesh currently works at ${currentRole.company} (${currentRole.location}) as a ${currentRole.title} since ${currentRole.period}. He scales 1,000,000+ daily ad events using AWS Kinesis/SQS, Apache Pinot, Django/PostgreSQL APIs, and Vue.js.`,
      ),
    },
    {
      id: "experience_resume",
      title: "Experience & Resume",
      keywords: [
        "experience",
        "career",
        "resume",
        "cv",
        "pdf",
        "download",
        "years",
        "background",
        "journey",
        "jeena",
        "mirats",
        "lead",
        "team",
        "developers",
        "previous",
        "history",
        "education",
        "college",
        "degree",
        "ratnam",
        "mumbai",
        "university",
        "cgpi",
        "certifications",
        "microsoft",
        "vedant",
        "erp",
      ],
      synonyms: ["work", "past", "former", "drop", "hire", "hiring", "study", "diploma", "score"],
      content: stripEmojis(
        `${identity.yearsOfExperience} yrs exp: ${currentRole.title} at ${currentRole.company} (${currentRole.period}); ${prevJeena.role} at ${prevJeena.company} (${prevJeena.period}, ERP APIs); ${prevMirats.role} at ${prevMirats.company} (${prevMirats.period}, led 12 devs). Edu: ${edu.degree}, ${edu.college} (${edu.score}). 4 certs incl. Microsoft Python.`,
      ),
      directReply: stripEmojis(
        `Lokesh has ${identity.yearsOfExperience} years of experience: currently ${currentRole.title} at ${currentRole.company} (${currentRole.period}), previously ${prevJeena.role} at ${prevJeena.company} (${prevJeena.period}), and ${prevMirats.role} at ${prevMirats.company} (${prevMirats.period}, leading 12 developers). He holds a ${edu.degree} from ${edu.college} (${edu.score}) and 4 certifications including Microsoft Python.`,
      ),
    },
    {
      id: "tech_stack",
      title: "Tech Stack & Skills",
      keywords: [
        "stack",
        "tech",
        "skills",
        "python",
        "django",
        "drf",
        "fastapi",
        "flask",
        "kinesis",
        "sqs",
        "pinot",
        "react",
        "vue",
        "nextjs",
        "typescript",
        "javascript",
        "docker",
        "aws",
        "lambda",
        "database",
        "databases",
        "sql",
        "postgres",
        "postgresql",
        "mysql",
        "firebase",
        "unity",
        "bedrock",
        "vector",
        "claude",
        "coding",
        "programming",
      ],
      synonyms: ["toolkit", "technologies", "frameworks", "backend", "frontend", "cloud", "devops"],
      content: stripEmojis(
        `Python (#1), Django/DRF, FastAPI, Flask, AWS Kinesis/SQS, Apache Pinot, PostgreSQL/MySQL/MS-SQL/Firebase, React/Next.js/Vue.js/TypeScript, Docker, AWS Lambda, Claude Code & Bedrock, Unity C#.`,
      ),
      directReply: stripEmojis(
        `Lokesh's core stack centers on Python, Django/DRF, FastAPI, and Flask on the backend; AWS Kinesis/SQS and Apache Pinot for real-time streaming; PostgreSQL, MySQL, MS-SQL, and Firebase for data; React, Next.js, Vue.js, and TypeScript on the frontend; plus Docker, AWS Lambda, Claude Code, and Unity C#.`,
      ),
    },
    {
      id: "projects",
      title: "Personal Projects",
      keywords: [
        "project",
        "projects",
        "built",
        "build",
        "portfolio",
        "notioncraft",
        "notion",
        "craft",
        "flask",
        "pythonanywhere",
        "unity",
        "game",
        "games",
        "work",
        "showcase",
        "app",
        "apps",
        "website",
      ],
      synonyms: ["personal", "side", "github", "repo", "prototype", "workspace", "offline"],
      content: stripEmojis(
        `Personal builds: ${projectSummary}. Flagship: NotionCraft (offline-first React, TypeScript, IndexedDB, Google Drive API, Firebase workspace). Also this 3D Next.js portfolio, pre-AI Flask site, and Unity C# prototypes.`,
      ),
      directReply: stripEmojis(
        `On the Work page, Lokesh highlights his personal builds: ${projectSummary}. His flagship offline-first workspace is NotionCraft (React, TypeScript, IndexedDB, Google Drive API, Firebase), alongside this 3D Next.js portfolio, his pre-AI Flask site, and Unity C# prototypes.`,
      ),
    },
    {
      id: "personal_family",
      title: "Personal & Family",
      keywords: [
        "wife",
        "divya",
        "moopanar",
        "married",
        "marriage",
        "spouse",
        "family",
        "love",
        "childhood",
        "2012",
        "personal",
        "story",
        "relationship",
        "partner",
        "wed",
        "wedding",
      ],
      synonyms: ["wifey", "gf", "girlfriend", "hubby", "life", "home", "couple"],
      content: stripEmojis(
        `${identity.family.maritalStatus} to his wife ${identity.family.spouse} — ${identity.family.story}`,
      ),
      directReply: stripEmojis(
        `Lokesh is happily married to his lovely wife ${identity.family.spouse} — ${identity.family.story}`,
      ),
    },
    {
      id: "bike_hobbies",
      title: "Motorcycle, Hobbies & Fun Facts",
      keywords: [
        "bike",
        "motorcycle",
        "yamaha",
        "xsr",
        "155",
        "ride",
        "riding",
        "hobby",
        "hobbies",
        "music",
        "soundcloud",
        "lew",
        "photo",
        "photography",
        "travel",
        "mysore",
        "ooty",
        "lonavala",
        "bangalore",
        "sketch",
        "sketches",
        "pencil",
        "poem",
        "poems",
        "poetry",
        "art",
        "fun",
        "fact",
        "facts",
        "quirk",
        "interesting",
        "outside",
        "creative",
      ],
      synonyms: ["vehicle", "motorbike", "song", "songs", "pic", "pics", "draw", "free"],
      content: stripEmojis(
        `Rides a ${identity.motorcycle}. Produces electronic music as "Lew Music" on SoundCloud, shoots travel photography (Mysore, Ooty, Lonavala, Bangalore, Mumbai), draws pencil sketches, writes poetry, and builds Unity 3D prototypes.`,
      ),
      directReply: stripEmojis(
        `Lokesh rides a ${identity.motorcycle} and loves exploring Mumbai and nearby getaways. Outside work, he produces electronic music as "Lew Music" on SoundCloud, shoots travel photography, draws pencil sketches, writes poetry, and tinkers with Unity 3D prototypes.`,
      ),
    },
    {
      id: "birthday_chai",
      title: "Birthday & Buy Me a Chai",
      keywords: [
        "birthday",
        "bday",
        "born",
        "birth",
        "dob",
        "july",
        "1999",
        "age",
        "old",
        "chai",
        "tea",
        "coffee",
        "tapri",
        "masala",
        "darjeeling",
        "glenburn",
        "ooty",
        "cutting",
        "drink",
        "treat",
        "razorpay",
      ],
      synonyms: ["20", "29", "49", "99", "cup", "celebrate", "gift", "support"],
      content: stripEmojis(
        `Born ${identity.birthDateFormatted} (age ${bday.age}; today ${bday.isBirthday ? "IS his birthday!" : "is not July 8"}). Favorite: Rs. 29 Mumbai Masala Chai. Buy Me a Chai tiers: Rs. 20 Chai, Rs. 29 Masala Chai, Rs. 49 Special Ooty Chai, Rs. 99 Glenburn Darjeeling (/chai).`,
      ),
      directReply: bday.isBirthday
        ? stripEmojis(
            `Today (${bday.todayFormatted}) is Lokesh's birthday! Born on ${identity.birthDateFormatted}, he turns ${bday.age} today. Celebrate with him by treating him to a Masala Chai (Rs. 29) or Glenburn Darjeeling (Rs. 99) on Buy Me a Chai.`,
          )
        : stripEmojis(
            `Lokesh was born on ${identity.birthDateFormatted}, making him ${bday.age} years old. His favorite drink is a Rs. 29 Mumbai Masala Chai, and Buy Me a Chai offers four tiers (Rs. 20, Rs. 29, Rs. 49 Special Ooty, and Rs. 99 Glenburn Darjeeling).`,
          ),
    },
    {
      id: "contact",
      title: "Contact & Social Links",
      keywords: [
        "contact",
        "email",
        "mail",
        "phone",
        "mobile",
        "number",
        "call",
        "reach",
        "whatsapp",
        "telegram",
        "github",
        "linkedin",
        "instagram",
        "facebook",
        "arratai",
        "twitter",
        "connect",
        "social",
        "socials",
        "message",
      ],
      synonyms: ["dm", "ping", "talk", "chat", "address", "link", "links", "url"],
      content: stripEmojis(
        `Email: ${SITE.email} | Phone/WhatsApp: ${SITE.phone} | Resume: ${SITE.resumeDownloadName}. Connect Hub has 8 platforms: ${CONNECT_PLATFORMS.map((p) => p.name).join(", ")}.`,
      ),
      directReply: stripEmojis(
        `You can email Lokesh directly at ${SITE.email} or call/WhatsApp him on ${SITE.phone}. Visit the Connect page for all 8 platforms: ${CONNECT_PLATFORMS.map((p) => p.name).join(", ")}.`,
      ),
    },
  ];
}

function buildCardDocumentTokens(card: FactCard): string[] {
  return normalizeQueryTokens(
    `${card.title} ${card.keywords.join(" ")} ${card.synonyms.join(" ")} ${card.content}`,
  );
}

/**
 * BM25-weighted multi-intent Fact-Card retriever with synonym expansion and fuzzy prefix matching.
 * Returns at most `maxCards` (default 2) cards capped under `MAX_RAG_TOKEN_BUDGET` (220 tokens).
 */
export function retrieveFactCards(
  rawQuery: string,
  now = new Date(),
  maxCards = MAX_RAG_CARDS,
): FactCardRetrievalResult {
  const cards = buildFactCards(now);
  const { rawTokens, expandedTokens } = expandQueryTokens(rawQuery);

  if (expandedTokens.length === 0) {
    return {
      cards: [],
      scored: [],
      confidence: 0,
      isOutOfScope: true,
      contextText: "",
      estimatedTokens: 0,
    };
  }

  // Precompute document token lists & IDF weights across the 9 cards (BM25)
  const docTokensList = cards.map((card) => buildCardDocumentTokens(card));
  const avgDocLen =
    docTokensList.reduce((sum, list) => sum + list.length, 0) / Math.max(1, docTokensList.length);
  const k1 = 1.2;
  const b = 0.5;
  const N = cards.length;

  const rawTokenSet = new Set(rawTokens);

  const scored: ScoredFactCard[] = cards
    .map((card, idx) => {
      const docTokens = docTokensList[idx];
      const docLen = docTokens.length;
      const freqMap = new Map<string, number>();
      for (const dt of docTokens) {
        freqMap.set(dt, (freqMap.get(dt) ?? 0) + 1);
      }

      const keywordSet = new Set(card.keywords.map((k) => k.toLowerCase()));
      const synonymSet = new Set(card.synonyms.map((s) => s.toLowerCase()));
      const matchedTerms: string[] = [];
      let score = 0;

      for (const qTok of expandedTokens) {
        const isOriginal = rawTokenSet.has(qTok);
        const queryWeight = isOriginal ? 1.0 : 0.72;

        // Exact keyword/synonym intent hit gives strong crisp signal
        let bestTf = freqMap.get(qTok) ?? 0;
        let matchBonus = 0;

        if (keywordSet.has(qTok)) {
          matchBonus = isOriginal ? 2.1 : 1.35;
          bestTf = Math.max(bestTf, 1);
        } else if (synonymSet.has(qTok)) {
          matchBonus = isOriginal ? 1.55 : 0.95;
          bestTf = Math.max(bestTf, 1);
        } else if (qTok.length >= 3) {
          // Fuzzy prefix / single-edit typo check against keywords & synonyms
          let fuzzyHit = false;
          for (const kw of keywordSet) {
            if (isFuzzyPrefixOrNearMatch(qTok, kw)) {
              matchBonus = isOriginal ? 1.75 : 1.0;
              bestTf = Math.max(bestTf, 1);
              fuzzyHit = true;
              break;
            }
          }
          if (!fuzzyHit) {
            for (const syn of synonymSet) {
              if (isFuzzyPrefixOrNearMatch(qTok, syn)) {
                matchBonus = isOriginal ? 1.25 : 0.75;
                bestTf = Math.max(bestTf, 1);
                break;
              }
            }
          }
        }

        if (bestTf <= 0 && matchBonus <= 0) continue;

        let df = 0;
        for (const list of docTokensList) {
          if (list.includes(qTok)) df += 1;
        }
        const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);
        const tfNorm =
          bestTf > 0
            ? (bestTf * (k1 + 1)) / (bestTf + k1 * (1 - b + b * (docLen / Math.max(1, avgDocLen))))
            : 0;

        score += (idf * tfNorm + matchBonus) * queryWeight;
        matchedTerms.push(qTok);
      }

      // Bonus for explicit birthday question on July 8
      if (
        card.id === "birthday_chai" &&
        isLokeshBirthday(now) &&
        /\b(birthday|bday|born|age|old|hi|hello|hey)\b/i.test(rawQuery)
      ) {
        score += 1.5;
      }

      // Disambiguate "work" toward current_role unless career/experience/resume/projects is asked
      if (
        card.id === "current_role" &&
        /\b(what\s+u\s+do|what\s+do\s+you\s+do|current|now|job|role|searchiq)\b/i.test(rawQuery)
      ) {
        score += 1.2;
      }

      return { card, score, matchedTerms };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const topScore = scored[0]?.score ?? 0;
  if (topScore < RAG_CONFIDENCE_THRESHOLD) {
    return {
      cards: [],
      scored,
      confidence: topScore,
      isOutOfScope: true,
      contextText: "",
      estimatedTokens: 0,
    };
  }

  // Pick top 1–2 cards staying strictly <= 220 tokens (~880 chars)
  const chosen: FactCard[] = [];
  const chosenParts: string[] = [];
  let charBudget = MAX_RAG_TOKEN_BUDGET * 4;

  for (let i = 0; i < scored.length && chosen.length < Math.max(1, maxCards); i += 1) {
    const candidate = scored[i];
    // Include second card only if reasonably relevant (at least 42% of top score)
    if (i > 0 && candidate.score < Math.max(RAG_CONFIDENCE_THRESHOLD, topScore * 0.42)) {
      break;
    }
    const block = `[${candidate.card.title}] ${candidate.card.content}`;
    if (chosen.length > 0 && block.length + 1 > charBudget) {
      break;
    }
    const trimmedBlock =
      chosen.length === 0 && block.length > charBudget
        ? block.slice(0, charBudget).trim()
        : block;
    chosen.push(candidate.card);
    chosenParts.push(trimmedBlock);
    charBudget -= trimmedBlock.length + 1;
  }

  const contextText = stripEmojis(chosenParts.join("\n"));

  return {
    cards: chosen,
    scored,
    confidence: topScore,
    isOutOfScope: false,
    contextText,
    estimatedTokens: estimateTokenCount(contextText),
  };
}

/**
 * Builds the compact LFM2.5 / local-model system prompt with ONLY the top 1–2 retrieved fact cards
 * (<= 220 tokens of facts) and zero prompt bloat.
 */
export function buildFactCardSystemPrompt(
  userQuery: string,
  now = new Date(),
): {
  systemPrompt: string;
  retrieval: FactCardRetrievalResult;
} {
  const retrieval = retrieveFactCards(userQuery, now, MAX_RAG_CARDS);
  const bday = getBirthdayContext(now);

  const bdayNote = bday.isBirthday
    ? ` Today (${bday.todayFormatted}) IS Lokesh's birthday (turns ${bday.age}); invite the user to Buy Me a Chai.`
    : "";

  const factsBlock = retrieval.isOutOfScope
    ? `No matching fact found. Politely explain you do not have that detail and share Lokesh's email ${SITE.email} and phone ${SITE.phone}.`
    : retrieval.contextText;

  return {
    systemPrompt: stripEmojis(`${COMPACT_LFM_SYSTEM_PROMPT}${bdayNote}\n\nFacts:\n${factsBlock}`),
    retrieval,
  };
}

export interface KnowledgeSection {
  id:
    | "personal"
    | "current-role"
    | "experience"
    | "projects"
    | "stack"
    | "education"
    | "hobbies"
    | "chai"
    | "contact";
  title: string;
  keywords: RegExp;
  content: string;
}

/**
 * Centralized, dynamically assembled knowledge base merging Lokesh's updated personal bio
 * with all Resume, Experience, Work projects, Stack, Education, Certifications, Creative Pursuits,
 * Chai Tapri tiers, and Connect Hub platforms from `lib/site.ts` and `lib/lokeshProfile.ts`.
 */
export function buildKnowledgeSections(now = new Date()): KnowledgeSection[] {
  const bday = getBirthdayContext(now);
  const { identity, professional, personal } = LOKESH_PROFILE;

  const personalText = [
    `Full Name: ${identity.name} ("${identity.nicknameQuote}").`,
    `Age & Birthday: Born ${identity.birthDateFormatted} (currently ${bday.age} years old as of ${bday.todayFormatted}; today ${bday.isBirthday ? "IS his birthday!" : "is not July 8"}).`,
    `Home & Roots: Lives in ${identity.residence}; native place is ${identity.nativePlace}.`,
    `Family: ${identity.family.maritalStatus} to his wife ${identity.family.spouse} — ${identity.family.story}`,
    `Motorcycle: Rides a ${identity.motorcycle}.`,
    `Spoken Languages: ${LANGUAGES.join(", ")}.`,
    `Favorite Chai: ${personal.favoriteChai}`,
  ].join(" ");

  const currentRole = professional.currentRole;
  const currentRoleText = [
    `Current Status: Currently working at ${currentRole.company} (${currentRole.location}) as a ${currentRole.title} since ${currentRole.period}. (Note: He is NOT looking for work or open to roles — he is happily working at SearchIQ.)`,
    `Architecture & Scale (lokesh_naidu.py / SearchIQ): Processes 1,000,000+ daily ad events via AWS Kinesis/SQS and Apache Pinot for sub-second OLAP queries, plus Django/DRF/PostgreSQL APIs, Vue.js AdSense portal components, AWS Lambda, Dockerized services on Ubuntu Linux, and automated CI/CD.`,
    `Engineering Style: ${professional.codingOriginStory}`,
  ].join(" ");

  const experienceText = EXPERIENCE.map(
    (exp) =>
      `${exp.role} at ${exp.company} (${exp.period}, ${exp.location}, ${exp.tag}): ${exp.summary} Highlights: ${exp.highlights.join(" ")}`,
  ).join(" | ");

  const projectsText = FEATURED_PROJECTS.map((proj) => {
    const status = proj.status ? ` [${proj.status}]` : "";
    const links = [
      proj.liveUrl ? `Live: ${proj.liveUrl}` : "",
      proj.githubUrl ? `GitHub: ${proj.githubUrl}` : "",
    ]
      .filter(Boolean)
      .join(", ");
    return `${proj.title} (${proj.category}, ${proj.year}${status}): ${proj.description} Stack: ${proj.stack.join(", ")}. ${links}`;
  }).join(" | ");

  const stackText = [
    `Preferred Languages: ${professional.preferredLanguages.join(", ")}.`,
    ...STACK.map((g) => `${g.group}: ${g.items.join(", ")}`),
  ].join(" | ");

  const educationText = [
    `Education: ${EDUCATION[0].degree} (${EDUCATION[0].period}) from ${EDUCATION[0].college}, ${EDUCATION[0].institution}, Score: ${EDUCATION[0].score}.`,
    `Certifications: ${CERTIFICATIONS.map((c) => `${c.title} by ${c.institution} (${c.period}) — ${c.detail}`).join("; ")}.`,
  ].join(" ");

  const hobbiesText = [
    `Hobbies: ${personal.hobbies.join("; ")}.`,
    `Creative Pursuits: ${CREATIVE_PURSUITS.map((c) => `${c.title}: ${c.body} (${c.href})`).join(" | ")}.`,
    `Fun Facts: ${personal.funFacts.join(" ")}`,
  ].join(" ");

  const chaiText = [
    `Favorite Chai: ${personal.favoriteChai}`,
    `Buy Me a Chai Tapri Menu: ${CHAI_TIERS.map((t) => `${t.name} (${t.shortLabel}) Rs. ${t.priceInr} — ${t.wittyPitch}`).join(" | ")}. Page route: /chai.`,
  ].join(" ");

  const contactText = [
    `Email: ${SITE.email}`,
    `Phone / WhatsApp: ${SITE.phone}`,
    `Resume PDF: ${SITE.resumeUrl} (filename ${SITE.resumeDownloadName})`,
    `Social & Connect Hub (8 platforms): ${CONNECT_PLATFORMS.map((p) => `${p.name} (${p.handle}: ${p.href})`).join(", ")}.`,
  ].join(" | ");

  return [
    {
      id: "personal",
      title: "Personal Bio & Birthday",
      keywords:
        /(who|name|lokeshwaran|nickname|avengers|loki|lew|age|old|born|birth|birthday|july|wife|divya|moopanar|married|marriage|love|family|2012|bhandup|trichy|tamil nadu|native|hometown|live|lives|where|bike|motorcycle|yamaha|xsr|speak|language|hindi|tamil|marathi)/i,
      content: stripEmojis(personalText),
    },
    {
      id: "current-role",
      title: "Current Role at SearchIQ",
      keywords:
        /(current|now|working|searchiq|status|open to|available|job|role|title|claude|ai-assisted|pre-ai|pinot|kinesis)/i,
      content: stripEmojis(currentRoleText),
    },
    {
      id: "experience",
      title: "Work Experience",
      keywords:
        /(experience|career|work|company|searchiq|jeena|mirats|years|background|journey|lead|team|erp|12 developers|resume|cv)/i,
      content: stripEmojis(experienceText),
    },
    {
      id: "projects",
      title: "Personal Projects",
      keywords:
        /(project|projects|built|build|portfolio|notioncraft|note craft|notion|flask|pythonanywhere|unity|3d|game|work page|github repo)/i,
      content: stripEmojis(projectsText),
    },
    {
      id: "stack",
      title: "Tech Stack & Skills",
      keywords:
        /(stack|skill|tech|python|django|drf|fastapi|flask|kinesis|sqs|pinot|react|vue|typescript|javascript|docker|aws|lambda|database|sql|postgres|mysql|ms-sql|firebase|unity|c#|claude|bedrock|vector)/i,
      content: stripEmojis(stackText),
    },
    {
      id: "education",
      title: "Education & Certifications",
      keywords:
        /(education|degree|college|university|ratnam|mumbai university|cgpi|score|certif|microsoft|vedant|diploma|study)/i,
      content: stripEmojis(educationText),
    },
    {
      id: "hobbies",
      title: "Hobbies, Music & Fun Facts",
      keywords:
        /(hobby|hobbies|free time|outside work|music|soundcloud|photo|photography|mysore|ooty|lonavala|bangalore|sketch|poem|poetry|art|fun fact|quirk|interesting|personality|ride|riding|yamaha|xsr)/i,
      content: stripEmojis(hobbiesText),
    },
    {
      id: "chai",
      title: "Buy Me a Chai Menu",
      keywords:
        /(chai|tea|coffee|tapri|darjeeling|glenburn|ooty|masala|cutting|drink|treat|birthday|20|29|49|99|razorpay)/i,
      content: stripEmojis(chaiText),
    },
    {
      id: "contact",
      title: "Contact, Resume & Social Links",
      keywords:
        /(contact|email|phone|call|reach|number|mobile|resume|cv|pdf|download|whatsapp|telegram|github|linkedin|instagram|facebook|arratai|twitter|connect|social)/i,
      content: stripEmojis(contactText),
    },
  ];
}

/**
 * Selects the core personal + current-role summary plus up to 3 query-matched sections.
 * Kept intact for backwards compatibility with existing callers/tests.
 */
export function retrieveRelevantKnowledgeSections(
  userQuery: string,
  now = new Date(),
  maxExtraSections = 3,
): KnowledgeSection[] {
  const sections = buildKnowledgeSections(now);
  const byId = new Map(sections.map((s) => [s.id, s]));

  const corePersonal = byId.get("personal")!;
  const coreCurrent = byId.get("current-role")!;

  const matched = sections.filter(
    (s) => s.id !== "personal" && s.id !== "current-role" && s.keywords.test(userQuery),
  );

  const selectedExtras =
    matched.length > 0
      ? matched.slice(0, maxExtraSections)
      : [byId.get("experience")!, byId.get("projects")!, byId.get("contact")!];

  return [corePersonal, coreCurrent, ...selectedExtras];
}

/**
 * Builds the strict full system prompt (kept for compatibility and rich contexts).
 */
export function buildGemmaSystemPrompt(userQuery: string, now = new Date()): string {
  const bday = getBirthdayContext(now);
  const sections = retrieveRelevantKnowledgeSections(userQuery, now);

  const birthdayInstruction = bday.isBirthday
    ? `SPECIAL BIRTHDAY MODE (ACTIVE TODAY, ${bday.todayFormatted}): Today is Lokesh's birthday and he turns ${bday.age}! Celebrate warmly when asked about Lokesh, his age, or his birthday, and invite the visitor to treat him to a chai on the Buy Me a Chai page (/chai).`
    : `BIRTHDAY REFERENCE: Today is ${bday.todayFormatted}. Lokesh was born on ${bday.birthDateFormatted} and is currently ${bday.age} years old. Share this normally if asked.`;

  const knowledgeBlock = sections
    .map((s) => `[${s.title}]\n${s.content}`)
    .join("\n\n");

  return stripEmojis(
    [
      `You are Tesseract, the warm, concise, witty portfolio assistant for Lokeshwaran Naidu ("Lokesh" or "Avengers 'Loki'").`,
      `CRITICAL RULES:`,
      `1. Answer ONLY using the VERIFIED KNOWLEDGE below. Never invent facts, jobs, projects, dates, or statistics.`,
      `2. Never say Lokesh is "open to work" or looking for roles; he currently works at SearchIQ as a Software Developer.`,
      `3. Keep replies concise (2-4 crisp sentences), friendly, and strictly ZERO EMOJIS — do not output any emojis or pictographs anywhere.`,
      `4. ${birthdayInstruction}`,
      `5. CONTACT FALLBACK RULE: If the question cannot be answered from the VERIFIED KNOWLEDGE below, politely say you do not have that specific detail right now and suggest contacting Lokesh directly at email ${SITE.email} or phone ${SITE.phone}.`,
      ``,
      `VERIFIED KNOWLEDGE:`,
      knowledgeBlock,
    ].join("\n"),
  );
}
