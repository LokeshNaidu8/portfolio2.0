/**
 * Pure algorithmic text-cipher generator for crisp hover scramble interactions.
 * Preserves whitespace, punctuation, and character advance-width class so text
 * never wraps onto a new line or shifts container width during hover/tap scramble.
 */

export const CIPHER_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const NARROW_LOWER = "iljftr1";
const SLIM_LOWER = "ceszvkrx7";
const MEDIUM_LOWER = "abdgnhopqru234579";
const WIDE_LOWER = "mwnuhk";

const NARROW_UPPER = "IJLT17";
const MEDIUM_UPPER = "ABCDEFGHKNOPQRSTUVXYZ2345679";
const WIDE_UPPER = "MWHO08";

function pickWidthMatchedPool(ch: string): string {
  if (ch >= "a" && ch <= "z") {
    if ("iljftr".includes(ch)) return NARROW_LOWER;
    if ("ceszvkrxy".includes(ch)) return SLIM_LOWER;
    if ("mw".includes(ch)) return WIDE_LOWER;
    return MEDIUM_LOWER;
  }
  if (ch >= "A" && ch <= "Z") {
    if ("IJLTF".includes(ch)) return NARROW_UPPER;
    if ("MW".includes(ch)) return WIDE_UPPER;
    return MEDIUM_UPPER;
  }
  if (ch === "1") return NARROW_UPPER;
  return "023456789";
}

export function buildCipherFrame(
  original: string,
  progress: number,
  tickSeed: number,
  alphabet?: string,
): string {
  const clamped = Math.min(1, Math.max(0, progress));
  if (clamped >= 1) return original;

  const len = original.length;
  const resolvedCount = Math.floor(clamped * len);
  let out = "";

  for (let i = 0; i < len; i++) {
    const ch = original[i];
    // Preserve spaces & punctuation so word wrapping and line metrics stay rock-solid
    if (!/[A-Za-z0-9]/.test(ch)) {
      out += ch;
      continue;
    }

    if (i < resolvedCount) {
      out += ch;
      continue;
    }

    if (alphabet) {
      const glyphIdx = Math.abs((i * 17 + tickSeed * 31) % alphabet.length);
      const glyph = alphabet[glyphIdx];
      out += ch === ch.toLowerCase() ? glyph.toLowerCase() : glyph;
      continue;
    }

    const pool = pickWidthMatchedPool(ch);
    let glyphIdx = Math.abs((i * 17 + tickSeed * 31) % pool.length);
    if (pool[glyphIdx] === ch && pool.length > 1) {
      glyphIdx = (glyphIdx + 1) % pool.length;
    }
    out += pool[glyphIdx];
  }

  return out;
}
