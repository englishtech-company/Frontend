import { onlyDigits } from "@/lib/br/masks";
import { fortalezaToday } from "@/lib/dueDashboardFormat";
import type { Charge, Enrollment, Student } from "@/lib/types";

export function toWhatsAppE164(phone: string): string | null {
  const digits = onlyDigits(phone);

  if (digits.length < 10) {
    return null;
  }

  if (digits.startsWith("55") && digits.length >= 12) {
    return digits;
  }

  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string | null {
  const e164 = toWhatsAppE164(phone);

  if (!e164) {
    return null;
  }

  return `https://wa.me/${e164}?text=${encodeURIComponent(message)}`;
}

export type ChargeOverdueWhatsAppOptions = {
  remainingAmount?: string | number | null;
  referenceDate?: string | null;
  reference?: string | null;
  studentName?: string | null;
};

export const CHARGE_WHATSAPP_SEND_TOOLTIP =
  "Enviar lembrete de atraso via WhatsApp";

export const CHARGE_WHATSAPP_MISSING_PHONE_TOOLTIP =
  "Telefone do aluno não cadastrado";

export const CHARGE_WHATSAPP_MISSING_PHONE_WARNING =
  "Telefone do aluno não cadastrado. Atualize o cadastro do aluno para enviar a mensagem.";

function isUsableWhatsAppE164(e164: string): boolean {
  if (/^(\d)\1+$/.test(e164)) {
    return false;
  }

  if (e164.startsWith("55") && (e164.length === 12 || e164.length === 13)) {
    const localDigits = e164.slice(2);

    if (/^(\d)\1+$/.test(localDigits)) {
      return false;
    }

    const ddd = Number(localDigits.slice(0, 2));

    if (!Number.isInteger(ddd) || ddd < 11) {
      return false;
    }
  }

  return true;
}

function resolveChargeStudent(charge: Charge | null | undefined): Student | null {
  if (!charge) {
    return null;
  }

  return charge.relationships?.student ?? charge.student ?? null;
}

function resolveChargeEnrollment(
  charge: Charge | null | undefined
): Enrollment | null {
  if (!charge) {
    return null;
  }

  return charge.relationships?.enrollment ?? charge.enrollment ?? null;
}

export function extractChargeWhatsAppPhone(
  charge: Charge | null | undefined
): string | null {
  if (!charge) {
    return null;
  }

  const student = resolveChargeStudent(charge);
  const enrollment = resolveChargeEnrollment(charge);

  const candidates = [
    student?.whatsapp_phone,
    student?.phone,
    student?.relationships?.lead?.whatsapp_phone,
    student?.lead?.whatsapp_phone,
    enrollment?.relationships?.lead?.whatsapp_phone,
    enrollment?.lead?.whatsapp_phone,
  ];

  for (const candidate of candidates) {
    const raw = candidate?.trim();

    if (!raw) {
      continue;
    }

    const e164 = toWhatsAppE164(raw);

    if (e164 && isUsableWhatsAppE164(e164)) {
      return e164;
    }
  }

  return null;
}

export function formatChargeDueDate(
  dueDate: string | null | undefined
): string {
  if (!dueDate) {
    return "—";
  }

  const civilDate = dueDate.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civilDate);

  if (!match) {
    return "—";
  }

  const [, year, month, day] = match;
  const yearNum = Number(year);
  const monthNum = Number(month);
  const dayNum = Number(day);

  if (
    yearNum < 1 ||
    monthNum < 1 ||
    monthNum > 12 ||
    dayNum < 1 ||
    dayNum > 31
  ) {
    return "—";
  }

  return `${day}/${month}/${year}`;
}

export function formatChargeAmountPtBr(
  amount: string | number | null | undefined
): string {
  if (amount === null || amount === undefined) {
    return "—";
  }

  if (typeof amount === "string") {
    const trimmed = amount.trim();

    if (!trimmed) {
      return "—";
    }

    const decimalMatch = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);

    if (decimalMatch) {
      const rawInt = decimalMatch[1].replace(/^0+(?=\d)/, "");
      const rawDec = (decimalMatch[2] ?? "").slice(0, 2).padEnd(2, "0");
      const groupedInt = rawInt.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

      return `R$ ${groupedInt},${rawDec}`;
    }
  }

  const numeric = typeof amount === "number" ? amount : Number(amount);

  if (!Number.isFinite(numeric) || numeric < 0) {
    return "—";
  }

  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
    .format(numeric)
    .replace(/\u00a0/g, " ");
}

export function getChargeRemainingBalance(
  charge: Charge | null | undefined,
  remainingAmountOverride?: string | number | null
): string | number | null {
  if (
    remainingAmountOverride !== undefined &&
    remainingAmountOverride !== null &&
    String(remainingAmountOverride).trim() !== ""
  ) {
    return remainingAmountOverride;
  }

  if (!charge) {
    return null;
  }

  const candidates = [
    charge.current_balance?.total_due_amount,
    charge.total_due_amount,
    charge.remaining_amount,
  ];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();

    if (trimmed) {
      return trimmed;
    }
  }

  if (
    charge.status !== "partial" &&
    charge.status !== "partial_overdue" &&
    charge.expected_amount?.trim()
  ) {
    return charge.expected_amount.trim();
  }

  return null;
}

export function hasPositiveChargeBalance(
  amount: string | number | null | undefined
): boolean {
  if (amount === null || amount === undefined) {
    return false;
  }

  if (typeof amount === "string") {
    const trimmed = amount.trim();

    if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
      return false;
    }

    return /[1-9]/.test(trimmed);
  }

  return Number.isFinite(amount) && amount > 0;
}

export function isChargeOverdueForReminder(
  charge: Charge | null | undefined,
  options: ChargeOverdueWhatsAppOptions = {}
): boolean {
  if (!charge) {
    return false;
  }

  if (charge.status === "paid" || charge.status === "cancelled") {
    return false;
  }

  const remainingBalance = getChargeRemainingBalance(
    charge,
    options.remainingAmount
  );

  if (!hasPositiveChargeBalance(remainingBalance)) {
    return false;
  }

  if (charge.status === "overdue" || charge.status === "partial_overdue") {
    return true;
  }

  const civilDueDate = charge.due_date?.trim().slice(0, 10) ?? "";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(civilDueDate)) {
    return false;
  }

  const rawRef =
    options.referenceDate ?? charge.current_balance?.reference_date ?? "";
  const civilReferenceDate = /^\d{4}-\d{2}-\d{2}/.test(rawRef.trim())
    ? rawRef.trim().slice(0, 10)
    : fortalezaToday();

  return civilDueDate < civilReferenceDate;
}

export function getChargeReferenceLabel(charge: Charge): string {
  const enrollment = resolveChargeEnrollment(charge);
  const variant =
    enrollment?.relationships?.plan_variant ?? enrollment?.plan_variant ?? null;
  const plan = variant?.relationships?.plan ?? variant?.plan ?? null;
  const planName = plan?.name?.trim();

  if (planName) {
    return `${planName} (cobrança #${charge.id})`;
  }

  return `cobrança #${charge.id}`;
}

export function buildChargeOverdueMessage(
  charge: Charge,
  options: ChargeOverdueWhatsAppOptions = {}
): string {
  const student = resolveChargeStudent(charge);
  const studentName = (options.studentName ?? student?.name ?? "").trim();
  const greeting = studentName ? `Olá, ${studentName}!` : "Olá!";
  const reference =
    options.reference?.trim() || getChargeReferenceLabel(charge);
  const formattedDueDate = formatChargeDueDate(charge.due_date);
  const remainingBalance = getChargeRemainingBalance(
    charge,
    options.remainingAmount
  );
  const formattedAmount = formatChargeAmountPtBr(remainingBalance);

  return `${greeting} Tudo bem? Aqui é da EnglishTech. Passando para lembrar que a cobrança referente a ${reference}, com vencimento em ${formattedDueDate}, no valor de ${formattedAmount}, encontra-se em atraso. Caso já tenha efetuado o pagamento, por favor desconsidere esta mensagem; se precisar de ajuda ou da segunda via, estamos à disposição!`;
}

export function buildChargeOverdueWhatsAppUrl(
  charge: Charge | null | undefined,
  options: ChargeOverdueWhatsAppOptions = {}
): string | null {
  if (!charge || !isChargeOverdueForReminder(charge, options)) {
    return null;
  }

  const e164 = extractChargeWhatsAppPhone(charge);

  if (!e164) {
    return null;
  }

  const remainingBalance = getChargeRemainingBalance(
    charge,
    options.remainingAmount
  );

  if (
    !hasPositiveChargeBalance(remainingBalance) ||
    formatChargeAmountPtBr(remainingBalance) === "—"
  ) {
    return null;
  }

  const message = buildChargeOverdueMessage(charge, {
    ...options,
    remainingAmount: remainingBalance,
  });

  return buildWhatsAppUrl(e164, message);
}
