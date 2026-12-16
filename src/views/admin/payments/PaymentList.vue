<script lang="ts" setup>
import {
  computed,
  nextTick,
  onMounted,
  ref,
} from "vue";
import { RouterLink } from "vue-router";
import FinancialStatusPanel from "@/components/admin/FinancialStatusPanel.vue";
import StudentDocumentPreviewModal from "@/components/admin/StudentDocumentPreviewModal.vue";
import StudentPaymentDetailsModal from "@/components/admin/StudentPaymentDetailsModal.vue";
import FilterField from "@/components/ui/FilterField.vue";
import FilterPanel from "@/components/ui/FilterPanel.vue";
import ListPagination from "@/components/ui/ListPagination.vue";
import SingleSelect from "@/components/ui/SingleSelect.vue";
import type { SelectOption } from "@/components/ui/select.types";
import { usePermissions } from "@/composables/usePermissions";
import { getTodayDateFortaleza } from "@/lib/br/validators";
import { getChargeFinancialSummary, type ChargeFinancialSummary } from "@/lib/charges";
import { countActiveFilters } from "@/lib/filters/query";
import {
  formatChargeStatus,
  formatCurrency,
  formatDate,
  formatDateTime,
  getChargeStudent,
  getPaymentCharge,
} from "@/lib/finance/format";
import {
  getPaymentReceipt,
  listPayments,
} from "@/lib/payments";
import type { PaymentChargeView, PaymentWithReceipt } from "@/lib/payments";
import type { StudentDocument } from "@/lib/types";
import { usePaymentConfirmationStore } from "@/stores/paymentConfirmation";

const {
  canViewPayments,
  canCreatePayments,
  canViewCharges,
} = usePermissions();

const savedPayment = usePaymentConfirmationStore().takeSavedPayment();
const updatedBalance = ref<ChargeFinancialSummary | null>(null);
const balanceUnavailable = ref(false);

async function loadUpdatedBalance() {
  if (!savedPayment || !canViewCharges.value) {
    return;
  }

  try {
    updatedBalance.value = await getChargeFinancialSummary(
      savedPayment.charge_id,
      getTodayDateFortaleza(),
    );
  } catch {
    balanceUnavailable.value = true;
  }
}

const payments = ref<PaymentWithReceipt[]>([]);
const selectedPayment =
  ref<PaymentWithReceipt | null>(null);

const loading = ref(true);
const error = ref("");

const previewedReceipt =
  ref<StudentDocument | null>(null);

const page = ref(1);
const lastPage = ref(1);
const total = ref(0);

const idFilter = ref("");
const studentNameFilter = ref("");
const chargeIdFilter = ref("");
const amountFilter = ref("");
const paidAtFrom = ref("");
const paidAtTo = ref("");
const chargeStatusFilter = ref<string | number | null>(null);
const chargeView = ref<PaymentChargeView>("follow-up");
const chargeViews: { value: PaymentChargeView; label: string }[] = [
  { value: "follow-up", label: "Em acompanhamento" },
  { value: "paid", label: "Quitadas" },
  { value: "all", label: "Histórico completo" },
];
let latestListRequest = 0;
const hasReceiptFilter = ref<string | number | null>(null);

const chargeStatusOptions: SelectOption[] = [
  { value: "open", label: "Aberta" },
  { value: "paid", label: "Paga" },
  { value: "partial", label: "Parcial" },
  { value: "partial_overdue", label: "Parcial atrasada" },
  { value: "overdue", label: "Atrasada" },
  { value: "cancelled", label: "Cancelada" },
];

const availableChargeStatuses = computed(() =>
  chargeView.value === "follow-up"
    ? chargeStatusOptions.filter((option) => ["partial", "partial_overdue", "overdue"].includes(String(option.value)))
    : chargeStatusOptions
);

const hasReceiptOptions: SelectOption[] = [
  { value: "true", label: "Sim" },
  { value: "false", label: "Não" },
];

const activeFilterCount = computed(() =>
  countActiveFilters([
    idFilter.value,
    studentNameFilter.value,
    chargeIdFilter.value,
    amountFilter.value,
    paidAtFrom.value,
    paidAtTo.value,
    chargeStatusFilter.value,
    hasReceiptFilter.value,
  ])
);

const showActions = computed(
  () => canViewPayments.value
);

function getPaymentStudentName(
  payment: PaymentWithReceipt
): string {
  const charge = getPaymentCharge(payment);

  if (!charge) {
    return "Aluno indisponível";
  }

  return (
    getChargeStudent(charge)?.name ??
    "Aluno indisponível"
  );
}

function getPaymentStudentEmail(
  payment: PaymentWithReceipt
): string {
  const charge = getPaymentCharge(payment);

  if (!charge) {
    return "Sem e-mail";
  }

  return (
    getChargeStudent(charge)?.email ??
    "Sem e-mail"
  );
}

function openPaymentDetails(
  payment: PaymentWithReceipt
) {
  selectedPayment.value = payment;
}

function attachReceipt(
  payment: PaymentWithReceipt,
  receipt: StudentDocument
): PaymentWithReceipt {
  return {
    ...payment,
    receipt_document: receipt,
    relationships: {
      ...(payment.relationships ?? {}),
      receipt_document: receipt,
    },
  };
}

function detachReceipt(
  payment: PaymentWithReceipt
): PaymentWithReceipt {
  return {
    ...payment,
    receipt_document: null,
    relationships: {
      ...(payment.relationships ?? {}),
      receipt_document: null,
    },
  };
}

function handleReceiptUpdated(
  receipt: StudentDocument
) {
  if (!receipt.payment_id) {
    return;
  }

  payments.value = payments.value.map(
    (payment) =>
      payment.id === receipt.payment_id
        ? attachReceipt(payment, receipt)
        : payment
  );

  if (
    selectedPayment.value?.id ===
    receipt.payment_id
  ) {
    selectedPayment.value = attachReceipt(
      selectedPayment.value,
      receipt
    );
  }
}

function handleReceiptDeleted(
  paymentId: number
) {
  payments.value = payments.value.map(
    (payment) =>
      payment.id === paymentId
        ? detachReceipt(payment)
        : payment
  );

  if (
    selectedPayment.value?.id === paymentId
  ) {
    selectedPayment.value = detachReceipt(
      selectedPayment.value
    );
  }
}

function handlePaymentReversed(
  reversedPayment: PaymentWithReceipt
) {
  payments.value = payments.value.map(
    (payment) =>
      payment.id === reversedPayment.id
        ? {
            ...payment,
            ...reversedPayment,
            relationships: {
              ...(payment.relationships ?? {}),
              ...(reversedPayment.relationships ?? {}),
            },
          }
        : payment
  );

  selectedPayment.value =
    payments.value.find(
      (payment) =>
        payment.id === reversedPayment.id
    ) ?? reversedPayment;

  void loadPayments();
}

async function openReceiptPreview(
  receipt: StudentDocument
) {
  selectedPayment.value = null;

  await nextTick();

  previewedReceipt.value = receipt;
}

async function loadPayments() {
  const request = ++latestListRequest;
  if (!canViewPayments.value) {
    error.value =
      "Você não tem permissão para listar pagamentos.";
    loading.value = false;
    return;
  }

  loading.value = true;
  error.value = "";

  try {
    const result = await listPayments({
      page: page.value,
      chargeView: chargeView.value,
      id: idFilter.value.trim() ? Number(idFilter.value) : undefined,
      studentName: studentNameFilter.value.trim() || undefined,
      chargeId: chargeIdFilter.value.trim()
        ? Number(chargeIdFilter.value)
        : undefined,
      amount: amountFilter.value.trim() || undefined,
      paidAtFrom: paidAtFrom.value || undefined,
      paidAtTo: paidAtTo.value || undefined,
      chargeStatus: chargeStatusFilter.value
        ? String(chargeStatusFilter.value)
        : undefined,
      hasReceipt:
        hasReceiptFilter.value === "true"
          ? true
          : hasReceiptFilter.value === "false"
            ? false
            : undefined,
    });

    if (request !== latestListRequest) return;
    payments.value = result.data;
    lastPage.value = result.last_page;
    total.value = result.total;
  } catch (exception) {
    if (request !== latestListRequest) return;
    payments.value = [];
    lastPage.value = 1;
    total.value = 0;
    error.value =
      exception instanceof Error
        ? exception.message
        : "Erro ao carregar pagamentos.";
  } finally {
    if (request === latestListRequest) loading.value = false;
  }
}

function selectChargeView(view: PaymentChargeView) {
  if (view === chargeView.value) return;
  chargeView.value = view;
  chargeStatusFilter.value = null;
  total.value = 0;
  handleFilter();
}

function handleFilter() {
  page.value = 1;
  loadPayments();
}

function clearFilters() {
  idFilter.value = "";
  studentNameFilter.value = "";
  chargeIdFilter.value = "";
  amountFilter.value = "";
  paidAtFrom.value = "";
  paidAtTo.value = "";
  chargeStatusFilter.value = null;
  hasReceiptFilter.value = null;
  page.value = 1;
  loadPayments();
}

function goToPage(nextPage: number) {
  if (
    nextPage < 1 ||
    nextPage > lastPage.value
  ) {
    return;
  }

  page.value = nextPage;
  loadPayments();
}

onMounted(() => {
  void loadPayments();
  void loadUpdatedBalance();
});
</script>

<template>
  <div class="container-fluid">
    <div class="row page-titles mx-0">
      <div class="col-sm-6 p-md-0">
        <div class="welcome-text">
          <h4>Pagamentos</h4>

          <p class="mb-0">
            Registre e acompanhe os pagamentos das
            cobranças
          </p>
        </div>
      </div>

      <div
        v-if="canCreatePayments"
        class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex"
      >
        <RouterLink
          to="/payments/create"
          class="btn btn-primary"
        >
          <i class="la la-plus me-1"></i>
          Novo pagamento
        </RouterLink>
      </div>
    </div>

    <div v-if="savedPayment" class="payment-confirmation">
      <span class="payment-confirmation__icon" aria-hidden="true">
        <i class="la la-check"></i>
      </span>
      <div class="payment-confirmation__content" role="status">
        <p class="payment-confirmation__title">Pagamento registrado com sucesso.</p>
        <p class="payment-confirmation__summary">
          O pagamento de <strong>{{ formatCurrency(savedPayment.amount) }}</strong> foi registrado.
          <template v-if="canViewCharges">
            <template v-if="updatedBalance">
              Saldo restante da cobrança <b>#{{ savedPayment.charge_id }}</b>:
              <strong>{{ formatCurrency(updatedBalance.total_due_amount) }}</strong>
              em {{ formatDate(updatedBalance.reference_date) }}.
            </template>
            <template v-else-if="balanceUnavailable">
              Não foi possível consultar o saldo atualizado.
            </template>
            <template v-else>Consultando saldo atualizado…</template>
          </template>
        </p>
      </div>
      <RouterLink
        v-if="canViewCharges"
        :to="{ name: 'ChargeView', params: { id: savedPayment.charge_id } }"
        class="btn btn-primary payment-confirmation__action"
      >
        Ver cobrança
        <i class="la la-arrow-right" aria-hidden="true"></i>
      </RouterLink>
    </div>

    <div
      v-if="savedPayment"
      class="alert alert-success d-flex flex-wrap align-items-center justify-content-between gap-2"
    >
      <div role="status">
        <strong>Pagamento de {{ formatCurrency(savedPayment.amount) }} registrado.</strong>
        <div v-if="canViewCharges">
          <template v-if="updatedBalance">
            Saldo restante da cobrança #{{ savedPayment.charge_id }}:
            <strong>{{ formatCurrency(updatedBalance.total_due_amount) }}</strong>
            <span class="text-muted"> em {{ formatDate(updatedBalance.reference_date) }}.</span>
          </template>
          <template v-else-if="balanceUnavailable">
            Não foi possível consultar o saldo atualizado.
          </template>
          <template v-else>Consultando saldo atualizado…</template>
        </div>
      </div>
      <RouterLink
        v-if="canViewCharges"
        :to="{ name: 'ChargeView', params: { id: savedPayment.charge_id } }"
        class="btn btn-outline-primary btn-sm"
      >
        Ver cobrança
      </RouterLink>
    </div>

    <div
      v-if="error"
      class="alert alert-danger"
    >
      {{ error }}
    </div>

    <FinancialStatusPanel
      title="Status dos pagamentos"
      :description="chargeView === 'follow-up'
        ? 'Cobranças parciais primeiro, depois atrasadas. Pagamentos mais recentes no topo de cada grupo.'
        : undefined"
    >
      <button
        v-for="view in chargeViews"
        :key="view.value"
        type="button"
        class="btn"
        :class="chargeView === view.value ? 'btn-primary' : 'btn-outline-primary'"
        :aria-pressed="chargeView === view.value"
        @click="selectChargeView(view.value)"
      >
        {{ view.label }}
      </button>
    </FinancialStatusPanel>

    <FilterPanel
      :active-count="activeFilterCount"
      @filter="handleFilter"
      @clear="clearFilters"
    >
      <div class="row g-3">
        <div class="col-md-6 col-lg-3">
          <FilterField label="Pagamento" id="payment-filter-id" hint="ID do pagamento">
            <input
              id="payment-filter-id"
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
          <FilterField label="Aluno" id="payment-filter-student">
            <input
              id="payment-filter-student"
              v-model="studentNameFilter"
              type="text"
              class="form-control"
              placeholder="Nome do aluno..."
              @keyup.enter="handleFilter"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Cobrança" id="payment-filter-charge" hint="ID da cobrança">
            <input
              id="payment-filter-charge"
              v-model="chargeIdFilter"
              type="number"
              min="1"
              class="form-control"
              placeholder="Ex.: 45"
              @keyup.enter="handleFilter"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Valor pago" id="payment-filter-amount">
            <input
              id="payment-filter-amount"
              v-model="amountFilter"
              type="text"
              class="form-control"
              placeholder="Ex.: 350.00"
              @keyup.enter="handleFilter"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Data pagamento desde" id="payment-filter-paid-from">
            <input
              id="payment-filter-paid-from"
              v-model="paidAtFrom"
              type="date"
              class="form-control"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Data pagamento até" id="payment-filter-paid-to">
            <input
              id="payment-filter-paid-to"
              v-model="paidAtTo"
              type="date"
              class="form-control"
            />
          </FilterField>
        </div>
        <div v-if="chargeView !== 'paid'" class="col-md-6 col-lg-3">
          <FilterField label="Status da cobrança" id="payment-filter-charge-status">
            <SingleSelect
              id="payment-filter-charge-status"
              v-model="chargeStatusFilter"
              :options="availableChargeStatuses"
              placeholder="Todos os status"
              :searchable="false"
              aria-label="Filtrar pelo status da cobrança"
            />
          </FilterField>
        </div>
        <div class="col-md-6 col-lg-3">
          <FilterField label="Comprovante" id="payment-filter-receipt">
            <SingleSelect
              id="payment-filter-receipt"
              v-model="hasReceiptFilter"
              :options="hasReceiptOptions"
              placeholder="Todos"
              :searchable="false"
              aria-label="Filtrar por comprovante"
            />
          </FilterField>
        </div>
      </div>
    </FilterPanel>

    <div class="row">
      <div class="col-12">
        <div class="card">
          <div class="card-header payment-list__header">
            <h4 class="card-title mb-0">
              Lista de pagamentos ({{ total }})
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
                class="table table-striped table-responsive-sm payment-list__table"
              >
                <colgroup>
                  <col class="payment-list__payment-column" />
                  <col class="payment-list__student-column" />
                  <col class="payment-list__charge-column" />
                  <col class="payment-list__amount-column" />
                  <col class="payment-list__date-column" />
                  <col class="payment-list__status-column" />
                  <col class="payment-list__receipt-column" />
                  <col class="payment-list__actions-column" />
                </colgroup>

                <thead>
                  <tr>
                    <th>
                      Pagamento
                    </th>

                    <th>Aluno</th>

                    <th>
                      Cobrança
                    </th>

                    <th>
                      Valor pago
                    </th>

                    <th>
                      Data do pagamento
                    </th>

                    <th>Status da cobrança</th>

                    <th>Comprovante</th>

                    <th
                      v-if="showActions"
                      class="text-end"
                    >
                      Ações
                    </th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-if="payments.length === 0">
                    <td
                      :colspan="showActions ? 8 : 7"
                      class="text-center text-muted"
                    >
                      Nenhum pagamento encontrado
                    </td>
                  </tr>

                  <tr
                    v-for="payment in payments"
                    :key="payment.id"
                    :class="{
                      'payment-list__row--reversed': payment.reversed_at,
                    }"
                  >
                    <td class="text-nowrap">
                      <strong>
                        #{{ payment.id }}
                      </strong>

                      <div
                        v-if="payment.reversed_at"
                        class="mt-1"
                      >
                        <span class="badge badge-warning">
                          Estornado
                        </span>
                      </div>
                    </td>

                    <td class="payment-list__student-cell">
                      <strong>
                        {{
                          getPaymentStudentName(
                            payment
                          )
                        }}
                      </strong>

                      <div class="small text-muted">
                        {{
                          getPaymentStudentEmail(
                            payment
                          )
                        }}
                      </div>
                    </td>

                    <td class="text-nowrap">
                      <strong>
                        {{
                          getPaymentCharge(payment)
                            ? `#${
                                getPaymentCharge(
                                  payment
                                )!.id
                              }`
                            : "—"
                        }}
                      </strong>
                    </td>

                    <td class="text-nowrap">
                      {{
                        formatCurrency(
                          payment.amount
                        )
                      }}
                    </td>

                    <td class="text-nowrap">
                      {{
                        formatDateTime(
                          payment.paid_at
                        )
                      }}
                    </td>

                    <td class="text-nowrap">
                      <span
                        v-if="getPaymentCharge(payment)"
                        class="badge"
                        :class="
                          formatChargeStatus(
                            getPaymentCharge(payment)!
                              .status
                          ).class
                        "
                      >
                        {{
                          formatChargeStatus(
                            getPaymentCharge(payment)!
                              .status
                          ).label
                        }}
                      </span>

                      <span
                        v-else
                        class="text-muted"
                      >
                        —
                      </span>
                    </td>

                    <td>
                      <button
                        v-if="getPaymentReceipt(payment)"
                        type="button"
                        class="btn btn-xs btn-outline-primary text-nowrap"
                        @click="
                          openReceiptPreview(
                            getPaymentReceipt(payment)!
                          )
                        "
                      >
                        <i class="la la-eye me-1"></i>
                        Visualizar
                      </button>

                      <a
                        v-else-if="payment.receipt_url"
                        :href="payment.receipt_url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn btn-xs btn-outline-primary"
                      >
                        Abrir
                      </a>

                      <span
                        v-else
                        class="text-muted small"
                      >
                        Não informado
                      </span>
                    </td>

                    <td
                      v-if="showActions"
                      class="text-end text-nowrap"
                    >
                      <button
                        type="button"
                        class="btn btn-xs sharp btn-outline-primary"
                        :aria-label="`Ver detalhes e gerenciar comprovante do pagamento ${payment.id}`"
                        @click="openPaymentDetails(payment)"
                      >
                        <i class="fa fa-eye"></i>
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

    <StudentPaymentDetailsModal
      :payment="selectedPayment"
      @close="selectedPayment = null"
      @receipt-updated="handleReceiptUpdated"
      @receipt-deleted="handleReceiptDeleted"
      @payment-reversed="handlePaymentReversed"
      @preview-receipt="openReceiptPreview"
    />

    <StudentDocumentPreviewModal
      :document="previewedReceipt"
      @close="previewedReceipt = null"
    />
  </div>
</template>

<style scoped>
.payment-confirmation {
  --confirmation-surface: var(--bs-white);
  --confirmation-tint: var(--bs-success);
  --confirmation-text: color-mix(in srgb, var(--bs-gray-900) 72%, var(--confirmation-tint));
  --confirmation-emphasis: color-mix(in srgb, var(--bs-gray-900) 59%, var(--confirmation-tint));
  --confirmation-border: color-mix(in srgb, var(--confirmation-tint) 33%, var(--confirmation-surface));

  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem clamp(0.8rem, 1.5vw, 1.25rem);
  margin-bottom: clamp(1rem, 2vw, 1.75rem);
  padding: clamp(0.85rem, 2vw, 1.35rem);
  border: 1px solid var(--confirmation-border);
  border-radius: 0.9rem;
  background: linear-gradient(
    color-mix(in srgb, var(--confirmation-tint) 7%, var(--confirmation-surface)),
    color-mix(in srgb, var(--confirmation-tint) 13%, var(--confirmation-surface))
  );
  color: var(--confirmation-text);
  box-shadow: 0 0.45rem 0.85rem color-mix(in srgb, var(--confirmation-emphasis) 12%, transparent);
}

[data-theme-version="dark"] .payment-confirmation {
  --confirmation-surface: var(--bs-gray-900);
  --confirmation-text: var(--bs-gray-100);
  --confirmation-emphasis: color-mix(in srgb, var(--confirmation-tint) 65%, var(--bs-white));
}

.payment-confirmation__icon {
  display: grid;
  place-items: center;
  width: clamp(2.4rem, 4.3vw, 3.6rem);
  aspect-ratio: 1;
  border-radius: 50%;
  background: color-mix(in srgb, var(--confirmation-tint) 25%, var(--confirmation-surface));
  color: var(--confirmation-emphasis);
  font-size: clamp(1.45rem, 3vw, 2.15rem);
}

.payment-confirmation__content {
  padding-inline-start: clamp(0.65rem, 1.25vw, 1.15rem);
  border-inline-start: 2px solid var(--confirmation-border);
}

.payment-confirmation__title,
.payment-confirmation__summary {
  margin: 0;
}

.payment-confirmation__title {
  margin-bottom: 0.3rem;
  color: var(--confirmation-emphasis);
  font-size: clamp(1.05rem, 1.7vw, 1.45rem);
  font-weight: 700;
  line-height: 1.25;
}

.payment-confirmation__summary {
  font-size: clamp(0.86rem, 1.2vw, 1.05rem);
}

.payment-confirmation__summary strong {
  color: var(--confirmation-emphasis);
}

.payment-confirmation__action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  white-space: nowrap;
}

@media (max-width: 991.98px) {
  .payment-confirmation {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .payment-confirmation__action {
    grid-column: 2;
    justify-self: start;
  }
}

.payment-list__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.payment-list__row--reversed td {
  color: #6c757d;
}

@media (min-width: 1200px) {
  .payment-list__table {
    width: 100%;
    table-layout: fixed;
  }

  .payment-list__payment-column {
    width: 10%;
  }

  .payment-list__student-column {
    width: 18%;
  }

  .payment-list__charge-column {
    width: 9%;
  }

  .payment-list__amount-column {
    width: 11%;
  }

  .payment-list__date-column {
    width: 15%;
  }

  .payment-list__status-column {
    width: 14%;
  }

  .payment-list__receipt-column {
    width: 15%;
  }

  .payment-list__actions-column {
    width: 8%;
  }

  .payment-list__table th,
  .payment-list__table td {
    padding-right: 0.5rem;
    padding-left: 0.5rem;
    vertical-align: middle;
  }

  .payment-list__table th {
    line-height: 1.2;
    white-space: normal;
  }

  .payment-list__student-cell {
    overflow-wrap: anywhere;
  }
}
</style>
