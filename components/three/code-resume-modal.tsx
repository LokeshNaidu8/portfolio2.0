"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Download, FileCode2, FileJson, Monitor, X } from "lucide-react";
import {
  CERTIFICATIONS,
  EDUCATION,
  EXPERIENCE,
  LANGUAGES,
  SITE,
  STACK,
} from "@/lib/site";
import { pauseSmoothScroll, resumeSmoothScroll } from "@/lib/scroll-bus";
import { triggerHaptic } from "@/lib/haptics";
import { ResumeDownloadLink } from "@/components/ui/resume-download-link";

type CodeToken = {
  text: string;
  tone: "plain" | "keyword" | "type" | "string" | "comment" | "number" | "prop" | "accent";
};

type CodeLine = CodeToken[];

const TONE_CLASSES: Record<CodeToken["tone"], string> = {
  plain: "text-slate-200",
  keyword: "text-sky-400 font-semibold",
  type: "text-amber-300 font-semibold",
  string: "text-emerald-300",
  comment: "text-slate-500 italic",
  number: "text-fuchsia-300",
  prop: "text-indigo-300",
  accent: "text-cyan-300 font-semibold",
};

function buildPythonResumeLines(): CodeLine[] {
  const lines: CodeLine[] = [];
  const push = (...tokens: CodeToken[]) => lines.push(tokens);
  const blank = () => lines.push([]);

  push({ text: "#!/usr/bin/env python3", tone: "comment" });
  push({
    text: "# Lokesh Naidu — Senior Python Developer & Software Architect (Interactive Desktop Resume)",
    tone: "comment",
  });
  blank();

  push(
    { text: "from ", tone: "keyword" },
    { text: "dataclasses ", tone: "type" },
    { text: "import ", tone: "keyword" },
    { text: "dataclass", tone: "accent" },
  );
  push(
    { text: "from ", tone: "keyword" },
    { text: "typing ", tone: "type" },
    { text: "import ", tone: "keyword" },
    { text: "Final", tone: "accent" },
  );
  blank();

  push({ text: "@dataclass(frozen=True)", tone: "accent" });
  push(
    { text: "class ", tone: "keyword" },
    { text: "LokeshNaidu", tone: "type" },
    { text: ":", tone: "plain" },
  );
  push(
    { text: "    name: ", tone: "prop" },
    { text: "str ", tone: "type" },
    { text: "= ", tone: "plain" },
    { text: `"${SITE.name}"`, tone: "string" },
  );
  push(
    { text: "    role: ", tone: "prop" },
    { text: "str ", tone: "type" },
    { text: "= ", tone: "plain" },
    { text: `"Software Developer at SearchIQ"`, tone: "string" },
  );
  push(
    { text: "    experience_years: ", tone: "prop" },
    { text: "int ", tone: "type" },
    { text: "= ", tone: "plain" },
    { text: "5", tone: "number" },
  );
  push(
    { text: "    location: ", tone: "prop" },
    { text: "str ", tone: "type" },
    { text: "= ", tone: "plain" },
    { text: `"${SITE.location}"`, tone: "string" },
  );
  push(
    { text: "    email: ", tone: "prop" },
    { text: "str ", tone: "type" },
    { text: "= ", tone: "plain" },
    { text: `"${SITE.email}"`, tone: "string" },
  );
  push(
    { text: "    phone: ", tone: "prop" },
    { text: "str ", tone: "type" },
    { text: "= ", tone: "plain" },
    { text: `"${SITE.phone}"`, tone: "string" },
  );
  push(
    { text: "    github: ", tone: "prop" },
    { text: "str ", tone: "type" },
    { text: "= ", tone: "plain" },
    { text: `"https://github.com/LokeshNaidu8"`, tone: "string" },
  );
  push(
    { text: "    status: ", tone: "prop" },
    { text: "str ", tone: "type" },
    { text: "= ", tone: "plain" },
    { text: `"${SITE.availabilityLabel}"`, tone: "string" },
  );
  blank();

  push(
    { text: "PROFILE: ", tone: "prop" },
    { text: "Final[str] ", tone: "type" },
    { text: '= """', tone: "string" },
  );
  push({
    text: "Senior Python Developer and Software Architect with 5 years of coding experience,",
    tone: "string",
  });
  push({
    text: "focused on real-time data pipelines and scalable REST APIs.",
    tone: "string",
  });
  push({
    text: "Started coding pre-AI with StackOverflow & Google to build core problem-solving rigor;",
    tone: "string",
  });
  push({
    text: "now shipping faster with Claude Code while designing architecture & reviewing every line.",
    tone: "string",
  });
  push({ text: '"""', tone: "string" });
  blank();

  push(
    { text: "EXPERIENCE: ", tone: "prop" },
    { text: "list[dict] ", tone: "type" },
    { text: "= [", tone: "plain" },
  );
  EXPERIENCE.forEach((item, idx) => {
    push({ text: "    {", tone: "plain" });
    push(
      { text: '        "company": ', tone: "prop" },
      { text: `"${item.company}"`, tone: "string" },
      { text: ",", tone: "plain" },
    );
    push(
      { text: '        "role": ', tone: "prop" },
      { text: `"${item.role}"`, tone: "string" },
      { text: ",", tone: "plain" },
    );
    push(
      { text: '        "period": ', tone: "prop" },
      { text: `"${item.period}"`, tone: "string" },
      { text: ",", tone: "plain" },
    );
    push(
      { text: '        "mode": ', tone: "prop" },
      { text: `"${item.tag}"`, tone: "accent" },
      { text: ",", tone: "plain" },
    );
    push(
      { text: '        "location": ', tone: "prop" },
      { text: `"${item.location}"`, tone: "string" },
      { text: ",", tone: "plain" },
    );
    push({ text: '        "highlights": [', tone: "prop" });
    item.highlights.forEach((h) => {
      push({ text: `            "${h}",`, tone: "string" });
    });
    push({ text: "        ],", tone: "plain" });
    push(
      { text: '        "stack": [', tone: "prop" },
      { text: item.stack.map((s) => `"${s}"`).join(", "), tone: "string" },
      { text: "],", tone: "plain" },
    );
    push({ text: idx < EXPERIENCE.length - 1 ? "    }," : "    }", tone: "plain" });
  });
  push({ text: "]", tone: "plain" });
  blank();

  push(
    { text: "SKILLS: ", tone: "prop" },
    { text: "dict[str, list[str]] ", tone: "type" },
    { text: "= {", tone: "plain" },
  );
  STACK.forEach((group) => {
    push(
      { text: `    "${group.group}": `, tone: "prop" },
      { text: `[${group.items.map((i) => `"${i}"`).join(", ")}],`, tone: "string" },
    );
  });
  push({ text: "}", tone: "plain" });
  blank();

  const edu = EDUCATION[0];
  push(
    { text: "EDUCATION: ", tone: "prop" },
    { text: "dict ", tone: "type" },
    { text: "= {", tone: "plain" },
  );
  push(
    { text: '    "university": ', tone: "prop" },
    { text: `"${edu.institution}"`, tone: "string" },
    { text: ",", tone: "plain" },
  );
  push(
    { text: '    "college": ', tone: "prop" },
    { text: `"${edu.college}"`, tone: "string" },
    { text: ",", tone: "plain" },
  );
  push(
    { text: '    "degree": ', tone: "prop" },
    { text: `"${edu.degree}"`, tone: "string" },
    { text: ",", tone: "plain" },
  );
  push(
    { text: '    "score": ', tone: "prop" },
    { text: `"${edu.score}"`, tone: "accent" },
    { text: ",", tone: "plain" },
  );
  push(
    { text: '    "period": ', tone: "prop" },
    { text: `"${edu.period}"`, tone: "string" },
  );
  push({ text: "}", tone: "plain" });
  blank();

  push(
    { text: "CERTIFICATIONS: ", tone: "prop" },
    { text: "list[str] ", tone: "type" },
    { text: "= [", tone: "plain" },
  );
  CERTIFICATIONS.forEach((cert) => {
    push({
      text: `    "${cert.title} — ${cert.institution} (${cert.period})",`,
      tone: "string",
    });
  });
  push({ text: "]", tone: "plain" });
  blank();

  push(
    { text: "LANGUAGES: ", tone: "prop" },
    { text: "tuple[str, ...] ", tone: "type" },
    { text: "= (", tone: "plain" },
    { text: LANGUAGES.map((l) => `"${l}"`).join(", "), tone: "string" },
    { text: ")", tone: "plain" },
  );
  push(
    { text: "PORTFOLIO_LINKS: ", tone: "prop" },
    { text: "dict[str, str] ", tone: "type" },
    { text: "= {", tone: "plain" },
  );
  push(
    { text: '    "pre_ai_hand_coded": ', tone: "prop" },
    { text: '"https://lokeshnaidu.pythonanywhere.com"', tone: "string" },
    { text: ",", tone: "plain" },
  );
  push(
    { text: '    "built_with_claude_code": ', tone: "prop" },
    { text: '"https://lokeshnaidu.in/"', tone: "string" },
  );
  push({ text: "}", tone: "plain" });

  return lines;
}

function buildArchitectureJsonLines(): CodeLine[] {
  const payload = {
    architect: SITE.name,
    role: SITE.role,
    location: SITE.location,
    contact: {
      email: SITE.email,
      phone: SITE.phone,
      github: "https://github.com/LokeshNaidu8",
      linkedin: "https://www.linkedin.com/in/lokeshwaran-naidu",
    },
    production_scale: {
      daily_ad_events: "1,000,000+ via AWS Kinesis/SQS",
      analytics_engine: "Apache Pinot (sub-second OLAP queries)",
      api_framework: "Django + Django REST Framework + FastAPI",
      databases: ["PostgreSQL", "MS-SQL", "MySQL", "Firebase", "Vector DBs"],
      leadership: "Managed 12-developer engineering squad at Mirats Insights",
    },
    engineering_philosophy: [
      "Hand-coded fundamentals first (pre-AI StackOverflow & debugging rigor)",
      "AI-accelerated delivery with Claude Code + strict manual architecture review",
      "Clean relational schemas, JWT enterprise security, automated Docker CI/CD",
    ],
  };

  const raw = JSON.stringify(payload, null, 2).split("\n");
  return raw.map((line) => {
    const match = line.match(/^(\s*)("[^"]+")(:\s*)(.*)$/);
    if (!match) {
      return [{ text: line, tone: "plain" }];
    }
    const [, indent, key, colon, rest] = match;
    const isStringVal = rest.startsWith('"');
    return [
      { text: indent, tone: "plain" },
      { text: key, tone: "prop" },
      { text: colon, tone: "plain" },
      { text: rest, tone: isStringVal ? "string" : "accent" },
    ];
  });
}

export function CodeResumeModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"python" | "json">("python");
  const [copied, setCopied] = useState(false);

  const pythonLines = useMemo(() => buildPythonResumeLines(), []);
  const jsonLines = useMemo(() => buildArchitectureJsonLines(), []);
  const activeLines = activeTab === "python" ? pythonLines : jsonLines;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Pause Lenis smooth scrolling & lock page scroll + bind Escape while desktop resume is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    pauseSmoothScroll();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      resumeSmoothScroll();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const handleCopy = async () => {
    const plainText = activeLines
      .map((line) => line.map((token) => token.text).join(""))
      .join("\n");
    try {
      await navigator.clipboard.writeText(plainText);
      triggerHaptic("success");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      triggerHaptic("error");
    }
  };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Lokesh Naidu Code-Formatted Desktop Resume"
          data-testid="code-resume-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-6 md:p-10"
        >
          {/* Dimmed studio spotlight backdrop highlighting ONLY the desktop monitor */}
          <button
            type="button"
            aria-label="Close desktop resume overlay"
            onClick={onClose}
            className="fixed inset-0 cursor-default bg-[#03050a]/88 backdrop-blur-md"
          />

          {/* Soft ambient monitor glow directly behind the desktop bezel */}
          <div
            aria-hidden
            className="pointer-events-none fixed left-1/2 top-1/2 h-[78vh] w-[min(92vw,1080px)] -translate-x-1/2 -translate-y-1/2 rounded-[36px] opacity-60 blur-3xl"
            style={{
              background:
                "radial-gradient(circle at 50% 40%, color-mix(in srgb, hsl(var(--ui-accent)) 34%, transparent), color-mix(in srgb, hsl(var(--ui-accent-2)) 18%, transparent) 55%, transparent 78%)",
            }}
          />

          {/* Highlighted 5K Desktop Monitor Frame */}
          <motion.div
            initial={{ opacity: 0, scale: 0.84, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.88, y: 18 }}
            transition={{ type: "spring", stiffness: 280, damping: 28 }}
            className="relative z-10 flex h-[min(86vh,760px)] w-full max-w-[1060px] flex-col overflow-hidden rounded-[24px] border-2 border-slate-500/45 bg-[#0a0f1c] text-slate-100 shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_40px_110px_-15px_rgba(0,0,0,0.92)]"
          >
            {/* Monitor Top Bezel & IDE Title Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0d1424] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden>
                  <span className="h-3 w-3 rounded-full bg-rose-500/90" />
                  <span className="h-3 w-3 rounded-full bg-amber-400/90" />
                  <span className="h-3 w-3 rounded-full bg-emerald-400/90" />
                </div>
                <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
                  <Monitor className="h-3.5 w-3.5 text-sky-400" />
                  <span className="font-semibold text-white">
                    {activeTab === "python" ? "lokesh_naidu.py" : "architecture.json"}
                  </span>
                  <span className="hidden text-slate-500 sm:inline">— Desktop Studio IDE</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="tactile-press inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-3 py-1.5 font-mono text-[11px] font-medium text-slate-200 transition-colors hover:border-sky-400/60 hover:text-white"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <ResumeDownloadLink
                  filename={SITE.resumeDownloadName}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 font-mono text-[11px] font-semibold text-accent-ink transition-opacity hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </ResumeDownloadLink>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("micro");
                    onClose();
                  }}
                  aria-label="Exit desktop resume view"
                  className="tactile-press inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-300 transition-colors hover:border-rose-400/60 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Exit</span>
                </button>
              </div>
            </div>

            {/* File Tabs Bar */}
            <div
              role="tablist"
              aria-label="Resume code files"
              className="flex items-center border-b border-slate-800/90 bg-[#0b1120] px-2 pt-1.5 sm:px-4"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "python"}
                onClick={() => {
                  triggerHaptic("micro");
                  setActiveTab("python");
                }}
                className={`tactile-press inline-flex items-center gap-2 rounded-t-lg border-t-2 px-3.5 py-2 font-mono text-xs transition-colors ${
                  activeTab === "python"
                    ? "border-sky-400 bg-[#0a0f1c] font-semibold text-white"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                <span>lokesh_naidu.py</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "json"}
                onClick={() => {
                  triggerHaptic("micro");
                  setActiveTab("json");
                }}
                className={`tactile-press inline-flex items-center gap-2 rounded-t-lg border-t-2 px-3.5 py-2 font-mono text-xs transition-colors ${
                  activeTab === "json"
                    ? "border-amber-400 bg-[#0a0f1c] font-semibold text-white"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <FileJson className="h-3.5 w-3.5 text-amber-400" />
                <span>architecture.json</span>
              </button>
            </div>

            {/* IDE Main Workspace: Explorer Sidebar + Scrollable Syntax-Highlighted Code */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <aside className="hidden w-52 shrink-0 flex-col justify-between border-r border-slate-800/80 bg-[#0b1120]/80 p-3.5 md:flex">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Workspace
                  </p>
                  <div className="mt-3 space-y-1 font-mono text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("micro");
                        setActiveTab("python");
                      }}
                      className={`tactile-press flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors ${
                        activeTab === "python"
                          ? "bg-sky-500/15 text-sky-300"
                          : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                      }`}
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                      <span>lokesh_naidu.py</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("micro");
                        setActiveTab("json");
                      }}
                      className={`tactile-press flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors ${
                        activeTab === "json"
                          ? "bg-amber-500/15 text-amber-300"
                          : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                      }`}
                    >
                      <FileJson className="h-3.5 w-3.5 shrink-0" />
                      <span>architecture.json</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 font-mono text-[10px] leading-relaxed text-slate-400">
                  <p className="font-semibold text-slate-200">Runtime Verified</p>
                  <p className="mt-1">5+ yrs Python &amp; Django</p>
                  <p>1M+ AWS Kinesis/SQS events/day</p>
                  <p>Mumbai University · 8.50 CGPI</p>
                </div>
              </aside>

              {/* Scrollable Code Editor */}
              <div
                data-scroll-prevent
                className="min-h-0 flex-1 overflow-auto bg-[#0a0f1c] px-3 py-4 font-mono text-[12px] leading-6 sm:px-5 sm:text-[13px]"
              >
                <div className="min-w-max">
                  {activeLines.map((tokens, idx) => (
                    <div
                      key={idx}
                      className="flex rounded px-1.5 transition-colors hover:bg-slate-800/40"
                    >
                      <span
                        aria-hidden
                        className="mr-4 w-7 shrink-0 select-none text-right text-slate-600"
                      >
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <code data-copyable="true" className="whitespace-pre">
                        {tokens.length === 0 ? (
                          "\u00A0"
                        ) : (
                          tokens.map((tok, tIdx) => (
                            <span key={tIdx} className={TONE_CLASSES[tok.tone]}>
                              {tok.text}
                            </span>
                          ))
                        )}
                      </code>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Monitor Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0d1424] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 sm:px-5">
              <div className="flex items-center gap-3">
                <span className="text-sky-400">
                  {activeTab === "python" ? "Python 3.12" : "JSON Schema"}
                </span>
                <span>UTF-8</span>
                <span className="hidden sm:inline">0 Errors · 0 Warnings</span>
              </div>
              <span>Press Esc or Exit to zoom back out</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
