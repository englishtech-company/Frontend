<script lang="ts" setup>
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import LibraryMaterialCard from "@/components/admin/LibraryMaterialCard.vue";
import FilterField from "@/components/ui/FilterField.vue";
import FilterPanel from "@/components/ui/FilterPanel.vue";
import ListPagination from "@/components/ui/ListPagination.vue";
import { usePermissions } from "@/composables/usePermissions";
import { notify, notifyRemoved } from "@/lib/actionNotification";
import { countActiveFilters } from "@/lib/filters/query";
import {
  LIBRARY_MATERIALS_PER_PAGE,
  deleteLibraryCategory,
  deleteLibraryMaterial,
  downloadLibraryMaterial,
  getLibraryCategory,
  getLibraryMaterialPlucks,
  listLibraryCategories,
  listLibraryMaterials,
} from "@/lib/library";
import type { LibraryCategory, LibraryMaterial } from "@/lib/types";

const {
  canViewLibraryMaterials,
  canCreateLibraryMaterials,
  canUpdateLibraryMaterials,
  canDeleteLibraryMaterials,
  canViewLibraryCategories,
  canCreateLibraryCategories,
  canUpdateLibraryCategories,
  canDeleteLibraryCategories,
} = usePermissions();

const route = useRoute();
const router = useRouter();

const materials = ref<LibraryMaterial[]>([]);
const folders = ref<LibraryCategory[]>([]);
const currentFolder = ref<LibraryCategory | null>(null);
const loading = ref(true);
const error = ref("");
const page = ref(1);
const lastPage = ref(1);
const total = ref(0);
const titleFilter = ref("");
const categoryNames = ref<Record<string, string>>({});

const folderId = computed(() => {
  const raw = route.query.folder;
  const value = typeof raw === "string" ? Number(raw) : NaN;
  return Number.isInteger(value) && value > 0 ? value : null;
});

const folderName = computed(() =>
  folderId.value
    ? (currentFolder.value?.name ?? categoryNames.value[String(folderId.value)] ?? "Pasta")
    : ""
);

// Na raiz, a busca por título lista arquivos de todas as pastas.
const showFolders = computed(() => !folderId.value && !titleFilter.value.trim());

const showFolderActions = computed(
  () => canUpdateLibraryCategories.value || canDeleteLibraryCategories.value
);

const activeFilterCount = computed(() => countActiveFilters([titleFilter.value]));

const newMaterialLink = computed(() =>
  folderId.value
    ? { path: "/library/materials/create", query: { category: String(folderId.value) } }
    : { path: "/library/materials/create" }
);

function formatStudentCount(count?: number): string {
  const totalStudents = count ?? 0;
  return `${totalStudents} ${totalStudents === 1 ? "aluno" : "alunos"}`;
}

function formatFileCount(count?: number): string {
  const totalFiles = count ?? 0;
  return `${totalFiles} ${totalFiles === 1 ? "arquivo" : "arquivos"}`;
}

async function loadOptions() {
  if (!canViewLibraryMaterials.value) return;
  const plucks = await getLibraryMaterialPlucks();
  categoryNames.value = plucks.categories;
}

async function loadCurrentFolderDetail() {
  if (!folderId.value || !canViewLibraryCategories.value) {
    currentFolder.value = null;
    return;
  }

  try {
    currentFolder.value = await getLibraryCategory(folderId.value);
    categoryNames.value[String(currentFolder.value.id)] = currentFolder.value.name;
  } catch {
    currentFolder.value = null;
  }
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
      currentFolder.value = null;
      const result = await listLibraryCategories({ limit: 200 });
      folders.value = [...result.data].sort((left, right) =>
        left.name.localeCompare(right.name, "pt-BR", {
          numeric: true,
          sensitivity: "base",
        })
      );
      for (const item of result.data) {
        categoryNames.value[String(item.id)] = item.name;
      }
      materials.value = [];
      total.value = result.total;
      lastPage.value = 1;
      return;
    }

    const [result] = await Promise.all([
      listLibraryMaterials({
        page: page.value,
        limit: LIBRARY_MATERIALS_PER_PAGE,
        title: titleFilter.value.trim() || undefined,
        categoryId: folderId.value ?? undefined,
      }),
      loadCurrentFolderDetail(),
    ]);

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

async function removeCategory(item: LibraryCategory) {
  if (!canDeleteLibraryCategories.value) return;
  if (!confirm(`Remover a pasta "${item.name}"?`)) return;

  try {
    await deleteLibraryCategory(item.id);
    notifyRemoved("Pasta");
    await loadList();
  } catch (e) {
    notify.error(e instanceof Error ? e.message : "Erro ao remover a pasta");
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
          <p v-else class="mb-0">
            Organize arquivos em pastas (Tiers) e vincule os alunos diretamente à pasta
          </p>
        </div>
      </div>
      <div
        class="col-sm-6 p-md-0 justify-content-sm-end mt-2 mt-sm-0 d-flex flex-wrap gap-2 align-items-center"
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
          v-else-if="canCreateLibraryCategories"
          to="/library/categories/create"
          class="btn btn-outline-primary"
        >
          <i class="la la-folder-plus me-1"></i>
          Nova pasta
        </RouterLink>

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
      <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div class="d-flex align-items-center flex-wrap gap-2">
          <h4 class="card-title mb-0">
            {{ showFolders ? "Pastas" : folderName || "Materiais" }} ({{ total }})
          </h4>
          <span
            v-if="folderId && currentFolder"
            class="library-tier-students-pill"
            title="Alunos vinculados a esta pasta (Tier)"
          >
            <i class="la la-users me-1" aria-hidden="true"></i>
            {{ formatStudentCount(currentFolder.students_count) }}
          </span>
        </div>
      </div>
      <div class="card-body">
        <div v-if="loading" class="text-center py-4">Carregando...</div>
        <template v-else-if="showFolders">
          <div v-if="folders.length === 0" class="text-center text-muted py-5">
            Nenhuma pasta cadastrada
          </div>
          <div v-else class="library-folder-grid">
            <div
              v-for="folder in folders"
              :key="folder.id"
              role="button"
              tabindex="0"
              class="library-folder"
              @click="openFolder(folder)"
              @keydown.enter.self="openFolder(folder)"
              @keydown.space.prevent.self="openFolder(folder)"
            >
              <div class="library-folder__main">
                <svg class="library-folder__icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"
                  />
                </svg>
                <div class="library-folder__text">
                  <span class="library-folder__name" :title="folder.name">
                    {{ folder.name }}
                  </span>
                  <div class="library-folder__counts">
                    <span class="library-folder__meta">
                      {{ formatFileCount(folder.materials_count) }}
                    </span>
                    <span
                      class="library-folder__students"
                      :title="`Alunos vinculados a ${folder.name}`"
                    >
                      <i class="la la-users" aria-hidden="true"></i>
                      {{ formatStudentCount(folder.students_count) }}
                    </span>
                  </div>
                </div>
              </div>

              <div v-if="showFolderActions" class="library-folder__actions" @click.stop>
                <RouterLink
                  v-if="canUpdateLibraryCategories"
                  :to="`/library/categories/${folder.id}/edit`"
                  class="btn btn-xs sharp btn-primary"
                  title="Editar pasta e alunos vinculados"
                  :aria-label="`Editar ${folder.name}`"
                  @click.stop
                >
                  <i class="fa fa-pencil"></i>
                </RouterLink>
                <button
                  v-if="canDeleteLibraryCategories"
                  type="button"
                  class="btn btn-xs sharp btn-danger"
                  title="Excluir pasta"
                  :aria-label="`Excluir ${folder.name}`"
                  @click.stop="removeCategory(folder)"
                >
                  <i class="fa fa-trash"></i>
                </button>
              </div>
            </div>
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
            :show-category="!folderId"
            :can-edit="canUpdateLibraryMaterials"
            :can-delete="canDeleteLibraryMaterials"
            @download="downloadMaterial(item)"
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

.library-tier-students-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  background: rgba(92, 14, 36, 0.1);
  color: var(--bs-primary, #5c0e24);
  font-size: 0.8rem;
  font-weight: 600;
}

.library-folder-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.25rem;
}

.library-folder {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.35rem 1.35rem 1.15rem;
  text-align: left;
  background: #f6f7fb;
  border: 1px solid #e6e8ef;
  border-radius: 0.75rem;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s,
    box-shadow 0.15s;
}

.library-folder:hover,
.library-folder:focus-visible {
  background: #eef0f8;
  border-color: #cfd3e3;
  box-shadow: 0 6px 18px rgba(16, 24, 40, 0.06);
  outline: none;
}

.library-folder__main {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-width: 0;
}

.library-folder__icon {
  flex-shrink: 0;
  width: 3.25rem;
  height: 3.25rem;
  color: #5c0e24;
}

.library-folder__text {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
  flex: 1;
}

.library-folder__name {
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--text-dark, #212529);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.library-folder__counts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem 0.65rem;
}

.library-folder__meta {
  font-size: 0.83rem;
  color: #70757f;
}

.library-folder__students {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.12rem 0.55rem;
  border-radius: 999px;
  background: rgba(68, 142, 228, 0.13);
  color: #2c6fbb;
  font-size: 0.76rem;
  font-weight: 600;
}

.library-folder__actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.35rem;
  padding-top: 0.65rem;
  border-top: 1px solid rgba(0, 0, 0, 0.06);
}

@media (max-width: 1399px) {
  .library-folder-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 991px) {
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
