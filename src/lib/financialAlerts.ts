import { api } from "@/lib/api";
import type { FinancialAlertType } from "@/lib/types";

export type FinancialBellAlert = {
  id: number;
  charge_id: number;
  student_name: string | null;
  type: FinancialAlertType;
  triggered_on: string;
  seen: boolean;
};

export type FinancialBellSummary = {
  open_count: number;
  unread_count: number;
  page: number;
  last_page: number;
  alerts: FinancialBellAlert[];
};

export function getFinancialBellSummary(page: number, signal: AbortSignal): Promise<FinancialBellSummary> {
  return api<FinancialBellSummary>(`/financial-alerts/bell?page=${page}`, { signal });
}

export function markFinancialBellSeen(
  page: number,
  signal: AbortSignal,
  alertId?: number,
  dismiss = false
): Promise<FinancialBellSummary> {
  return api<FinancialBellSummary>("/financial-alerts/bell/seen", {
    method: "POST",
    body: { page, alert_id: alertId, dismiss: dismiss || undefined },
    signal,
  });
}

export type PlanEndingAlert = {
  id: number;
  charge_id: number;
  student_name: string | null;
  due_date: string;
  duration_months: number;
  installments: number;
};

type PlanEndingsResponse = { plan_endings: PlanEndingAlert[] };

export async function listPlanEndings(): Promise<PlanEndingAlert[]> {
  return (await api<PlanEndingsResponse>("/financial-alerts/plan-endings")).plan_endings;
}

export async function resolvePlanEnding(id: number): Promise<PlanEndingAlert[]> {
  return (await api<PlanEndingsResponse>(`/financial-alerts/${id}/resolve`, { method: "POST" })).plan_endings;
}
