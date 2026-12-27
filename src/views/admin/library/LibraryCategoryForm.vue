<script lang="ts" setup>
import { computed, onMounted, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import MultiSelect from "@/components/ui/MultiSelect.vue";
import type { SelectOption } from "@/components/ui/select.types";
import { usePermissions } from "@/composables/usePermissions";
import { notifySaved } from "@/lib/actionNotification";
import {
  createLibraryCategory,
  getLibraryCategory,
  getLibraryCategoryPlucks,
  getLibraryCategoryStudents,
  updateLibraryCategory,
} from "@/lib/library";

const route = useRoute();
const router = useRouter();

const { canCreateLibraryCategories, canUpdateLibraryCategories } = usePermissions();

const isEdit = computed(() => Boolean(route.params.id));
const recordId = computed(() => Number(route.params.id));
const canSave = computed(() =>
  isEdit.value ? canUpdateLibraryCategories.value : canCreateLibraryCategories.value
);

const name = ref("");
const description = ref("");
const studentIds = ref<(string | number)[]>([]);
const studentOptions = ref<SelectOption[]>([]);
const loading = ref(false);
const saving = ref(false);
const error = ref("");

async function loadOptions() {
  const plucks = await getLibraryCategoryPlucks();
  studentOptions.value = Object.entries(plucks.students).map(([value, label]) => ({
    value: Number(value),
    label,
  }));
}

async function loadForm() {
  loading.value = true;
  error.value = "";

  try {
    await loadOptions();

    if (!isEdit.value) {
      return;
    }

    const item = await getLibraryCategory(recordId.value);
    name.value = item.name;
    description.value = item.description ?? "";
    studentIds.value = getLibraryCategoryStudents(item).map((student) => student.id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Erro ao carregar a pasta";
  } finally {
    loading.value = false;
  }
}

async function submit() {
  if (!canSave.value) {
    error.value = "Você não tem permissão para salvar pastas.";
    return;
  }

  if (!name.value.trim()) {
    error.value = "Informe o nome da pasta.";
    return;
  }

  saving.value = true;
  error.value = "";

  const payload = {
    name: name.value.trim(),
    description: description.value.trim() || null,
    student_ids: studentIds.value.map(Number),
  };

  try {
    if (isEdit.value) {
      await updateLibraryCategory(recordId.value, payload);
    } else {
      await createLibraryCategory(payload);
    }

    notifySaved("Pasta", isEdit.value);
    await router.push("/library/materials");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Erro ao salvar a pasta";
  } finally {
    saving.value = false;
  }
}

onMounted(loadForm);
</script>

<template>
  <div class="container-fluid">
    <div class="row page-titles mx-0">
      <div class="col-sm-6 p-md-0">
        <div class="welcome-text">
          <h4>{{ isEdit ? "Editar pasta" : "Nova pasta" }}</h4>
          <p class="mb-0">
            Defina o agrupamento (ex: Tier 4, Entrevistas) e vincule os alunos
          </p>
        </div>
      </div>
      <div class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex">
        <RouterLink to="/library/materials" class="btn btn-outline-primary">
          Voltar
        </RouterLink>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger">{{ error }}</div>

    <div class="card">
      <div class="card-header">
        <h5 class="card-title mb-0">Dados da pasta</h5>
      </div>
      <div class="card-body">
        <div v-if="loading" class="text-center py-4">Carregando...</div>

        <form v-else @submit.prevent="submit">
          <div class="row">
            <div class="col-12">
              <div class="form-group">
                <label class="form-label" for="library-category-name">Nome *</label>
                <input
                  id="library-category-name"
                  v-model="name"
                  type="text"
                  class="form-control"
                  placeholder="Ex: Tier 4, Entrevistas..."
                  required
                />
              </div>
            </div>
            <div class="col-12">
              <div class="form-group">
                <label class="form-label" for="library-category-description">
                  Descrição
                </label>
                <textarea
                  id="library-category-description"
                  v-model="description"
                  class="form-control"
                  rows="3"
                ></textarea>
              </div>
            </div>
            <div class="col-12">
              <div class="form-group">
                <MultiSelect
                  id="library-category-students"
                  v-model="studentIds"
                  label="Alunos vinculados (opcional)"
                  :options="studentOptions"
                  placeholder="Selecione os alunos desta pasta (Tier)"
                  hint="Todos os alunos vinculados têm acesso aos materiais desta pasta."
                />
              </div>
            </div>
          </div>

          <button type="submit" class="btn btn-primary" :disabled="saving || !canSave">
            {{ saving ? "Salvando..." : "Salvar" }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>
