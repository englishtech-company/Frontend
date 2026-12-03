<script lang="ts" setup>
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import FullCalendar from "@fullcalendar/vue3";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { DateClickArg } from "@fullcalendar/interaction";
import ptBrLocale from "@fullcalendar/core/locales/pt-br";
import type {
  CalendarApi,
  CalendarOptions,
  DateSelectArg,
  DatesSetArg,
  EventClickArg,
  EventInput,
} from "@fullcalendar/core";
import GoogleCalendarAccount from "@/components/admin/calendar/GoogleCalendarAccount.vue";
import FilterField from "@/components/ui/FilterField.vue";
import FilterPanel from "@/components/ui/FilterPanel.vue";
import MultiSelect from "@/components/ui/MultiSelect.vue";
import SingleSelect from "@/components/ui/SingleSelect.vue";
import type { SelectOption } from "@/components/ui/select.types";
import { usePermissions } from "@/composables/usePermissions";
import { notify } from "@/lib/actionNotification";
import {
  getTeacherSchedulePlucks,
  listTeacherSchedules,
  type TeacherScheduleEvent,
} from "@/lib/teacherSchedules";

type CalendarViewMode = "timeGridDay" | "timeGridWeek" | "dayGridMonth";

const TIMEZONE = "America/Fortaleza";

const TEACHER_PALETTE = [
  { bg: "#e8f0fe", border: "#1a73e8", text: "#174ea6" },
  { bg: "#e6f4ea", border: "#1e8e3e", text: "#137333" },
  { bg: "#fef7e0", border: "#f9ab00", text: "#b06000" },
  { bg: "#fce8e6", border: "#d93025", text: "#a50e0e" },
  { bg: "#f3e8fd", border: "#9334e6", text: "#681da8" },
  { bg: "#e4f7fb", border: "#12b5cb", text: "#007b83" },
  { bg: "#fde7f3", border: "#e52592", text: "#9c166b" },
  { bg: "#eef2ff", border: "#4f46e5", text: "#3730a3" },
];

const TYPE_LABELS: Record<string, string> = {
  experimental_class: "Aula Experimental",
  individual_lesson: "Aula VIP",
  group_lesson: "Aula em Grupo",
  makeup_lesson: "Reposição",
  google_event: "Google Calendar",
};

const CLASS_TYPE_LEGEND = [
  { key: "experimental_class", label: "Aula Experimental", color: "#f9ab00" },
  { key: "individual_lesson", label: "Aula VIP", color: "#9334e6" },
  { key: "group_lesson", label: "Aula em Grupo", color: "#1e8e3e" },
  { key: "makeup_lesson", label: "Reposição", color: "#1a73e8" },
];

const route = useRoute();
const router = useRouter();
const {
  canViewTeacherSchedules,
  canCreateLessons,
  canCreateExperimentalClasses,
} = usePermissions();

const calendarRef = ref<InstanceType<typeof FullCalendar> | null>(null);
const calendarApi = shallowRef<CalendarApi | null>(null);

const events = ref<TeacherScheduleEvent[]>([]);
const loading = ref(false);
const error = ref("");
const currentTitle = ref("");
const currentView = ref<CalendarViewMode>("timeGridWeek");
const currentRange = shallowRef<{ start: string; end: string } | null>(null);

const selectedTeacherIds = ref<(string | number)[]>([]);
const selectedType = ref<string | null>(null);
const teacherOptions = ref<SelectOption[]>([]);
const typeOptions = ref<SelectOption[]>([
  { value: "", label: "Todos os tipos" },
  { value: "experimental_class", label: "Aula Experimental" },
  { value: "individual_lesson", label: "Aula VIP" },
  { value: "group_lesson", label: "Aula em Grupo" },
  { value: "makeup_lesson", label: "Reposição" },
  { value: "google_event", label: "Google Calendar" },
]);

const selectedEvent = ref<TeacherScheduleEvent | null>(null);
let fetchSequence = 0;

function getTeacherColor(teacherId: number | null | undefined) {
  if (!teacherId) {
    return { bg: "#f1f5f9", border: "#64748b", text: "#334155" };
  }
  const index = Math.abs(teacherId) % TEACHER_PALETTE.length;
  return TEACHER_PALETTE[index];
}

function formatApiDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function formatApiTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "09";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function formatEventPeriod(event: TeacherScheduleEvent): string {
  if (!event.start) return "—";
  if (event.all_day) {
    return `${event.start} (Dia inteiro)`;
  }

  const startDate = new Date(event.start);
  const endDate = event.end ? new Date(event.end) : null;

  const dateFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const timeFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  if (endDate && !Number.isNaN(endDate.getTime())) {
    return `${dateFmt.format(startDate)} · ${timeFmt.format(startDate)} – ${timeFmt.format(endDate)}`;
  }

  return `${dateFmt.format(startDate)} · ${timeFmt.format(startDate)}`;
}

const selectedTeacherIdSet = computed(
  () => new Set(selectedTeacherIds.value.map((id) => Number(id)).filter(Number.isFinite))
);

const teacherBadges = computed(() =>
  teacherOptions.value.map((opt) => {
    const id = Number(opt.value);
    return {
      id,
      value: opt.value,
      label: opt.label,
      color: getTeacherColor(id),
      active: selectedTeacherIdSet.value.has(id),
    };
  })
);

const visibleEvents = computed(() => {
  if (selectedTeacherIdSet.value.size === 0) {
    return events.value;
  }

  return events.value.filter(
    (item) => item.teacher_id !== null && selectedTeacherIdSet.value.has(item.teacher_id)
  );
});

const calendarEvents = computed<EventInput[]>(() =>
  visibleEvents.value.map((item) => {
    const color = getTeacherColor(item.teacher_id);

    return {
      id: item.id,
      title: item.title,
      start: item.start ?? undefined,
      end: item.end ?? undefined,
      allDay: item.all_day,
      backgroundColor: color.bg,
      borderColor: color.border,
      textColor: color.text,
      classNames: ["ts-event"],
      extendedProps: { schedule: item },
    };
  })
);

const calendarOptions = computed<CalendarOptions>(() => ({
  plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
  locales: [ptBrLocale],
  locale: "pt-br",
  timeZone: TIMEZONE,
  headerToolbar: false as const,
  initialView: currentView.value,
  events: calendarEvents.value,
  editable: false,
  selectable: canCreateExperimentalClasses.value,
  selectMirror: true,
  dayMaxEvents: 4,
  height: "auto",
  slotMinTime: "06:00:00",
  slotMaxTime: "24:00:00",
  slotDuration: "00:30:00",
  scrollTime: "08:00:00",
  allDaySlot: true,
  nowIndicator: true,
  firstDay: 0,
  eventTimeFormat: {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  },
  slotLabelFormat: {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  },
  dayHeaderFormat: {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    omitCommas: true,
  },
  datesSet: handleDatesSet,
  eventClick: handleEventClick,
  dateClick: handleDateClick,
  select: handleDateSelect,
}));

function getApi(): CalendarApi | null {
  return calendarRef.value?.getApi() ?? calendarApi.value;
}

function changeView(mode: CalendarViewMode) {
  currentView.value = mode;
  getApi()?.changeView(mode);
}

function navigatePrev() {
  getApi()?.prev();
}

function navigateNext() {
  getApi()?.next();
}

function navigateToday() {
  getApi()?.today();
}

async function handleDatesSet(info: DatesSetArg) {
  calendarApi.value = info.view.calendar;
  currentTitle.value = info.view.title;
  currentView.value = info.view.type as CalendarViewMode;

  const startStr = info.startStr.slice(0, 10);
  const endStr = info.endStr.slice(0, 10);

  const sameRange =
    currentRange.value !== null &&
    currentRange.value.start === startStr &&
    currentRange.value.end === endStr;

  currentRange.value = { start: startStr, end: endStr };

  if (!sameRange) {
    await fetchSchedules(startStr, endStr);
  }
}

function handleEventClick(info: EventClickArg) {
  const schedule = info.event.extendedProps?.schedule as TeacherScheduleEvent | undefined;
  if (schedule) {
    selectedEvent.value = schedule;
  }
}

function openExperimentalShortcut(dateStr: string) {
  if (!canCreateExperimentalClasses.value || !dateStr) {
    return;
  }

  const query: Record<string, string> = {
    date: dateStr.slice(0, 10),
  };

  if (dateStr.length >= 16 && dateStr.includes("T")) {
    query.time = dateStr.slice(11, 16);
  }

  if (selectedTeacherIds.value.length === 1) {
    query.teacher_id = String(selectedTeacherIds.value[0]);
  }

  void router.push({
    path: "/experimental-classes/create",
    query,
  });
}

function handleDateClick(info: DateClickArg) {
  openExperimentalShortcut(info.dateStr);
}

function handleDateSelect(info: DateSelectArg) {
  openExperimentalShortcut(info.startStr);
}

async function loadPlucks() {
  try {
    const plucks = await getTeacherSchedulePlucks();
    teacherOptions.value = Object.entries(plucks.teachers ?? {}).map(([value, label]) => ({
      value,
      label,
    }));

    if (plucks.types && Object.keys(plucks.types).length > 0) {
      typeOptions.value = [
        { value: "", label: "Todos os tipos" },
        ...Object.entries(plucks.types).map(([value, label]) => ({
          value,
          label,
        })),
      ];
    }
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : "Erro ao carregar filtros da agenda.";
  }
}

async function fetchSchedules(start: string, end: string) {
  if (!canViewTeacherSchedules.value) return;

  const seq = ++fetchSequence;
  loading.value = true;
  error.value = "";

  try {
    const teacherId =
      selectedTeacherIds.value.length === 1
        ? Number(selectedTeacherIds.value[0])
        : undefined;
    const type =
      selectedType.value && selectedType.value !== ""
        ? selectedType.value
        : undefined;

    const data = await listTeacherSchedules({
      start,
      end,
      ...(teacherId !== undefined && Number.isFinite(teacherId) ? { teacherId } : {}),
      ...(type ? { type } : {}),
    });

    if (seq !== fetchSequence) return;
    events.value = data;
  } catch (e) {
    if (seq !== fetchSequence) return;
    events.value = [];
    const message =
      e instanceof Error
        ? e.message
        : "Não foi possível carregar a agenda consolidada.";
    error.value = message;
    notify.error(message);
  } finally {
    if (seq === fetchSequence) {
      loading.value = false;
    }
  }
}

function refreshSchedules() {
  if (currentRange.value) {
    void fetchSchedules(currentRange.value.start, currentRange.value.end);
  }
}

function toggleTeacherBadge(value: string | number) {
  const strVal = String(value);
  const exists = selectedTeacherIds.value.some((item) => String(item) === strVal);

  if (exists) {
    selectedTeacherIds.value = selectedTeacherIds.value.filter(
      (item) => String(item) !== strVal
    );
  } else {
    selectedTeacherIds.value = [...selectedTeacherIds.value, strVal];
  }
}

function clearFilters() {
  selectedTeacherIds.value = [];
  selectedType.value = "";
}

watch(
  [selectedTeacherIds, selectedType],
  () => {
    if (currentRange.value) {
      void fetchSchedules(currentRange.value.start, currentRange.value.end);
    }
  },
  { deep: true }
);

watch(
  () => route.path,
  (path) => {
    if (path === "/calendar" && currentRange.value) {
      void fetchSchedules(currentRange.value.start, currentRange.value.end);
    }
  }
);

onMounted(async () => {
  await loadPlucks();
});
</script>

<template>
  <div class="container-fluid">
    <div class="row page-titles mx-0">
      <div class="col-sm-6 p-md-0">
        <div class="welcome-text">
          <h4>Agenda dos Professores</h4>
          <p class="mb-0">
            Visualização consolidada de aulas internas e eventos do Google Calendar (America/Fortaleza)
          </p>
        </div>
      </div>
      <div class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex gap-2">
        <RouterLink
          v-if="canCreateLessons"
          to="/lessons/create"
          class="btn btn-outline-primary"
        >
          <i class="la la-plus me-1"></i>
          Nova aula
        </RouterLink>
        <RouterLink
          v-if="canCreateExperimentalClasses"
          to="/experimental-classes/create"
          class="btn btn-primary"
        >
          <i class="la la-plus me-1"></i>
          Nova experimental
        </RouterLink>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger">
      {{ error }}
    </div>

    <FilterPanel @clear="clearFilters">
      <FilterField label="Professores" class="col-md-5">
        <MultiSelect
          v-model="selectedTeacherIds"
          :options="teacherOptions"
          placeholder="Todos os professores"
        />
      </FilterField>

      <FilterField label="Tipo de compromisso" class="col-md-4">
        <SingleSelect
          v-model="selectedType"
          :options="typeOptions"
          placeholder="Todos os tipos"
        />
      </FilterField>
    </FilterPanel>

    <div class="row g-3 align-items-start">
      <!-- Calendário consolidado -->
      <div class="col-xl-9 col-lg-8">
        <div class="card mb-0">
      <div class="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="d-flex align-items-center gap-2">
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="navigatePrev">
            <i class="la la-angle-left"></i>
          </button>
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="navigateToday">
            Hoje
          </button>
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="navigateNext">
            <i class="la la-angle-right"></i>
          </button>
          <h5 class="mb-0 ms-2 text-capitalize">{{ currentTitle }}</h5>
          <span v-if="loading" class="spinner-border spinner-border-sm text-primary ms-2"></span>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-2">
          <GoogleCalendarAccount :range="currentRange" @changed="refreshSchedules" />

          <div class="btn-group btn-group-sm" role="group" aria-label="Modo de visualização">
            <button
              type="button"
              class="btn"
              :class="currentView === 'timeGridDay' ? 'btn-primary' : 'btn-outline-primary'"
              @click="changeView('timeGridDay')"
            >
              Dia
            </button>
            <button
              type="button"
              class="btn"
              :class="currentView === 'timeGridWeek' ? 'btn-primary' : 'btn-outline-primary'"
              @click="changeView('timeGridWeek')"
            >
              Semana
            </button>
            <button
              type="button"
              class="btn"
              :class="currentView === 'dayGridMonth' ? 'btn-primary' : 'btn-outline-primary'"
              @click="changeView('dayGridMonth')"
            >
              Mês
            </button>
          </div>
        </div>
      </div>

      <div class="card-body pt-2">
        <FullCalendar ref="calendarRef" :options="calendarOptions">
          <template #eventContent="arg">
            <div class="ts-fc-content">
              <div class="ts-fc-header">
                <span class="ts-fc-time" v-if="arg.timeText">{{ arg.timeText }}</span>
                <span
                  v-if="arg.event.extendedProps.schedule?.kind"
                  class="badge bg-light text-dark border ts-fc-source"
                >
                  {{ TYPE_LABELS[arg.event.extendedProps.schedule.kind] ?? "" }}
                </span>
              </div>
              <div class="ts-fc-title">{{ arg.event.title }}</div>
              <div class="ts-fc-teacher">
                {{ arg.event.extendedProps.schedule?.teacher_name }}
              </div>
            </div>
          </template>
        </FullCalendar>
      </div>
    </div>
      </div>

      <!-- Painel lateral direito: lista vertical de professores -->
      <div class="col-xl-3 col-lg-4">
        <div class="card mb-0 ts-teachers-card">
          <div class="card-header d-flex align-items-center justify-content-between py-3">
            <div class="d-flex align-items-center gap-2">
              <h6 class="mb-0 fw-semibold">Professores</h6>
              <span class="badge ts-teachers-badge">
                {{
                  selectedTeacherIds.length > 0
                    ? `${selectedTeacherIds.length} selecionado(s)`
                    : `Todos (${teacherBadges.length})`
                }}
              </span>
            </div>
            <button
              v-if="selectedTeacherIds.length > 0"
              type="button"
              class="btn btn-link btn-sm p-0 text-decoration-none"
              @click="selectedTeacherIds = []"
            >
              Limpar
            </button>
          </div>

          <div class="card-body p-2 ts-teachers-list">
            <div v-if="teacherBadges.length === 0" class="text-muted small p-2">
              Nenhum professor disponível.
            </div>

            <button
              v-for="badge in teacherBadges"
              :key="badge.id"
              type="button"
              class="ts-teacher-item"
              :class="{ 'ts-teacher-item--active': badge.active }"
              :style="
                badge.active
                  ? {
                      backgroundColor: badge.color.bg,
                      borderColor: badge.color.border,
                      color: badge.color.text,
                    }
                  : undefined
              "
              @click="toggleTeacherBadge(badge.value)"
            >
              <span
                class="ts-dot flex-shrink-0"
                :style="{ backgroundColor: badge.color.border }"
              ></span>
              <span class="ts-teacher-item__name">{{ badge.label }}</span>
              <i
                class="la ms-auto"
                :class="badge.active ? 'la-check-circle' : 'la-circle text-muted'"
              ></i>
            </button>
          </div>

          <div class="card-footer bg-transparent py-2 px-3 d-flex flex-column gap-1 small text-muted">
            <span class="fw-semibold text-body mb-1">Tipos de aula</span>
            <span
              v-for="item in CLASS_TYPE_LEGEND"
              :key="item.key"
              class="d-inline-flex align-items-center gap-2"
            >
              <span
                class="ts-dot flex-shrink-0"
                :style="{ backgroundColor: item.color }"
              ></span>
              {{ item.label }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal de detalhes rápidos -->
    <div
      v-if="selectedEvent"
      class="modal fade show d-block ts-modal-backdrop"
      tabindex="-1"
      role="dialog"
      @click.self="selectedEvent = null"
    >
      <div class="modal-dialog modal-dialog-centered" role="document">
        <div class="modal-content">
          <div class="modal-header">
            <div>
              <h5 class="modal-title mb-1">{{ selectedEvent.title }}</h5>
              <div class="d-flex flex-wrap gap-1">
                <span
                  class="badge"
                  :style="{
                    backgroundColor: getTeacherColor(selectedEvent.teacher_id).bg,
                    color: getTeacherColor(selectedEvent.teacher_id).text,
                    border: `1px solid ${getTeacherColor(selectedEvent.teacher_id).border}`,
                  }"
                >
                  {{ selectedEvent.teacher_name }}
                </span>
                <span class="badge bg-secondary">
                  {{ TYPE_LABELS[selectedEvent.kind] ?? selectedEvent.kind }}
                </span>
              </div>
            </div>
            <button
              type="button"
              class="btn-close"
              aria-label="Fechar"
              @click="selectedEvent = null"
            ></button>
          </div>

          <div class="modal-body">
            <dl class="row mb-0 small">
              <dt class="col-4 text-muted">Horário</dt>
              <dd class="col-8">{{ formatEventPeriod(selectedEvent) }}</dd>

              <dt class="col-4 text-muted">Contexto</dt>
              <dd class="col-8">{{ selectedEvent.context_label }}</dd>

              <dt class="col-4 text-muted">Status</dt>
              <dd class="col-8">{{ selectedEvent.status_label }}</dd>

              <template v-if="selectedEvent.observation">
                <dt class="col-4 text-muted">Observações</dt>
                <dd class="col-8">{{ selectedEvent.observation }}</dd>
              </template>
            </dl>

            <div
              v-if="selectedEvent.google_html_link || selectedEvent.meet_url"
              class="mt-3 pt-3 border-top d-flex flex-wrap gap-2"
            >
              <a
                v-if="selectedEvent.google_html_link"
                :href="selectedEvent.google_html_link"
                target="_blank"
                rel="noopener noreferrer"
                class="btn btn-sm btn-outline-primary"
              >
                <i class="la la-external-link-alt me-1"></i>
                Abrir no Google Calendar
              </a>
              <a
                v-if="selectedEvent.meet_url"
                :href="selectedEvent.meet_url"
                target="_blank"
                rel="noopener noreferrer"
                class="btn btn-sm btn-outline-success"
              >
                <i class="la la-video me-1"></i>
                Entrar no Google Meet
              </a>
            </div>
          </div>

          <div class="modal-footer">
            <RouterLink
              v-if="selectedEvent.href"
              :to="selectedEvent.href"
              class="btn btn-primary btn-sm"
            >
              Abrir registro
            </RouterLink>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              @click="selectedEvent = null"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ts-teachers-card {
  position: sticky;
  top: 1rem;
}

.ts-teachers-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  max-height: 560px;
  overflow-y: auto;
}

.ts-teacher-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.5rem 0.65rem;
  border-radius: 0.5rem;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #334155;
  font-size: 0.84rem;
  font-weight: 500;
  text-align: left;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.ts-teacher-item:hover {
  background: #f8fafc;
  border-color: #cbd5e1;
}

.ts-teacher-item--active {
  font-weight: 600;
}

.ts-teacher-item__name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

:deep(.ts-event) {
  border-width: 1.5px;
  border-style: solid;
}

:deep(.fc .fc-col-header-cell) {
  background: transparent;
  padding: 0.55rem 0.25rem;
  vertical-align: middle;
}

:deep(.fc .fc-col-header-cell-cushion) {
  color: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  text-transform: capitalize;
  text-decoration: none;
  letter-spacing: 0.01em;
  display: inline-block;
  padding: 0.2rem 0.45rem;
  border-radius: 0.375rem;
}

:deep(.fc .fc-col-header-cell.fc-day-today .fc-col-header-cell-cushion) {
  color: var(--primary, #6a73fa);
  background: rgba(106, 115, 250, 0.12);
}

.ts-fc-content {
  padding: 1px 3px;
  line-height: 1.2;
  overflow: hidden;
}

.ts-fc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  font-size: 0.7rem;
}

.ts-fc-time {
  font-weight: 600;
}

.ts-fc-source {
  font-size: 0.62rem;
  padding: 1px 4px;
}

.ts-fc-title {
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-fc-teacher {
  font-size: 0.68rem;
  opacity: 0.85;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-modal-backdrop {
  background: rgba(15, 23, 42, 0.5);
}
</style>

<style>
[data-theme-version="dark"] .fc {
  --fc-page-bg-color: var(--body-bg);
  --fc-neutral-bg-color: var(--body-bg);
  --fc-border-color: rgba(255, 255, 255, 0.08);
}

[data-theme-version="dark"] .fc .fc-scrollgrid,
[data-theme-version="dark"] .fc .fc-scrollgrid-section > *,
[data-theme-version="dark"] .fc-theme-standard td,
[data-theme-version="dark"] .fc-theme-standard th {
  border-color: rgba(255, 255, 255, 0.08);
}

[data-theme-version="dark"] .fc .fc-scrollgrid-section-header > th,
[data-theme-version="dark"] .fc .fc-scrollgrid-section-header > td,
[data-theme-version="dark"] .fc .fc-col-header,
[data-theme-version="dark"] .fc .fc-col-header-cell,
[data-theme-version="dark"] .fc .fc-timegrid-axis,
[data-theme-version="dark"] .fc .fc-timegrid-axis-frame,
[data-theme-version="dark"] .fc .fc-scrollgrid-section-header .fc-scroller-harness,
[data-theme-version="dark"] .fc .fc-scrollgrid-section-header .fc-scroller {
  background-color: var(--body-bg);
}

[data-theme-version="dark"] .fc .fc-timegrid-event-harness-inset .fc-timegrid-event,
[data-theme-version="dark"] .fc .fc-timegrid-event.fc-event-mirror {
  box-shadow: none;
}

[data-theme-version="dark"] .fc .ts-event {
  filter: brightness(0.88) saturate(1.1);
}

[data-theme-version="dark"] .ts-teacher-item {
  background-color: var(--body-bg);
  color: var(--text-dark);
  border-color: rgba(255, 255, 255, 0.12);
}

[data-theme-version="dark"] .ts-teacher-item:hover {
  background-color: var(--card);
  border-color: rgba(255, 255, 255, 0.25);
}
</style>
