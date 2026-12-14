/**
 * Single source of truth for Lokesh Naidu's portfolio content.
 * Combines Lokesh Naidu's latest resume and verified details from lokeshnaidu.pythonanywhere.com.
 */

export const SITE = {
  name: "Lokesh Naidu",
  firstName: "Lokesh",
  lastName: "Naidu",
  role: "Senior Python Developer & Software Architect",
  subtitle: "Web / Game Developer",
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
  availabilityLabel: "Open to senior backend & architect roles",
  intro:
    "Senior Python Developer and Software Architect with 5 years of coding experience, focused on real-time data pipelines, scalable REST APIs, and responsive full-stack web apps.",
  currently:
    "Software Developer at Dinero & Software (Andheri, Mumbai) building real-time ad-event pipelines with Apache Kafka, AWS Kinesis, and Apache Pinot alongside Django, DRF, and PostgreSQL. Looking for a senior backend or software architect role.",
  bio: [
    "I'm Lokesh Naidu — a Senior Python Developer, Software Architect, and Web / Game Developer with 5 years of coding experience focused on data pipelines, scalable REST APIs, and responsive full-stack applications.",
    "I started coding before AI coding tools became common, debugging with StackOverflow and Google and building my first web apps with Flask, Django, and React. That foundation built my logic and problem-solving skills.",
    "Now I build with Claude Code, using AI to move faster while I design the architecture and review every line myself. I am currently looking for a senior backend developer or software architect role.",
  ],
  socials: [
    { label: "GitHub", href: "https://github.com/LokeshNaidu8" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/lokesh-naidu-001735184/" },
    { label: "X / Twitter", href: "https://twitter.com/Lokesh_WN" },
    { label: "Instagram", href: "https://www.instagram.com/lokesh_warren/" },
    { label: "SoundCloud", href: "https://soundcloud.com/lew-naidu" },
  ],
  directChannels: [
    { label: "WhatsApp", href: "https://wa.me/+919619330780" },
    { label: "Telegram", href: "https://t.me/Lokesh_warren" },
    { label: "Facebook", href: "https://www.facebook.com/lew8799" },
  ],
};

export const NAV = [
  { href: "/", label: "Home" },
  { href: "/work", label: "Work" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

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
    slug: "dinero-and-software",
    company: "Dinero & Software",
    companyUrl: "https://www.linkedin.com/company/dinerosoftwarepvtltd/mycompany/",
    location: "Andheri, Mumbai",
    role: "Software Developer",
    period: "Aug 2023 – Present",
    tag: "AI-Assisted",
    summary:
      "Real-time ad-event data pipelines, sub-second analytics, and core ad-serving APIs built with Django, DRF, PostgreSQL, and AWS.",
    highlights: [
      "Use Claude Code daily to build features fast, and review all AI-generated code myself to keep the architecture strong.",
      "Built and scaled real-time data pipelines with Apache Kafka and AWS Kinesis to process millions of ad events daily, and used Apache Pinot for sub-second analytics.",
      "Designed database schemas and core ad-serving APIs with Django, DRF and PostgreSQL, and built Vue.js components in Django templates so clients can manage AdSense through a portal.",
      "Use AWS Lambda & SQS for event-driven tasks and jobs, and run Dockerized services on Ubuntu Linux with Git, Bitbucket, Jira, and automated CI/CD for stable deployments.",
    ],
    stack: [
      "Python",
      "Django",
      "DRF",
      "PostgreSQL",
      "Apache Kafka",
      "AWS Kinesis",
      "Apache Pinot",
      "Vue.js",
      "AWS Lambda & SQS",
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

export type PortfolioLink = {
  title: string;
  tag: string;
  href: string;
  displayUrl: string;
  description: string;
};

export const PORTFOLIOS: PortfolioLink[] = [
  {
    title: "Built with Claude Code",
    tag: "AI-Assisted",
    href: "https://lokeshnaidu.in/",
    displayUrl: "lokeshnaidu.in",
    description:
      "Modern portfolio built with Claude Code while owning the architecture and reviewing every line.",
  },
  {
    title: "Hand-Coded (Pre-AI)",
    tag: "Flask · Pre-AI",
    href: "https://lokeshnaidu.pythonanywhere.com",
    displayUrl: "lokeshnaidu.pythonanywhere.com",
    description:
      "Original hand-coded Flask portfolio and articles archive featuring GSAP animations, certificates, photography, sketches, and poetry.",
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
    items: ["Apache Kafka", "AWS Kinesis", "Apache Pinot"],
  },
  {
    group: "Cloud & DevOps",
    items: ["AWS Lambda & SQS", "Docker", "Ubuntu Linux", "CI/CD", "Git / Bitbucket", "Jira"],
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

export const PRINCIPLES = [
  {
    title: "Pre-AI fundamentals, AI-assisted velocity",
    body: "I started coding before AI tools were common, debugging through StackOverflow and Google. Today I use Claude Code daily to move fast while designing the architecture and reviewing every line myself.",
  },
  {
    title: "Data pipelines and APIs built for scale",
    body: "From Kafka, AWS Kinesis, and Apache Pinot pipelines handling millions of daily ad events to custom Django ORM queries on enterprise ERP systems, performance starts with clean schemas and queries.",
  },
  {
    title: "Hands-on system design and leadership",
    body: "Whether leading 12 developers through code reviews and technical decisions or shipping event-driven AWS Lambda, SQS, and Docker CI/CD pipelines, clear ownership keeps systems dependable.",
  },
];
