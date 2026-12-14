import test from "node:test";
import assert from "node:assert/strict";
import {
  buildResumeHeaders,
  resolveResumeDisposition,
  RESUME_FILENAME,
  sanitizeResumeFilename,
} from "./resume-download";

test("sanitizeResumeFilename preserves safe PDF names and strips unsafe characters", () => {
  assert.equal(sanitizeResumeFilename(RESUME_FILENAME), "Lokesh_Naidu_Resume.pdf");
  assert.equal(sanitizeResumeFilename('my "bad"/name'), "my__bad__name.pdf");
  assert.equal(sanitizeResumeFilename("..."), RESUME_FILENAME);
});

test("resolveResumeDisposition defaults to attachment and accepts inline", () => {
  assert.equal(resolveResumeDisposition(null), "attachment");
  assert.equal(resolveResumeDisposition("attachment"), "attachment");
  assert.equal(resolveResumeDisposition("unknown"), "attachment");
  assert.equal(resolveResumeDisposition("inline"), "inline");
});

test("buildResumeHeaders sets application/pdf, Content-Disposition, and byte length", () => {
  const attachment = buildResumeHeaders(59831, "attachment", RESUME_FILENAME);
  assert.equal(attachment["Content-Type"], "application/pdf");
  assert.equal(
    attachment["Content-Disposition"],
    'attachment; filename="Lokesh_Naidu_Resume.pdf"',
  );
  assert.equal(attachment["Content-Length"], "59831");
  assert.equal(attachment["X-Content-Type-Options"], "nosniff");

  const inline = buildResumeHeaders(59831, "inline");
  assert.equal(
    inline["Content-Disposition"],
    'inline; filename="Lokesh_Naidu_Resume.pdf"',
  );
});
