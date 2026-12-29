import test from "node:test";
import assert from "node:assert/strict";
import { checkUpload, classifyMime, normaliseMime, buildStoragePath, isValidStoragePath, formatDuration, MB } from "../lib/media.ts";

const REL = "11111111-2222-3333-4444-555555555555";
const ME = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const FILE = "12345678-1234-1234-1234-123456789abc";

test("mime parameters are ignored (MediaRecorder reports codecs)", () => {
  assert.equal(normaliseMime("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(classifyMime("audio/webm;codecs=opus")?.kind, "audio");
});
test("supported types are accepted with the right extension", () => {
  assert.deepEqual(checkUpload("image/jpeg", 1000), { ok: true, kind: "image", mime: "image/jpeg", ext: "jpg" });
  assert.equal(checkUpload("video/quicktime", 5 * MB).ok, true);
  assert.equal(checkUpload("audio/mp4", 1000).ok, true);
});
test("unsupported or dangerous types are refused", () => {
  for (const bad of ["text/html", "application/pdf", "image/svg+xml", "application/x-msdownload", "", "image/"]) {
    assert.equal(checkUpload(bad, 1000).ok, false, bad);
  }
});
test("size limits are per kind and exact", () => {
  assert.equal(checkUpload("image/png", 15 * MB).ok, true);
  assert.equal(checkUpload("image/png", 15 * MB + 1).ok, false);
  assert.equal(checkUpload("video/mp4", 50 * MB).ok, true);
  assert.equal(checkUpload("video/mp4", 50 * MB + 1).ok, false);
  assert.equal(checkUpload("audio/webm", 0).ok, false);
  assert.equal(checkUpload("audio/webm", Number.NaN).ok, false);
});
test("storage paths are built and validated strictly", () => {
  const p = buildStoragePath(REL, ME, FILE, "jpg");
  assert.equal(isValidStoragePath(p, REL, ME), true);
  assert.equal(isValidStoragePath(p, REL, "ffffffff-bbbb-cccc-dddd-eeeeeeeeeeee"), false); // someone else's folder
  assert.equal(isValidStoragePath(`${REL}/${ME}/../x/${FILE}.jpg`, REL, ME), false);
  assert.equal(isValidStoragePath(`${REL}/${ME}/${FILE}.jpg/extra`, REL, ME), false);
  assert.equal(isValidStoragePath(`${REL}/${ME}/not-a-uuid.jpg`, REL, ME), false);
  assert.equal(isValidStoragePath(p, "not-a-uuid", ME), false);
});
test("durations read naturally", () => {
  assert.equal(formatDuration(0), "0:00");
  assert.equal(formatDuration(65.4), "1:05");
  assert.equal(formatDuration(-3), "0:00");
});
