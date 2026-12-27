<script lang="ts" setup>
import { computed, onMounted, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import SingleSelect from "@/components/ui/SingleSelect.vue";
import type { SelectOption } from "@/components/ui/select.types";
import { usePermissions } from "@/composables/usePermissions";
import { notify, notifySaved } from "@/lib/actionNotification";
import {
  createLibraryMaterial,
  extractMaterialTitleFromFileName,
  formatFileSize,
  getLibraryFileIcon,
  getLibraryFileKind,
  getLibraryMaterial,
  getLibraryMaterialPlucks,
  replaceLibraryMaterial,
  updateLibraryMaterial,
} from "@/lib/library";

type QueuedMaterialItem = {
  uid: string;
  file: File;
  title: string;
};

const ACCEPTED_FILE_TYPES =
  ".pdf,.html,.htm,.png,.jpg,.jpeg,.gif,.webp,.mp3,.mp4,.wav,.m4a,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt";

const route = useRoute();
const router = useRouter();

const { canCreateLibraryMaterials, canUpdateLibraryMaterials } = usePermissions();

const isEdit = computed(() => Boolean(route.params.id));
const recordId = computed(() => Number(route.params.id));
const canSave = computed(() =>
  isEdit.value ? canUpdateLibraryMaterials.value : canCreateLibraryMaterials.value
);

const categoryId = ref<string | number | null>(
  typeof route.query.category === "string" ? route.query.category : null
);
const categoryOptions = ref<SelectOption[]>([]);

// Edit mode state (single material)
const title = ref("");
const description = ref("");
const replaceFile = ref<File | null>(null);
const currentFileName = ref("");
const lastAutoFilledTitle = ref("");

// Create mode state (multi-file upload queue)
const queuedItems = ref<QueuedMaterialItem[]>([]);
let nextUid = 1;

const loading = ref(false);
const saving = ref(false);
const uploadProgress = ref<{ current: number; total: number } | null>(null);
const error = ref("");

const backLink = computed(() => {
  const folder =
    typeof route.query.category === "string" && route.query.category
      ? route.query.category
      : categoryId.value
        ? String(categoryId.value)
        : null;

  return folder
    ? { path: "/library/materials", query: { folder } }
    : { path: "/library/materials" };
});

const submitLabel = computed(() => {
  if (!saving.value) {
    if (!isEdit.value && queuedItems.value.length > 1) {
      return `Salvar ${queuedItems.value.length} materiais`;
    }
    return "Salvar";
  }

  if (uploadProgress.value && uploadProgress.value.total > 1) {
    return `Enviando ${uploadProgress.value.current} de ${uploadProgress.value.total}...`;
  }

  return "Salvando...";
});

async function loadOptions() {
  const plucks = await getLibraryMaterialPlucks();
  categoryOptions.value = Object.entries(plucks.categories)
    .map(([value, label]) => ({
      value,
      label,
    }))
    .sort((left, right) =>
      left.label.localeCompare(right.label, "pt-BR", {
        numeric: true,
        sensitivity: "base",
      })
    );
}

async function loadForm() {
  if (!isEdit.value) return;

  loading.value = true;
  error.value = "";

  try {
    const item = await getLibraryMaterial(recordId.value);
    categoryId.value = String(item.category_id);
    title.value = item.title;
    description.value = item.description ?? "";
    currentFileName.value = item.original_name;
    lastAutoFilledTitle.value = extractMaterialTitleFromFileName(item.original_name);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Erro ao carregar o material";
  } finally {
    loading.value = false;
  }
}

function onCreateFilesChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const selectedFiles = Array.from(input.files ?? []);

  if (selectedFiles.length === 0) {
    return;
  }

  for (const selected of selectedFiles) {
    queuedItems.value.push({
      uid: `queued-${nextUid++}`,
      file: selected,
      title: extractMaterialTitleFromFileName(selected.name),
    });
  }

  error.value = "";
  // Reset input so selecting additional files from the same or another folder always triggers @change
  input.value = "";
}

function removeQueuedItem(uid: string) {
  if (saving.value) return;
  queuedItems.value = queuedItems.value.filter((item) => item.uid !== uid);
}

function onReplaceFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = input.files?.[0] ?? null;
  replaceFile.value = selected;

  if (!selected) {
    return;
  }

  const derived = extractMaterialTitleFromFileName(selected.name);
  const currentTrimmed = title.value.trim();
  const previousDefault = extractMaterialTitleFromFileName(currentFileName.value);

  if (
    !currentTrimmed ||
    currentTrimmed === lastAutoFilledTitle.value ||
    currentTrimmed === previousDefault
  ) {
    title.value = derived;
    lastAutoFilledTitle.value = derived;
  }
}

function getQueuedItemIcon(file: File): string {
  const kind = getLibraryFileKind({
    mime_type: file.type || "",
    original_name: file.name,
  });
  return getLibraryFileIcon(kind);
}

async function submit() {
  if (!canSave.value) {
    error.value = "Você não tem permissão para salvar materiais.";
    return;
  }

  if (!categoryId.value) {
    error.value = "Selecione a categoria (pasta/Tier).";
    return;
  }

  if (isEdit.value) {
    if (!title.value.trim()) {
      error.value = "Informe o título do material.";
      return;
    }

    saving.value = true;
    error.value = "";

    try {
      await updateLibraryMaterial(recordId.value, {
        category_id: Number(categoryId.value),
        title: title.value.trim(),
        description: description.value.trim() || null,
      });

      if (replaceFile.value) {
        await replaceLibraryMaterial(recordId.value, replaceFile.value);
      }

      notifySaved("Material", true);
      await router.push({
        path: "/library/materials",
        query: { folder: String(categoryId.value) },
      });
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Erro ao salvar o material";
    } finally {
      saving.value = false;
    }
    return;
  }

  if (queuedItems.value.length === 0) {
    error.value = "Selecione pelo menos um arquivo do material.";
    return;
  }

  const missingTitle = queuedItems.value.some((item) => !item.title.trim());
  if (missingTitle) {
    error.value = "Informe o título para todos os arquivos selecionados.";
    return;
  }

  saving.value = true;
  error.value = "";

  const snapshot = [...queuedItems.value];
  const totalToUpload = snapshot.length;
  let createdCount = 0;

  try {
    for (let index = 0; index < snapshot.length; index += 1) {
      const item = snapshot[index];
      uploadProgress.value = { current: index + 1, total: totalToUpload };

      await createLibraryMaterial({
        category_id: Number(categoryId.value),
        title: item.title.trim(),
        file: item.file,
      });

      createdCount += 1;
      queuedItems.value = queuedItems.value.filter((entry) => entry.uid !== item.uid);
    }

    if (totalToUpload === 1) {
      notifySaved("Material", false);
    } else {
      notify.success(`${totalToUpload} materiais enviados com sucesso!`);
    }

    await router.push({
      path: "/library/materials",
      query: { folder: String(categoryId.value) },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro ao enviar material";
    const failedFile = queuedItems.value[0]?.file.name;
    error.value = failedFile ? `${failedFile}: ${message}` : message;

    if (createdCount > 0) {
      notify.warning(
        `${createdCount} material(is) já salvo(s). Revise e reenvie os arquivos restantes.`
      );
    }
  } finally {
    saving.value = false;
    uploadProgress.value = null;
  }
}

onMounted(async () => {
  try {
    await loadOptions();
    await loadForm();
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : "Erro ao carregar opções da biblioteca";
  }
});
</script>

<template>
  <div class="container-fluid">
    <div class="row page-titles mx-0">
      <div class="col-sm-6 p-md-0">
        <div class="welcome-text">
          <h4>{{ isEdit ? "Editar material" : "Novo material" }}</h4>
          <p class="mb-0">
            {{
              isEdit
                ? "Atualize os dados ou substitua o arquivo do material didático"
                : "Selecione um ou vários arquivos didáticos para enviar de uma só vez"
            }}
          </p>
        </div>
      </div>
      <div class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex">
        <RouterLink :to="backLink" class="btn btn-outline-primary">
          Voltar
        </RouterLink>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger">{{ error }}</div>

    <div class="card">
      <div class="card-header">
        <h5 class="card-title mb-0">Dados do material</h5>
      </div>
      <div class="card-body">
        <div v-if="loading" class="text-center py-4">Carregando...</div>

        <form v-else @submit.prevent="submit">
          <div class="row">
            <div :class="isEdit ? 'col-md-6' : 'col-md-6'">
              <div class="form-group">
                <SingleSelect
                  id="library-material-category"
                  v-model="categoryId"
                  label="Categoria / Pasta (Tier)"
                  :options="categoryOptions"
                  placeholder="Selecione uma categoria"
                  required
                />
              </div>
            </div>

            <!-- Edit Mode Fields -->
            <template v-if="isEdit">
              <div class="col-md-6">
                <div class="form-group">
                  <label class="form-label" for="library-material-title">Título *</label>
                  <input
                    id="library-material-title"
                    v-model="title"
                    type="text"
                    class="form-control"
                    required
                  />
                </div>
              </div>
              <div class="col-12">
                <div class="form-group">
                  <label class="form-label" for="library-material-description">
                    Descrição
                  </label>
                  <textarea
                    id="library-material-description"
                    v-model="description"
                    class="form-control"
                    rows="3"
                  ></textarea>
                </div>
              </div>
              <div class="col-12">
                <div class="form-group">
                  <label class="form-label" for="library-material-file">
                    Substituir arquivo
                  </label>
                  <input
                    id="library-material-file"
                    type="file"
                    class="form-control"
                    :accept="ACCEPTED_FILE_TYPES"
                    @change="onReplaceFileChange"
                  />
                  <small v-if="currentFileName" class="text-muted d-block mt-1">
                    Arquivo atual: <strong>{{ currentFileName }}</strong>. Envie outro apenas se
                    quiser substituir (PDF, HTML interativo, imagens, áudio, vídeo, Office, ZIP ou
                    TXT — máx. 50 MB).
                  </small>
                </div>
              </div>
            </template>

            <!-- Create Mode Fields (Multi-File Upload + Auto-Fill) -->
            <template v-else>
              <div class="col-12">
                <div class="form-group">
                  <label class="form-label" for="library-material-files">
                    Arquivos *
                  </label>
                  <input
                    id="library-material-files"
                    type="file"
                    class="form-control"
                    multiple
                    :accept="ACCEPTED_FILE_TYPES"
                    :disabled="saving"
                    @change="onCreateFilesChange"
                  />
                  <small class="text-muted d-block mt-1">
                    Você pode selecionar vários arquivos de uma vez. O nome de cada material é
                    preenchido automaticamente com base no arquivo selecionado. Formatos aceitos:
                    PDF, HTML interativo (.html), imagens, áudio, vídeo, Office, ZIP ou TXT (máx.
                    50 MB por arquivo).
                  </small>
                </div>
              </div>

              <div v-if="queuedItems.length > 0" class="col-12 mb-3">
                <h6 class="mb-2">
                  Materiais selecionados ({{ queuedItems.length }})
                </h6>

                <div class="library-upload-queue">
                  <div
                    v-for="(item, index) in queuedItems"
                    :key="item.uid"
                    class="library-upload-item"
                  >
                    <div class="library-upload-item__header">
                      <div class="library-upload-item__file min-width-0">
                        <i :class="[getQueuedItemIcon(item.file), 'library-upload-item__icon']"></i>
                        <span class="text-truncate fw-semibold" :title="item.file.name">
                          {{ item.file.name }}
                        </span>
                        <span class="text-muted small flex-shrink-0">
                          ({{ formatFileSize(item.file.size) }})
                        </span>
                      </div>
                      <button
                        type="button"
                        class="btn btn-xs sharp btn-danger flex-shrink-0"
                        title="Remover da fila"
                        :aria-label="`Remover ${item.file.name} da fila`"
                        :disabled="saving"
                        @click="removeQueuedItem(item.uid)"
                      >
                        <i class="fa fa-trash"></i>
                      </button>
                    </div>

                    <div class="mt-2">
                      <label
                        class="form-label small mb-1"
                        :for="`queued-material-title-${index}`"
                      >
                        Nome do material *
                      </label>
                      <input
                        :id="`queued-material-title-${index}`"
                        v-model="item.title"
                        type="text"
                        class="form-control"
                        placeholder="Título do material"
                        :disabled="saving"
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </div>

          <button type="submit" class="btn btn-primary" :disabled="saving || !canSave">
            {{ submitLabel }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.library-upload-queue {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.library-upload-item {
  padding: 0.9rem 1rem;
  border: 1px solid var(--border, #e6e8ef);
  border-radius: 0.65rem;
  background: var(--card, #f9fafc);
}

.library-upload-item__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.library-upload-item__file {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.library-upload-item__icon {
  font-size: 1.35rem;
  color: var(--bs-primary, #5c0e24);
  flex-shrink: 0;
}

.min-width-0 {
  min-width: 0;
}
</style>
