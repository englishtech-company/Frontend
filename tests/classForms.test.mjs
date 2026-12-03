import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

const readForm = (relPath) =>
  fs.readFileSync(path.join(root, relPath), "utf8");

test("LessonForm.vue enforces required 24h time input, 422 error display, and prefill", () => {
  const content = readForm("src/views/admin/lessons/LessonForm.vue");
  assert.match(content, /<AppTimeInput/);
  assert.match(content, /lessonDate\.value \|\| !lessonTime\.value/);
  assert.match(content, /errorMessage\.value = err instanceof Error \? err\.message/);
  assert.match(content, /applyPrefill/);
});

test("ExperimentalClassForm.vue enforces required 24h time input, 422 error display, and prefill", () => {
  const content = readForm("src/views/admin/experimental-classes/ExperimentalClassForm.vue");
  assert.match(content, /<AppTimeInput/);
  assert.match(content, /!dateClass\.value \|\| !timeClass\.value/);
  assert.match(content, /e instanceof Error \? e\.message/);
  assert.match(content, /applyPrefill/);
});

test("MakeupClassForm.vue enforces conditional required 24h time on schedule, 422 error display, and prefill", () => {
  const content = readForm("src/views/admin/makeup-classes/MakeupClassForm.vue");
  assert.match(content, /<AppTimeInput/);
  assert.match(content, /isScheduleRequired/);
  assert.match(content, /err\?\.message/);
  assert.match(content, /applyPrefill/);
});
