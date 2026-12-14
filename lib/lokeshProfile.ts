/**
 * Editable Knowledge Base for Loki's Client-Side Open-Source AI Chatbot.
 * Update either `professional` or `personal` sections below — both the browser SLM
 * system prompt and the instant grounded fallback read straight from this file.
 */

export const LOKESH_PROFILE = {
  identity: {
    name: "Lokesh Naidu",
    nickname: "Loki / Lew",
    headline: "Senior Python Developer, Software Architect & Web/Game Developer",
    location: "Mumbai, India",
    yearsOfExperience: 5,
    availability: "Actively looking for a Senior Backend Developer or Software Architect role.",
    resumeUrl: "/assets/aistudio/LokeshwaranResume_81d10868.pdf",
    email: "lokeshwaran8799@gmail.com",
    phone: "+91 9619330780",
    github: "https://github.com/LokeshNaidu8",
    linkedin: "https://www.linkedin.com/in/lokesh-naidu-001735184/",
  },
  professional: {
    preferredLanguages: ["Python (absolute #1)", "JavaScript / TypeScript (ES6+)", "SQL", "C# (Unity)"],
    spokenLanguages: ["English", "Tamil", "Hindi", "Marathi"],
    coreSkills: {
      aiIntegration: ["Claude Code", "Transformer Models", "AWS Bedrock Titan", "Prompt Engineering"],
      backend: ["Python", "Django", "Django REST Framework (DRF)", "FastAPI", "Flask", "REST APIs", "JWT Authentication"],
      frontend: ["React.js", "Vue.js", "Next.js", "ES6 JavaScript", "HTML", "CSS / SASS"],
      databases: ["PostgreSQL", "MySQL", "MS-SQL", "Vector DBs", "Firebase"],
      dataStreaming: ["AWS Kinesis/SQS", "Apache Pinot"],
      cloudDevOps: ["AWS Lambda", "AWS SQS", "Docker", "Ubuntu Linux", "CI/CD", "Git", "Bitbucket", "Jira"],
      gameEngine: ["Unity Software", "C#"],
      strengths: ["Logic & Problem-Solving", "System Design", "Team Leadership (led 12 developers)"],
    },
    currentRole: {
      company: "SearchIQ",
      title: "Software Developer",
      period: "Aug 2023 – Present",
      location: "Andheri, Mumbai",
      mode: "AI-Assisted (uses Claude Code daily while owning architecture & reviewing every line)",
      highlights: [
        "Built and scaled real-time data pipelines with AWS Kinesis/SQS processing millions of ad events daily, plus Apache Pinot for sub-second analytics.",
        "Designed PostgreSQL schemas and core ad-serving APIs with Django & DRF, plus Vue.js components inside Django templates for an AdSense client portal.",
        "Uses AWS Lambda & SQS for event-driven jobs and Docker on Ubuntu Linux with automated CI/CD.",
      ],
    },
    previousRoles: [
      {
        company: "Jeena & Company",
        title: "Senior Backend Developer",
        period: "Jul 2022 – Jul 2023",
        highlights:
          "Built JWT-secured scalable ERP REST APIs with Django, DRF, and MS-SQL; crafted custom ORM queries & serializers that sharply cut API response times.",
      },
      {
        company: "Mirats Insights",
        title: "Senior Software Developer",
        period: "Dec 2021 – Jul 2022",
        highlights:
          "Led and managed a team of 12 developers; shipped internal People's Portal and Job Portal for employees, vacancies, salary slips, and invoices using React.js, DRF, and Firebase.",
      },
    ],
    codingOriginStory:
      "Started coding before AI coding tools existed — debugging with StackOverflow and Google, which forged rock-solid logic and problem-solving skills. Today pairs those fundamentals with Claude Code to ship fast while personally designing the architecture and auditing every single line.",
    education:
      "Bachelor's of Computer Science (2017–2020) from N.E.S. Ratnam College, Mumbai University — 8.50 CGPI (80.75%).",
    certifications: [
      "Microsoft Technology: Programming with Python (May 2021)",
      "I.T. Vedant Institute: Python, Django & React Specialization (2021–2022)",
      "I.T. Vedant Institute: Database Management System — MySQL & PL/SQL (Sep 2021)",
      "I.T. Vedant Institute: Web Design — HTML, CSS, SASS, JS (Aug 2021)",
    ],
  },
  /**
   * PERSONAL LIFE DETAILS (Editable placeholders — customize freely!)
   */
  personal: {
    hobbies: [
      "Producing original music under 'Lew Music' on SoundCloud (https://soundcloud.com/lew-naidu)",
      "Travel & street photography (Mysore, Ooty, Lonavala, Bangalore, Mumbai)",
      "Drawing landscape and portrait pencil sketches",
      "Writing original poems and short pieces",
      "Tinkering with Unity 3D game prototypes",
    ],
    favoriteChai:
      "A steaming ₹29 Mumbai Masala Chai with crushed ginger & elaichi — though he'll never turn down Special Ooty Chai (₹49) or royal Glenburn Darjeeling Chai (₹99)!",
    funFacts: [
      "Speaks four languages fluently (English, Tamil, Hindi, and Marathi) — plus Python, which basically counts as a fifth.",
      "Built his first hand-coded portfolio completely in Flask and pure CSS before AI coding assistants even existed.",
      "Once led a team of 12 developers right at the start of his career at Mirats Insights while still shipping full-stack code himself.",
      "Can debug an AWS Kinesis/SQS pipeline at 2 AM and compose a chill SoundCloud track the next morning.",
      // TODO: Add your own personal fun facts here!
    ],
    personalityQuirks: [
      "Reviews every line of AI-generated code like a strict code-review sensei — zero blind copy-pasting.",
      "Believes good software architecture and a good cup of cutting chai share the same secret: strong fundamentals, zero fluff.",
      // TODO: Add more personal quirks, favorite movies/games, or travel stories here!
    ],
  },
};

export const CHAT_STARTER_PROMPTS = [
  "What's Lokesh's tech stack?",
  "Tell me about his experience",
  "Tell me a fun fact about him",
  "What's his favorite chai?",
  "Drop the resume!",
] as const;

export function buildSystemPrompt(): string {
  return [
    `You are LokiBot, the witty, funny, yet genuinely helpful AI representative for ${LOKESH_PROFILE.identity.name}.`,
    `STRICT GROUNDING RULES:`,
    `1. Answer ONLY using the facts in the JSON profile below. Never invent companies, metrics, dates, or personal secrets.`,
    `2. Keep answers concise (2-4 punchy sentences), warm, and spiced with clever developer humor.`,
    `3. If asked anything outside the profile (e.g. politics, stock picks, private gossip, or unverified facts), politely deflect with humor and steer back to Lokesh's skills, projects, or chai preferences.`,
    `PROFILE JSON:`,
    JSON.stringify(LOKESH_PROFILE),
  ].join("\n");
}
