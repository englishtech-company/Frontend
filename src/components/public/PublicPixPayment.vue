<script lang="ts" setup>
/**
 * PublicPixPayment.vue
 *
 * QR Code Pix da 1ª mensalidade, exibido na página pública logo após a
 * assinatura (matrículas com pagamento imediato). Consulta o status a cada
 * poucos segundos e confirma sozinho quando o Pix é pago.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  getPublicEnrollmentPix,
  getPublicEnrollmentPixStatus,
  type PublicPixPayment,
} from "@/lib/public-enrollments";

const props = defineProps<{ paymentToken: string }>();
const emit = defineEmits<{ paid: [] }>();

const POLL_MS = 5000;

const pix = ref<PublicPixPayment | null>(null);
const loading = ref(true);
const error = ref("");
const paid = ref(false);
const copied = ref(false);
let timer: ReturnType<typeof setInterval> | null = null;

const amountLabel = computed(() =>
  pix.value
    ? Number(pix.value.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : ""
);

const isExpired = computed(() => {
  if (!pix.value) return false;
  if (["expired", "cancelled"].includes(pix.value.status)) return true;
  if (!pix.value.expires_at) return false;
  // expires_at vem no fuso do servidor (UTC)
  return new Date(pix.value.expires_at.replace(" ", "T") + "Z").getTime() <= Date.now();
});

function stopPolling() {
  if (timer) clearInterval(timer);
  timer = null;
}

function markPaid() {
  stopPolling();
  paid.value = true;
  emit("paid");
}

async function poll() {
  if (isExpired.value) return stopPolling();

  try {
    if ((await getPublicEnrollmentPixStatus(props.paymentToken)) === "paid") markPaid();
  } catch {
    // falha momentânea: tenta de novo no próximo ciclo
  }
}

async function load() {
  loading.value = true;
  error.value = "";
  stopPolling();

  try {
    pix.value = await getPublicEnrollmentPix(props.paymentToken);

    if (pix.value.status === "paid" || Number(pix.value.amount) <= 0) {
      markPaid();
    } else {
      timer = setInterval(poll, POLL_MS);
    }
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : "Não foi possível gerar o Pix agora. Tente novamente.";
  } finally {
    loading.value = false;
  }
}

async function copy() {
  if (!pix.value?.copy_paste) return;

  try {
    await navigator.clipboard.writeText(pix.value.copy_paste);
  } catch {
    const field = document.getElementById("public-pix-code") as HTMLTextAreaElement | null;
    field?.select();
    document.execCommand("copy");
  }

  copied.value = true;
  setTimeout(() => (copied.value = false), 2500);
}

onMounted(load);
onBeforeUnmount(stopPolling);
</script>

<template>
  <div class="public-pix">
    <div v-if="loading" class="text-center text-muted py-4">Gerando seu Pix...</div>

    <div v-else-if="paid" class="alert alert-success d-flex align-items-center gap-2 mb-0">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 12.5l4.5 4.5L19 7.5"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <span>Pagamento confirmado! Obrigado.</span>
    </div>

    <div v-else-if="error" class="alert alert-danger mb-0">
      <p class="mb-2">{{ error }}</p>
      <button type="button" class="btn btn-sm btn-outline-danger" @click="load">
        Tentar novamente
      </button>
    </div>

    <div v-else-if="isExpired" class="text-center">
      <p class="text-muted">Este Pix expirou. Gere um novo para pagar.</p>
      <button type="button" class="btn btn-primary" @click="load">Gerar novo Pix</button>
    </div>

    <div v-else-if="pix" class="text-center">
      <p class="public-pix__amount">{{ amountLabel }}</p>
      <p class="text-muted small">Escaneie o QR Code no app do seu banco.</p>

      <img
        v-if="pix.qr_image"
        :src="pix.qr_image"
        alt="QR Code Pix"
        class="public-pix__qr"
        width="220"
        height="220"
      />

      <div class="public-pix__copy text-start">
        <label for="public-pix-code" class="form-label small text-muted">Pix copia e cola</label>
        <textarea
          id="public-pix-code"
          class="form-control public-pix__code"
          :value="pix.copy_paste ?? ''"
          rows="3"
          readonly
        ></textarea>
        <button type="button" class="btn btn-outline-primary w-100 mt-2" @click="copy">
          {{ copied ? "Código copiado" : "Copiar código" }}
        </button>
      </div>

      <p class="text-muted small mt-3 mb-0">
        Aguardando pagamento. A confirmação é automática, não precisa sair desta tela.
      </p>
    </div>
  </div>
</template>

<style scoped>
.public-pix__amount {
  font-size: 1.7rem;
  font-weight: 800;
  margin-bottom: 4px;
}

.public-pix__qr {
  width: 220px;
  height: 220px;
  padding: 8px;
  border: 1px solid #dee2e6;
  border-radius: 16px;
  background: #fff;
  margin: 8px auto 16px;
  display: block;
}

.public-pix__copy {
  max-width: 420px;
  margin: 0 auto;
}

.public-pix__code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.75rem;
  resize: none;
  word-break: break-all;
}
</style>
