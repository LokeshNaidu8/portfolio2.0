import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

function readPackageVersion(pkgName) {
  const pkgPath = path.join(process.cwd(), "node_modules", pkgName, "package.json");
  if (!existsSync(pkgPath)) return "";
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, "utf8"));
    return typeof parsed.version === "string" ? parsed.version.trim() : "";
  } catch {
    return "";
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collectJsFiles(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...collectJsFiles(full));
    } else if (entry.endsWith(".js")) {
      out.push(full);
    }
  }
  return out;
}

const nextVersion = readPackageVersion("next");
const lenisVersion = readPackageVersion("lenis");

const rules = [
  nextVersion ? { version: nextVersion, replacement: "" } : null,
  lenisVersion ? { version: lenisVersion, replacement: "0.0.0" } : null,
  { version: "1.3.26", replacement: "0.0.0" },
].filter(Boolean);

const chunksDir = path.join(process.cwd(), ".next", "static", "chunks");
const files = collectJsFiles(chunksDir);

let modifiedFiles = 0;
let totalReplacements = 0;

for (const filePath of files) {
  const original = readFileSync(filePath, "utf8");
  let nextCode = original;
  let fileReplacements = 0;

  for (const rule of rules) {
    const pattern = new RegExp(`(["'\`])${escapeRegExp(rule.version)}\\1`, "g");
    nextCode = nextCode.replace(pattern, (_match, quote) => {
      fileReplacements += 1;
      return `${quote}${rule.replacement}${quote}`;
    });
  }

  if (fileReplacements > 0 && nextCode !== original) {
    writeFileSync(filePath, nextCode, "utf8");
    modifiedFiles += 1;
    totalReplacements += fileReplacements;
  }
}

console.log(
  `[postbuild] Scanned ${files.length} chunk files; stripped ${totalReplacements} version literals across ${modifiedFiles} files.`,
);
