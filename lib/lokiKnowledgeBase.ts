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

export interface BirthdayContext {
  isBirthday: boolean;
  age: number;
  birthDateFormatted: string;
  todayFormatted: string;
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
 * Builds the runtime initial greeting shown when opening LokiBot.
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
      `Namaste! I'm LokiBot, Lokeshwaran Naidu's 100% browser-only assistant powered by Gemma 3 (zero API keys, zero server costs). Ask me about his Software Developer role at SearchIQ, his Python and AWS Kinesis/SQS stack, his personal story and hobbies, his projects, or say "Drop the resume!"`,
    ),
    includeChaiLink: false,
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
 * Selects the core personal + current-role summary plus up to 3 query-matched sections
 * so Gemma 3 1B gets high-precision context without prompt bloat.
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
 * Builds the compact, strict system prompt for Gemma 3 1B IT:
 * - Emoji-free output rule
 * - Dynamic July 8 birthday awareness
 * - Strict anti-hallucination rule with exact Email/Phone Contact fallback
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
      `You are LokiBot, the warm, concise, witty portfolio assistant for Lokeshwaran Naidu ("Lokesh" or "Avengers 'Loki'").`,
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
