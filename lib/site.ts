/**
 * Single source of truth for Loki Portfolio V2 (Lokesh Naidu).
 * Combines verified resume + old portfolio details with V2 projects, 8-platform Connect Hub,
 * and Buy Me a Chai tiers.
 */

export const SITE = {
  name: "Lokesh Naidu",
  brandShort: "Loki.",
  firstName: "Lokesh",
  lastName: "Naidu",
  role: "Senior Python Developer & Software Architect",
  subtitle: "Web & Game Developer",
  location: "Mumbai, IN",
  timezone: "Asia/Kolkata",
  email: "lokeshwaran8799@gmail.com",
  phone: "+91 9619330780",
  phoneHref: "tel:+919619330780",
  whatsappHref: "https://wa.me/+919619330780",
  telegramHref: "https://t.me/Lokesh_warren",
  resumeUrl: "/assets/aistudio/LokeshwaranResume_81d10868.pdf",
  resumeDownloadName: "Lokesh_Naidu_Resume.pdf",
  available: true,
  availabilityLabel: "Open to backend & architect roles",
  intro:
    "Senior Python Developer & Software Architect with 5 years of shipping real-time data pipelines, battle-tested Django APIs, and playful interactive interfaces — fueled by cutting Masala Chai.",
  wittyHooks: [
    "scales AWS Kinesis/SQS before chai cools",
    "debugged prod before AI copilots existed",
    "turns messy ERPs into sub-second APIs",
    "reviews every line of Claude Code output",
    "codes Python by day & Unity by night",
  ],
  currently:
    "Software Developer at SearchIQ (Andheri, Mumbai) scaling real-time ad-event pipelines with AWS Kinesis/SQS and Apache Pinot alongside Django, DRF, and PostgreSQL.",
  socials: [
    { label: "GitHub", href: "https://github.com/LokeshNaidu8" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/lokesh-naidu-001735184/" },
    { label: "X / Twitter", href: "https://twitter.com/Lokesh_WN" },
    { label: "Instagram", href: "https://www.instagram.com/lokesh_warren/" },
    { label: "SoundCloud", href: "https://soundcloud.com/lew-naidu" },
  ],
};

export const NAV = [
  { href: "/", label: "Home" },
  { href: "/work", label: "Work" },
  { href: "/about", label: "About Me" },
  { href: "/connect", label: "Connect Me" },
  { href: "/chai", label: "Buy me a Chai" },
] as const;

export type ExperienceItem = {
  slug: string;
  company: string;
  companyUrl: string;
  location: string;
  role: string;
  period: string;
  tag: "AI-Assisted" | "Hand-Coded";
  summary: string;
  highlights: string[];
  stack: string[];
};

export const EXPERIENCE: ExperienceItem[] = [
  {
    slug: "searchiq",
    company: "SearchIQ",
    companyUrl: "https://www.linkedin.com/company/dinerosoftwarepvtltd/mycompany/",
    location: "Andheri, Mumbai",
    role: "Software Developer",
    period: "Aug 2023 – Present",
    tag: "AI-Assisted",
    summary:
      "Real-time ad-event data pipelines, sub-second analytics, and core ad-serving APIs built with Django, DRF, PostgreSQL, and AWS.",
    highlights: [
      "Use Claude Code daily to build features fast, and review all AI-generated code myself to keep the architecture strong.",
      "Built and scaled real-time data pipelines with AWS Kinesis/SQS to process millions of ad events daily, and used Apache Pinot for sub-second analytics.",
      "Designed database schemas and core ad-serving APIs with Django, DRF and PostgreSQL, and built Vue.js components in Django templates so clients can manage AdSense through a portal.",
      "Use AWS Lambda & SQS for event-driven tasks and jobs, and run Dockerized services on Ubuntu Linux with Git, Bitbucket, Jira, and automated CI/CD for stable deployments.",
    ],
    stack: [
      "Python",
      "Django",
      "DRF",
      "PostgreSQL",
      "AWS Kinesis/SQS",
      "Apache Pinot",
      "Vue.js",
      "AWS Lambda",
      "Docker",
      "CI/CD",
      "Claude Code",
    ],
  },
  {
    slug: "jeena-and-company",
    company: "Jeena & Company",
    companyUrl: "https://www.linkedin.com/company/jeena-&-company/mycompany/",
    location: "Andheri, Mumbai",
    role: "Senior Backend Developer",
    period: "Jul 2022 – Jul 2023",
    tag: "Hand-Coded",
    summary:
      "Scalable, JWT-secured ERP REST APIs and optimized business logic for one of India's largest logistics companies using Django, DRF, and MS-SQL.",
    highlights: [
      "Designed and implemented scalable REST APIs and Python business logic for complex enterprise ERP systems using Django, Django REST Framework and MS-SQL.",
      "Secured the APIs with JWT authentication and authorization for enterprise-level data protection.",
      "Built custom ORM queries and serializers that optimized database transactions and significantly reduced API response times.",
    ],
    stack: ["Python", "Django", "Django REST Framework", "MS-SQL", "JWT Authentication", "REST APIs"],
  },
  {
    slug: "mirats-insights",
    company: "Mirats Insights",
    companyUrl: "https://www.linkedin.com/company/miratsinsights/",
    location: "Andheri, Mumbai",
    role: "Senior Software Developer",
    period: "Dec 2021 – Jul 2022",
    tag: "Hand-Coded",
    summary:
      "Led a team of 12 developers building internal People's Portal and Job Portal platforms with React.js, Django REST Framework, and Firebase.",
    highlights: [
      "Led and managed a team of 12 developers, directing project timelines, code reviews and technical decisions.",
      "Built internal platforms, including a People's Portal and a Job Portal, to manage employees, job vacancies, salary slips and invoices.",
      "Developed full-stack features using React.js, ES6 JavaScript, Django REST Framework, REST APIs and Firebase Realtime Snapshots.",
    ],
    stack: ["React.js", "ES6 JavaScript", "Django REST Framework", "REST APIs", "Firebase", "Team Leadership"],
  },
];

export type ProjectCategory = "Backend & Pipelines" | "Full-Stack" | "AI & 3D";

export type ShowcaseProject = {
  id: string;
  title: string;
  category: ProjectCategory;
  year: string;
  status?: string;
  tagline: string;
  description: string;
  highlights?: string[];
  stack: string[];
  accentHue: number;
  liveUrl?: string;
  githubUrl?: string;
  featured?: boolean;
};

/**
 * Editable showcase projects for the /work page.
 * Swap or append your own GitHub repos and live demos right here.
 */
export const FEATURED_PROJECTS: ShowcaseProject[] = [
  {
    id: "notion-craft",
    title: "NotionCraft",
    category: "Full-Stack",
    year: "2026",
    status: "Under Development",
    tagline: "Offline-first Notion-style workspace with zero sync lag.",
    description:
      "Fast, local-first workspace (Note Craft) where nested pages, rich blocks, and tables live right on your device — no sign-in required.",
    highlights: [
      "Slash-command block editor (/table, code blocks, checklists) with drag-to-reorder",
      "Unlimited nested sub-pages, Daily Notes, Calendar, Favorites & quick search",
      "100% offline-first IndexedDB storage with .json backups & .md export",
      "1-click Google Drive backup, page sharing & Firebase Cloud Sync",
    ],
    stack: ["React", "TypeScript", "Vite", "Tailwind CSS", "IndexedDB", "Google Drive API", "Firebase"],
    accentHue: 205,
    liveUrl: "https://notion-craft.vercel.app/",
    githubUrl: "https://github.com/LokeshNaidu8/NotionCraft",
    featured: true,
  },
  {
    id: "loki-portfolio-v2",
    title: "Loki Portfolio V2 (This Site)",
    category: "AI & 3D",
    year: "2026",
    tagline: "Zero API keys, 100% browser AI, plus a virtual Mumbai Tapri.",
    description:
      "Interactive Next.js portfolio featuring Three.js 3D worlds, origin-anchored glassmorphic navigation, an in-browser open-source SLM chatbot, and a Razorpay-ready Chai Stall.",
    stack: ["Next.js", "Three.js", "React Three Fiber", "Framer Motion", "Transformers.js", "HeroUI"],
    accentHue: 222,
    liveUrl: "https://lokeshnaidu.in/",
    githubUrl: "https://github.com/LokeshNaidu8",
    featured: true,
  },
  {
    id: "enterprise-logistics-erp",
    title: "Logistics ERP API Engine",
    category: "Backend & Pipelines",
    year: "2022 – 2023",
    tagline: "Tamed legacy MS-SQL joins until response times apologized.",
    description:
      "JWT-secured Django REST Framework API layer and custom ORM serializers built at Jeena & Company to power mission-critical enterprise logistics workflows.",
    stack: ["Python", "Django", "DRF", "MS-SQL", "JWT Auth", "Custom ORM"],
    accentHue: 158,
    githubUrl: "https://github.com/LokeshNaidu8",
  },
  {
    id: "people-and-job-portals",
    title: "People's Portal & Job Portal",
    category: "Full-Stack",
    year: "2021 – 2022",
    tagline: "Led 12 devs so HR never had to wrestle another spreadsheet.",
    description:
      "Full-stack internal suite for managing employees, job openings, automated salary slips, and invoices using React.js, Django REST Framework, and Firebase.",
    stack: ["React.js", "ES6 JS", "Django DRF", "Firebase", "REST APIs"],
    accentHue: 334,
    githubUrl: "https://github.com/LokeshNaidu8",
  },
  {
    id: "pre-ai-flask-portfolio",
    title: "Hand-Coded Flask Portfolio (V1)",
    category: "Full-Stack",
    year: "2021 – 2023",
    tagline: "Forged in the ancient pre-AI era with StackOverflow & pure CSS.",
    description:
      "My original hand-coded Python Flask site on PythonAnywhere showcasing GSAP animations, certificates, Lew Music, travel photography, pencil sketches, and poetry.",
    stack: ["Python", "Flask", "GSAP", "CSS3", "JavaScript"],
    accentHue: 38,
    liveUrl: "https://lokeshnaidu.pythonanywhere.com",
    githubUrl: "https://github.com/LokeshNaidu8",
  },
  {
    id: "unity-indie-sandbox",
    title: "Unity C# Gameplay Prototypes",
    category: "AI & 3D",
    year: "Side Quest",
    tagline: "Because backend devs deserve physics engines too.",
    description:
      "Interactive 3D game mechanics, camera rigs, and C# gameplay experiments crafted in Unity Software — the origin story of why this portfolio has a 3D Chai Stall.",
    stack: ["Unity Software", "C#", "3D Physics", "Game Design"],
    accentHue: 266,
    githubUrl: "https://github.com/LokeshNaidu8",
  },
];

export type SocialPlatform = {
  id: string;
  name: string;
  handle: string;
  href: string;
  tagline: string;
  gradient: string;
  span?: string;
};

/**
 * All 8 requested social platforms for the Connect Me Bento Hub.
 * Update the Arratai handle/URL when your public profile link is live.
 */
export const CONNECT_PLATFORMS: SocialPlatform[] = [
  {
    id: "linkedin",
    name: "LinkedIn",
    handle: "in/lokesh-naidu-001735184",
    href: "https://www.linkedin.com/in/lokesh-naidu-001735184/",
    tagline: "Recruiters, architects & polite corporate banter.",
    gradient: "from-[#0A66C2] to-[#3B82F6]",
    span: "md:col-span-2",
  },
  {
    id: "github",
    name: "GitHub",
    handle: "@LokeshNaidu8",
    href: "https://github.com/LokeshNaidu8",
    tagline: "Where Python commits live and bugs go to retire.",
    gradient: "from-[#18181B] to-[#3F3F46]",
    span: "md:col-span-2",
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    handle: "+91 9619330780",
    href: "https://wa.me/+919619330780",
    tagline: "Fastest ping in Mumbai. Replies within one business day.",
    gradient: "from-[#16A34A] to-[#22C55E]",
  },
  {
    id: "telegram",
    name: "Telegram",
    handle: "@Lokesh_warren",
    href: "https://t.me/Lokesh_warren",
    tagline: "Async tech chats, memes, and instant updates.",
    gradient: "from-[#0284C7] to-[#38BDF8]",
  },
  {
    id: "x",
    name: "X (Twitter)",
    handle: "@Lokesh_WN",
    href: "https://twitter.com/Lokesh_WN",
    tagline: "Hot takes on Python, AI tooling, and backend craft.",
    gradient: "from-[#0F172A] to-[#334155]",
  },
  {
    id: "instagram",
    name: "Instagram",
    handle: "@lokesh_warren",
    href: "https://www.instagram.com/lokesh_warren/",
    tagline: "Travel photography, sketches, and off-duty frames.",
    gradient: "from-[#EC4899] via-[#EF4444] to-[#F59E0B]",
  },
  {
    id: "facebook",
    name: "Facebook",
    handle: "/lew8799",
    href: "https://www.facebook.com/lew8799",
    tagline: "Classic social roots & creative throwbacks.",
    gradient: "from-[#1D4ED8] to-[#2563EB]",
  },
  {
    id: "arratai",
    name: "Arratai",
    handle: "@lokeshnaidu",
    href: "https://www.arattai.in/",
    tagline: "Made-in-India messenger for desi tech chai-talks.",
    gradient: "from-[#FFD800] to-[#F59E0B]",
  },
];

export type ChaiTier = {
  id: string;
  name: string;
  shortLabel: string;
  priceInr: number;
  cupStyle: "kulhad" | "masala-kulhad" | "ooty-ceramic" | "darjeeling-gold";
  cupColor: string;
  teaColor: string;
  accentColor: string;
  wittyPitch: string;
  thankYouLine: string;
};

export const CHAI_TIERS: ChaiTier[] = [
  {
    id: "chai",
    name: "Chai",
    shortLabel: "Cutting Chai",
    priceInr: 20,
    cupStyle: "kulhad",
    cupColor: "#C86D44",
    teaColor: "#B46936",
    accentColor: "#F97316",
    wittyPitch: "Classic Mumbai tapri cutting chai. Keeps the semicolons and sleep schedule in check.",
    thankYouLine: "Arre wah! Classic ₹20 cutting chai hit the spot — deploying straight to prod (after tests)!",
  },
  {
    id: "masala-chai",
    name: "Masala Chai",
    shortLabel: "Masala Chai",
    priceInr: 29,
    cupStyle: "masala-kulhad",
    cupColor: "#B85C38",
    teaColor: "#9E5225",
    accentColor: "#EC4899",
    wittyPitch: "Adrak, elaichi, and enough kick to squash an AWS Kinesis/SQS consumer lag before lunch.",
    thankYouLine: "Shukriya boss! That ₹29 Masala Chai just boosted my AWS Kinesis/SQS throughput by 200%!",
  },
  {
    id: "ooty-chai",
    name: "Special Ooty Chai",
    shortLabel: "Ooty Special",
    priceInr: 49,
    cupStyle: "ooty-ceramic",
    cupColor: "#0F766E",
    teaColor: "#A15C28",
    accentColor: "#10B981",
    wittyPitch: "Nilgiri hill-station brew. Instantly unlocks zero-N+1 Django ORM queries.",
    thankYouLine: "Ooty mist vibes! With this ₹49 Special Ooty Chai, every SQL join just turned O(1)!",
  },
  {
    id: "darjeeling-chai",
    name: "Glenburn Chai from Darjeeling",
    shortLabel: "Darjeeling Gold",
    priceInr: 99,
    cupStyle: "darjeeling-gold",
    cupColor: "#F59E0B",
    teaColor: "#C5892F",
    accentColor: "#6366F1",
    wittyPitch: "Single-estate royalty in a golden cup. Practically guarantees 99.99% uptime and a poem.",
    thankYouLine: "Royal Glenburn Darjeeling?! You legend! Naming my next microservice cluster after you!",
  },
];

export const STACK = [
  {
    group: "AI Integration",
    items: ["Claude Code", "Transformer Models", "AWS Bedrock Titan", "Prompt Engineering"],
  },
  {
    group: "Backend",
    items: ["Python", "Django", "DRF", "FastAPI", "Flask", "REST APIs", "JWT Authentication"],
  },
  {
    group: "Frontend",
    items: ["React.js", "Vue.js", "ES6 JavaScript", "HTML", "CSS / SASS"],
  },
  {
    group: "Databases",
    items: ["PostgreSQL", "MySQL", "MS-SQL", "Vector DBs", "Firebase"],
  },
  {
    group: "Data Streaming",
    items: ["AWS Kinesis/SQS", "Apache Pinot"],
  },
  {
    group: "Cloud & DevOps",
    items: ["AWS Lambda", "AWS SQS", "Docker", "Ubuntu Linux", "CI/CD", "Git / Bitbucket", "Jira"],
  },
  {
    group: "Strengths",
    items: ["Logic & Problem-Solving", "System Design", "Team Leadership"],
  },
  {
    group: "Game Engine",
    items: ["Unity Software", "C#"],
  },
];

export const EDUCATION = [
  {
    institution: "Mumbai University",
    college: "N.E.S. Ratnam College, Mumbai",
    degree: "Bachelor's of Computer Science",
    score: "8.50 CGPI (80.75%)",
    period: "2017 – 2020",
  },
];

export type CertificationItem = {
  institution: string;
  title: string;
  detail: string;
  period: string;
  certificateUrl?: string;
};

export const CERTIFICATIONS: CertificationItem[] = [
  {
    institution: "Microsoft Technology",
    title: "Programming with Python",
    detail: "Passed the Microsoft Python Certification Examination.",
    period: "May 2021",
    certificateUrl: "https://lokeshnaidu.pythonanywhere.com/downloadCertificate/microsoft.jpg",
  },
  {
    institution: "I.T. Vedant Institute",
    title: "Database Management System",
    detail: "MySQL relations, keys, joins, and PL/SQL triggers, procedures, and exception handling.",
    period: "Sep 2021",
    certificateUrl: "https://lokeshnaidu.pythonanywhere.com/downloadCertificate/DBMS_certificate.png",
  },
  {
    institution: "I.T. Vedant Institute",
    title: "Web Design",
    detail: "Frontend web design with HTML, CSS, SASS, and JavaScript.",
    period: "Aug 2021",
    certificateUrl: "https://lokeshnaidu.pythonanywhere.com/downloadCertificate/web_frontend.png",
  },
  {
    institution: "I.T. Vedant Institute",
    title: "Python, Django & React Specialization",
    detail: "Comprehensive full-stack training in Python, Django, and React.",
    period: "2021 – 2022",
    certificateUrl:
      "https://lokeshnaidu.pythonanywhere.com/downloadCertificate/Itvedant_PythonCertifciation.png",
  },
];

export const CREATIVE_PURSUITS = [
  {
    title: "Music (Lew Music)",
    body: "Original electronic and instrumental tracks produced in my free time and published on SoundCloud.",
    href: "https://soundcloud.com/lew-naidu",
    linkLabel: "Listen on SoundCloud ↗",
  },
  {
    title: "Photography",
    body: "Travel, architecture, and nature collections from Mysore, Ooty, Lonavala, Bangalore, and Mumbai.",
    href: "https://lokeshnaidu.pythonanywhere.com/article",
    linkLabel: "View gallery ↗",
  },
  {
    title: "Sketches & Poetry",
    body: "Landscape and portrait pencil sketches alongside original poems and short writings.",
    href: "https://lokeshnaidu.pythonanywhere.com/article",
    linkLabel: "Explore archive ↗",
  },
];

export const LANGUAGES = ["English", "Tamil", "Hindi", "Marathi"];
