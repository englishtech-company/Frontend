<script lang="ts" setup>
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { usePermissions } from "@/composables/usePermissions";
import { notify } from "@/lib/actionNotification";
import { confirmAction } from "@/lib/confirm";
import {
  connectGoogleCalendar,
  disconnectGoogleCalendar,
  getGoogleCalendarStatus,
  syncGoogleCalendarEvents,
  type GoogleCalendarStatus,
} from "@/lib/googleCalendar";

const props = defineProps<{
  // Período visível no calendário (fim exclusivo, YYYY-MM-DD).
  range: { start: string; end: string } | null;
}>();

const emit = defineEmits<{ changed: [] }>();

const { canViewGoogleCalendar, canUpdateGoogleCalendar } = usePermissions();
const route = useRoute();
const router = useRouter();

const status = ref<GoogleCalendarStatus | null>(null);
const busy = ref(false);

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

async function loadStatus() {
  if (!canViewGoogleCalendar.value) return;

  try {
    status.value = await getGoogleCalendarStatus();
  } catch {
    status.value = null;
  }
}

function callbackError(reason: string | null): string {
  if (reason === "not_configured") {
    return "As credenciais do Google Calendar ainda não foram configuradas no servidor.";
  }

  if (reason === "access_denied") {
    return "A vinculação com o Google Calendar foi cancelada.";
  }

  if (reason === "missing_code" || reason === "invalid_state") {
    return "Não foi possível concluir a autorização do Google Calendar. Tente novamente.";
  }

  if (reason === "token_exchange_failed") {
    return "O Google recusou as credenciais do servidor (Client Secret inválido ou desatualizado). Gere uma nova chave no Google Cloud e atualize o backend/.env.";
  }

  return "Não foi possível vincular o Google Calendar. Tente novamente.";
}

// Retorno da autorização: o backend redireciona para /calendar?google=...
async function handleCallbackQuery() {
  const { google, reason } = route.query;

  if (google !== "connected" && google !== "error") return;

  if (google === "connected") {
    notify.success("Google Calendar vinculado com sucesso.");
  } else {
    notify.error(callbackError(typeof reason === "string" ? reason : null));
  }

  await router.replace({ path: "/calendar", query: {} });
}

async function connect() {
  if (!canUpdateGoogleCalendar.value || busy.value) return;

  busy.value = true;

  try {
    window.location.href = await connectGoogleCalendar();
  } catch (error) {
    notify.error(
      errorMessage(error, "Não foi possível iniciar a vinculação com o Google Calendar.")
    );
    busy.value = false;
  }
}

async function disconnect() {
  if (!canUpdateGoogleCalendar.value || busy.value) return;

  const confirmed = await confirmAction({
    title: "Desvincular Google Calendar?",
    message:
      "Os eventos do Google deixam de aparecer no calendário até a conta ser vinculada de novo.",
    confirmButtonText: "Desvincular",
  });

  if (!confirmed) return;

  busy.value = true;

  try {
    status.value = await disconnectGoogleCalendar();
    notify.success("Google Calendar desvinculado.");
    emit("changed");
  } catch (error) {
    notify.error(errorMessage(error, "Não foi possível desvincular o Google Calendar."));
  } finally {
    busy.value = false;
  }
}

async function pull() {
  if (busy.value || !status.value?.connected || !props.range) return;

  busy.value = true;

  try {
    const result = await syncGoogleCalendarEvents({
      rangeStart: new Date(`${props.range.start}T00:00:00`),
      rangeEnd: new Date(`${props.range.end}T00:00:00`),
    });

    status.value = result.google_calendar;
    emit("changed");

    const count = result.imported_count ?? result.google_calendar_events?.length ?? 0;
    notify.success(
      count > 0
        ? `${count} evento(s) do Google importados para este período.`
        : "Sincronizado. Nenhum evento do Google neste período."
    );
  } catch (error) {
    notify.error(errorMessage(error, "Não foi possível puxar os eventos do Google Calendar."));
  } finally {
    busy.value = false;
  }
}

onMounted(async () => {
  await handleCallbackQuery();
  await loadStatus();
});
</script>

<template>
  <div
    v-if="canViewGoogleCalendar || canUpdateGoogleCalendar"
    class="d-flex flex-wrap align-items-center gap-2"
  >
    <template v-if="canUpdateGoogleCalendar">
      <button
        v-if="!status?.connected"
        type="button"
        class="btn btn-sm btn-outline-primary"
        :disabled="busy || !status || status.configured === false"
        :title="status?.message || 'Vincular a sua conta Google'"
        @click="connect"
      >
        <i class="la la-link me-1"></i>
        Vincular Google
      </button>
      <button
        v-else
        type="button"
        class="btn btn-sm btn-outline-success"
        :disabled="busy"
        :title="`Desvincular ${status.google_email ?? 'conta Google'}`"
        @click="disconnect"
      >
        <i class="la la-unlink me-1"></i>
        {{ status.google_email || "Desvincular Google" }}
      </button>
    </template>
    <button
      v-if="status?.connected && canViewGoogleCalendar"
      type="button"
      class="btn btn-sm btn-outline-secondary"
      :disabled="busy || !range"
      title="Buscar eventos do Google Calendar neste período"
      @click="pull"
    >
      <i class="la la-sync me-1"></i>
      Puxar do Google
    </button>
  </div>
</template>
