import { NAV } from "./site";

export interface RouteMeta {
  href: string;
  index: string;
  keyHint: string;
  label: string;
  preview: string;
}

/**
 * Curated route metadata for the Kinetic Command Compass Navbar.
 * Concise, authentic descriptions grounded strictly in Lokesh Naidu's actual portfolio sections.
 */
export const NAVBAR_ROUTES: RouteMeta[] = [
  {
    href: "/",
    index: "01",
    keyHint: "1",
    label: NAV[0]?.label ?? "Home",
    preview: "Interactive 3D workstation & code-formatted resume",
  },
  {
    href: "/work",
    index: "02",
    keyHint: "2",
    label: NAV[1]?.label ?? "Work",
    preview: "AWS Kinesis/SQS pipelines, Django APIs & Unity builds",
  },
  {
    href: "/about",
    index: "03",
    keyHint: "3",
    label: NAV[2]?.label ?? "About Me",
    preview: "5+ years across SearchIQ, Jeena & Mirats Insights",
  },
  {
    href: "/connect",
    index: "04",
    keyHint: "4",
    label: NAV[3]?.label ?? "Connect Me",
    preview: "GitHub, LinkedIn, X, SoundCloud & direct reach",
  },
  {
    href: "/chai",
    index: "05",
    keyHint: "5",
    label: NAV[4]?.label ?? "Buy me a Chai",
    preview: "Interactive 3D Mumbai Tapri & steaming chai pour",
  },
];

/**
 * Computes normalized vertical scroll progress in [0, 1].
 * Safely handles short pages where scrollHeight <= innerHeight.
 */
export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  viewportHeight: number,
): number {
  const maxScroll = Math.max(0, scrollHeight - viewportHeight);
  if (maxScroll <= 1) return 0;
  return Math.min(1, Math.max(0, scrollY / maxScroll));
}

/**
 * Maps numeric shortcut keys ("1".."5") to the corresponding route href when the navbar deck is open.
 */
export function resolveShortcutRoute(key: string): string | null {
  const match = NAVBAR_ROUTES.find((r) => r.keyHint === key);
  return match ? match.href : null;
}

/**
 * Computes clamped magnetic offset in pixels for a pointer inside a circular trigger button.
 */
export function computeMagneticOffset(
  pointerX: number,
  pointerY: number,
  centerX: number,
  centerY: number,
  maxPullPx = 6,
): { x: number; y: number } {
  const dx = pointerX - centerX;
  const dy = pointerY - centerY;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return { x: 0, y: 0 };
  const pull = Math.min(maxPullPx, dist * 0.22);
  return {
    x: Number(((dx / dist) * pull).toFixed(2)),
    y: Number(((dy / dist) * pull).toFixed(2)),
  };
}
