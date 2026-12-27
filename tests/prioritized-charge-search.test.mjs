import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer as createHttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createPinia } from "pinia";
import { createRenderer, h, nextTick, ssrContextKey } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import vue from "@vitejs/plugin-vue";
import { createServer } from "vite";

let server, ChargeList, PaymentForm, PaymentList, NotificationBell, useAuthStore;
const originalFetch = globalThis.fetch;
const originalStorage = globalThis.localStorage;
const originalWindow = globalThis.window;

before(async () => {
  globalThis.localStorage = { getItem: () => null };
  server = await createServer({
    configFile: false,
    plugins: [vue()],
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, watch: null, hmr: { server: createHttpServer() } },
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: "error",
  });
  ({ default: ChargeList } = await server.ssrLoadModule("/src/views/admin/charges/ChargeList.vue"));
  ({ default: PaymentForm } = await server.ssrLoadModule("/src/views/admin/payments/PaymentForm.vue"));
  ({ default: PaymentList } = await server.ssrLoadModule("/src/views/admin/payments/PaymentList.vue"));
  ({ default: NotificationBell } = await server.ssrLoadModule("/src/layouts/NotificationBell.vue"));
  ({ useAuthStore } = await server.ssrLoadModule("/src/stores/auth.ts"));
});

after(async () => {
  await server?.close();
  globalThis.fetch = originalFetch;
  globalThis.localStorage = originalStorage;
  globalThis.window = originalWindow;
});

const renderer = createRenderer({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {},
  parentNode: () => null, nextSibling: () => null,
});

async function mount(t, component, path, handleRequest, {
  permissions = ["charges.view", "payments.create"],
  onRouter,
} = {}) {
  globalThis.fetch = (url, options) => handleRequest(new URL(url, "http://localhost"), options);
  let state;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{
      path,
      component: {
        setup(props, context) {
          state = component.setup(props, context);
          return () => null;
        },
      },
    }],
  });
  const pinia = createPinia();
  useAuthStore(pinia).user = {
    id: 1, name: "Admin", email: "admin@example.invalid", permissions,
  };
  const app = renderer.createApp({ render: () => h(RouterView) });
  app.provide(ssrContextKey, {});
  app.use(pinia).use(router);
  await router.push(path);
  app.mount({});
  onRouter?.(router);
  t.after(() => app.unmount());
  return state;
}

const flush = async () => {
  await new Promise((resolve) => setImmediate(resolve));
  await nextTick();
};

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function chargePage(id) {
  return Response.json({ charges: { data: [{ id }], total: 1, last_page: 1 } });
}

function chargeOptions(id, hasMore = false) {
  return Response.json({ options: [{ value: String(id), label: `#${id} - Marina - 01/12/2026` }], has_more: hasMore });
}

test("charge list opens overdue and keeps student and date filters while switching group", async (t) => {
  const queries = [];
  let router;
  const state = await mount(t, ChargeList, "/charges", async (url) => {
    assert.equal(url.pathname, "/api/charges");
    queries.push(url.searchParams);
    return chargePage(3);
  }, { onRouter: (instance) => { router = instance; } });
  await flush();
  assert.equal(queries[0].get("group"), "overdue");
  assert.equal(queries[0].get("student_scope"), "exclude-inactive");

  state.studentNameFilter.value = "Marina";
  state.dueDateFrom.value = "2026-11-01";
  state.page.value = 2;
  state.selectGroup("paid");
  await flush();
  assert.equal(queries[1].get("group"), "paid");
  assert.equal(queries[1].get("student_name"), "%Marina%");
  assert.equal(queries[1].get("due_date_from"), "2026-11-01");
  assert.equal(queries[1].get("pagination[page]"), "1");

  state.clearFilters();
  await flush();
  assert.equal(queries[2].get("group"), "paid");
  assert.equal(queries[2].has("student_name"), false);

  state.toggleInactiveStudents();
  await flush();
  assert.equal(queries[3].get("group"), "paid");
  assert.equal(queries[3].get("student_scope"), "inactive");

  state.toggleInactiveStudents();
  await flush();
  assert.equal(queries[4].get("student_scope"), "exclude-inactive");

  await router.push("/charges");
  await flush();
  assert.equal(queries[5].get("group"), "overdue");
});

test("a delayed overdue response cannot replace the paid list", async (t) => {
  const initial = deferred();
  const state = await mount(t, ChargeList, "/charges", (url) => {
    return url.searchParams.get("group") === "overdue" ? initial.promise : Promise.resolve(chargePage(5));
  });
  state.selectGroup("paid");
  await flush();
  initial.resolve(chargePage(3));
  await flush();
  assert.equal(state.charges.value[0].id, 5);
});

test("payment search ignores delayed results from the old group and clears a prior selection", async (t) => {
  const requests = [];
  const overdueStarted = deferred();
  const overdueResponse = deferred();
  const currentStarted = deferred();
  const currentResponse = deferred();
  const state = await mount(t, PaymentForm, "/payments/create", (url, options) => {
    assert.equal(url.pathname, "/api/charges/payment-options");
    const group = url.searchParams.get("group");
    const search = url.searchParams.get("search");
    requests.push({ group, search, signal: options.signal });
    if (group === "overdue") {
      overdueStarted.resolve();
      return overdueResponse.promise;
    }
    if (search) {
      currentStarted.resolve();
      return currentResponse.promise;
    }
    return Promise.resolve(chargeOptions(5, true));
  });

  await overdueStarted.promise;
  state.chargeId.value = "3";
  state.selectChargeGroup("current");
  await flush();
  assert.equal(state.chargeId.value, null);
  assert.equal(requests[0].signal.aborted, true);
  overdueResponse.resolve(chargeOptions(3));

  state.chargeSearch.value = "Marina";
  await currentStarted.promise;
  assert.equal(requests.at(-1).search, "Marina");
  currentResponse.resolve(chargeOptions(109));
  await flush();
  assert.deepEqual(state.chargeOptions.value.map(({ value }) => value), ["109"]);
  assert.equal(state.loadingChargeOptions.value, false);
});

test("payments default to follow-up and the paid and all-history views stay accessible", async (t) => {
  const queries = [];
  const state = await mount(t, PaymentList, "/payments", async (url) => {
    assert.equal(url.pathname, "/api/payments");
    queries.push(url.searchParams);
    return Response.json({ payments: { data: [], total: 0, last_page: 1 } });
  }, { permissions: ["payments.view"] });
  await flush();
  assert.equal(queries[0].get("charge_view"), "follow-up");

  state.studentNameFilter.value = "Marina";
  state.chargeStatusFilter.value = "partial";
  state.page.value = 2;
  state.selectChargeView("paid");
  await flush();
  assert.equal(queries[1].get("charge_view"), "paid");
  assert.equal(queries[1].get("student_name"), "%Marina%");
  assert.equal(queries[1].get("pagination[page]"), "1");
  assert.equal(queries[1].has("charge_status"), false);

  state.selectChargeView("all");
  await flush();
  assert.equal(queries[2].has("charge_view"), false);
});

test("opening the bell clears only the financial badge and keeps the notices", async (t) => {
  globalThis.window = { setInterval, clearInterval };
  const reads = [];
  let unread = 2;
  let milestone = "overdue_day_8";
  const state = await mount(t, NotificationBell, "/", async (url, options) => {
    if (url.pathname === "/api/notifications") {
      return Response.json({ notifications: [], unread_count: 1 });
    }
    if (url.pathname === "/api/financial-alerts/plan-endings") {
      return Response.json({ plan_endings: [] });
    }
    if (url.pathname === "/api/financial-alerts/bell/seen") {
      assert.equal(options.method, "POST");
      const body = JSON.parse(options.body);
      reads.push(body);
      unread = 0;
    } else {
      assert.equal(url.pathname, "/api/financial-alerts/bell");
    }
    return Response.json({
      open_count: 6, unread_count: unread, page: Number(url.searchParams.get("page")) || 1, last_page: 2,
      alerts: [{ id: 9, charge_id: 3, student_name: "Marina", type: milestone, triggered_on: "2026-11-20", seen: unread === 0 }],
    });
  }, { permissions: ["financial-alerts.view"] });
  await flush();
  assert.equal(state.badgeCount.value, 3);

  await state.onBellShown();
  assert.deepEqual(reads, [{ page: 1 }]);
  assert.equal(state.badgeCount.value, 1);
  assert.equal(state.financialCount.value, 6);
  assert.equal(state.financialAlerts.value.alerts[0].charge_id, 3);

  await state.loadFinancialAlerts(2);
  assert.equal(state.financialAlerts.value.page, 2);

  unread = 1;
  milestone = "overdue_day_16";
  await state.loadFinancialAlerts(1);
  assert.equal(state.badgeCount.value, 2);
  assert.equal(state.financialAlerts.value.alerts[0].type, milestone);
  state.openFinancialAlert(state.financialAlerts.value.alerts[0]);
  await flush();
  assert.deepEqual(reads, [{ page: 1 }, { page: 1, alert_id: 9 }]);
  assert.equal(state.badgeCount.value, 1);
});

test("clearing one or all financial notices keeps the open balance count and leaves leads alone", async (t) => {
  globalThis.window = { setInterval, clearInterval };
  const writes = [];
  let alerts = [9, 10].map((id) => ({
    id, charge_id: id, student_name: "Marina", type: "overdue_day_16", triggered_on: "2026-12-03", seen: false,
  }));
  const state = await mount(t, NotificationBell, "/", async (url, options) => {
    if (url.pathname === "/api/notifications") {
      assert.equal(options.method ?? "GET", "GET");
      return Response.json({ notifications: [], unread_count: 1 });
    }
    if (url.pathname === "/api/financial-alerts/plan-endings") {
      return Response.json({ plan_endings: [] });
    }
    if (url.pathname.endsWith("/seen")) {
      const body = JSON.parse(options.body);
      writes.push(body);
      alerts = body.alert_id ? alerts.filter(({ id }) => id !== body.alert_id) : [];
    }
    return Response.json({
      open_count: 2, unread_count: alerts.length, page: 1, last_page: 1, alerts,
    });
  }, { permissions: ["financial-alerts.view"] });
  await flush();
  assert.equal(state.badgeCount.value, 3);

  await state.dismissFinancialAlerts(9);
  assert.equal(state.badgeCount.value, 2);
  assert.deepEqual(state.financialAlerts.value.alerts.map(({ id }) => id), [10]);

  await state.dismissFinancialAlerts();
  assert.deepEqual(writes, [{ page: 1, alert_id: 9, dismiss: true }, { page: 1, dismiss: true }]);
  assert.equal(state.financialCount.value, 2);
  assert.equal(state.financialAlerts.value.alerts.length, 0);
  assert.equal(state.badgeCount.value, 1);
});

test("the bell does not fetch financial alerts for a user without permission", async (t) => {
  const requests = [];
  globalThis.window = { setInterval, clearInterval };
  const state = await mount(t, NotificationBell, "/", async (url) => {
    requests.push(url.pathname);
    return Response.json({ notifications: [], unread_count: 1 });
  });
  await flush();
  await state.onBellShown();
  assert.ok(requests.length > 0);
  assert.ok(requests.every((path) => path === "/api/notifications"));
  assert.equal(state.badgeCount.value, 1);
});

const planEnding = (id, installments) => ({
  id, charge_id: id + 100, student_name: "Marina", due_date: "2026-06-10",
  duration_months: installments, installments,
});

test("plan ending notices count on the bell and leave only when handled", async (t) => {
  globalThis.window = { setInterval, clearInterval };
  const handled = [];
  let planEndings = [planEnding(7, 6), planEnding(8, 3)];
  let failResolve = false;
  const state = await mount(t, NotificationBell, "/", async (url, options) => {
    if (url.pathname === "/api/notifications") {
      return Response.json({ notifications: [], unread_count: 0 });
    }
    if (url.pathname.startsWith("/api/financial-alerts/bell")) {
      return Response.json({ open_count: 0, unread_count: 0, page: 1, last_page: 1, alerts: [] });
    }
    if (url.pathname.endsWith("/resolve")) {
      assert.equal(options.method, "POST");
      if (failResolve) return Response.json({ msg: "fail" }, { status: 500 });
      const id = Number(url.pathname.split("/").at(-2));
      handled.push(id);
      planEndings = planEndings.filter((alert) => alert.id !== id);
    } else {
      assert.equal(url.pathname, "/api/financial-alerts/plan-endings");
    }
    return Response.json({ plan_endings: planEndings });
  }, { permissions: ["financial-alerts.view"] });
  await flush();
  assert.equal(state.badgeCount.value, 2);
  assert.equal(state.planEndingLabel(planEndings[0]), "Última parcela (6 de 6) do plano semestral");
  assert.equal(state.planEndingLabel(planEndings[1]), "Última parcela (3 de 3) do plano trimestral");

  await state.onBellShown();
  assert.equal(state.badgeCount.value, 2);

  failResolve = true;
  await state.handlePlanEnding(7);
  assert.equal(state.planEndings.value.length, 2);
  assert.match(state.planEndingError.value, /Tente novamente/);

  failResolve = false;
  await state.handlePlanEnding(7);
  assert.deepEqual(handled, [7]);
  assert.equal(state.planEndingError.value, "");
  assert.deepEqual(state.planEndings.value.map(({ id }) => id), [8]);
  assert.equal(state.badgeCount.value, 1);
});
