<script lang="ts" setup>
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import LibraryAssignModal from "@/components/admin/LibraryAssignModal.vue";
import LibraryMaterialCard from "@/components/admin/LibraryMaterialCard.vue";
import FilterField from "@/components/ui/FilterField.vue";
import FilterPanel from "@/components/ui/FilterPanel.vue";
import ListPagination from "@/components/ui/ListPagination.vue";
import type { SelectOption } from "@/components/ui/select.types";
import { usePermissions } from "@/composables/usePermissions";
import { notify, notifyRemoved, notifySaved } from "@/lib/actionNotification";
import { countActiveFilters } from "@/lib/filters/query";
import {
  deleteLibraryMaterial,
  downloadLibraryMaterial,
  getLibraryMaterial,
  getLibraryMaterialPlucks,
  getLibraryMaterialStudents,
  listLibraryCategories,
  listLibraryMaterials,
  updateLibraryMaterial,
} from "@/lib/library";
import type { LibraryCategory, LibraryMaterial } from "@/lib/types";

const {
  canViewLibraryMaterials,
  canCreateLibraryMaterials,
  canUpdateLibraryMaterials,
  canDeleteLibraryMaterials,
} = usePermissions();

const route = useRoute();
const router = useRouter();

const materials = ref<LibraryMaterial[]>([]);
const folders = ref<LibraryCategory[]>([]);
const loading = ref(true);
const error = ref("");
const page = ref(1);
const lastPage = ref(1);
const total = ref(0);
const titleFilter = ref("");
const categoryNames = ref<Record<string, string>>({});
const studentOptions = ref<SelectOption[]>([]);

const assigning = ref<LibraryMaterial | null>(null);
const assignedStudentIds = ref<(string | number)[]>([]);
const assignSaving = ref(false);
const assignError = ref("");

const folderId = computed(() => {
  const raw = route.query.folder;
  const value = typeof raw === "string" ? Number(raw) : NaN;
  return Number.isInteger(value) && value > 0 ? value : null;
});

const folderName = computed(() =>
  folderId.value ? (categoryNames.value[String(folderId.value)] ?? "Pasta") : ""
);

// Na raiz, a busca por título lista arquivos de todas as pastas.
const showFolders = computed(() => !folderId.value && !titleFilter.value.trim());

const activeFilterCount = computed(() => countActiveFilters([titleFilter.value]));

const newMaterialLink = computed(() =>
  folderId.value
    ? { path: "/library/materials/create", query: { category: String(folderId.value) } }
    : { path: "/library/materials/create" }
);

async function loadOptions() {
  const plucks = await getLibraryMaterialPlucks();
  categoryNames.value = plucks.categories;
  studentOptions.value = Object.entries(plucks.students).map(([value, label]) => ({
    value: Number(value),
    label,
  }));
}

async function loadList() {
  if (!canViewLibraryMaterials.value) {
    error.value = "Você não tem permissão para listar materiais da biblioteca.";
    loading.value = false;
    return;
  }

  loading.value = true;
  error.value = "";

  try {
    if (showFolders.value) {
      const result = await listLibraryCategories({ limit: 200 });
      folders.value = result.data;
      materials.value = [];
      total.value = result.total;
      lastPage.value = 1;
      return;
    }

    const result = await listLibraryMaterials({
      page: page.value,
      title: titleFilter.value.trim() || undefined,
      categoryId: folderId.value ?? undefined,
    });

    materials.value = result.data;
    lastPage.value = result.last_page;
    total.value = result.total;
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : "Erro ao carregar materiais da biblioteca";
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  page.value = 1;
  loadList();
}

function clearFilters() {
  titleFilter.value = "";
  page.value = 1;
  loadList();
}

function openFolder(item: LibraryCategory) {
  router.push({ path: route.path, query: { folder: String(item.id) } });
}

function goToRoot() {
  router.push({ path: route.path });
}

watch(folderId, () => {
  titleFilter.value = "";
  page.value = 1;
  loadList();
});

function goToPage(nextPage: number) {
  if (nextPage < 1 || nextPage > lastPage.value) return;
  page.value = nextPage;
  loadList();
}

async function openAssign(item: LibraryMaterial) {
  assignError.value = "";
  assigning.value = item;

  try {
    const detail = await getLibraryMaterial(item.id);
    assignedStudentIds.value = getLibraryMaterialStudents(detail).map(
      (student) => student.id
    );
  } catch (e) {
    assignError.value =
      e instanceof Error ? e.message : "Erro ao carregar alunos do material";
  }
}

async function saveAssign() {
  if (!assigning.value) return;

  assignSaving.value = true;
  assignError.value = "";

  try {
    await updateLibraryMaterial(assigning.value.id, {
      student_ids: assignedStudentIds.value.map(Number),
    });
    notifySaved("Atribuição", true);
    assigning.value = null;
    await loadList();
  } catch (e) {
    assignError.value =
      e instanceof Error ? e.message : "Erro ao atribuir o material";
  } finally {
    assignSaving.value = false;
  }
}

async function downloadMaterial(item: LibraryMaterial) {
  try {
    const blob = await downloadLibraryMaterial(item.id);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = item.original_name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  } catch (e) {
    notify.error(e instanceof Error ? e.message : "Erro ao baixar o arquivo");
  }
}

async function removeMaterial(item: LibraryMaterial) {
  if (!canDeleteLibraryMaterials.value) return;
  if (!confirm(`Remover o material "${item.title}"?`)) return;

  try {
    await deleteLibraryMaterial(item.id);
    notifyRemoved("Material");
    await loadList();
  } catch (e) {
    notify.error(e instanceof Error ? e.message : "Erro ao remover o material");
  }
}

onMounted(async () => {
  await loadOptions();
  await loadList();
});
</script>

<template>
  <div class="container-fluid">
    <div class="row page-titles mx-0">
      <div class="col-sm-6 p-md-0">
        <div class="welcome-text">
          <h4>Biblioteca · Materiais</h4>
          <nav v-if="folderId" class="library-breadcrumb" aria-label="Caminho">
            <button type="button" class="library-breadcrumb__link" @click="goToRoot">
              Pastas
            </button>
            <span class="library-breadcrumb__sep">/</span>
            <strong>{{ folderName }}</strong>
          </nav>
          <p v-else class="mb-0">Cadastre arquivos e atribua a alunos ou categorias</p>
        </div>
      </div>
      <div
        v-if="canCreateLibraryMaterials || folderId"
        class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex gap-2"
      >
        <button
          v-if="folderId"
          type="button"
          class="btn btn-outline-primary"
          @click="goToRoot"
        >
          <i class="la la-arrow-left me-1"></i>
          Voltar para as pastas
        </button>
        <RouterLink
          v-if="canCreateLibraryMaterials"
          :to="newMaterialLink"
          class="btn btn-primary"
        >
          <i class="la la-plus me-1"></i>
          Novo material
        </RouterLink>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger">{{ error }}</div>

    <FilterPanel
      :active-count="activeFilterCount"
      @filter="handleSearch"
      @clear="clearFilters"
    >
      <div class="row g-3">
        <div class="col-md-6 col-lg-4">
          <FilterField label="Título" id="library-material-filter-title">
            <input
              id="library-material-filter-title"
              v-model="titleFilter"
              type="text"
              class="form-control"
              placeholder="Título do material..."
              @keyup.enter="handleSearch"
            />
          </FilterField>
        </div>
      </div>
    </FilterPanel>

    <div class="card">
      <div class="card-header">
        <h4 class="card-title mb-0">
          {{ showFolders ? "Pastas" : folderName || "Materiais" }} ({{ total }})
        </h4>
      </div>
      <div class="card-body">
        <div v-if="loading" class="text-center py-4">Carregando...</div>
        <template v-else-if="showFolders">
          <div v-if="folders.length === 0" class="text-center text-muted py-5">
            Nenhuma pasta cadastrada
          </div>
          <div v-else class="library-folder-grid">
            <button
              v-for="folder in folders"
              :key="folder.id"
              type="button"
              class="library-folder"
              @click="openFolder(folder)"
            >
              <svg class="library-folder__icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"
                />
              </svg>
              <span class="library-folder__text">
                <span class="library-folder__name" :title="folder.name">{{ folder.name }}</span>
                <span class="library-folder__meta">
                  {{ folder.materials_count ?? 0 }}
                  {{ (folder.materials_count ?? 0) === 1 ? "arquivo" : "arquivos" }}
                </span>
              </span>
            </button>
          </div>
        </template>
        <div v-else-if="materials.length === 0" class="text-center text-muted py-5">
          {{ folderId ? "Esta pasta está vazia" : "Nenhum material encontrado" }}
        </div>
        <div v-else class="library-file-grid">
          <LibraryMaterialCard
            v-for="item in materials"
            :key="item.id"
            :material="item"
            :can-assign="canUpdateLibraryMaterials"
            :can-edit="canUpdateLibraryMaterials"
            :can-delete="canDeleteLibraryMaterials"
            @download="downloadMaterial(item)"
            @assign="openAssign(item)"
            @delete="removeMaterial(item)"
          />
        </div>

        <ListPagination
          v-if="!showFolders"
          :page="page"
          :last-page="lastPage"
          :total="total"
          @update:page="goToPage"
        />
      </div>
    </div>

    <LibraryAssignModal
      v-if="assigning"
      :title="`Atribuir “${assigning.title}”`"
      subtitle="O aluno recebe só este arquivo. Para liberar a pasta inteira, atribua a categoria."
      :student-ids="assignedStudentIds"
      :options="studentOptions"
      :saving="assignSaving"
      :error="assignError"
      @update:student-ids="assignedStudentIds = $event"
      @close="assigning = null"
      @save="saveAssign"
    />
  </div>
</template>

<style scoped>
.library-breadcrumb {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.library-breadcrumb__link {
  background: none;
  border: 0;
  padding: 0;
  color: var(--bs-primary, #5c0e24);
  cursor: pointer;
}

.library-breadcrumb__link:hover {
  text-decoration: underline;
}

.library-breadcrumb__sep {
  color: #9aa0a6;
}

.library-folder-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.25rem;
}

.library-folder {
  display: flex;
  align-items: center;
  gap: 1.1rem;
  padding: 1.75rem 1.5rem;
  text-align: left;
  background: #f6f7fb;
  border: 1px solid #e6e8ef;
  border-radius: 0.75rem;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.library-folder:hover,
.library-folder:focus-visible {
  background: #eef0f8;
  border-color: #cfd3e3;
  outline: none;
}

.library-folder__icon {
  flex-shrink: 0;
  width: 3.5rem;
  height: 3.5rem;
  color: #5c0e24;
}

.library-folder__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.library-folder__name {
  font-size: 1.05rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.library-folder__meta {
  font-size: 0.85rem;
  color: #70757f;
}

@media (max-width: 1199px) {
  .library-folder-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 575px) {
  .library-folder-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
