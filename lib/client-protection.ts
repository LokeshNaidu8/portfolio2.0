/**
 * Client-side automation/headless detection, shortcut interception rules,
 * and runtime-only design system CSS injected via `document.adoptedStyleSheets`.
 */

export interface ClientEnvironmentSignals {
  webdriver?: boolean;
  outerWidth?: number;
  outerHeight?: number;
  userAgent?: string;
}

const HEADLESS_UA_PATTERN =
  /HeadlessChrome|Playwright|Puppeteer|Selenium|PhantomJS|ClaudeBot|Claude-Web|Anthropic-AI|GPTBot|PerplexityBot/i;

export function detectAutomatedClient(signals: ClientEnvironmentSignals): boolean {
  if (signals.webdriver === true) {
    return true;
  }

  if (
    typeof signals.outerWidth === "number" &&
    typeof signals.outerHeight === "number" &&
    signals.outerWidth === 0 &&
    signals.outerHeight === 0
  ) {
    return true;
  }

  if (signals.userAgent && HEADLESS_UA_PATTERN.test(signals.userAgent)) {
    return true;
  }

  return false;
}

export interface ShortcutKeyEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

export const INSPECTION_TOAST_MESSAGE =
  "Crafted with Masala Chai by Lokesh Naidu — source inspection disabled.";

/**
 * Intercepts source/save/devtools inspection shortcuts without interfering with
 * normal typing, scrolling, clicking, copy/paste, or Cmd/Ctrl+K navigation.
 */
export function shouldBlockInspectionShortcut(event: ShortcutKeyEventLike): boolean {
  const key = event.key.toLowerCase();
  const hasPrimaryModifier = Boolean(event.ctrlKey || event.metaKey);

  if (key === "f12") {
    return true;
  }

  if (!hasPrimaryModifier) {
    return false;
  }

  // Ctrl/Cmd + S or Ctrl/Cmd + U (without Shift/Alt)
  if (!event.shiftKey && !event.altKey && (key === "s" || key === "u")) {
    return true;
  }

  // Ctrl/Cmd + Shift + I / J / C
  if (event.shiftKey && (key === "i" || key === "j" || key === "c")) {
    return true;
  }

  // macOS Option + Cmd + I / J / C
  if (event.metaKey && event.altKey && (key === "i" || key === "j" || key === "c")) {
    return true;
  }

  return false;
}

export const PRODUCTION_SELECTION_CSS = `
/* Selective user-select protection: non-selectable decorative/3D UI, selectable copy targets */
canvas,
.interactive-card,
header,
nav,
button,
.eyebrow,
[data-no-select="true"] {
  user-select: none;
  -webkit-user-select: none;
}

input,
textarea,
select,
[contenteditable="true"],
code,
pre,
[data-copyable="true"],
a[href^="mailto:"],
a[href^="tel:"] {
  user-select: text !important;
  -webkit-user-select: text !important;
}
`;

/**
 * Core portfolio theme tokens, glassmorphism, animations, and custom cursor surfaces
 * without restrictive user-select locks (used cleanly during development/AI Studio preview).
 */
export const DESIGN_SYSTEM_BASE_CSS = `
:root {
  --ui-bg: 18 24% 98%;
  --ui-surface: 0 0% 100%;
  --ui-line: 18 16% 87%;
  --ui-ink: 220 22% 11%;
  --ui-muted: 220 11% 41%;
  --ui-accent: 18 88% 51%;
  --ui-accent-2: 220 84% 50%;
  --ui-accent-3: 156 80% 43%;
  --ui-accent-ink: 0 0% 100%;
  --ui-accent-text: 18 88% 40%;
}

.dark {
  --ui-bg: 228 24% 4%;
  --ui-surface: 226 20% 8%;
  --ui-line: 224 16% 18%;
  --ui-ink: 210 20% 96%;
  --ui-muted: 220 12% 66%;
  --ui-accent: 190 88% 54%;
  --ui-accent-2: 34 92% 54%;
  --ui-accent-3: 318 78% 58%;
  --ui-accent-ink: 228 30% 6%;
  --ui-accent-text: 190 92% 66%;
}

::selection {
  background: hsl(var(--ui-accent));
  color: hsl(var(--ui-accent-ink));
}

:focus-visible {
  outline: 2px solid hsl(var(--ui-accent));
  outline-offset: 3px;
  border-radius: 4px;
}

@media (pointer: fine) {
  .custom-cursor,
  .custom-cursor * {
    cursor: none !important;
  }

  .custom-cursor input[type="text"],
  .custom-cursor input[type="email"],
  .custom-cursor input[type="search"],
  .custom-cursor input[type="url"],
  .custom-cursor input[type="password"],
  .custom-cursor input[type="tel"],
  .custom-cursor input[type="number"],
  .custom-cursor input:not([type]),
  .custom-cursor textarea,
  .custom-cursor [contenteditable="true"] {
    cursor: text !important;
  }
}

.cursor-ring-surface {
  position: relative;
  border: 1px solid hsl(var(--ui-ink) / 0.34);
  background: hsl(var(--ui-surface) / 0.14);
  box-shadow:
    0 0 18px -4px hsl(var(--ui-accent) / 0.24),
    inset 0 0 10px -2px hsl(var(--ui-accent) / 0.12);
  transition:
    border-radius 220ms cubic-bezier(0.16, 1, 0.3, 1),
    border-color 220ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 220ms cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 220ms cubic-bezier(0.16, 1, 0.3, 1),
    backdrop-filter 220ms cubic-bezier(0.16, 1, 0.3, 1);
}

.cursor-ring-surface[data-shape="circle"] {
  width: 32px;
  height: 32px;
  border-radius: 9999px;
}

.cursor-ring-surface[data-shape="square"] {
  width: 30px;
  height: 30px;
  border-radius: 5px;
}

.cursor-ring-surface[data-shape="triangle"] {
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.cursor-ring-surface[data-mode="interactive"]:not([data-shape="triangle"]) {
  border-color: hsl(var(--ui-accent) / 0.78);
  background: hsl(var(--ui-accent) / 0.12);
  box-shadow:
    0 0 24px -4px hsl(var(--ui-accent) / 0.42),
    inset 0 0 12px -2px hsl(var(--ui-accent) / 0.2);
}

.cursor-ring-surface[data-mode="highlight"]:not([data-shape="triangle"]) {
  border-color: hsl(var(--ui-accent) / 0.62);
  background: radial-gradient(
    circle at 35% 35%,
    hsl(var(--ui-accent) / 0.16),
    hsl(var(--ui-accent-2) / 0.09) 62%,
    hsl(var(--ui-surface) / 0.05) 100%
  );
  backdrop-filter: blur(4px) saturate(135%);
  -webkit-backdrop-filter: blur(4px) saturate(135%);
  box-shadow:
    0 0 28px -4px hsl(var(--ui-accent) / 0.34),
    inset 0 0 14px -2px hsl(var(--ui-accent) / 0.2);
}

.cursor-ring-surface[data-mode="label"]:not([data-shape="triangle"]) {
  border-color: hsl(var(--ui-accent) / 0.72);
  background: hsl(var(--ui-surface) / 0.78);
  backdrop-filter: blur(8px) saturate(150%);
  -webkit-backdrop-filter: blur(8px) saturate(150%);
  box-shadow:
    0 10px 28px -10px hsl(0 0% 0% / 0.42),
    0 0 22px -4px hsl(var(--ui-accent) / 0.38),
    inset 0 1px 0 hsl(0 0% 100% / 0.25);
}

.cursor-triangle-fill {
  clip-path: polygon(50% 4%, 89.84% 73%, 10.16% 73%);
  background: hsl(var(--ui-surface) / 0.16);
  transition:
    background-color 220ms cubic-bezier(0.16, 1, 0.3, 1),
    backdrop-filter 220ms cubic-bezier(0.16, 1, 0.3, 1);
}

.cursor-ring-surface[data-mode="interactive"] .cursor-triangle-fill {
  background: hsl(var(--ui-accent) / 0.14);
}

.cursor-ring-surface[data-mode="highlight"] .cursor-triangle-fill {
  background: radial-gradient(
    circle at 50% 50%,
    hsl(var(--ui-accent) / 0.18),
    hsl(var(--ui-accent-2) / 0.1) 64%,
    hsl(var(--ui-surface) / 0.06) 100%
  );
  backdrop-filter: blur(4px) saturate(135%);
  -webkit-backdrop-filter: blur(4px) saturate(135%);
}

.cursor-ring-surface[data-mode="label"] .cursor-triangle-fill {
  background: hsl(var(--ui-surface) / 0.78);
  backdrop-filter: blur(8px) saturate(150%);
  -webkit-backdrop-filter: blur(8px) saturate(150%);
}

.cursor-triangle-stroke {
  stroke: hsl(var(--ui-ink) / 0.38);
  filter: drop-shadow(0 0 5px hsl(var(--ui-accent) / 0.32));
  transition:
    stroke 220ms cubic-bezier(0.16, 1, 0.3, 1),
    filter 220ms cubic-bezier(0.16, 1, 0.3, 1);
}

.cursor-ring-surface[data-mode="interactive"] .cursor-triangle-stroke {
  stroke: hsl(var(--ui-accent) / 0.82);
  filter: drop-shadow(0 0 8px hsl(var(--ui-accent) / 0.48));
}

.cursor-ring-surface[data-mode="highlight"] .cursor-triangle-stroke {
  stroke: hsl(var(--ui-accent) / 0.68);
  filter: drop-shadow(0 0 9px hsl(var(--ui-accent) / 0.44));
}

.cursor-ring-surface[data-mode="label"] .cursor-triangle-stroke {
  stroke: hsl(var(--ui-accent) / 0.76);
  filter: drop-shadow(0 0 8px hsl(var(--ui-accent) / 0.45));
}

.v2-mesh-bg {
  background-image:
    radial-gradient(600px circle at 12% 8%, hsl(var(--ui-accent) / 0.13), transparent 62%),
    radial-gradient(540px circle at 88% 12%, hsl(var(--ui-accent-2) / 0.12), transparent 60%),
    radial-gradient(520px circle at 52% 92%, hsl(var(--ui-accent-3) / 0.09), transparent 65%);
}

@keyframes shimmerFlow {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}

.text-gradient-shimmer {
  background-image: linear-gradient(
    115deg,
    hsl(var(--ui-accent)),
    hsl(var(--ui-accent-2)),
    hsl(var(--ui-accent-3)),
    hsl(var(--ui-accent))
  );
  background-size: 240% 240%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: shimmerFlow 7s ease infinite;
}

@keyframes marqueeScroll {
  0% { transform: translate3d(0, 0, 0); }
  100% { transform: translate3d(-50%, 0, 0); }
}

.marquee-track {
  animation: marqueeScroll 58s linear infinite;
  will-change: transform;
}

.glass-nav {
  background: hsl(var(--ui-surface) / 0.84);
  backdrop-filter: blur(10px) saturate(150%);
  -webkit-backdrop-filter: blur(10px) saturate(150%);
  transform: translateZ(0);
  border: 1px solid hsl(var(--ui-line) / 0.9);
  box-shadow:
    0 14px 36px -14px hsl(var(--ui-ink) / 0.14),
    0 4px 12px -4px hsl(var(--ui-accent) / 0.12),
    inset 0 1px 0 hsl(0 0% 100% / 0.55);
}

.dark .glass-nav {
  background: hsl(var(--ui-surface) / 0.86);
  border-color: hsl(var(--ui-line) / 0.85);
  box-shadow:
    0 18px 42px -12px hsl(0 0% 0% / 0.55),
    0 4px 16px -4px hsl(var(--ui-accent) / 0.18),
    inset 0 1px 0 hsl(0 0% 100% / 0.09);
}

.glass-nav-panel {
  will-change: transform, opacity;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  contain: layout style;
}

.nav-compass-deck {
  background-image: radial-gradient(
    260px circle at var(--ui-mx, 85%) var(--ui-my, 18%),
    hsl(var(--ui-accent) / 0.14),
    hsl(var(--ui-accent-2) / 0.06) 45%,
    transparent 74%
  );
}

.dark .nav-compass-deck {
  background-image: radial-gradient(
    280px circle at var(--ui-mx, 85%) var(--ui-my, 18%),
    hsl(var(--ui-accent) / 0.22),
    hsl(var(--ui-accent-2) / 0.1) 45%,
    transparent 74%
  );
}

.nav-slot-label {
  display: grid;
  overflow: hidden;
  line-height: 1.25;
}

.nav-slot-label > span {
  grid-area: 1 / 1;
  transition: transform 210ms cubic-bezier(0.16, 1, 0.3, 1);
  will-change: transform;
}

.nav-slot-label > span:last-child {
  transform: translate3d(0, 112%, 0);
}

.group:hover .nav-slot-label > span:first-child,
.group:focus-visible .nav-slot-label > span:first-child {
  transform: translate3d(0, -112%, 0);
}

.group:hover .nav-slot-label > span:last-child,
.group:focus-visible .nav-slot-label > span:last-child {
  transform: translate3d(0, 0, 0);
}

.kinetic-underline {
  position: relative;
  display: inline-flex;
  align-items: center;
}

@keyframes idle-pill-ripple {
  0% {
    transform: scale(1);
    opacity: 0.72;
  }
  100% {
    transform: scale(1.42, 1.85);
    opacity: 0;
  }
}

.idle-pill-ripple {
  animation: idle-pill-ripple 680ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  will-change: transform, opacity;
}

.kinetic-underline::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -2px;
  height: 1.5px;
  border-radius: 9999px;
  background-image: linear-gradient(90deg, hsl(var(--ui-accent)), hsl(var(--ui-accent-2)), hsl(var(--ui-accent-3)));
  transform: scaleX(0);
  transform-origin: right center;
  transition: transform 280ms cubic-bezier(0.16, 1, 0.3, 1);
  will-change: transform;
}

.kinetic-underline:hover::after,
.kinetic-underline:focus-visible::after {
  transform: scaleX(1);
  transform-origin: left center;
}

.hue-rail {
  background-image: linear-gradient(
    to right,
    hsl(0 86% 56%),
    hsl(45 90% 54%),
    hsl(90 78% 48%),
    hsl(135 76% 46%),
    hsl(180 80% 46%),
    hsl(225 86% 56%),
    hsl(270 84% 58%),
    hsl(315 84% 56%),
    hsl(360 86% 56%)
  );
}

.softness-rail {
  background-image: linear-gradient(
    to right,
    hsl(var(--ui-hue, 18) 35% 54%),
    hsl(var(--ui-hue, 18) 95% 52%)
  );
}

.curtain-panel {
  transform: scaleY(0);
  transform-origin: bottom;
  will-change: transform;
}

.tactile-press {
  transition-property: scale, transform;
  transition-duration: 120ms;
  transition-timing-function: cubic-bezier(0.22, 1.4, 0.36, 1);
}

.tactile-press:active:not(:disabled):not([aria-disabled="true"]) {
  scale: 0.96;
}

@media (prefers-reduced-motion: reduce) {
  .text-gradient-shimmer,
  .marquee-track {
    animation: none;
  }
  .glass-nav-panel,
  .glass-nav-panel *,
  .nav-slot-label > span,
  .kinetic-underline::after,
  .tactile-press {
    transition: none !important;
  }
  .tactile-press:active:not(:disabled):not([aria-disabled="true"]) {
    scale: 1 !important;
  }
}
`;

/**
 * Full runtime CSS bundle injected via `adoptedStyleSheets` in production
 * (design tokens, animations, cursor surfaces, and selective user-select rules).
 */
export const PROTECTED_RUNTIME_CSS = `${DESIGN_SYSTEM_BASE_CSS}\n${PRODUCTION_SELECTION_CSS}`;
