<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { usePermissions } from "@/composables/usePermissions";
import type { ApiError } from "@/lib/api";
import {
  getFinancialBellSummary,
  listPlanEndings,
  markFinancialBellSeen,
  resolvePlanEnding,
  type FinancialBellAlert,
  type FinancialBellSummary,
  type PlanEndingAlert,
} from "@/lib/financialAlerts";
import { formatDate } from "@/lib/finance/format";
import { formatLinkTagLabel } from "@/lib/linkTag";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type InboxNotification,
} from "@/lib/notifications";

const POLL_MS = 30000;

const router = useRouter();
const { canViewCharges, canViewFinancialAlerts } = usePermissions();
const notifications = ref<InboxNotification[]>([]);
const unreadCount = ref(0);
const loading = ref(false);
const markingAll = ref(false);
let pollTimer: ReturnType<typeof setInterval> | null = null;

const bellToggle = ref<HTMLButtonElement | null>(null);
const financialAlerts = ref<FinancialBellSummary | null>(null);
let financialRequest: AbortController | null = null;

const hasUnread = computed(() => unreadCount.value > 0);
const financialCount = computed(() =>
  canViewFinancialAlerts.value ? financialAlerts.value?.open_count ?? 0 : 0
);
const financialUnread = computed(() =>
  canViewFinancialAlerts.value ? financialAlerts.value?.unread_count ?? 0 : 0
);
const planEndings = ref<PlanEndingAlert[]>([]);
const planEndingError = ref("");
const handlingPlanEnding = ref(false);
let planEndingRequest = 0;
const badgeCount = computed(() =>
  unreadCount.value + financialUnread.value + planEndings.value.length
);
const bellLabel = computed(() =>
  badgeCount.value
    ? `Notificações: ${unreadCount.value} não lidas, ${financialUnread.value} avisos de inadimplência novos e ${planEndings.value.length} planos terminando`
    : "Notificações"
);

function formatRelativeTime(iso?: string | null): string {
  if (!iso) {
    return "";
  }

  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60000));

  if (minutes < 1) {
    return "Agora";
  }

  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} h`;
  }

  return `${Math.floor(hours / 24)} d`;
}

function leadDisplayName(notification: InboxNotification): string {
  const name = notification.lead_name?.trim();

  if (name) {
    return name;
  }

  const fromMessage = notification.message.split(":").pop()?.trim();

  return fromMessage || "Novo interessado";
}

function leadOriginLabel(notification: InboxNotification): string | null {
  const label = formatLinkTagLabel(notification.link_tag);

  return label || null;
}

function leadSubtitle(): string {
  return "Cadastro pelo formulário público";
}

async function loadInbox() {
  loading.value = true;

  try {
    const inbox = await listNotifications();
    notifications.value = inbox.notifications;
    unreadCount.value = inbox.unread_count;
  } catch {
    // O sino não deve quebrar o restante do header se a API falhar.
  } finally {
    loading.value = false;
  }
}

const loadingFinancial = ref(false);
const dismissError = ref("");
let markingFinancial = false;

async function loadFinancialAlerts(
  page = financialAlerts.value?.page ?? 1,
  markSeen?: "all" | number,
  dismiss = false
) {
  if (!canViewFinancialAlerts.value || markingFinancial) return;
  if (markSeen === undefined && financialRequest) return;

  financialRequest?.abort();
  const controller = new AbortController();
  financialRequest = controller;
  loadingFinancial.value = true;
  markingFinancial = markSeen !== undefined;
  if (markingFinancial) dismissError.value = "";

  try {
    const summary = markSeen === undefined
      ? await getFinancialBellSummary(page, controller.signal)
      : await markFinancialBellSeen(page, controller.signal, markSeen === "all" ? undefined : markSeen, dismiss);
    if (!controller.signal.aborted) financialAlerts.value = summary;
  } catch (error) {
    const status = (error as ApiError).status;
    if (!controller.signal.aborted) {
      if (status === 401 || status === 403) financialAlerts.value = null;
      if (dismiss) dismissError.value = "Não foi possível limpar os avisos. Tente novamente.";
    }
  } finally {
    if (financialRequest === controller) {
      financialRequest = null;
      loadingFinancial.value = false;
      markingFinancial = false;
    }
  }
}

const PLAN_NAMES: Record<number, string> = { 3: "trimestral", 6: "semestral" };

function planEndingLabel(alert: PlanEndingAlert): string {
  const plan = PLAN_NAMES[alert.duration_months] ?? `de ${alert.duration_months} meses`;

  return `Última parcela (${alert.installments} de ${alert.installments}) do plano ${plan}`;
}

async function loadPlanEndings() {
  if (!canViewFinancialAlerts.value || handlingPlanEnding.value) return;

  const request = ++planEndingRequest;

  try {
    const alerts = await listPlanEndings();
    if (request === planEndingRequest) planEndings.value = alerts;
  } catch {
    // O sino não deve quebrar o restante do header se a API falhar.
  }
}

async function handlePlanEnding(id: number) {
  if (handlingPlanEnding.value) return;

  const request = ++planEndingRequest;
  handlingPlanEnding.value = true;
  planEndingError.value = "";

  try {
    const alerts = await resolvePlanEnding(id);
    if (request === planEndingRequest) planEndings.value = alerts;
  } catch {
    if (request === planEndingRequest) {
      planEndingError.value = "Não foi possível marcar como tratado. Tente novamente.";
    }
  } finally {
    handlingPlanEnding.value = false;
  }
}

function refreshBell() {
  if (!loading.value) void loadInbox();
  void loadFinancialAlerts();
  void loadPlanEndings();
}

function onBellShown() {
  if (!loading.value) void loadInbox();
  void loadPlanEndings();
  return loadFinancialAlerts(1, "all");
}

function openFinancialAlert(alert: FinancialBellAlert) {
  if (!alert.seen) void loadFinancialAlerts(financialAlerts.value?.page, alert.id);
}

function dismissFinancialAlerts(alertId?: number) {
  const page = alertId === undefined ? 1 : financialAlerts.value?.page;
  return loadFinancialAlerts(page, alertId ?? "all", true);
}

watch(canViewFinancialAlerts, (allowed) => {
  if (allowed) {
    void loadFinancialAlerts();
    void loadPlanEndings();
  } else {
    planEndingRequest++;
    planEndings.value = [];
    planEndingError.value = "";
    financialRequest?.abort();
    financialRequest = null;
    loadingFinancial.value = false;
    markingFinancial = false;
    financialAlerts.value = null;
    dismissError.value = "";
  }
});

async function openNotification(notification: InboxNotification) {
  if (!notification.read_at) {
    try {
      await markNotificationRead(notification.id);
      notification.read_at = new Date().toISOString();
      unreadCount.value = Math.max(0, unreadCount.value - 1);
    } catch {
      // Segue para o interessado mesmo se a leitura falhar.
    }
  }

  if (notification.lead_id) {
    await router.push(`/leads/${notification.lead_id}`);
    return;
  }

  await router.push("/leads");
}

async function markAllRead() {
  if (!hasUnread.value || markingAll.value) {
    return;
  }

  markingAll.value = true;

  try {
    await markAllNotificationsRead();
    unreadCount.value = 0;
    notifications.value = notifications.value.map((item) => ({
      ...item,
      read_at: item.read_at ?? new Date().toISOString(),
    }));
  } finally {
    markingAll.value = false;
  }
}

onMounted(() => {
  bellToggle.value?.addEventListener("shown.bs.dropdown", onBellShown);
  refreshBell();
  pollTimer = window.setInterval(refreshBell, POLL_MS);
});

onBeforeUnmount(() => {
  bellToggle.value?.removeEventListener("shown.bs.dropdown", onBellShown);
  financialRequest?.abort();
  if (pollTimer) {
    window.clearInterval(pollTimer);
  }
});
</script>

<template>
  <li class="nav-item dropdown notification-bell-dropdown">
    <button
      ref="bellToggle"
      type="button"
      class="nav-link header-action"
      data-bs-toggle="dropdown"
      data-bs-offset="0,10"
      :aria-label="bellLabel"
      aria-expanded="false"
      title="Notificações"
    >
      <i class="fas fa-bell" aria-hidden="true"></i>
      <span
        v-if="badgeCount"
        class="notification-bell__badge"
        aria-hidden="true"
      >
        {{ badgeCount > 9 ? "9+" : badgeCount }}
      </span>
    </button>

    <div class="dropdown-menu dropdown-menu-end notification-bell__panel">
      <header class="notification-bell__panel-header">
        <div>
          <p class="notification-bell__panel-kicker">EnglishTech</p>
          <h6 class="notification-bell__panel-title">Notificações</h6>
        </div>
        <div v-if="financialCount || hasUnread" class="notification-bell__counts">
          <span v-if="financialCount" class="notification-bell__count-pill">
            <i class="la la-clock" aria-hidden="true"></i>
            {{ financialCount }} em aberto
          </span>
          <span v-if="hasUnread" class="notification-bell__count-pill">
            {{ unreadCount }} nova{{ unreadCount === 1 ? "" : "s" }} de interessados
          </span>
        </div>
        <button
          v-if="financialAlerts?.alerts.length && canViewFinancialAlerts"
          type="button"
          class="btn btn-primary btn-sm notification-bell__clear-all"
          aria-label="Limpar todos os avisos de inadimplência"
          :disabled="loadingFinancial"
          @click.stop="dismissFinancialAlerts()"
        >
          <i class="la la-trash-alt" aria-hidden="true"></i>
          Limpar todas
        </button>
      </header>

      <div class="notification-bell__list-wrap">
        <p v-if="dismissError" class="notification-bell__dismiss-error" role="alert">
          {{ dismissError }}
        </p>
        <section
          v-if="financialCount"
          class="notification-bell__financial"
          aria-label="Alertas de inadimplência"
        >
          <h6 class="notification-bell__section-title">
            <i class="la la-exclamation-triangle" aria-hidden="true"></i>
            Inadimplência
          </h6>

          <ul v-if="financialAlerts?.alerts.length" class="notification-bell__financial-list list-unstyled">
            <li
              v-for="alert in financialAlerts?.alerts"
              :key="alert.id"
              class="notification-bell__financial-item"
            >
              <span class="notification-bell__card-icon" aria-hidden="true">
                <i class="la la-exclamation-triangle"></i>
              </span>
              <div class="notification-bell__card-body">
                <strong class="notification-bell__card-title">
                  {{ alert.student_name || `Cobrança #${alert.charge_id}` }}
                </strong>
                <span class="notification-bell__card-subtitle">
                  Cobrança #{{ alert.charge_id }} · {{ alert.type === "overdue_day_16" ? "16º" : "8º" }} dia de atraso
                </span>
                <span class="notification-bell__card-tag">Inadimplência</span>
              </div>
              <RouterLink
                v-if="canViewCharges"
                :to="{ name: 'ChargeView', params: { id: alert.charge_id } }"
                class="btn btn-outline-primary btn-sm notification-bell__charge-link"
                @click="openFinancialAlert(alert)"
              >
                Ver cobrança
              </RouterLink>
              <button
                type="button"
                class="btn btn-outline-primary btn-sm notification-bell__clear-one"
                :aria-label="`Limpar aviso da cobrança #${alert.charge_id}`"
                title="Limpar aviso"
                :disabled="loadingFinancial"
                @click.stop="dismissFinancialAlerts(alert.id)"
              >
                <i class="la la-trash-alt" aria-hidden="true"></i>
              </button>
            </li>
          </ul>
          <p v-else class="notification-bell__cleared" role="status">
            Avisos limpos. As cobranças ainda em aberto voltam ao sino às 8h.
          </p>

          <nav
            v-if="financialAlerts && financialAlerts.last_page > 1"
            class="notification-bell__pagination"
            aria-label="Páginas de avisos de inadimplência"
          >
            <button
              type="button"
              class="btn btn-sm btn-outline-primary"
              :disabled="loadingFinancial || financialAlerts.page === 1"
              @click.stop="loadFinancialAlerts(financialAlerts.page - 1)"
            >
              <i class="la la-angle-left" aria-hidden="true"></i>
              Anterior
            </button>
            <span aria-live="polite">{{ financialAlerts.page }} de {{ financialAlerts.last_page }}</span>
            <button
              type="button"
              class="btn btn-sm btn-primary"
              :disabled="loadingFinancial || financialAlerts.page === financialAlerts.last_page"
              @click.stop="loadFinancialAlerts(financialAlerts.page + 1)"
            >
              Próxima
              <i class="la la-angle-right" aria-hidden="true"></i>
            </button>
          </nav>

          <RouterLink
            v-if="canViewCharges"
            :to="{ name: 'Charges' }"
            class="notification-bell__all-charges"
          >
            <i class="la la-file-alt" aria-hidden="true"></i>
            Ver cobranças vencidas
            <i class="la la-arrow-right" aria-hidden="true"></i>
          </RouterLink>
        </section>

        <section
          v-if="planEndings.length"
          class="notification-bell__financial"
          aria-label="Planos terminando"
        >
          <h6 class="notification-bell__section-title">
            <i class="la la-calendar-check" aria-hidden="true"></i>
            Planos terminando
          </h6>

          <p v-if="planEndingError" class="notification-bell__dismiss-error" role="alert">
            {{ planEndingError }}
          </p>

          <ul class="notification-bell__financial-list list-unstyled">
            <li
              v-for="alert in planEndings"
              :key="alert.id"
              class="notification-bell__financial-item"
            >
              <span class="notification-bell__card-icon" aria-hidden="true">
                <i class="la la-calendar-check"></i>
              </span>
              <div class="notification-bell__card-body">
                <strong class="notification-bell__card-title">
                  {{ alert.student_name || `Cobrança #${alert.charge_id}` }}
                </strong>
                <span class="notification-bell__card-subtitle">
                  {{ planEndingLabel(alert) }} · vencimento {{ formatDate(alert.due_date) }}
                </span>
                <span class="notification-bell__card-tag">Conversar sobre renovação</span>
              </div>
              <RouterLink
                v-if="canViewCharges"
                :to="{ name: 'ChargeView', params: { id: alert.charge_id } }"
                class="btn btn-outline-primary btn-sm notification-bell__charge-link"
              >
                Ver cobrança
              </RouterLink>
              <button
                type="button"
                class="btn btn-primary btn-sm notification-bell__handled"
                :disabled="handlingPlanEnding"
                @click.stop="handlePlanEnding(alert.id)"
              >
                Marcar como tratado
              </button>
            </li>
          </ul>
        </section>

        <div
          v-if="loading && notifications.length === 0"
          class="notification-bell__empty"
        >
          <div class="spinner-border spinner-border-sm text-primary" role="status"></div>
          <span>Carregando...</span>
        </div>

        <div
          v-else-if="notifications.length === 0 && !financialCount && !planEndings.length"
          class="notification-bell__empty"
        >
          <i class="la la-bell notification-bell__empty-icon" aria-hidden="true"></i>
          <span>Nenhuma notificação por aqui</span>
        </div>

        <ul
          v-else-if="notifications.length > 0"
          class="notification-bell__list list-unstyled mb-0"
        >
          <li
            v-for="notification in notifications"
            :key="notification.id"
          >
            <button
              type="button"
              class="notification-bell__card"
              :class="{
                'notification-bell__card--unread': !notification.read_at,
              }"
              @click="openNotification(notification)"
            >
              <span
                class="notification-bell__card-icon"
                aria-hidden="true"
              >
                <i class="la la-user-plus"></i>
              </span>

              <span class="notification-bell__card-body">
                <span class="notification-bell__card-top">
                  <span class="notification-bell__card-title">
                    {{ leadDisplayName(notification) }}
                  </span>
                  <span class="notification-bell__card-time">
                    {{ formatRelativeTime(notification.created_at) }}
                  </span>
                </span>

                <span class="notification-bell__card-subtitle">
                  {{ leadSubtitle() }}
                </span>

                <span
                  v-if="leadOriginLabel(notification)"
                  class="notification-bell__card-tag"
                >
                  {{ leadOriginLabel(notification) }}
                </span>

                <span class="notification-bell__card-action">
                  Ver interessado
                  <i class="la la-arrow-right" aria-hidden="true"></i>
                </span>
              </span>
            </button>
          </li>
        </ul>
      </div>

      <footer
        v-if="hasUnread"
        class="notification-bell__panel-footer"
      >
        <button
          type="button"
          class="notification-bell__mark-all"
          :disabled="markingAll"
          @click="markAllRead"
        >
          {{ markingAll ? "Marcando..." : "Marcar avisos de interessados como lidos" }}
        </button>
      </footer>
    </div>
  </li>
</template>

<style scoped>
.notification-bell__badge {
  position: absolute;
  inset-block-start: -0.25rem;
  inset-inline-end: -0.375rem;
  display: grid;
  place-items: center;
  min-width: 1.25rem;
  height: 1.25rem;
  padding-inline: 0.25rem;
  border: 2px solid var(--header-action-surface);
  border-radius: 999px;
  background: var(--header-action-color);
  color: var(--header-badge-text);
  font-size: 0.6875rem;
  font-weight: 700;
  line-height: 1;
}

.notification-bell__panel {
  --bell-surface: var(--bs-white);
  --bell-title: var(--bs-gray-900);
  --bell-muted: var(--bs-gray-700);
  --bell-border: var(--bs-gray-200);
  --bell-accent: var(--header-action-color);
  --bell-tint: color-mix(in srgb, var(--bell-accent) 10%, var(--bell-surface));
  --bell-header: color-mix(in srgb, var(--bell-accent) 6%, var(--bell-surface));

  width: min(35rem, calc(100vw - 1.5rem));
  min-width: 0;
  padding: 0;
  border: 1px solid var(--bell-border);
  border-radius: 1.125rem;
  background: var(--bell-surface);
  color: var(--bell-title);
  box-shadow: 0 0.85rem 2rem rgb(0 0 0 / 16%);
}

[data-theme-version="dark"] .notification-bell__panel {
  --bell-surface: var(--bs-gray-900);
  --bell-title: var(--bs-gray-100);
  --bell-muted: var(--bs-gray-300);
  --bell-border: color-mix(in srgb, var(--bell-title) 15%, var(--bell-surface));
  --bell-accent: color-mix(in srgb, var(--primary) 40%, var(--bs-white));
}

@media (min-width: 768px) {
  .notification-bell__panel[data-popper-placement^="bottom"]::before {
    position: absolute;
    inset-block-start: -0.44rem;
    inset-inline-end: 0.9rem;
    width: 0.85rem;
    height: 0.85rem;
    border-top: 1px solid var(--bell-border);
    border-left: 1px solid var(--bell-border);
    background: var(--bell-header);
    transform: rotate(45deg);
    content: "";
  }
}

.notification-bell__panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.55rem 0.75rem;
  padding: 1.15rem clamp(0.9rem, 2vw, 1.75rem);
  border-radius: inherit;
  border-end-start-radius: 0;
  border-end-end-radius: 0;
  background: linear-gradient(115deg, var(--bell-header), var(--bell-tint));
}

.notification-bell__panel-kicker {
  margin: 0 0 0.3rem;
  color: var(--bell-accent);
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
}

.notification-bell__panel-title {
  margin: 0;
  color: var(--bell-title);
  font-size: clamp(1.2rem, 2.2vw, 1.65rem);
  font-weight: 700;
}

.notification-bell__counts {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.3rem;
}

.notification-bell__count-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.4rem 0.75rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--bell-accent) 16%, var(--bell-surface));
  color: var(--bell-accent);
  font-size: 0.8rem;
  font-weight: 700;
}

.notification-bell__count-pill i,
.notification-bell__section-title i {
  color: var(--bell-accent);
  font-size: 1.35rem;
  line-height: 1;
}

.notification-bell__list-wrap {
  max-height: min(38rem, calc(100dvh - 13rem));
  overflow-y: auto;
  overscroll-behavior: contain;
  border-end-start-radius: inherit;
  border-end-end-radius: inherit;
}

.notification-bell__financial {
  padding: 0.85rem 1rem 0.45rem;
}

.notification-bell__section-title {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  margin: 0 0 0.85rem;
  color: var(--bell-title);
  font-size: 0.95rem;
  font-weight: 600;
}

.notification-bell__financial-list {
  display: grid;
  gap: 0.65rem;
  max-height: clamp(6rem, calc(100dvh - 24rem), 24.5rem);
  margin: 0 0 0.85rem;
  padding-bottom: 0.15rem;
  overflow-y: auto;
  scrollbar-width: thin;
}

.notification-bell__financial-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.65rem 0.85rem;
  padding: 0.65rem 0.85rem;
  border: 1px solid var(--bell-border);
  border-radius: 0.8rem;
  background: color-mix(in srgb, var(--bell-surface) 98%, var(--bell-title));
  box-shadow: 0 0.15rem 0.35rem rgb(0 0 0 / 3%);
}

.notification-bell__financial-item .notification-bell__card-icon {
  width: 2.55rem;
  height: 2.55rem;
  border-radius: 50%;
  font-size: 1.4rem;
}

.notification-bell__financial-item .notification-bell__card-body {
  flex-basis: 9rem;
}

.notification-bell__clear-all,
.notification-bell__clear-one {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  font-weight: 600;
}

.notification-bell__clear-one {
  min-width: 2.25rem;
  min-height: 2.25rem;
  padding: 0.3rem;
}

.notification-bell__clear-all i,
.notification-bell__clear-one i {
  font-size: 1.15rem;
  line-height: 1;
}

.notification-bell__cleared,
.notification-bell__dismiss-error {
  margin: 0 0 0.75rem;
  color: var(--bell-muted);
  font-size: 0.85rem;
}

.notification-bell__dismiss-error {
  padding: 0.6rem 1rem 0;
  color: var(--bell-accent);
}

.notification-bell__charge-link {
  margin-inline-start: auto;
  white-space: nowrap;
}

.notification-bell__handled {
  margin-inline-start: auto;
}

.notification-bell__pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.45rem;
  padding: 0.75rem 0;
  border-top: 1px solid var(--bell-border);
  color: var(--bell-muted);
  font-size: 0.83rem;
}

.notification-bell__pagination .btn,
.notification-bell__handled,
.notification-bell__charge-link {
  padding: 0.4rem 0.65rem;
  font-weight: 600;
}

.notification-bell__panel .btn-outline-primary {
  --bs-btn-color: var(--bell-accent);
  --bs-btn-border-color: var(--bell-accent);
  --bs-btn-disabled-color: var(--bell-accent);
}

.notification-bell__all-charges {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.7rem 0;
  border-top: 1px solid var(--bell-border);
  color: var(--bell-accent);
  font-size: 0.86rem;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 0.15em;
}

.notification-bell__all-charges i {
  font-size: 1.15rem;
}

.notification-bell__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem 1rem;
  color: var(--bell-muted);
  font-size: 0.9rem;
  text-align: center;
}

.notification-bell__empty-icon {
  font-size: 1.5rem;
  color: var(--bell-accent);
}

.notification-bell__list {
  padding: 0.5rem;
}

.notification-bell__card {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  width: 100%;
  margin-bottom: 0.45rem;
  padding: 0.75rem;
  border: 1px solid transparent;
  border-radius: 0.7rem;
  background: var(--bell-surface);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.notification-bell__card:last-child {
  margin-bottom: 0;
}

.notification-bell__card:hover {
  background: var(--bell-header);
  border-color: var(--bell-border);
}

.notification-bell__card--unread {
  background: var(--bell-header);
  border-color: var(--bell-border);
  box-shadow: inset 3px 0 0 var(--bell-accent);
}

.notification-bell__card-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 2.35rem;
  height: 2.35rem;
  border-radius: 0.65rem;
  background: color-mix(in srgb, var(--bell-accent) 12%, var(--bell-surface));
  color: var(--bell-accent);
  font-size: 1.15rem;
}

.notification-bell__card-body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  min-width: 0;
  flex: 1;
}

.notification-bell__card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
  width: 100%;
}

.notification-bell__card-title {
  color: var(--bell-title);
  font-size: 0.92rem;
  font-weight: 700;
  line-height: 1.3;
  word-break: break-word;
}

.notification-bell__card--unread .notification-bell__card-title {
  color: var(--bell-accent);
}

.notification-bell__card-time {
  flex-shrink: 0;
  color: var(--bell-muted);
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}

.notification-bell__card-subtitle {
  color: var(--bell-muted);
  font-size: 0.8rem;
  line-height: 1.35;
}

.notification-bell__card-tag {
  display: inline-flex;
  margin-top: 0.1rem;
  padding: 0.12rem 0.45rem;
  border-radius: 999px;
  background: var(--bell-tint);
  color: var(--bell-accent);
  font-size: 0.72rem;
  font-weight: 600;
}

.notification-bell__card-action {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: 0.15rem;
  color: var(--bell-accent);
  font-size: 0.78rem;
  font-weight: 600;
}

.notification-bell__panel-footer {
  padding: 0.65rem 0.75rem 0.75rem;
  border-top: 1px solid var(--bell-border);
  background: var(--bell-surface);
}

.notification-bell__mark-all {
  width: 100%;
  padding: 0.45rem 0.75rem;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  color: var(--bell-accent);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
}

.notification-bell__mark-all:hover:not(:disabled) {
  background: var(--bell-tint);
}

.notification-bell__mark-all:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
