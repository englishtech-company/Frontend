import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

const readSrc = (relPath) =>
  fs.readFileSync(path.join(root, relPath), "utf8");

test("TeacherScheduleView.vue implements reactive teacher/type filters and America/Fortaleza timezone", () => {
  const view = readSrc("src/views/admin/teacher-schedules/TeacherScheduleView.vue");

  assert.match(view, /const TIMEZONE = "America\/Fortaleza"/);
  assert.match(view, /timeZone:\s*TIMEZONE/);
  assert.match(view, /getTeacherSchedulePlucks/);
  assert.match(view, /<MultiSelect/);
  assert.match(view, /Todos os professores/);
  assert.match(view, /ts-teachers-list/);
  assert.match(view, /\[selectedTeacherIds,\s*selectedType\]/);
  assert.match(view, /listTeacherSchedules\(\{/);
  assert.match(view, /timeGridDay/);
  assert.match(view, /timeGridWeek/);
  assert.match(view, /dayGridMonth/);
});

test("TeacherScheduleView.vue displays class type legends without internal/external split and shows quick details links", () => {
  const view = readSrc("src/views/admin/teacher-schedules/TeacherScheduleView.vue");

  assert.match(view, /Aula Experimental/);
  assert.match(view, /Aula VIP/);
  assert.match(view, /Aula em Grupo/);
  assert.match(view, /Reposição/);
  assert.doesNotMatch(view, /Aula interna/);
  assert.doesNotMatch(view, /Evento externo/);
  assert.match(view, /selectedEvent\.google_html_link/);
  assert.match(view, /selectedEvent\.meet_url/);
});

test("TeacherScheduleView.vue opens ExperimentalClassForm pre-filled with teacher_id, date, and time on free slot click", () => {
  const view = readSrc("src/views/admin/teacher-schedules/TeacherScheduleView.vue");
  const form = readSrc("src/views/admin/experimental-classes/ExperimentalClassForm.vue");

  assert.match(view, /path:\s*"\/experimental-classes\/create"/);
  assert.match(view, /date:\s*dateStr\.slice\(0,\s*10\)/);
  assert.match(view, /query\.time\s*=\s*dateStr\.slice\(11,\s*16\)/);
  assert.match(view, /openExperimentalShortcut\(info\.dateStr\)/);
  assert.match(view, /openExperimentalShortcut\(info\.startStr\)/);
  assert.match(view, /query\.teacher_id\s*=\s*String\(selectedTeacherIds\.value\[0\]\)/);

  assert.match(form, /route\.query\.teacher_id/);
  assert.match(form, /route\.query\.date/);
  assert.match(form, /route\.query\.time/);
});

test("RBAC permissions and /calendar route are configured for consolidated TeacherScheduleView", () => {
  const access = readSrc("src/lib/permissions/access.ts");
  const routes = readSrc("src/router/pedagogico.routes.ts");
  const menu = readSrc("src/layouts/Menu.ts");

  assert.match(access, /teacherSchedules:\s*\{\s*view:\s*"teacher-schedules\.view"/);
  assert.match(access, /path\.startsWith\("\/calendar"\)/);

  assert.match(routes, /path:\s*"\/calendar"/);
  assert.match(routes, /TeacherScheduleView\.vue/);
  assert.match(routes, /path:\s*"\/teacher-schedules",\s*redirect:\s*"\/calendar"/);

  assert.doesNotMatch(menu, /Agenda Professores/);
});
