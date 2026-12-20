import { LOKESH_PROFILE } from "./lokeshProfile";
import { getBirthdayContext, retrieveFactCards, stripEmojis } from "./lokiKnowledgeBase";
import { EXPERIENCE, FEATURED_PROJECTS, SITE } from "./site";

export type FallbackResponse = {
  text: string;
  includeResumeCard?: boolean;
  includeChaiLink?: boolean;
  includeContactLinks?: boolean;
  isOutOfScopeFallback?: boolean;
};

export type FallbackOptions = {
  previousReplies?: string[];
  now?: Date;
};

/**
 * Strictly grounded Tier 2 deterministic responder backed by Lokesh's Fact-Card RAG
 * knowledge base, resume, portfolio projects, and contact details. Used for instant
 * replies before Local AI is enabled, on low-RAM/offline devices, and as a
 * zero-hallucination guardrail.
 */
export function generateGroundedReply(
  rawInput: string,
  options: FallbackOptions = {},
): FallbackResponse {
  const q = rawInput.toLowerCase().trim();
  const { identity, professional, personal } = LOKESH_PROFILE;
  const previousReplies = options.previousReplies ?? [];
  const now = options.now ?? new Date();
  const bday = getBirthdayContext(now);

  if (!q) {
    return {
      text: stripEmojis(
        `Ask me anything about Lokesh's work at SearchIQ, his Python and AWS Kinesis/SQS stack, his personal story and hobbies, his projects, or say "Drop the resume!"`,
      ),
    };
  }

  // Greetings (distinct from the initial welcome banner)
  if (
    /^(hi|hello|hey|yo|namaste|sup|hola|good morning|good evening|good afternoon)\b/.test(q) &&
    q.length < 36
  ) {
    if (bday.isBirthday) {
      return {
        text: stripEmojis(
          `Hey there and happy birthday vibes! Today (${bday.todayFormatted}) is actually Lokesh's birthday — he turns ${bday.age}. Treat him to a celebratory Masala Chai over on Buy Me a Chai, or ask me about his Software Developer work at SearchIQ and his personal projects.`,
        ),
        includeChaiLink: true,
      };
    }

    return {
      text: stripEmojis(
        `Hey! Good to have you here. Lokeshwaran Naidu (Lokesh) currently works at ${professional.currentRole.company} as a ${professional.currentRole.title} in Mumbai, scaling AWS Kinesis/SQS and Django systems. Ask me about his stack, personal story, projects, or hit "Drop the resume!"`,
      ),
    };
  }

  // Dynamic Birthday & Age check
  if (/(birthday|bday|born|birth date|how old|\bage\b|july 8|8th july|dob)/.test(q)) {
    if (bday.isBirthday) {
      return {
        text: stripEmojis(
          `Today (${bday.todayFormatted}) is Lokesh's birthday! Born on ${identity.birthDateFormatted}, he turns ${bday.age} today. Why not surprise the birthday dev with a steaming cup of Masala Chai or Glenburn Darjeeling on the Buy Me a Chai page?`,
        ),
        includeChaiLink: true,
      };
    }
    return {
      text: stripEmojis(
        `Lokeshwaran Naidu was born on ${identity.birthDateFormatted}, making him ${bday.age} years old. You can celebrate with him any day with a cup of his favorite Mumbai Masala Chai on the Buy Me a Chai page.`,
      ),
    };
  }

  // Family / Wife / Marriage story
  if (/(wife|wifey|divya|moopanar|married|marriage|spouse|love marriage|childhood love|family|2012)/.test(q)) {
    return {
      text: stripEmojis(
        `Lokesh is happily married to his lovely wife ${identity.family.spouse} — ${identity.family.story}`,
      ),
    };
  }

  // Full name / Nickname
  if (/(full name|lokeshwaran|nickname|avengers|why loki|call him)/.test(q)) {
    return {
      text: stripEmojis(
        `His full name is ${identity.name} — as he likes to say, "${identity.nicknameQuote}"`,
      ),
    };
  }

  // Residence & Native Place (including casual phrasing like "whr u frm")
  if (/(bhandup|trichy|tamil nadu|native|hometown|live|lives|residence|suburban|roots|whr|where.*from|\bfrm\b)/.test(q)) {
    return {
      text: stripEmojis(
        `Lokesh currently lives in ${identity.residence}, while his native place is ${identity.nativePlace}.`,
      ),
    };
  }

  // Motorcycle
  if (/(bike|motorcycle|motorbike|yamaha|xsr|xsr 155|ride|riding)/.test(q)) {
    return {
      text: stripEmojis(
        `Lokesh rides a ${identity.motorcycle} — taking breaks from backend pipelines to explore Mumbai roads and nearby getaways.`,
      ),
    };
  }

  // Resume / CV / PDF download
  if (
    /(resume|cv|pdf|download|hire|hiring|open to work|available)/.test(q) ||
    (/\b(job|role)\b/.test(q) &&
      !/(current|now|working|searchiq|jeena|mirats|experience|career|previous|last|what\s+u\s+do|what\s+do\s+you\s+do)/.test(q))
  ) {
    return {
      text: stripEmojis(
        `Coming right up! ${identity.name} is ${identity.availability.charAt(0).toLowerCase()}${identity.availability.slice(1)} You can download his latest Resume PDF right below, or reach him directly at ${SITE.email} / ${SITE.phone}.`,
      ),
      includeResumeCard: true,
      includeContactLinks: true,
    };
  }

  // Personal Projects / Work showcase (excluding company-only projects)
  if (
    /(project|projects|notioncraft|note craft|flask|pythonanywhere|portfolio v2|portfolio v1|work page|github repo|what has he built|what did he build)/.test(
      q,
    )
  ) {
    const projectNames = FEATURED_PROJECTS.map((p) => `${p.title} (${p.year})`).join(", ");
    return {
      text: stripEmojis(
        `On the Work page, Lokesh showcases his personal builds: ${projectNames}. His flagship offline-first workspace is NotionCraft (React, TypeScript, IndexedDB, Google Drive API, Firebase), alongside this 3D Next.js portfolio, his pre-AI Flask site, and Unity C# prototypes.`,
      ),
    };
  }

  // Chai / Tea / Tapri
  if (/(chai|tea|coffee|tapri|darjeeling|glenburn|ooty|masala|cutting|drink|treat)/.test(q)) {
    return {
      text: stripEmojis(
        `Ah, the fuel behind the microservices! Lokesh's favorite is ${personal.favoriteChai} You can pour him a virtual cup across four tiers (Rs. 20 Chai, Rs. 29 Masala Chai, Rs. 49 Special Ooty Chai, or Rs. 99 Glenburn Chai from Darjeeling) on Buy me a Chai.`,
      ),
      includeChaiLink: true,
    };
  }

  // Tech stack / skills / programming languages
  if (
    /(stack|skill|tech|python|django|drf|fastapi|flask|kafka|kinesis|sqs|pinot|react|vue|docker|aws|database|sql|postgres|unity|c#|claude|ai|language)/.test(
      q,
    ) &&
    !/(speak|spoken|hindi|tamil|marathi)/.test(q)
  ) {
    const s = professional.coreSkills;
    return {
      text: stripEmojis(
        `Lokesh's toolkit is built for serious throughput: ${s.backend.slice(0, 5).join(", ")} on the backend; ${s.dataStreaming.join(", ")} for real-time streaming (1M+ daily ad events); ${s.databases.join(", ")} for data; ${s.frontend.slice(0, 4).join(", ")} on the frontend; plus ${s.cloudDevOps.slice(0, 4).join(", ")}, ${s.aiIntegration.slice(0, 2).join(" & ")}, and ${s.gameEngine.join(" / ")} for games.`,
      ),
    };
  }

  // Spoken languages
  if (/(speak|spoken|hindi|tamil|marathi|english|mother tongue|bilingual|multilingual)/.test(q)) {
    return {
      text: stripEmojis(
        `Lokesh speaks four human languages fluently: ${professional.spokenLanguages.join(", ")} — plus Python, SQL, JavaScript, and C# when negotiating with servers.`,
      ),
    };
  }

  // Hobbies / outside work / music / photography / sketches / poems (checked before work experience)
  if (/(hobby|hobbies|free time|music|soundcloud|photo|sketch|poem|art|personal life|outside work|lew)/.test(q)) {
    return {
      text: stripEmojis(
        `Outside work, Lokesh lives in ${identity.residence} (native to ${identity.nativePlace}), is happily married to ${identity.family.spouse} since their childhood love story around 2012, and rides a ${identity.motorcycle}. He also produces electronic music as "Lew Music" on SoundCloud, shoots travel photography, draws pencil sketches, writes poetry, and prototypes games in Unity.`,
      ),
    };
  }

  // Current / last company / experience / career / years (including "what u do")
  if (
    /(experience|career|work|company|searchiq|jeena|mirats|years|background|journey|lead|team|last job|current|role|what\s+u\s+do|what\s+do\s+you\s+do)/.test(
      q,
    )
  ) {
    const cur = EXPERIENCE[0];
    return {
      text: stripEmojis(
        `Lokesh has ${identity.yearsOfExperience} years of coding experience. He is currently a ${cur.role} at ${cur.company} (${cur.period}, ${cur.location}) scaling AWS Kinesis/SQS & Apache Pinot pipelines and Django/PostgreSQL APIs. Previously, he built JWT-secured ERP APIs at Jeena & Company (Jul 2022 - Jul 2023) and led a 12-developer team at Mirats Insights (Dec 2021 - Jul 2022).`,
      ),
    };
  }

  // Education & certifications
  if (/(education|degree|college|university|ratnam|mumbai university|cgpi|certif|microsoft|vedant)/.test(q)) {
    return {
      text: stripEmojis(
        `${professional.education} He also holds 4 certifications, including Microsoft's Programming with Python plus I.T. Vedant specializations in Python/Django/React, DBMS (MySQL & PL/SQL), and Web Design.`,
      ),
    };
  }

  // Fun facts / quirks (rotates past already-shown facts when asked repeatedly)
  if (/(fun fact|quirk|interesting|secret|personality|funny|joke|origin|pre-ai|claude code)/.test(q)) {
    const unseen = personal.funFacts.find(
      (f) => !previousReplies.some((prev) => prev.includes(f)),
    );
    const fact =
      unseen ?? personal.funFacts[Math.floor(q.length % personal.funFacts.length)];
    const includeOrigin = !previousReplies.some((prev) =>
      prev.includes(professional.codingOriginStory),
    );
    return {
      text: stripEmojis(
        includeOrigin
          ? `Fun fact: ${fact} Plus, ${professional.codingOriginStory}`
          : `Another fun fact: ${fact}`,
      ),
    };
  }

  // Contact / socials / phone / email / location / connect
  if (/(contact|email|mail|phone|call|reach|whatsapp|telegram|github|linkedin|where|location|mumbai|connect|instagram|facebook|arratai|social)/.test(q)) {
    return {
      text: stripEmojis(
        `Lokesh lives in ${identity.residence} and works in Andheri, Mumbai. You can email him at ${SITE.email}, call or WhatsApp him on ${SITE.phone}, or visit Connect Me for all 8 social platforms (LinkedIn, GitHub, Instagram, Facebook, X, Telegram, WhatsApp, and Arratai).`,
      ),
      includeContactLinks: true,
    };
  }

  // Who is Lokesh / summary / intro
  if (/(who is|about lokesh|about him|introduce|summary|tell me about|bio|loki)/.test(q)) {
    if (bday.isBirthday) {
      return {
        text: stripEmojis(
          `Today (${bday.todayFormatted}) is actually Lokeshwaran Naidu's birthday — he turns ${bday.age}! Known as Lokesh or Avengers 'Loki', he is a Software Developer at SearchIQ living in Bhandup, Mumbai Suburban (native to Trichy, Tamil Nadu), married to Divya Moopanar, and rides a Yamaha XSR 155. Celebrate with him on Buy Me a Chai!`,
        ),
        includeChaiLink: true,
      };
    }

    return {
      text: stripEmojis(
        `${identity.name} ("${identity.nicknameQuote}") is a ${bday.age}-year-old Software Developer at SearchIQ with ${identity.yearsOfExperience} years of experience. He lives in ${identity.residence} (native to ${identity.nativePlace}), is happily married to ${identity.family.spouse}, and rides a ${identity.motorcycle}.`,
      ),
    };
  }

  // Fact-Card BM25 fallback for typos / abbreviations / indirect multi-intent questions
  const retrieval = retrieveFactCards(rawInput, now, 2);
  if (!retrieval.isOutOfScope && retrieval.cards.length > 0) {
    const primary = retrieval.cards[0];
    return {
      text: primary.directReply,
      includeResumeCard: primary.id === "experience_resume" && /\b(resume|cv|pdf|download)\b/i.test(q),
      includeChaiLink: primary.id === "birthday_chai" && (bday.isBirthday || /\b(chai|tea|treat)\b/i.test(q)),
      includeContactLinks: primary.id === "contact",
    };
  }

  // Strict anti-hallucination Contact fallback with direct Email & Phone options
  return {
    text: stripEmojis(
      `I do not have that specific detail in Lokesh's portfolio or resume knowledge base right now, and I never guess. You can email Lokesh directly at ${SITE.email} or call him on ${SITE.phone} — or ask me about his SearchIQ work, projects, personal bio, or favorite chai.`,
    ),
    includeContactLinks: true,
    isOutOfScopeFallback: true,
  };
}
