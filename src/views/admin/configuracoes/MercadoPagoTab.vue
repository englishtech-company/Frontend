<script lang="ts" setup>
/**
 * MercadoPagoTab.vue
 *
 * Aba "Mercado Pago" de Configurações: CRUD das credenciais usadas para
 * gerar o PIX dos alunos.
 *
 * Segurança: a API nunca devolve o Access Token nem a chave do webhook, só
 * uma dica com os 4 últimos caracteres. Na edição, deixar esses campos em
 * branco mantém o valor atual.
 */
import { computed, onMounted, reactive, ref } from "vue";
import { usePermissions } from "@/composables/usePermissions";
import { notify } from "@/lib/actionNotification";
import { confirmAction, confirmDelete } from "@/lib/confirm";
import { formatDateTime } from "@/lib/finance/format";
import {
  activateMercadoPagoCredential,
  createMercadoPagoCredential,
  deleteMercadoPagoCredential,
  listMercadoPagoCredentials,
  testMercadoPagoCredential,
  updateMercadoPagoCredential,
  type MercadoPagoCredential,
} from "@/lib/mercadopagoCredentials";

const {
  canCreateMercadoPagoCredentials,
  canUpdateMercadoPagoCredentials,
  canDeleteMercadoPagoCredentials,
} = usePermissions();

const credentials = ref<MercadoPagoCredential[]>([]);
const webhookUrl = ref("");
const envFallback = ref(false);
const loading = ref(true);
const loadError = ref("");
const busyId = ref<number | null>(null);

// ── Formulário (modal) ────────────────────────────────────────────────────────
const modalOpen = ref(false);
const saving = ref(false);
const formError = ref("");
const editing = ref<MercadoPagoCredential | null>(null);

const form = reactive({
  name: "",
  access_token: "",
  public_key: "",
  webhook_secret: "",
  is_active: false,
});

const isEdit = computed(() => editing.value !== null);
const hasActive = computed(() => credentials.value.some((c) => c.is_active));

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

async function load() {
  loading.value = true;
  loadError.value = "";

  try {
    const result = await listMercadoPagoCredentials();
    credentials.value = result.credentials;
    webhookUrl.value = result.webhookUrl;
    envFallback.value = result.envFallback;
  } catch (error) {
    loadError.value = errorMessage(error, "Não foi possível carregar as credenciais.");
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editing.value = null;
  Object.assign(form, {
    name: "",
    access_token: "",
    public_key: "",
    webhook_secret: "",
    is_active: !hasActive.value,
  });
  formError.value = "";
  modalOpen.value = true;
}

function openEdit(credential: MercadoPagoCredential) {
  editing.value = credential;
  Object.assign(form, {
    name: credential.name,
    access_token: "",
    public_key: credential.public_key ?? "",
    webhook_secret: "",
    is_active: credential.is_active,
  });
  formError.value = "";
  modalOpen.value = true;
}

function closeModal() {
  if (saving.value) return;
  modalOpen.value = false;
  // não deixa token/segredo digitados na memória do formulário
  form.access_token = "";
  form.webhook_secret = "";
}

async function save() {
  if (saving.value) return;

  formError.value = "";

  if (!isEdit.value && !form.access_token.trim()) {
    formError.value = "Informe o Access Token.";
    return;
  }

  saving.value = true;

  const payload = {
    name: form.name.trim(),
    access_token: form.access_token.trim() || undefined,
    public_key: form.public_key.trim() || null,
    webhook_secret: form.webhook_secret.trim() || undefined,
    is_active: form.is_active,
  };

  try {
    if (editing.value) {
      await updateMercadoPagoCredential(editing.value.id, payload);
      notify.success("Credencial atualizada.");
    } else {
      await createMercadoPagoCredential(payload);
      notify.success("Credencial cadastrada.");
    }

    modalOpen.value = false;
    form.access_token = "";
    form.webhook_secret = "";
    await load();
  } catch (error) {
    formError.value = errorMessage(error, "Não foi possível salvar a credencial.");
  } finally {
    saving.value = false;
  }
}

// ── Ações da lista ────────────────────────────────────────────────────────────
async function activate(credential: MercadoPagoCredential) {
  if (busyId.value !== null) return;

  const confirmed = await confirmAction({
    title: "Ativar esta credencial?",
    message: "Os PIX dos alunos passarão a ser gerados com esta credencial, com cobrança real.",
    confirmButtonText: "Ativar",
  });

  if (!confirmed) return;

  busyId.value = credential.id;

  try {
    await activateMercadoPagoCredential(credential.id);
    notify.success(`"${credential.name}" agora é a credencial ativa.`);
    await load();
  } catch (error) {
    notify.error(errorMessage(error, "Não foi possível ativar a credencial."));
  } finally {
    busyId.value = null;
  }
}

async function runTest(credential: MercadoPagoCredential) {
  if (busyId.value !== null) return;

  busyId.value = credential.id;

  try {
    const result = await testMercadoPagoCredential(credential.id);

    if (result.last_test_status === "ok") {
      notify.success(result.last_test_message ?? "Conexão OK.");
    } else {
      notify.error(result.last_test_message ?? "Falha ao testar a conexão.");
    }

    await load();
  } catch (error) {
    notify.error(errorMessage(error, "Não foi possível testar a credencial."));
  } finally {
    busyId.value = null;
  }
}

async function remove(credential: MercadoPagoCredential) {
  if (busyId.value !== null) return;

  const confirmed = await confirmDelete({
    entityLabel: "credencial",
    itemName: credential.name,
    message: credential.is_active
      ? `"${credential.name}" está ativa. Sem credencial ativa o sistema usa as variáveis do servidor (.env), se existirem, ou deixa de gerar PIX.`
      : undefined,
  });

  if (!confirmed) return;

  busyId.value = credential.id;

  try {
    await deleteMercadoPagoCredential(credential.id);
    notify.success("Credencial excluída.");
    await load();
  } catch (error) {
    notify.error(errorMessage(error, "Não foi possível excluir a credencial."));
  } finally {
    busyId.value = null;
  }
}

async function copyWebhookUrl() {
  try {
    await navigator.clipboard.writeText(webhookUrl.value);
    notify.success("URL do webhook copiada.");
  } catch {
    notify.warning("Não foi possível copiar. Selecione a URL e copie manualmente.");
  }
}

onMounted(load);
</script>

<template>
  <div class="card">
    <div class="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
      <div>
        <h4 class="card-title mb-0">Credenciais do Mercado Pago</h4>
        <p class="mb-0 text-muted small">
          Usadas para gerar o PIX de cobrança dos alunos. Apenas uma fica ativa por vez.
        </p>
      </div>
      <button
        v-if="canCreateMercadoPagoCredentials"
        type="button"
        class="btn btn-primary"
        @click="openCreate"
      >
        <i class="la la-plus me-1"></i>
        Nova credencial
      </button>
    </div>

    <div class="card-body">
      <div class="webhook-box mb-4">
        <label class="form-label fw-semibold mb-1" for="mp-webhook-url">
          URL do webhook
        </label>
        <div class="input-group">
          <input
            id="mp-webhook-url"
            class="form-control"
            type="text"
            :value="webhookUrl"
            readonly
          />
          <button type="button" class="btn btn-outline-primary" @click="copyWebhookUrl">
            <i class="la la-copy me-1"></i>
            Copiar
          </button>
        </div>
        <small class="text-muted">
          Cadastre esta URL no painel do Mercado Pago (Suas integrações &gt; Webhooks), evento
          "Pagamentos", e cole aqui a chave secreta gerada. A URL precisa ser pública.
        </small>
      </div>

      <div v-if="!hasActive && envFallback" class="alert alert-info py-2">
        Nenhuma credencial ativa: o sistema está usando as variáveis do servidor (.env).
      </div>
      <div v-else-if="!hasActive && !loading" class="alert alert-warning py-2">
        Nenhuma credencial ativa. Enquanto isso, o portal do aluno exibe apenas o PIX de
        demonstração.
      </div>

      <div v-if="loading" class="text-center text-muted py-4">Carregando...</div>

      <div v-else-if="loadError" class="alert alert-danger d-flex justify-content-between">
        <span>{{ loadError }}</span>
        <button type="button" class="btn btn-sm btn-outline-danger" @click="load">
          Tentar novamente
        </button>
      </div>

      <div v-else-if="credentials.length === 0" class="text-center text-muted py-4">
        Nenhuma credencial cadastrada.
      </div>

      <div v-else class="table-responsive">
        <table class="table align-middle">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Access Token</th>
              <th>Webhook</th>
              <th>Último teste</th>
              <th>Status</th>
              <th class="text-end">Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="credential in credentials" :key="credential.id">
              <td class="fw-semibold">{{ credential.name }}</td>
              <td><code>{{ credential.access_token_hint ?? "—" }}</code></td>
              <td>
                <span v-if="credential.has_webhook_secret">
                  <code>{{ credential.webhook_secret_hint }}</code>
                </span>
                <span v-else class="text-warning">Sem chave</span>
              </td>
              <td>
                <template v-if="credential.last_test_status">
                  <span
                    :class="credential.last_test_status === 'ok' ? 'text-success' : 'text-danger'"
                    :title="credential.last_test_message ?? ''"
                  >
                    {{ credential.last_test_status === "ok" ? "OK" : "Falhou" }}
                  </span>
                  <small class="text-muted d-block">
                    {{ formatDateTime(credential.last_tested_at) }}
                  </small>
                </template>
                <span v-else class="text-muted">Não testada</span>
              </td>
              <td>
                <span class="badge" :class="credential.is_active ? 'bg-success' : 'bg-secondary'">
                  {{ credential.is_active ? "Ativa" : "Inativa" }}
                </span>
              </td>
              <td class="text-end text-nowrap">
                <button
                  v-if="canUpdateMercadoPagoCredentials"
                  type="button"
                  class="btn btn-sm btn-outline-primary me-1"
                  :disabled="busyId !== null"
                  @click="runTest(credential)"
                >
                  {{ busyId === credential.id ? "..." : "Testar" }}
                </button>
                <button
                  v-if="canUpdateMercadoPagoCredentials && !credential.is_active"
                  type="button"
                  class="btn btn-sm btn-outline-success me-1"
                  :disabled="busyId !== null"
                  @click="activate(credential)"
                >
                  Ativar
                </button>
                <button
                  v-if="canUpdateMercadoPagoCredentials"
                  type="button"
                  class="btn btn-sm btn-outline-secondary me-1"
                  :disabled="busyId !== null"
                  @click="openEdit(credential)"
                >
                  Editar
                </button>
                <button
                  v-if="canDeleteMercadoPagoCredentials"
                  type="button"
                  class="btn btn-sm btn-outline-danger"
                  :disabled="busyId !== null"
                  @click="remove(credential)"
                >
                  Excluir
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- Modal criar/editar -->
  <template v-if="modalOpen">
    <div class="modal fade show d-block" tabindex="-1" role="dialog" aria-modal="true">
      <div class="modal-dialog modal-dialog-centered">
        <form class="modal-content" autocomplete="off" @submit.prevent="save">
          <div class="modal-header">
            <h5 class="modal-title">
              {{ isEdit ? "Editar credencial" : "Nova credencial" }}
            </h5>
            <button
              type="button"
              class="btn-close"
              aria-label="Fechar"
              :disabled="saving"
              @click="closeModal"
            ></button>
          </div>

          <div class="modal-body">
            <div v-if="formError" class="alert alert-danger py-2">{{ formError }}</div>

            <div class="mb-3">
              <label class="form-label" for="mp-name">Nome</label>
              <input
                id="mp-name"
                v-model="form.name"
                class="form-control"
                type="text"
                maxlength="100"
                placeholder="Ex.: Conta da escola"
                required
              />
            </div>

            <div class="mb-3">
              <label class="form-label" for="mp-token">Access Token</label>
              <input
                id="mp-token"
                v-model="form.access_token"
                class="form-control"
                type="password"
                autocomplete="new-password"
                :placeholder="
                  isEdit
                    ? `Em branco para manter (${editing?.access_token_hint ?? ''})`
                    : 'APP_USR-...'
                "
                :required="!isEdit"
              />
            </div>

            <div class="mb-3">
              <label class="form-label" for="mp-public">Public Key (opcional)</label>
              <input
                id="mp-public"
                v-model="form.public_key"
                class="form-control"
                type="text"
                autocomplete="off"
              />
            </div>

            <div class="mb-3">
              <label class="form-label" for="mp-secret">Chave secreta do webhook</label>
              <input
                id="mp-secret"
                v-model="form.webhook_secret"
                class="form-control"
                type="password"
                autocomplete="new-password"
                :placeholder="
                  isEdit && editing?.has_webhook_secret
                    ? `Em branco para manter (${editing?.webhook_secret_hint ?? ''})`
                    : 'Necessária para confirmar pagamentos automaticamente'
                "
              />
            </div>

            <div class="form-check">
              <input id="mp-active" v-model="form.is_active" class="form-check-input" type="checkbox" />
              <label class="form-check-label" for="mp-active">
                Credencial ativa (desativa as demais)
              </label>
            </div>
          </div>

          <div class="modal-footer">
            <button
              type="button"
              class="btn btn-outline-secondary"
              :disabled="saving"
              @click="closeModal"
            >
              Cancelar
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              {{ saving ? "Salvando..." : "Salvar" }}
            </button>
          </div>
        </form>
      </div>
    </div>
    <div class="modal-backdrop fade show"></div>
  </template>
</template>

<style scoped>
.webhook-box {
  padding: 12px 16px;
  border: 1px dashed var(--bs-border-color, #dee2e6);
  border-radius: 8px;
}
</style>
