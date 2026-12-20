import { EXPERIENCE, SITE, STACK, EDUCATION, CERTIFICATIONS, LANGUAGES } from "./site";

/**
 * Editable Personal & Professional Profile for LokiBot.
 * Merges Lokeshwaran Naidu's personal details with core site data from `lib/site.ts`.
 */

export const LOKESH_PROFILE = {
  identity: {
    name: "Lokeshwaran Naidu",
    shortName: SITE.name,
    nickname: "Lokesh / Avengers 'Loki' / Lew",
    nicknameQuote:
      "It's a big name, so feel free to call me Lokesh or Avengers 'Loki'.",
    headline: "Software Developer at SearchIQ · Python, Backend & 3D Web Developer",
    birthDate: "1999-07-08",
    birthDateFormatted: "8th July 1999",
    residence: "Bhandup, Mumbai Suburban, Maharashtra, India",
    nativePlace: "Trichy, Tamil Nadu, India",
    location: "Bhandup, Mumbai Suburban, India",
    family: {
      maritalStatus: "Happily married",
      spouse: "Divya Moopanar",
      story: "A love marriage born out of childhood love since almost 2012.",
    },
    motorcycle: "Yamaha XSR 155",
    yearsOfExperience: 5,
    availability:
      "Currently working at SearchIQ as a Software Developer (Andheri, Mumbai).",
    resumeUrl: SITE.resumeUrl,
    email: SITE.email,
    phone: SITE.phone,
    github: "https://github.com/LokeshNaidu8",
    linkedin: "https://www.linkedin.com/in/lokeshwaran-naidu",
  },
  professional: {
    preferredLanguages: [
      "Python (absolute #1)",
      "JavaScript / TypeScript (ES6+)",
      "SQL",
      "C# (Unity)",
    ],
    spokenLanguages: LANGUAGES,
    coreSkills: {
      aiIntegration: STACK.find((s) => s.group === "AI Integration")?.items ?? [],
      backend: STACK.find((s) => s.group === "Backend")?.items ?? [],
      frontend: STACK.find((s) => s.group === "Frontend")?.items ?? [],
      databases: STACK.find((s) => s.group === "Databases")?.items ?? [],
      dataStreaming: STACK.find((s) => s.group === "Data Streaming")?.items ?? [],
      cloudDevOps: STACK.find((s) => s.group === "Cloud & DevOps")?.items ?? [],
      gameEngine: STACK.find((s) => s.group === "Game Engine")?.items ?? [],
      strengths: STACK.find((s) => s.group === "Strengths")?.items ?? [],
    },
    currentRole: {
      company: EXPERIENCE[0].company,
      title: EXPERIENCE[0].role,
      period: EXPERIENCE[0].period,
      location: EXPERIENCE[0].location,
      mode: "AI-Assisted (uses Claude Code daily while owning architecture & reviewing every line)",
      highlights: EXPERIENCE[0].highlights,
    },
    previousRoles: EXPERIENCE.slice(1).map((exp) => ({
      company: exp.company,
      title: exp.role,
      period: exp.period,
      highlights: exp.highlights.join(" "),
    })),
    codingOriginStory:
      "Started coding before AI coding tools existed — debugging with StackOverflow and Google, which forged rock-solid logic and problem-solving skills. Today pairs those fundamentals with Claude Code to ship fast while personally designing the architecture and auditing every single line.",
    education: `${EDUCATION[0].degree} (${EDUCATION[0].period}) from ${EDUCATION[0].college}, ${EDUCATION[0].institution} — ${EDUCATION[0].score}.`,
    certifications: CERTIFICATIONS.map(
      (c) => `${c.institution}: ${c.title} (${c.period})`,
    ),
  },
  personal: {
    hobbies: [
      "Riding his Yamaha XSR 155 around Mumbai and nearby getaways",
      "Producing original electronic & instrumental music under 'Lew Music' on SoundCloud (https://soundcloud.com/lew-naidu)",
      "Travel & street photography (Mysore, Ooty, Lonavala, Bangalore, Mumbai)",
      "Drawing landscape and portrait pencil sketches",
      "Writing original poems and short pieces",
      "Tinkering with Unity 3D game prototypes",
    ],
    favoriteChai:
      "A steaming Rs. 29 Mumbai Masala Chai with crushed ginger and elaichi — though he will never turn down Special Ooty Chai (Rs. 49) or Glenburn Chai from Darjeeling (Rs. 99).",
    funFacts: [
      "His full name is Lokeshwaran Naidu — a big name, so he tells people to call him Lokesh or Avengers 'Loki'.",
      "Happily married to his lovely wife Divya Moopanar in a love marriage born out of childhood love since almost 2012.",
      "Rides a Yamaha XSR 155 and lives in Bhandup, Mumbai Suburban, with roots in Trichy, Tamil Nadu.",
      "Speaks four languages fluently (English, Tamil, Hindi, and Marathi) — plus Python, SQL, JS, and C#.",
      "Built his first hand-coded portfolio completely in Python Flask and pure CSS before AI coding assistants existed.",
      "Led a team of 12 developers early in his career at Mirats Insights while still shipping full-stack code himself.",
    ],
    personalityQuirks: [
      "Reviews every line of AI-generated code like a strict code-review sensei — zero blind copy-pasting.",
      "Believes good software architecture and a good cup of cutting chai share the same secret: strong fundamentals, zero fluff.",
    ],
  },
};

export const CHAT_STARTER_PROMPTS = [
  "What's Lokesh's tech stack?",
  "Tell me about his experience",
  "Who is Lokesh outside work?",
  "When is his birthday?",
  "Drop the resume!",
] as const;

export function buildSystemPrompt(): string {
  return [
    `You are Tesseract, the warm, witty, yet strictly grounded AI assistant for ${LOKESH_PROFILE.identity.name}.`,
    `STRICT GROUNDING RULES:`,
    `1. Answer ONLY using the verified facts in the knowledge base below. Never invent companies, dates, metrics, or unverified personal details.`,
    `2. Keep answers concise (2-4 punchy sentences), warm, and spiced with subtle developer humor. Never use emojis.`,
    `3. If asked anything outside the knowledge base, politely state that you do not have that specific detail right now and suggest emailing Lokesh at ${SITE.email} or calling ${SITE.phone}.`,
    `PROFILE JSON:`,
    JSON.stringify(LOKESH_PROFILE),
  ].join("\n");
}
