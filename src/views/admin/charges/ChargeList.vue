<script lang="ts" setup>
import {
  computed,
  onMounted,
  ref,
  watch,
} from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import FinancialStatusPanel from "@/components/admin/FinancialStatusPanel.vue";
import FilterField from "@/components/ui/FilterField.vue";
import FilterPanel from "@/components/ui/FilterPanel.vue";
import ListPagination from "@/components/ui/ListPagination.vue";
import { usePermissions } from "@/composables/usePermissions";
import { confirmDelete } from "@/lib/confirm";
import {
  notify,
  notifyRemoved,
} from "@/lib/actionNotification";
import { countActiveFilters } from "@/lib/filters/query";
import {
  deleteCharge,
  listCharges,
} from "@/lib/charges";
import type {
  ChargeListGroup,
  ChargeWithCurrentBalance,
  ListChargesParams,
} from "@/lib/charges";
import {
  formatEnrollmentNumber,
} from "@/lib/enrollments/format";
import {
  formatChargeStatus,
  formatCurrency,
  formatDate,
  getChargeEnrollment,
  getChargeStudent,
} from "@/lib/finance/format";
import {
  buildChargeOverdueWhatsAppUrl,
  CHARGE_WHATSAPP_MISSING_PHONE_TOOLTIP,
  CHARGE_WHATSAPP_MISSING_PHONE_WARNING,
  CHARGE_WHATSAPP_SEND_TOOLTIP,
  isChargeOverdueForReminder,
} from "@/lib/whatsapp";
import type {
  Charge,
  ChargeStatus,
  Paginated,
} from "@/lib/types";

const {
  canViewCharges,
  canCreateCharges,
  canUpdateCharges,
  canDeleteCharges,
} = usePermissions();

const charges = ref<ChargeWithCurrentBalance[]>([]);
const loading = ref(true);
const error = ref("");

const page = ref(1);
const lastPage = ref(1);
const total = ref(0);

const idFilter = ref("");
const studentNameFilter = ref("");
const enrollmentIdFilter = ref("");
const expectedAmountFilter = ref("");
const dueDateFrom = ref("");
const dueDateTo = ref("");
const route = useRoute();
const router = useRouter();
const onlyInactiveStudents = ref(false);
const groups: { value: ChargeListGroup; label: string }[] = [
  { value: "overdue", label: "Vencidas" },
  { value: "current", label: "Em dia" },
  { value: "paid", label: "Pagas" },
  { value: "cancelled", label: "Canceladas" },
];
const chargeGroup = computed(() =>
  groups.find(({ value }) => value === route.query.group)?.value ?? "overdue"
);
let latestListRequest = 0;

function displayedStatus(status: ChargeStatus): ChargeStatus {
  if (chargeGroup.value === "overdue") {
    return status === "partial" || status === "partial_overdue" ? "partial_overdue" : "overdue";
  }
  if (chargeGroup.value === "current") {
    return status === "partial" || status === "partial_overdue" ? "partial" : "open";
  }
  return status;
}

const activeFilterCount = computed(() =>
  countActiveFilters([
    idFilter.value,
    studentNameFilter.value,
    enrollmentIdFilter.value,
    expectedAmountFilter.value,
    dueDateFrom.value,
    dueDateTo.value,
  ])
);

const showActions = computed(
  () =>
    canViewCharges.value ||
    canUpdateCharges.value ||
    canDeleteCharges.value
);

function applyChargeResult(
  result: Paginated<ChargeWithCurrentBalance>
) {
  charges.value = result.data;
  lastPage.value = result.last_page;
  total.value = result.total;
}

function currentListParams(): ListChargesParams {
  return {
    page: page.value,
    id: idFilter.value.trim() ? Number(idFilter.value) : undefined,
    studentName: studentNameFilter.value.trim() || undefined,
    enrollmentId: enrollmentIdFilter.value.trim()
      ? Number(enrollmentIdFilter.value)
      : undefined,
    expectedAmount: expectedAmountFilter.value.trim() || undefined,
    dueDateFrom: dueDateFrom.value || undefined,
    dueDateTo: dueDateTo.value || undefined,
    group: chargeGroup.value,
    studentScope: onlyInactiveStudents.value ? "inactive" : "exclude-inactive",
  };
}

async function loadCharges() {
  const request = ++latestListRequest;
  if (!canViewCharges.value) {
    error.value =
      "Você não tem permissão para listar cobranças.";
    loading.value = false;
    return;
  }

  loading.value = true;
  error.value = "";

  try {
    const result = await listCharges(
      currentListParams()
    );

    if (request === latestListRequest) {
      applyChargeResult(result);
    }
  } catch (exception) {
    if (request !== latestListRequest) return;
    charges.value = [];
    total.value = 0;
    lastPage.value = 1;
    error.value =
      exception instanceof Error
        ? exception.message
        : "Erro ao carregar cobranças.";
  } finally {
    if (request === latestListRequest) loading.value = false;
  }
}

function selectGroup(group: ChargeListGroup) {
  if (chargeGroup.value === group) return;
  void router.replace({ query: { ...route.query, group: group === "overdue" ? undefined : group } });
}

function toggleInactiveStudents() {
  onlyInactiveStudents.value = !onlyInactiveStudents.value;
  total.value = 0;
  handleFilter();
}

function handleFilter() {
  page.value = 1;
  loadCharges();
}

function clearFilters() {
  idFilter.value = "";
  studentNameFilter.value = "";
  enrollmentIdFilter.value = "";
  expectedAmountFilter.value = "";
  dueDateFrom.value = "";
  dueDateTo.value = "";
  page.value = 1;
  loadCharges();
}

function goToPage(nextPage: number) {
  if (
    nextPage < 1 ||
    nextPage > lastPage.value
  ) {
    return;
  }

  page.value = nextPage;
  loadCharges();
}

async function removeCharge(charge: Charge) {
  if (!canDeleteCharges.value) {
    error.value =
      "Você não tem permissão para excluir cobranças.";
    return;
  }

  const studentName =
    getChargeStudent(charge)?.name ??
    "Aluno indisponível";

  const confirmed = await confirmDelete({
    entityLabel: "cobrança",
    itemName: `#${charge.id} - ${studentName}`,
    message:
      "Deseja remover esta cobrança? Cobranças que possuem pagamentos não podem ser excluídas.",
  });

  if (!confirmed) {
    return;
  }

  try {
    await deleteCharge(charge.id);
    notifyRemoved("Cobrança");
    await loadCharges();
  } catch (exception) {
    error.value =
      exception instanceof Error
        ? exception.message
        : "Erro ao remover a cobrança.";
  }
}

function isOverdueReminderEligible(
  charge: ChargeWithCurrentBalance
): boolean {
  return isChargeOverdueForReminder(charge);
}

function overdueWhatsAppUrl(
  charge: ChargeWithCurrentBalance
): string | null {
  return buildChargeOverdueWhatsAppUrl(charge);
}

function notifyMissingWhatsApp() {
  notify.warning(CHARGE_WHATSAPP_MISSING_PHONE_WARNING);
}

watch(chargeGroup, () => {
  total.value = 0;
  handleFilter();
});

onMounted(loadCharges);
</script>

<template>
  <div class="container-fluid">
    <div class="row page-titles mx-0">
      <div class="col-sm-6 p-md-0">
        <div class="welcome-text">
          <h4>Cobranças</h4>

          <p class="mb-0">
            Gerencie os valores e vencimentos dos alunos
          </p>
        </div>
      </div>

      <div
        v-if="canCreateCharges"
        class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex"
      >
        <RouterLink
          to="/charges/create"
          class="btn btn-primary"
        >
          <i class="la la-plus me-1"></i>
          Nova cobrança
        </RouterLink>
      </div>
    </div>

    <div
      v-if="error"
      class="alert alert-danger"
    >
      {{ error }}
    </div>

    <FinancialStatusPanel title="Situação das cobranças" divided-heading>
      <button
        v-for="group in groups"
        :key="group.value"
        type="button"
        class="btn"
        :class="chargeGroup === group.value ? 'btn-primary' : 'btn-outline-primary'"
        :aria-pressed="chargeGroup === group.value"
        @click="selectGroup(group.value)"
      >
        {{ group.label }}
      </button>

      <template #secondary>
        <span v-if="onlyInactiveStudents" role="status">
          Exibindo cobranças de alunos inativos
        </span>
        <button
          type="button"
          class="btn btn-outline-secondary charge-list__inactive-button"
          @click="toggleInactiveStudents"
        >
          <i :class="onlyInactiveStudents ? 'la la-arrow-left' : 'la la-user-friends'" aria-hidden="true"></i>
          {{ onlyInactiveStudents ? "Voltar à lista principal" : "Ver cobranças de inativos" }}
        </button>
      </template>
    </FinancialStatusPanel>

    <FilterPanel
      :active-count="activeFilterCount"
      @filter="handleFilter"
      @clear="clearFilters"
    >
      <div class="row g-3">
        <div class="col-md-6 col-lg-3">
          <FilterField label="Cobrança" id="charge-filter-id" hint="ID da cobrança">
            <input
              id="charge-filter-id"
              v-model="idFilter"
              type="number"
              min="1"
              class="form-control"
              placeholder="Ex.: 12"
              @keyup.enter="handleFilter"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Aluno" id="charge-filter-student">
            <input
              id="charge-filter-student"
              v-model="studentNameFilter"
              type="text"
              class="form-control"
              placeholder="Nome do aluno..."
              @keyup.enter="handleFilter"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Matrícula" id="charge-filter-enrollment" hint="ID da matrícula">
            <input
              id="charge-filter-enrollment"
              v-model="enrollmentIdFilter"
              type="number"
              min="1"
              class="form-control"
              placeholder="Ex.: 45"
              @keyup.enter="handleFilter"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Valor original" id="charge-filter-amount">
            <input
              id="charge-filter-amount"
              v-model="expectedAmountFilter"
              type="text"
              class="form-control"
              placeholder="Ex.: 350.00"
              @keyup.enter="handleFilter"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Vencimento desde" id="charge-filter-due-from">
            <input
              id="charge-filter-due-from"
              v-model="dueDateFrom"
              type="date"
              class="form-control"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Vencimento até" id="charge-filter-due-to">
            <input
              id="charge-filter-due-to"
              v-model="dueDateTo"
              type="date"
              class="form-control"
            />
          </FilterField>
        </div>
      </div>
    </FilterPanel>

    <div class="row">
      <div class="col-12">
        <div class="card">
          <div class="card-header charge-list__header">
            <h4 class="card-title mb-0">
              Lista de cobranças ({{ total }})
            </h4>
          </div>

          <div class="card-body">
            <div
              v-if="loading"
              class="text-center py-4"
            >
              Carregando...
            </div>

            <div
              v-else
              class="table-responsive"
            >
              <table
                class="table table-striped table-responsive-sm"
              >
                <thead>
                  <tr>
                    <th class="text-nowrap">
                      Cobrança
                    </th>

                    <th>Aluno</th>

                    <th class="text-nowrap">
                      Matrícula
                    </th>

                    <th class="text-nowrap">
                      Valor original
                    </th>

                    <th class="text-nowrap">
                      Saldo atual
                    </th>

                    <th class="text-nowrap">
                      Vencimento
                    </th>

                    <th>Status</th>

                    <th
                      v-if="showActions"
                      class="text-end text-nowrap"
                    >
                      Ações
                    </th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-if="charges.length === 0">
                    <td
                      :colspan="showActions ? 8 : 7"
                      class="text-center text-muted"
                    >
                      Nenhuma cobrança encontrada
                    </td>
                  </tr>

                  <tr
                    v-for="charge in charges"
                    :key="charge.id"
                  >
                    <td class="text-nowrap">
                      <strong>
                        #{{ charge.id }}
                      </strong>
                    </td>

                    <td>
                      <strong>
                        {{
                          getChargeStudent(charge)?.name ??
                          "Aluno indisponível"
                        }}
                      </strong>

                      <div class="small text-muted">
                        {{
                          getChargeStudent(charge)?.email ??
                          "Sem e-mail"
                        }}
                      </div>
                    </td>

                    <td class="text-nowrap">
                      <strong>
                        {{
                          getChargeEnrollment(charge)
                            ? formatEnrollmentNumber(
                                getChargeEnrollment(charge)!
                                  .id
                              )
                            : "—"
                        }}
                      </strong>
                    </td>

                    <td class="text-nowrap">
                      {{
                        formatCurrency(
                          charge.expected_amount
                        )
                      }}
                    </td>

                    <td class="text-nowrap">
                      <template
                        v-if="charge.current_balance"
                      >
                        <strong>
                          {{
                            formatCurrency(
                              charge.current_balance
                                .total_due_amount
                            )
                          }}
                        </strong>

                        <div class="small text-muted">
                          Em {{
                            formatDate(
                              charge.current_balance
                                .reference_date
                            )
                          }}
                        </div>
                      </template>

                      <span v-else>—</span>
                    </td>

                    <td class="text-nowrap">
                      {{ formatDate(charge.due_date) }}
                    </td>

                    <td class="text-nowrap">
                      <span
                        class="badge"
                        :class="
                          formatChargeStatus(displayedStatus(charge.status))
                            .class
                        "
                      >
                        {{
                          formatChargeStatus(displayedStatus(charge.status))
                            .label
                        }}
                      </span>
                    </td>

                    <td
                      v-if="showActions"
                      class="text-end text-nowrap"
                    >
                      <template
                        v-if="
                          canViewCharges &&
                          isOverdueReminderEligible(charge)
                        "
                      >
                        <a
                          v-if="overdueWhatsAppUrl(charge)"
                          :href="overdueWhatsAppUrl(charge)!"
                          class="btn btn-xs sharp btn-success me-1 charge-wa-btn"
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
                          class="btn btn-xs sharp btn-success me-1 charge-wa-btn charge-wa-missing"
                          aria-disabled="true"
                          :title="CHARGE_WHATSAPP_MISSING_PHONE_TOOLTIP"
                          :aria-label="`Lembrete indisponível para cobrança #${charge.id}: ${CHARGE_WHATSAPP_MISSING_PHONE_TOOLTIP}`"
                          @click="notifyMissingWhatsApp"
                        >
                          <i class="fab fa-whatsapp"></i>
                        </button>
                      </template>

                      <RouterLink
                        v-if="canViewCharges"
                        :to="`/charges/${charge.id}`"
                        class="btn btn-xs sharp btn-outline-primary me-1"
                        :aria-label="`Visualizar cobrança ${charge.id}`"
                      >
                        <i class="fa fa-eye"></i>
                      </RouterLink>

                      <RouterLink
                        v-if="canUpdateCharges"
                        :to="`/charges/${charge.id}/edit`"
                        class="btn btn-xs sharp btn-primary me-1"
                        :aria-label="`Editar cobrança ${charge.id}`"
                      >
                        <i class="fa fa-pencil"></i>
                      </RouterLink>

                      <button
                        v-if="canDeleteCharges"
                        type="button"
                        class="btn btn-xs sharp btn-danger"
                        :aria-label="`Excluir cobrança ${charge.id}`"
                        @click="removeCharge(charge)"
                      >
                        <i class="fa fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <ListPagination
              :page="page"
              :last-page="lastPage"
              :total="total"
              @update:page="goToPage"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.charge-list__inactive-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  color: color-mix(in srgb, var(--secondary) 63%, var(--bs-gray-900));
  white-space: normal;
}

[data-theme-version="dark"] .charge-list__inactive-button {
  color: var(--secondary);
}

.charge-list__inactive-button:hover,
.charge-list__inactive-button:active {
  color: var(--bs-gray-900);
}

.charge-list__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.charge-wa-btn {
  color: #fff;
}

.charge-wa-missing {
  opacity: 0.45;
}
</style>
