import { api } from "@/lib/api";
import type {
  CalendarEventKind,
  CalendarEventStatusKey,
  CalendarMockEvent,
} from "@/lib/calendar/types";

export type TeacherScheduleEvent = {
  id: string;
  source_id: number;
  source_type: "lesson" | "experimental" | "makeup" | "google";
  kind: CalendarEventKind;
  title: string;
  start: string | null;
  end: string | null;
  all_day: boolean;
  teacher_id: number | null;
  teacher_name: string;
  context_label: string;
  status: string;
  status_label: string;
  observation: string | null;
  href: string | null;
  google_html_link: string | null;
  meet_url: string | null;
};

type TeacherSchedulesListResponse = {
  teacher_schedules: TeacherScheduleEvent[];
};

type TeacherSchedulesPlucksResponse = {
  plucks: {
    teachers: Record<string, string>;
    types: Record<string, string>;
  };
};

export type ListTeacherSchedulesParams = {
  start: string;
  end: string;
  teacherId?: number;
  type?: string;
};

export async function listTeacherSchedules(
  params: ListTeacherSchedulesParams
): Promise<TeacherScheduleEvent[]> {
  const query = new URLSearchParams({
    start: params.start,
    end: params.end,
  });

  if (params.teacherId !== undefined) {
    query.set("teacher_id", String(params.teacherId));
  }

  if (params.type) {
    query.set("type", params.type);
  }

  const response = await api<TeacherSchedulesListResponse>(
    `/teacher-schedules?${query.toString()}`
  );

  return response.teacher_schedules ?? [];
}

export async function getTeacherSchedulePlucks(): Promise<
  TeacherSchedulesPlucksResponse["plucks"]
> {
  const response = await api<TeacherSchedulesPlucksResponse>(
    "/teacher-schedules/plucks"
  );

  return response.plucks ?? { teachers: {}, types: {} };
}

export function teacherScheduleToCalendarEvent(
  item: TeacherScheduleEvent
): CalendarMockEvent | null {
  if (!item.start) {
    return null;
  }

  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    start: item.start,
    end: item.end || item.start,
    teacherName: item.teacher_name || "—",
    teacherId: item.teacher_id,
    contextLabel: item.context_label,
    statusLabel: item.status_label,
    statusKey: item.status as CalendarEventStatusKey,
    observation: item.observation ?? undefined,
    sourceType: item.source_type === "makeup" ? "lesson" : item.source_type,
    sourceId: item.source_id,
    href: item.href ?? undefined,
    allDay: item.all_day,
    googleHtmlLink: item.google_html_link ?? undefined,
    meetUrl: item.meet_url ?? undefined,
  };
}
