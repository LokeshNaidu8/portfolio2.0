/**
 * Pure algorithmic text-cipher generator for crisp hover scramble interactions.
 * Preserves whitespace and punctuation so text never shifts layout width during hover.
 */

export const CIPHER_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_";

export function buildCipherFrame(
  original: string,
  progress: number,
  tickSeed: number,
  alphabet = CIPHER_ALPHABET,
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

    const glyphIdx = Math.abs((i * 17 + tickSeed * 31) % alphabet.length);
    const glyph = alphabet[glyphIdx];
    out += ch === ch.toLowerCase() ? glyph.toLowerCase() : glyph;
  }

  return out;
}
