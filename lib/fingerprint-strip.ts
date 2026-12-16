/**
 * Pure string scrubbing helpers used by `scripts/strip-fingerprints.mjs` after `next build --webpack`.
 * Replaces exact quoted library version literals cleanly without altering JavaScript syntax.
 */

export interface StripRule {
  version: string;
  replacement: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function stripVersionLiteralsFromChunk(
  source: string,
  rules: readonly StripRule[],
): { code: string; replacements: number } {
  let code = source;
  let replacements = 0;

  for (const rule of rules) {
    const ver = rule.version.trim();
    if (!ver) continue;

    const escaped = escapeRegExp(ver);
    // Match exact double-quoted, single-quoted, or backtick-quoted string literals only
    const pattern = new RegExp(`(["'\`])${escaped}\\1`, "g");
    code = code.replace(pattern, (_match, quote: string) => {
      replacements += 1;
      return `${quote}${rule.replacement}${quote}`;
    });
  }

  return { code, replacements };
}
