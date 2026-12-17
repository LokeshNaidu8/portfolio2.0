import { LOKESH_PROFILE } from "./lokeshProfile";

export type FallbackResponse = {
  text: string;
  includeResumeCard?: boolean;
  includeChaiLink?: boolean;
};

export type FallbackOptions = {
  previousReplies?: string[];
};

/**
 * Strictly grounded instant responder used while the browser SLM warms up,
 * on devices without WebGPU, or as a verified guardrail when tiny browser SLMs
 * repeat/hallucinate. Zero hallucinations: anything outside LOKESH_PROFILE gets
 * a witty, honest deflection.
 */
export function generateGroundedReply(
  rawInput: string,
  options: FallbackOptions = {},
): FallbackResponse {
  const q = rawInput.toLowerCase().trim();
  const { identity, professional, personal } = LOKESH_PROFILE;
  const previousReplies = options.previousReplies ?? [];

  if (!q) {
    return {
      text: "Type a question about Lokesh's stack, career, hobbies, or favorite chai — I'm strictly grounded in his profile and allergic to hallucinations!",
    };
  }

  // Greetings (distinct from the initial welcome banner so "Hey there" never feels repeated)
  if (/^(hi|hello|hey|yo|namaste|sup|hola|good morning|good evening|good afternoon)\b/.test(q) && q.length < 36) {
    return {
      text: `Hey! Good to have you here. Lokesh is currently working at ${professional.currentRole.company} as a ${professional.currentRole.title} in Mumbai, scaling AWS Kinesis/SQS and Django systems. Ask me about his tech stack, career journey, fun facts, or hit "Drop the resume!"`,
    };
  }

  // Resume / CV / hiring request (matched before experience unless clearly asking about current role/job history)
  if (
    /(resume|cv|pdf|download|hire|hiring|open to work|available)/.test(q) ||
    (/\b(job|role)\b/.test(q) && !/(current|now|working|searchiq|jeena|mirats|experience|career|previous|last)/.test(q))
  ) {
    return {
      text: `Coming right up! ${identity.name} is ${identity.availability.charAt(0).toLowerCase()}${identity.availability.slice(1)} Grab his latest Resume PDF right below, or reach him at ${identity.email} / ${identity.phone}.`,
      includeResumeCard: true,
    };
  }

  // Chai / coffee / tapri
  if (/(chai|tea|coffee|tapri|darjeeling|ooty|masala|drink)/.test(q)) {
    return {
      text: `Ah, the fuel behind the microservices! Lokesh's favorite is ${personal.favoriteChai} You can even pour him one in 3D over on the Buy me a Chai page!`,
      includeChaiLink: true,
    };
  }

  // Tech stack / skills / programming languages
  if (
    /(stack|skill|tech|python|django|fastapi|flask|kafka|kinesis|sqs|pinot|react|vue|docker|aws|database|sql|postgres|unity|c#|claude|ai|language)/.test(
      q,
    ) &&
    !/(speak|spoken|hindi|tamil|marathi)/.test(q)
  ) {
    const s = professional.coreSkills;
    return {
      text: `Lokesh's toolkit is built for serious throughput: ${s.backend.slice(0, 5).join(", ")} on the backend; ${s.dataStreaming.join(", ")} for real-time streaming; ${s.databases.join(", ")} for data; ${s.frontend.slice(0, 4).join(", ")} on the frontend; plus ${s.cloudDevOps.slice(0, 4).join(", ")}, ${s.aiIntegration.slice(0, 2).join(" & ")}, and ${s.gameEngine.join(" / ")} for games!`,
    };
  }

  // Spoken languages
  if (/(speak|spoken|hindi|tamil|marathi|english|mother tongue|bilingual|multilingual)/.test(q)) {
    return {
      text: `Lokesh speaks four human languages fluently: ${professional.spokenLanguages.join(", ")} — plus Python, SQL, JavaScript, and C# when talking to servers.`,
    };
  }

  // Current / last company / experience / career / years
  if (
    /(experience|career|work|company|searchiq|jeena|mirats|years|background|journey|lead|team|last job|current|role)/.test(
      q,
    )
  ) {
    const cur = professional.currentRole;
    return {
      text: `Lokesh has ${identity.yearsOfExperience} years of coding experience. He's currently a ${cur.title} at ${cur.company} (${cur.period}) scaling AWS Kinesis/SQS & Pinot ad-event pipelines and Django/PostgreSQL APIs. Before that, he built JWT-secured ERP APIs at Jeena & Company (Jul 2022 – Jul 2023) and led a 12-developer team at Mirats Insights (Dec 2021 – Jul 2022).`,
    };
  }

  // Education & certifications
  if (/(education|degree|college|university|ratnam|mumbai university|cgpi|certif|microsoft|vedant)/.test(q)) {
    return {
      text: `${professional.education} He also holds 4 certifications, including Microsoft's Programming with Python plus I.T. Vedant specializations in Python/Django/React, DBMS (MySQL & PL/SQL), and Web Design.`,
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
      text: includeOrigin
        ? `Fun fact: ${fact} Plus, ${professional.codingOriginStory}`
        : `Another fun fact: ${fact}`,
    };
  }

  // Hobbies / music / photography / sketches / poems / personal life
  if (/(hobby|hobbies|free time|music|soundcloud|photo|sketch|poem|art|personal|outside work|lew)/.test(q)) {
    return {
      text: `When he's not taming Django ORMs or AWS Kinesis/SQS queues, Lokesh produces original tracks as "Lew Music" on SoundCloud, shoots travel photography (Mysore, Ooty, Lonavala, Mumbai), draws pencil sketches, writes poetry, and prototypes games in Unity!`,
    };
  }

  // Contact / socials / phone / email / location
  if (/(contact|email|phone|call|reach|whatsapp|telegram|github|linkedin|where|location|mumbai|connect)/.test(q)) {
    return {
      text: `Lokesh is based in ${identity.location}. Email him at ${identity.email}, ping him on ${identity.phone} (WhatsApp works too!), or hit the Connect Me page for all 8 of his social profiles.`,
    };
  }

  // Who is Lokesh / summary / intro
  if (/(who is|about lokesh|about him|introduce|summary|tell me about|bio|loki)/.test(q)) {
    return {
      text: `${identity.name} is a ${identity.headline} in ${identity.location} with ${identity.yearsOfExperience} years of experience. ${professional.codingOriginStory}`,
    };
  }

  // Strict anti-hallucination witty deflection
  return {
    text: `Whoa — that's outside Lokesh's verified JSON knowledge base, and I swore a sacred oath against hallucinating! Ask me about his Python & AWS Kinesis/SQS tech stack, his roles at SearchIQ / Jeena & Co. / Mirats Insights, his hobbies, his favorite chai, or say "Drop the resume!"`,
  };
}
