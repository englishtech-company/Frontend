import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer as createHttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import { createMemoryHistory, createRouter } from "vue-router";
import { createPinia, setActivePinia } from "pinia";
import { createServer } from "vite";
import vue from "@vitejs/plugin-vue";

let server;
let LIBRARY_MATERIALS_PER_PAGE;
let extractMaterialTitleFromFileName;
let getLibraryFileKind;
let getLibraryFileIcon;
let getLibraryFileLabel;
let prepareInteractiveHtmlSrcdoc;
let prepareInteractiveHtmlPreviewSrcdoc;
let LibraryMaterialCard;
let LibraryMaterialList;
let LibraryMaterialForm;
let LibraryCategoryForm;
let MediaPreviewModal;
let navigationSchema;
let resolveNavigationChild;
let pedagogicoRoutes;
let administrativoRoutes;

before(async () => {
  if (typeof globalThis.localStorage === "undefined") {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
      clear: () => store.clear(),
    };
  }

  server = await createServer({
    configFile: false,
    plugins: [vue()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) },
    },
    server: {
      middlewareMode: true,
      watch: null,
      hmr: { server: createHttpServer() },
    },
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: "error",
  });

  ({
    LIBRARY_MATERIALS_PER_PAGE,
    extractMaterialTitleFromFileName,
    getLibraryFileKind,
    getLibraryFileIcon,
    getLibraryFileLabel,
    prepareInteractiveHtmlSrcdoc,
    prepareInteractiveHtmlPreviewSrcdoc,
  } = await server.ssrLoadModule("/src/lib/library.ts"));

  ({ default: LibraryMaterialCard } = await server.ssrLoadModule(
    "/src/components/admin/LibraryMaterialCard.vue"
  ));

  ({ default: LibraryMaterialList } = await server.ssrLoadModule(
    "/src/views/admin/library/LibraryMaterialList.vue"
  ));

  ({ default: LibraryMaterialForm } = await server.ssrLoadModule(
    "/src/views/admin/library/LibraryMaterialForm.vue"
  ));

  ({ default: LibraryCategoryForm } = await server.ssrLoadModule(
    "/src/views/admin/library/LibraryCategoryForm.vue"
  ));

  ({ default: MediaPreviewModal } = await server.ssrLoadModule(
    "/src/components/ui/MediaPreviewModal.vue"
  ));

  ({ navigationSchema } = await server.ssrLoadModule(
    "/src/layouts/navigation.schema.ts"
  ));

  ({ resolveNavigationChild } = await server.ssrLoadModule(
    "/src/layouts/navigationMatching.ts"
  ));

  ({ pedagogicoRoutes } = await server.ssrLoadModule(
    "/src/router/pedagogico.routes.ts"
  ));

  ({ administrativoRoutes } = await server.ssrLoadModule(
    "/src/router/administrativo.routes.ts"
  ));
});

after(async () => {
  await server?.close();
});

test("materials listing defaults to 30 cards per page", () => {
  assert.equal(LIBRARY_MATERIALS_PER_PAGE, 30);
});

test("extractMaterialTitleFromFileName strips extension and preserves lesson code", () => {
  assert.equal(
    extractMaterialTitleFromFileName("13A - Food Smart Kitchen Habits.html"),
    "13A - Food Smart Kitchen Habits"
  );
  assert.equal(
    extractMaterialTitleFromFileName("C:\\fakepath\\9P - Job Interview.v2.pdf"),
    "9P - Job Interview.v2"
  );
  assert.equal(extractMaterialTitleFromFileName("README"), "README");
});

test("getLibraryFileKind classifies .html and text/html before generic text", () => {
  assert.equal(
    getLibraryFileKind({
      mime_type: "text/html",
      original_name: "lesson.html",
    }),
    "html"
  );
  assert.equal(
    getLibraryFileKind({
      mime_type: "text/plain",
      original_name: "interactive-quiz.htm",
    }),
    "html"
  );
  assert.equal(
    getLibraryFileKind({
      mime_type: "text/plain",
      original_name: "notes.txt",
    }),
    "text"
  );
  assert.equal(getLibraryFileIcon("html"), "la la-laptop-code");
  assert.equal(getLibraryFileLabel("html"), "Interativo (HTML)");
});

test("prepareInteractiveHtmlSrcdoc injects sandbox storage shim safely", () => {
  const withHead = prepareInteractiveHtmlSrcdoc(
    "<!DOCTYPE html><html><head><title>Quiz</title></head><body>Hi</body></html>"
  );
  assert.match(withHead, /<head><script data-englishtech-sandbox-shim>/);

  const snippet = prepareInteractiveHtmlSrcdoc("<div>Interactive</div>");
  assert.ok(snippet.startsWith("<script data-englishtech-sandbox-shim>"));

  const previewDoc = prepareInteractiveHtmlPreviewSrcdoc(
    "<!DOCTYPE html><html><head><title>Slide 1</title></head><body><h1>Cover</h1></body></html>"
  );
  assert.match(previewDoc, /data-englishtech-sandbox-shim/);
  assert.match(previewDoc, /data-englishtech-preview-shim/);
  assert.match(previewDoc, /data-englishtech-preview-style/);
  assert.match(previewDoc, /overflow:hidden!important/);
});

test("LibraryMaterialCard removes student count pill and material assign action while exposing HTML runner", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/library/materials", component: { render: () => null } },
      { path: "/library/materials/:id/edit", component: { render: () => null } },
      { path: "/library/categories/:id", component: { render: () => null } },
    ],
  });
  await router.push("/library/materials");
  await router.isReady();

  const htmlMaterial = {
    id: 42,
    category_id: 4,
    title: "13A - Interactive Lesson",
    description: "Quiz interativo",
    original_name: "13A - Interactive Lesson.html",
    mime_type: "text/html",
    size: 15360,
    category: { id: 4, name: "Tier 4", sort_order: 4 },
  };

  const app = createSSRApp(LibraryMaterialCard, {
    material: htmlMaterial,
    canEdit: true,
    canDelete: true,
  });
  app.use(router);

  const rendered = await renderToString(app);

  // Student pill ("0 alunos" / "alunos") and material-level user-plus button must not exist
  assert.doesNotMatch(rendered, /\balunos?\b/i);
  assert.doesNotMatch(rendered, /la-user-plus/);
  assert.doesNotMatch(rendered, /Atribuir material/);

  // Interactive HTML label and execute button must be rendered
  assert.match(rendered, /Interativo \(HTML\)/);
  assert.match(rendered, /Executar material interativo/);
  assert.match(rendered, /la-play/);
});

test("MediaPreviewModal renders interactive HTML inside an opaque-origin sandboxed iframe", async () => {
  const app = createSSRApp(MediaPreviewModal, {
    open: true,
    title: "13A - Interactive Lesson",
    isHtml: true,
    htmlContent: "<!DOCTYPE html><html><body><h1>Quiz</h1></body></html>",
  });

  // Teleport to body in SSR renders teleport comments; verify via wrapper container or teleport target
  const ctx = {};
  await renderToString(app, ctx);
  const bodyTeleport = ctx.teleports?.body ?? "";

  assert.match(bodyTeleport, /<iframe\b/);
  assert.match(bodyTeleport, /allow="fullscreen"/);
  assert.match(bodyTeleport, /Tela cheia/);
  assert.match(
    bodyTeleport,
    /sandbox="allow-scripts allow-forms allow-modals allow-popups"/
  );
  assert.doesNotMatch(bodyTeleport, /allow-same-origin/);
});

test("Pedagógico navigation and routes cover /library/materials and folder CRUD routes", () => {
  const pedagogico = navigationSchema.find(
    (entry) => entry.kind === "group" && entry.key === "pedagogico"
  );
  assert.ok(pedagogico);

  const biblioteca = pedagogico.children.find(
    (child) => child.label === "Biblioteca"
  );
  assert.ok(biblioteca);

  assert.equal(
    resolveNavigationChild(biblioteca, "/library/materials", () => true)?.to,
    "/library/materials"
  );

  const expectedPaths = [
    "/biblioteca",
    "/library/categories",
    "/library/categories/create",
    "/library/categories/:id",
    "/library/categories/:id/edit",
    "/library/materials",
    "/library/materials/create",
    "/library/materials/:id/edit",
  ];

  for (const path of expectedPaths) {
    assert.ok(
      pedagogicoRoutes.some((route) => route.path === path),
      `Expected ${path} in pedagogicoRoutes`
    );
    assert.ok(
      !administrativoRoutes.some((route) => route.path === path),
      `Expected ${path} to be removed from administrativoRoutes`
    );
  }
});

test("LibraryMaterialForm renders multi-file input without any student selector", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const { useAuthStore } = await server.ssrLoadModule("/src/stores/auth.ts");
  const auth = useAuthStore();
  auth.user = {
    id: 1,
    name: "Admin",
    email: "admin@test.com",
    permissions: ["library-materials.create", "library-materials.view"],
  };

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/library/materials", component: { render: () => null } },
      { path: "/library/materials/create", component: LibraryMaterialForm },
    ],
  });
  await router.push("/library/materials/create?category=1");
  await router.isReady();

  const app = createSSRApp(LibraryMaterialForm);
  app.use(pinia);
  app.use(router);

  const rendered = await renderToString(app);

  assert.match(rendered, /type="file"[^>]*multiple/);
  assert.match(rendered, /\.html/);
  assert.doesNotMatch(rendered, /library-assign-students/);
  assert.doesNotMatch(rendered, /Alunos vinculados/);
});

test("LibraryMaterialList header exposes Folder/Category CRUD controls", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const { useAuthStore } = await server.ssrLoadModule("/src/stores/auth.ts");
  const auth = useAuthStore();
  auth.user = {
    id: 1,
    name: "Admin",
    email: "admin@test.com",
    permissions: [
      "library-materials.view",
      "library-materials.create",
      "library-categories.view",
      "library-categories.create",
      "library-categories.update",
      "library-categories.delete",
    ],
  };

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/library/materials", component: LibraryMaterialList },
      { path: "/library/materials/create", component: { render: () => null } },
      { path: "/library/categories", component: { render: () => null } },
      { path: "/library/categories/create", component: { render: () => null } },
    ],
  });
  await router.push("/library/materials");
  await router.isReady();

  const app = createSSRApp(LibraryMaterialList);
  app.use(pinia);
  app.use(router);

  const rendered = await renderToString(app);

  assert.match(rendered, /Nova pasta/);
  assert.match(rendered, /Novo material/);
  assert.doesNotMatch(rendered, /Gerenciar categorias/);
});

test("LibraryCategoryForm omits the Ordem input", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const { useAuthStore } = await server.ssrLoadModule("/src/stores/auth.ts");
  const auth = useAuthStore();
  auth.user = {
    id: 1,
    name: "Admin",
    email: "admin@test.com",
    permissions: ["library-categories.create", "library-categories.view"],
  };

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/library/materials", component: { render: () => null } },
      { path: "/library/categories/create", component: LibraryCategoryForm },
    ],
  });
  await router.push("/library/categories/create");
  await router.isReady();

  const app = createSSRApp(LibraryCategoryForm);
  app.use(pinia);
  app.use(router);

  const rendered = await renderToString(app);

  assert.match(rendered, /library-category-name/);
  assert.match(rendered, /library-category-students/);
  assert.doesNotMatch(rendered, /library-category-order/);
  assert.doesNotMatch(rendered, />Ordem</);
});
