<script lang="ts" setup>
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { notify, notifySaved } from "@/lib/actionNotification";
import SingleSelect from "@/components/ui/SingleSelect.vue";
import AppCombobox from "@/components/ui/AppCombobox.vue";
import DiscountPercentInput from "@/components/ui/DiscountPercentInput.vue";
import type { SelectOption } from "@/components/ui/select.types";
import {
  createEnrollment,
  getEnrollment,
  getEnrollmentPlucks,
  regenerateEnrollmentLink,
  updateEnrollment,
} from "@/lib/enrollments";
import {
  ENROLLMENT_STATUS_LABELS,
  formatEnrollmentNumber,
  getEnrollmentCoupon,
  getEnrollmentPublicUrl,
} from "@/lib/enrollments/format";
import { listPlans } from "@/lib/plans";
import { buildActivePlanVariantOptions } from "@/lib/plans/format";
import { listTeachers } from "@/lib/teachers";
import { listGroupClasses } from "@/lib/groupClasses";
import type {
  EnrollmentPaymentMethod,
  EnrollmentPaymentTiming,
  EnrollmentStatus,
  Teacher,
  GroupClass,
} from "@/lib/types";

const route = useRoute();
const router = useRouter();

const isEdit = computed(() => Boolean(route.params.id));
const enrollmentId = computed(() => Number(route.params.id));

const studentId = ref<string | null>(null);
const leadId = ref<string | null>(null);
const teacherId = ref<string | null>(null);
const groupClassId = ref<string | null>(null);
const isGroupClass = ref(false);
const autoRenewal = ref(true);
const makeupLimit = ref<number>(0);
const planVariantId = ref<string | null>(null);
const couponName = ref("");
const discountPercent = ref<number | null>(null);
const paymentMethod = ref<EnrollmentPaymentMethod>("pix");
const paymentTiming = ref<EnrollmentPaymentTiming>("later");
const status = ref<EnrollmentStatus>("pending");

const studentOptions = ref<SelectOption[]>([]);
const leadOptions = ref<SelectOption[]>([]);
const teacherOptions = ref<SelectOption[]>([]);
const groupClassOptions = ref<SelectOption[]>([]);
const planVariantOptions = ref<SelectOption[]>([]);
const publicUrl = ref("");
const linkCopied = ref(false);
const savedStudentId = ref<number | null>(null);
const savedStatus = ref<EnrollmentStatus>("pending");

const loading = ref(false);
const saving = ref(false);
const regenerating = ref(false);
const error = ref("");

const paymentOptions: SelectOption[] = [
  { value: "pix", label: "Pix" },
  { value: "credit_card", label: "Cartão de crédito" },
];

const paymentTimingOptions: SelectOption[] = [
  { value: "later", label: "Pagamento depois" },
  { value: "immediate", label: "Pagamento imediato (QR Code ao assinar)" },
];

// Pagamento imediato gera QR Code Pix: não existe para cartão de crédito.
const timingAvailable = computed(() => paymentMethod.value === "pix");

watch(paymentMethod, (method) => {
  if (method !== "pix") paymentTiming.value = "later";
});

const statusOptions = computed<SelectOption[]>(() =>
  Object.entries(ENROLLMENT_STATUS_LABELS).map(([value, label]) => ({
    value,
    label,
  }))
);

const canRegenerateLink = computed(
  () =>
    isEdit.value &&
    savedStudentId.value === null &&
    savedStatus.value === "pending" &&
    Boolean(publicUrl.value)
);

const canShowPublicLink = computed(() => canRegenerateLink.value);

async function loadOptions() {
  const [plucks, plansResult, teachersResult, groupClassesResult] = await Promise.all([
    getEnrollmentPlucks(),
    listPlans({ active: true, limit: 100 }),
    listTeachers({ limit: 100 }),
    listGroupClasses({ limit: 100 }),
  ]);

  studentOptions.value = Object.entries(plucks.students).map(([value, label]) => ({
    value,
    label,
  }));

  leadOptions.value = Object.entries(plucks.leads ?? {}).map(([value, label]) => ({
    value,
    label,
  }));

  teacherOptions.value = teachersResult.data.map((t) => ({
    value: String(t.id),
    label: t.name,
  }));

  groupClassOptions.value = groupClassesResult.data.map((g) => ({
    value: String(g.id),
    label: g.name,
  }));

  planVariantOptions.value = buildActivePlanVariantOptions(plansResult.data);
}

async function loadForm() {
  loading.value = true;
  error.value = "";

  try {
    await loadOptions();

    if (!isEdit.value) return;

    const enrollment = await getEnrollment(enrollmentId.value);
    studentId.value = enrollment.student_id ? String(enrollment.student_id) : null;
    leadId.value = enrollment.lead_id
      ? String(enrollment.lead_id)
      : enrollment.relationships?.lead?.id
        ? String(enrollment.relationships.lead.id)
        : null;
    teacherId.value = enrollment.teacher_id ? String(enrollment.teacher_id) : null;
    groupClassId.value = enrollment.group_class_id ? String(enrollment.group_class_id) : null;
    isGroupClass.value = Boolean(enrollment.is_group_class);
    autoRenewal.value = enrollment.auto_renewal ?? true;
    makeupLimit.value = enrollment.makeup_limit ?? 0;
    savedStudentId.value = enrollment.student_id ?? null;
    planVariantId.value = enrollment.plan_variant_id ? String(enrollment.plan_variant_id) : null;
    couponName.value = getEnrollmentCoupon(enrollment)?.name ?? "";
    discountPercent.value = enrollment.discount_percent !== null && enrollment.discount_percent !== undefined
      ? Number(enrollment.discount_percent)
      : null;
    paymentMethod.value = enrollment.payment_method;
    paymentTiming.value = enrollment.payment_timing ?? "later";
    status.value = enrollment.status;
    savedStatus.value = enrollment.status;
    publicUrl.value = getEnrollmentPublicUrl(enrollment);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Erro ao carregar matrícula";
  } finally {
    loading.value = false;
  }
}

async function submit() {
  saving.value = true;
  error.value = "";

  const payload = {
    student_id: studentId.value ? Number(studentId.value) : null,
    lead_id: leadId.value ? Number(leadId.value) : null,
    teacher_id: teacherId.value ? Number(teacherId.value) : null,
    group_class_id: groupClassId.value ? Number(groupClassId.value) : null,
    plan_variant_id: planVariantId.value ? Number(planVariantId.value) : null,
    coupon_name: couponName.value.trim() || null,
    discount_percent: discountPercent.value !== null ? Number(discountPercent.value) : null,
    payment_method: paymentMethod.value,
    payment_timing: paymentTiming.value,
    status: status.value,
    is_group_class: isGroupClass.value,
    auto_renewal: autoRenewal.value,
    makeup_limit: Number(makeupLimit.value || 0),
  };

  try {
    if (isEdit.value) {
      await updateEnrollment(enrollmentId.value, payload);
      notifySaved("Matrícula", true);
      await router.push("/enrollments");
      return;
    }

    const enrollment = await createEnrollment(payload);
    publicUrl.value = getEnrollmentPublicUrl(enrollment);
    notifySaved("Matrícula", false);
    await router.push(`/enrollments/${enrollment.id}/edit`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Erro ao salvar matrícula";
  } finally {
    saving.value = false;
  }
}

async function copyLink() {
  if (!publicUrl.value) return;

  try {
    await navigator.clipboard.writeText(publicUrl.value);
    notify.success("Link copiado!");
    linkCopied.value = true;
    window.setTimeout(() => {
      linkCopied.value = false;
    }, 2000);
  } catch {
    error.value = "Não foi possível copiar o link.";
  }
}

async function regenerateLink() {
  if (!canRegenerateLink.value) return;

  regenerating.value = true;
  error.value = "";

  try {
    const enrollment = await regenerateEnrollmentLink(enrollmentId.value);
    publicUrl.value = getEnrollmentPublicUrl(enrollment);
    linkCopied.value = false;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Erro ao regerar link";
  } finally {
    regenerating.value = false;
  }
}

onMounted(loadForm);
</script>

<template>
  <div class="container-fluid">
    <div class="row page-titles mx-0">
      <div class="col-sm-6 p-md-0">
        <div class="welcome-text">
          <h4>{{ isEdit ? "Editar matrícula" : "Nova matrícula" }}</h4>
          <p class="mb-0">Escolha o plano e gerencie as configurações da matrícula</p>
        </div>
      </div>
      <div class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex">
        <RouterLink to="/enrollments" class="btn btn-outline-primary">Voltar</RouterLink>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger">{{ error }}</div>

    <div class="row">
      <div class="col-12">
        <div class="card">
          <div class="card-body">
            <div v-if="loading" class="text-center py-4">Carregando...</div>

            <form v-else @submit.prevent="submit">
              <!-- Modalidade de Matrícula -->
              <div class="row mb-4">
                <div class="col-12">
                  <label class="form-label font-weight-bold">Modalidade da Matrícula</label>
                  <div class="d-flex gap-4">
                    <div class="form-check">
                      <input
                        id="modalidadeIndividual"
                        v-model="isGroupClass"
                        :value="false"
                        type="radio"
                        class="form-check-input"
                      />
                      <label class="form-check-label" for="modalidadeIndividual">
                        Aula Individual (VIP)
                      </label>
                    </div>
                    <div class="form-check ml-4">
                      <input
                        id="modalidadeTurma"
                        v-model="isGroupClass"
                        :value="true"
                        type="radio"
                        class="form-check-input"
                      />
                      <label class="form-check-label" for="modalidadeTurma">
                        Turma de Alunos (Group Class)
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div class="row">
                <div class="col-lg-6 mb-3">
                  <AppCombobox
                    id="studentId"
                    v-model="studentId"
                    label="Aluno (opcional)"
                    :options="studentOptions"
                    placeholder="Sem aluno vinculado"
                    hint="Deixe vazio para o aluno preencher pelo link."
                  />
                </div>

                <div class="col-lg-6 mb-3">
                  <AppCombobox
                    id="leadId"
                    v-model="leadId"
                    label="Interessado (opcional)"
                    :options="leadOptions"
                    placeholder="Sem interessado vinculado"
                    hint="Vincula as respostas do formulário de aula experimental."
                  />
                </div>

                <div v-if="isGroupClass" class="col-lg-6 mb-3">
                  <AppCombobox
                    id="groupClassId"
                    v-model="groupClassId"
                    label="Turma de Alunos *"
                    :options="groupClassOptions"
                    placeholder="Selecione a turma"
                  />
                </div>
                <div v-else class="col-lg-6 mb-3">
                  <AppCombobox
                    id="teacherId"
                    v-model="teacherId"
                    label="Professor Responsável (Individual)"
                    :options="teacherOptions"
                    placeholder="Selecione o professor"
                  />
                </div>

                <div class="col-lg-6 mb-3">
                  <AppCombobox
                    id="planVariantId"
                    v-model="planVariantId"
                    label="Plano / Variante"
                    :options="planVariantOptions"
                    placeholder="Selecione um plano"
                  />
                </div>

                <div class="col-lg-6 mb-3">
                  <label class="form-label" for="makeupLimit">Limite de Reposições de Aula</label>
                  <input
                    id="makeupLimit"
                    v-model="makeupLimit"
                    type="number"
                    min="0"
                    max="50"
                    class="form-control"
                    placeholder="0"
                  />
                </div>
              </div>

              <div class="row">
                <div class="col-lg-4 mb-3">
                  <label class="form-label" for="couponName">Cupom</label>
                  <input
                    id="couponName"
                    v-model="couponName"
                    type="text"
                    maxlength="255"
                    class="form-control"
                    placeholder="Nome do cupom"
                  />
                  <small class="form-text text-muted">
                    Ao salvar, o desconto do cupom é aplicado na matrícula.
                  </small>
                </div>
                <div class="col-lg-4 mb-3">
                  <DiscountPercentInput
                    id="discountPercent"
                    v-model="discountPercent"
                    label="Desconto (%)"
                    placeholder="0"
                    hint="Digite o percentual ou use ↑ / ↓"
                    :disabled="Boolean(couponName.trim())"
                  />
                </div>
                <div class="col-lg-4 mb-3">
                  <SingleSelect
                    id="paymentMethod"
                    v-model="paymentMethod"
                    label="Forma de pagamento *"
                    :options="paymentOptions"
                    required
                  />
                </div>
                <div class="col-lg-4 mb-3">
                  <SingleSelect
                    id="paymentTiming"
                    v-model="paymentTiming"
                    label="Momento do pagamento"
                    :options="paymentTimingOptions"
                    :disabled="!timingAvailable"
                  />
                  <small class="text-muted d-block mt-1">
                    <template v-if="!timingAvailable">
                      O pagamento imediato só está disponível para Pix.
                    </template>
                    <template v-else-if="paymentTiming === 'immediate'">
                      Ao assinar, a matrícula é confirmada na hora e o QR Code da 1ª mensalidade
                      aparece para o aluno pagar.
                    </template>
                    <template v-else>
                      A cobrança é gerada depois, quando a matrícula for confirmada.
                    </template>
                  </small>
                </div>
                <div v-if="isEdit" class="col-lg-4 mb-3">
                  <SingleSelect
                    id="status"
                    v-model="status"
                    label="Status"
                    :options="statusOptions"
                  />
                </div>
              </div>

              <div class="row mb-3">
                <div class="col-12">
                  <div class="form-check">
                    <input
                      id="autoRenewal"
                      v-model="autoRenewal"
                      type="checkbox"
                      class="form-check-input"
                    />
                    <label class="form-check-label" for="autoRenewal">
                      Renovação automática do contrato ao término do período
                    </label>
                  </div>
                </div>
              </div>

              <div v-if="canShowPublicLink" class="alert alert-light border mb-4">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div>
                    <strong>Link público</strong>
                    <div class="text-muted small">{{ publicUrl }}</div>
                    <div v-if="canRegenerateLink" class="text-muted small mt-1">
                      Regerar invalida o link anterior.
                    </div>
                  </div>
                  <div class="d-flex flex-wrap gap-2">
                    <button
                      v-if="canRegenerateLink"
                      type="button"
                      class="btn btn-outline-secondary btn-sm"
                      :disabled="regenerating"
                      @click="regenerateLink"
                    >
                      {{ regenerating ? "Regerando..." : "Regerar link" }}
                    </button>
                    <button type="button" class="btn btn-outline-primary btn-sm" @click="copyLink">
                      {{ linkCopied ? "Copiado!" : "Copiar link" }}
                    </button>
                  </div>
                </div>
              </div>

              <div class="d-flex justify-content-end gap-2">
                <RouterLink to="/enrollments" class="btn btn-outline-secondary">Cancelar</RouterLink>
                <button type="submit" class="btn btn-primary" :disabled="saving">
                  {{ saving ? "Salvando..." : isEdit ? "Salvar" : "Criar matrícula" }}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

