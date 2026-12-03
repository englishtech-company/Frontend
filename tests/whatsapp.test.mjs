import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { createServer as createHttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import vue from "@vitejs/plugin-vue";
import { createRenderer, h, nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { createPinia } from "pinia";

let server;
let whatsapp;
let actionNotification;
let ChargeList;
let ChargeView;
let useAuthStore;

const originals = {
  fetch: globalThis.fetch,
  document: globalThis.document,
  window: globalThis.window,
  localStorage: globalThis.localStorage,
};
const storage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};
const mountedApps = [];

before(async () => {
  globalThis.localStorage = storage;
  const rawVue = vue();
  const clientVue = {
    ...rawVue,
    async transform(code, id) {
      const res = await rawVue.transform.call(this, code, id, { ssr: false });
      if (!res || typeof res === "string") {
        return res
          ? res.replaceAll("import.meta.hot.accept", "import.meta.hot?.accept")
          : res;
      }
      return {
        ...res,
        code: res.code.replaceAll(
          "import.meta.hot.accept",
          "import.meta.hot?.accept"
        ),
      };
    },
  };

  server = await createServer({
    configFile: false,
    mode: "production",
    plugins: [clientVue],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("../src", import.meta.url)),
      },
    },
    server: {
      middlewareMode: true,
      watch: null,
      hmr: { server: createHttpServer() },
    },
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: "error",
  });

  whatsapp = await server.ssrLoadModule("/src/lib/whatsapp.ts");
  actionNotification = await server.ssrLoadModule(
    "/src/lib/actionNotification.ts"
  );
  ({ useAuthStore } = await server.ssrLoadModule("/src/stores/auth.ts"));
  ({ default: ChargeList } = await server.ssrLoadModule(
    "/src/views/admin/charges/ChargeList.vue"
  ));
  ({ default: ChargeView } = await server.ssrLoadModule(
    "/src/views/admin/charges/ChargeView.vue"
  ));
});

after(async () => {
  await server?.close();
  Object.assign(globalThis, originals);
});

afterEach(() => {
  mountedApps.splice(0).forEach((app) => app.unmount());
  Object.assign(globalThis, originals);
  globalThis.localStorage = storage;
});

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await nextTick();
  }
};

function createTestDomRenderer() {
  function serialize(node) {
    if (!node) return "";
    if (node.type === "text") return node.text;
    if (node.type === "comment") return "";
    if (node.type === "root") {
      return node.children.map(serialize).join("");
    }
    const attrs = Object.entries(node.props)
      .filter(
        ([, value]) => value !== undefined && value !== null && value !== false
      )
      .map(([key, value]) =>
        value === true ? key : `${key}="${String(value)}"`
      )
      .join(" ");
    const open = attrs ? `<${node.tag} ${attrs}>` : `<${node.tag}>`;
    return `${open}${node.children.map(serialize).join("")}</${node.tag}>`;
  }

  const renderer = createRenderer({
    createElement: (tag) => ({
      type: "el",
      tag,
      props: {},
      listeners: {},
      style: {},
      value: "",
      children: [],
      parent: null,
      addEventListener() {},
      removeEventListener() {},
    }),
    createText: (text) => ({ type: "text", text, parent: null }),
    createComment: () => ({ type: "comment", parent: null }),
    setText: (node, text) => {
      node.text = text;
    },
    setElementText: (el, text) => {
      el.children = [{ type: "text", text, parent: el }];
    },
    insert: (child, parent, anchor = null) => {
      child.parent = parent;
      const idx = anchor ? parent.children.indexOf(anchor) : -1;
      if (idx >= 0) parent.children.splice(idx, 0, child);
      else parent.children.push(child);
    },
    remove: (child) => {
      if (!child.parent) return;
      const idx = child.parent.children.indexOf(child);
      if (idx >= 0) child.parent.children.splice(idx, 1);
      child.parent = null;
    },
    parentNode: (node) => node.parent ?? null,
    nextSibling: (node) => {
      if (!node.parent) return null;
      const idx = node.parent.children.indexOf(node);
      return idx >= 0 ? node.parent.children[idx + 1] ?? null : null;
    },
    patchProp: (el, key, _prev, next) => {
      if (key.startsWith("on")) {
        el.listeners[key] = next;
        return;
      }
      el.props[key] = next;
    },
  });

  return { renderer, serialize };
}

async function mountView(Component, routePath, permissions = []) {
  globalThis.document = new EventTarget();
  globalThis.window = new EventTarget();

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/charges", component: ChargeList },
      { path: "/charges/:id", component: ChargeView },
      { path: "/:pathMatch(.*)*", component: { render: () => h("div") } },
    ],
  });
  await router.push(routePath);
  await router.isReady();

  const pinia = createPinia();
  useAuthStore(pinia).user = {
    id: 1,
    name: "Admin",
    email: "admin@example.com",
    permissions,
  };

  const { renderer, serialize } = createTestDomRenderer();
  const root = { type: "root", children: [] };
  const app = renderer.createApp(Component);
  app.use(pinia);
  app.use(router);
  app.mount(root);
  mountedApps.push(app);
  await flush();

  function findNode(node, predicate) {
    if (!node) return null;
    if (node.type === "el" && predicate(node)) return node;
    for (const child of node.children ?? []) {
      const found = findNode(child, predicate);
      if (found) return found;
    }
    return null;
  }

  return {
    getHtml: () => serialize(root),
    findNode: (predicate) => findNode(root, predicate),
  };
}

function makeCharge(overrides = {}) {
  return {
    id: 42,
    student_id: 7,
    enrollment_id: 12,
    expected_amount: "300.00",
    due_date: "2026-10-12",
    status: "overdue",
    current_balance: {
      reference_date: "2026-10-22",
      total_due_amount: "307.00",
    },
    relationships: {
      student: {
        id: 7,
        name: "Mariana Costa",
        email: "mariana@example.com",
        phone: "(85) 99999-1234",
        status: "active",
      },
      enrollment: {
        id: 12,
        payment_method: "pix",
        status: "confirmed",
        public_token: "tok-12",
        plan_variant: {
          plan_workload_id: 1,
          monthly_price: "300.00",
          active: true,
          plan: {
            id: 2,
            name: "Plano Trimestral",
            commitment: "quarterly",
            duration_months: 3,
            active: true,
          },
        },
      },
    },
    ...overrides,
  };
}

test("extractChargeWhatsAppPhone normalizes valid Brazilian phones and rejects missing or invalid numbers", () => {
  assert.equal(
    whatsapp.extractChargeWhatsAppPhone(makeCharge()),
    "5585999991234"
  );

  assert.equal(
    whatsapp.extractChargeWhatsAppPhone(
      makeCharge({
        relationships: undefined,
        student: {
          id: 8,
          name: "Pedro",
          email: "pedro@example.com",
          phone: "+55 (11) 3333-4444",
          status: "active",
        },
      })
    ),
    "551133334444"
  );

  // Fallback to lead.whatsapp_phone when student.phone is placeholder
  assert.equal(
    whatsapp.extractChargeWhatsAppPhone(
      makeCharge({
        relationships: {
          student: {
            id: 7,
            name: "Mariana",
            email: "mariana@example.com",
            phone: "00000000000",
            status: "active",
            lead: {
              id: 3,
              name: "Mariana",
              whatsapp_phone: "(85) 98888-1122",
              source: "site",
              objective: "Conversação",
              self_declared_level: "B1",
              registration_source: "form",
            },
          },
        },
      })
    ),
    "5585988881122"
  );

  for (const invalid of [
    null,
    "",
    "   ",
    "12345",
    "00000000000",
    "5500000000000",
    "99999999999",
    "01999991234",
  ]) {
    assert.equal(
      whatsapp.extractChargeWhatsAppPhone(
        makeCharge({
          relationships: {
            student: {
              id: 7,
              name: "Sem Telefone",
              email: "sem@example.com",
              phone: invalid,
              status: "active",
            },
          },
        })
      ),
      null
    );
  }
});

test("formatChargeDueDate parses civil YYYY-MM-DD without UTC shifts", () => {
  assert.equal(whatsapp.formatChargeDueDate("2026-10-01"), "01/10/2026");
  assert.equal(
    whatsapp.formatChargeDueDate("2026-01-31T00:00:00.000Z"),
    "31/01/2026"
  );
  assert.equal(whatsapp.formatChargeDueDate("2026-13-01"), "—");
  assert.equal(whatsapp.formatChargeDueDate("invalid"), "—");
  assert.equal(whatsapp.formatChargeDueDate(""), "—");
  assert.equal(whatsapp.formatChargeDueDate(null), "—");
});

test("partial-payment balance formatting uses backend remaining balance without frontend financial math", () => {
  assert.equal(whatsapp.formatChargeAmountPtBr("200.33"), "R$ 200,33");
  assert.equal(whatsapp.formatChargeAmountPtBr("1350.00"), "R$ 1.350,00");
  assert.equal(whatsapp.formatChargeAmountPtBr("0.05"), "R$ 0,05");
  assert.equal(whatsapp.formatChargeAmountPtBr(""), "—");
  assert.equal(whatsapp.formatChargeAmountPtBr(null), "—");

  const partialCharge = makeCharge({
    status: "partial_overdue",
    expected_amount: "300.00",
    current_balance: {
      reference_date: "2026-10-22",
      total_due_amount: "200.33",
    },
  });

  assert.equal(whatsapp.getChargeRemainingBalance(partialCharge), "200.33");
  assert.equal(
    whatsapp.getChargeRemainingBalance(partialCharge, "198.10"),
    "198.10"
  );

  // Never fall back to full expected_amount on partial charges if backend balance is absent
  const partialWithoutSummary = makeCharge({
    status: "partial_overdue",
    expected_amount: "300.00",
    current_balance: undefined,
  });
  assert.equal(whatsapp.getChargeRemainingBalance(partialWithoutSummary), null);
  assert.equal(
    whatsapp.buildChargeOverdueWhatsAppUrl(partialWithoutSummary),
    null
  );

  const url = whatsapp.buildChargeOverdueWhatsAppUrl(partialCharge);
  assert.ok(url);
  assert.match(url, /^https:\/\/wa\.me\/5585999991234\?text=/);

  const decoded = decodeURIComponent(new URL(url).searchParams.get("text"));
  assert.match(decoded, /Olá, Mariana Costa! Tudo bem\?/);
  assert.match(decoded, /Plano Trimestral \(cobrança #42\)/);
  assert.match(decoded, /12\/10\/2026/);
  assert.match(decoded, /R\$ 200,33/);
  assert.doesNotMatch(decoded, /300,00/);
});

test("isChargeOverdueForReminder and buildChargeOverdueWhatsAppUrl block paid, cancelled, zero-balance, and non-overdue charges", () => {
  assert.equal(whatsapp.isChargeOverdueForReminder(makeCharge()), true);

  // Past-due open charge before daily status job runs is eligible
  assert.equal(
    whatsapp.isChargeOverdueForReminder(
      makeCharge({ status: "open", due_date: "2026-10-21" }),
      { referenceDate: "2026-10-22" }
    ),
    true
  );

  // Settled, cancelled, zero-balance, and due-today/future charges are blocked
  for (const nonEligible of [
    makeCharge({ status: "paid" }),
    makeCharge({ status: "cancelled" }),
    makeCharge({
      status: "overdue",
      current_balance: { reference_date: "2026-10-22", total_due_amount: "0.00" },
    }),
    makeCharge({ status: "open", due_date: "2026-10-22" }),
    makeCharge({ status: "open", due_date: "2026-11-05" }),
  ]) {
    assert.equal(
      whatsapp.isChargeOverdueForReminder(nonEligible, {
        referenceDate: "2026-10-22",
      }),
      false
    );
    assert.equal(
      whatsapp.buildChargeOverdueWhatsAppUrl(nonEligible, {
        referenceDate: "2026-10-22",
      }),
      null
    );
  }
});

test("ChargeList renders active link for overdue + valid phone, disabled button for missing phone, and hides non-overdue", async () => {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        action: "list",
        status: 200,
        msg: "OK",
        charges: {
          current_page: 1,
          last_page: 1,
          per_page: 20,
          total: 3,
          data: [
            {
              id: 101,
              student_id: 1,
              enrollment_id: 10,
              expected_amount: "350.00",
              due_date: "2026-10-05",
              status: "partial_overdue",
              current_balance: {
                reference_date: "2026-10-22",
                total_due_amount: "210.45",
              },
              student: {
                id: 1,
                name: "Fernanda Lima",
                email: "fernanda@example.com",
                phone: "85991234567",
                status: "active",
              },
            },
            {
              id: 102,
              student_id: 2,
              enrollment_id: 11,
              expected_amount: "350.00",
              due_date: "2026-10-06",
              status: "overdue",
              current_balance: {
                reference_date: "2026-10-22",
                total_due_amount: "358.20",
              },
              student: {
                id: 2,
                name: "Roberto Sem Telefone",
                email: "roberto@example.com",
                phone: null,
                status: "active",
              },
            },
            {
              id: 103,
              student_id: 3,
              enrollment_id: 12,
              expected_amount: "350.00",
              due_date: "2026-11-10",
              status: "paid",
              current_balance: {
                reference_date: "2026-10-22",
                total_due_amount: "0.00",
              },
              student: {
                id: 3,
                name: "Juliana Quitada",
                email: "juliana@example.com",
                phone: "85997654321",
                status: "active",
              },
            },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );

  const { getHtml, findNode } = await mountView(ChargeList, "/charges", [
    "charges.view",
  ]);
  const html = getHtml();

  assert.match(html, /https:\/\/wa\.me\/5585991234567\?text=/);
  assert.match(html, /210%2C45/);
  assert.match(html, /title="Enviar lembrete de atraso via WhatsApp"/);
  assert.match(html, /title="Telefone do aluno não cadastrado"/);
  assert.doesNotMatch(html, /5585997654321/);

  const missingBtn = findNode(
    (el) =>
      el.tag === "button" &&
      String(el.props.class ?? "").includes("charge-wa-missing")
  );
  assert.ok(missingBtn);
  assert.equal(missingBtn.props["aria-disabled"], "true");
  missingBtn.listeners.onClick?.();

  const { notifications } = actionNotification.useActionNotifications();
  assert.ok(
    notifications.value.some((item) =>
      item.message.includes("Telefone do aluno não cadastrado")
    )
  );
});

test("ChargeView uses backend financial summary total_due_amount and gates action by permission and status", async () => {
  globalThis.fetch = async (url) => {
    const path = new URL(url, "http://localhost").pathname;
    if (path.endsWith("/financial-summary")) {
      return new Response(
        JSON.stringify({
          action: "financial-summary",
          status: 200,
          msg: "OK",
          financial_summary: {
            charge_id: 55,
            reference_date: "2026-10-22",
            expected_amount: "400.00",
            principal: { paid_amount: "100.00", remaining_amount: "300.00" },
            late_fee: { paid_amount: "0.00", remaining_amount: "6.00" },
            interest: { paid_amount: "0.00", remaining_amount: "1.20" },
            total_due_amount: "307.20",
            payments: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        action: "read",
        status: 200,
        msg: "OK",
        charge: {
          id: 55,
          student_id: 9,
          enrollment_id: 21,
          expected_amount: "400.00",
          due_date: "2026-10-10",
          status: "partial_overdue",
          relationships: {
            student: {
              id: 9,
              name: "Beatriz Souza",
              email: "beatriz@example.com",
              phone: "(85) 99876-5432",
              status: "active",
            },
          },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const allowed = await mountView(ChargeView, "/charges/55", ["charges.view"]);
  const allowedHtml = allowed.getHtml();
  assert.match(allowedHtml, /https:\/\/wa\.me\/5585998765432\?text=/);
  assert.match(allowedHtml, /307%2C20/);
  assert.match(allowedHtml, /title="Enviar lembrete de atraso via WhatsApp"/);

  const denied = await mountView(ChargeView, "/charges/55", []);
  assert.doesNotMatch(denied.getHtml(), /wa\.me/);
});
