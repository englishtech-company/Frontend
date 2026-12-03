<script lang="ts" setup>
import {
  computed,
  onMounted,
  ref,
} from "vue";
import {
  RouterLink,
  useRoute,
} from "vue-router";
import ChargeFinancialSummary from "@/components/admin/ChargeFinancialSummary.vue";
import { usePermissions } from "@/composables/usePermissions";
import { notify } from "@/lib/actionNotification";
import { fortalezaToday } from "@/lib/dueDashboardFormat";
import {
  formatEnrollmentNumber,
  formatEnrollmentPlanLabel,
} from "@/lib/enrollments/format";
import {
  formatChargeStatus,
  formatCurrency,
  formatDate,
  formatDateTime,
  getChargeEnrollment,
  getChargeSchedule,
  getChargeStudent,
} from "@/lib/finance/format";
import {
  getCharge,
  getChargeFinancialSummary,
} from "@/lib/charges";
import type {
  ChargeFinancialSummary as ChargeFinancialSummaryData,
} from "@/lib/charges";
import type {
  Charge,
} from "@/lib/types";
import {
  buildChargeOverdueWhatsAppUrl,
  CHARGE_WHATSAPP_MISSING_PHONE_TOOLTIP,
  CHARGE_WHATSAPP_MISSING_PHONE_WARNING,
  CHARGE_WHATSAPP_SEND_TOOLTIP,
  isChargeOverdueForReminder,
} from "@/lib/whatsapp";

const route = useRoute();

const {
  canViewCharges,
  canUpdateCharges,
  canViewStudents,
} = usePermissions();

const chargeId = computed(() => Number(route.params.id));
const charge = ref<Charge | null>(null);
const financialSummary =
  ref<ChargeFinancialSummaryData | null>(null);
const loading = ref(true);
const error = ref("");
const financialSummaryError = ref("");

const student = computed(() =>
  charge.value
    ? getChargeStudent(charge.value)
    : null
);

const enrollment = computed(() =>
  charge.value
    ? getChargeEnrollment(charge.value)
    : null
);

const chargeSchedule = computed(() =>
  charge.value
    ? getChargeSchedule(charge.value)
    : null
);

const chargeStatus = computed(() =>
  charge.value
    ? formatChargeStatus(charge.value.status)
    : null
);

const recurrenceLabel = computed(() => {
  if (!chargeSchedule.value) {
    return "Sem recorrência";
  }

  if (chargeSchedule.value.status === "cancelled") {
    return "Cancelada";
  }

  if (chargeSchedule.value.renews_automatically) {
    return "Mensal com renovação automática";
  }

  return `${chargeSchedule.value.duration_months} cobranças programadas`;
});

const reminderOptions = computed(() => ({
  remainingAmount:
    financialSummary.value?.total_due_amount ?? null,
  referenceDate:
    financialSummary.value?.reference_date ??
    fortalezaToday(),
}));

const isOverdueReminderEligible = computed(() => {
  if (!charge.value || !financialSummary.value) {
    return false;
  }

  return isChargeOverdueForReminder(
    charge.value,
    reminderOptions.value
  );
});

const overdueWhatsAppUrl = computed(() => {
  if (!charge.value || !financialSummary.value) {
    return null;
  }

  return buildChargeOverdueWhatsAppUrl(
    charge.value,
    reminderOptions.value
  );
});

function notifyMissingWhatsApp() {
  notify.warning(CHARGE_WHATSAPP_MISSING_PHONE_WARNING);
}

async function loadCharge() {
  loading.value = true;
  error.value = "";
  financialSummaryError.value = "";

  try {
    const currentCharge = await getCharge(chargeId.value);

    charge.value = currentCharge;

    try {
      financialSummary.value =
        await getChargeFinancialSummary(
          currentCharge.id,
          fortalezaToday()
        );
    } catch (exception) {
      financialSummaryError.value =
        exception instanceof Error
          ? exception.message
          : "Erro ao carregar o resumo financeiro.";
    }
  } catch (exception) {
    error.value =
      exception instanceof Error
        ? exception.message
        : "Erro ao carregar a cobrança.";
  } finally {
    loading.value = false;
  }
}

onMounted(loadCharge);
</script>

<template>
  <div class="container-fluid">
    <div class="row page-titles mx-0">
      <div class="col-sm-6 p-md-0">
        <div class="welcome-text">
          <h4>Detalhes da cobrança</h4>

          <p class="mb-0">
            Consulta financeira e histórico dos pagamentos confirmados
          </p>
        </div>
      </div>

      <div
        class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex"
      >
        <ol class="breadcrumb">
          <li class="breadcrumb-item">
            <RouterLink to="/charges">
              Cobranças
            </RouterLink>
          </li>

          <li class="breadcrumb-item active">
            <span>
              {{ charge ? `#${charge.id}` : "Detalhes" }}
            </span>
          </li>
        </ol>
      </div>
    </div>

    <div
      v-if="error"
      class="alert alert-danger"
    >
      {{ error }}
    </div>

    <div
      v-if="loading"
      class="text-center py-5"
    >
      Carregando...
    </div>

    <div
      v-else-if="charge"
      class="row"
    >
      <div class="col-xl-3 col-lg-4">
        <div class="card">
          <div class="text-center p-3 overlay-box">
            <div
              class="charge-view__icon d-inline-flex align-items-center justify-content-center rounded-circle bg-primary text-white mb-2"
            >
              <i class="fa fa-file-invoice-dollar fa-2x"></i>
            </div>

            <h3 class="mt-3 mb-1 text-white">
              #{{ charge.id }}
            </h3>

            <span
              v-if="chargeStatus"
              class="badge"
              :class="chargeStatus.class"
            >
              {{ chargeStatus.label }}
            </span>
          </div>

          <ul class="list-group list-group-flush">
            <li class="list-group-item d-flex justify-content-between">
              <span>Valor original</span>
              <strong class="text-muted text-end ms-2">
                {{ formatCurrency(charge.expected_amount) }}
              </strong>
            </li>

            <li class="list-group-item d-flex justify-content-between">
              <span>Vencimento</span>
              <strong class="text-muted text-end ms-2">
                {{ formatDate(charge.due_date) }}
              </strong>
            </li>

            <li class="list-group-item d-flex justify-content-between">
              <span>Matrícula</span>
              <strong class="text-muted text-end ms-2">
                {{ formatEnrollmentNumber(charge.enrollment_id) }}
              </strong>
            </li>

            <li class="list-group-item d-flex justify-content-between">
              <span>Criada em</span>
              <strong class="text-muted text-end ms-2">
                {{ formatDateTime(charge.created_at) }}
              </strong>
            </li>
          </ul>

          <div class="card-footer text-center border-0 mt-0">
            <div class="profile-actions">
              <RouterLink
                to="/charges"
                class="btn btn-warning"
                title="Voltar para cobranças"
                aria-label="Voltar para cobranças"
              >
                <i class="fa fa-arrow-left"></i>
              </RouterLink>

              <template
                v-if="
                  canViewCharges &&
                  isOverdueReminderEligible
                "
              >
                <a
                  v-if="overdueWhatsAppUrl"
                  :href="overdueWhatsAppUrl"
                  class="btn btn-success charge-view__wa-btn"
                  target="_blank"
                  rel="noopener noreferrer"
                  :title="CHARGE_WHATSAPP_SEND_TOOLTIP"
                  :aria-label="`Enviar lembrete de atraso via WhatsApp para cobrança #${charge.id}`"
                >
                  <i class="fab fa-whatsapp"></i>
                </a>

                <button
                  v-else
                  type="button"
                  class="btn btn-success charge-view__wa-btn charge-view__wa-missing"
                  aria-disabled="true"
                  :title="CHARGE_WHATSAPP_MISSING_PHONE_TOOLTIP"
                  :aria-label="`Lembrete indisponível para cobrança #${charge.id}: ${CHARGE_WHATSAPP_MISSING_PHONE_TOOLTIP}`"
                  @click="notifyMissingWhatsApp"
                >
                  <i class="fab fa-whatsapp"></i>
                </button>
              </template>

              <RouterLink
                v-if="canUpdateCharges"
                :to="`/charges/${charge.id}/edit`"
                class="btn btn-primary"
                title="Editar cobrança"
                aria-label="Editar cobrança"
              >
                <i class="fa fa-pencil"></i>
              </RouterLink>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h5 class="card-title mb-0">
              Aluno e matrícula
            </h5>
          </div>

          <div class="card-body">
            <ul class="list-group list-group-flush">
              <li class="list-group-item d-flex px-0 justify-content-between">
                <span>Aluno</span>
                <strong class="text-end ms-2">
                  <RouterLink
                    v-if="student && canViewStudents"
                    :to="`/students/${student.id}`"
                    class="text-primary"
                  >
                    {{ student.name }}
                  </RouterLink>

                  <span v-else>
                    {{ student?.name ?? "Indisponível" }}
                  </span>
                </strong>
              </li>

              <li class="list-group-item d-flex px-0 justify-content-between">
                <span>Plano</span>
                <strong class="text-end ms-2">
                  {{ enrollment ? formatEnrollmentPlanLabel(enrollment) : "—" }}
                </strong>
              </li>

              <li class="list-group-item d-flex px-0 justify-content-between">
                <span>Recorrência</span>
                <strong class="text-end ms-2">
                  {{ recurrenceLabel }}
                </strong>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div class="col-xl-9 col-lg-8">
        <div
          v-if="financialSummaryError"
          class="alert alert-danger"
        >
          {{ financialSummaryError }}
        </div>

        <ChargeFinancialSummary
          v-if="financialSummary"
          :summary="financialSummary"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.charge-view__icon {
  width: 100px;
  height: 100px;
}

.profile-actions {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.5rem;
}

.charge-view__wa-btn {
  color: #fff;
}

.charge-view__wa-missing {
  opacity: 0.45;
}
</style>
