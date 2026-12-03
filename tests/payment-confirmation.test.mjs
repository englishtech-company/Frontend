import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer as createHttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createPinia } from "pinia";
import { createRenderer, h, nextTick, ssrContextKey } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import vue from "@vitejs/plugin-vue";
import { createServer } from "vite";

let server, Form, List, useAuthStore;
const { fetch: originalFetch, localStorage: originalStorage } = globalThis;

before(async () => {
  globalThis.localStorage = { getItem: () => null, removeItem() {} };
  server = await createServer({
    configFile: false,
    plugins: [vue()],
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, watch: null, hmr: { server: createHttpServer() } },
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: "error",
  });
  ({ default: Form } = await server.ssrLoadModule("/src/views/admin/payments/PaymentForm.vue"));
  ({ default: List } = await server.ssrLoadModule("/src/views/admin/payments/PaymentList.vue"));
  ({ useAuthStore } = await server.ssrLoadModule("/src/stores/auth.ts"));
});

after(async () => {
  await server?.close();
  globalThis.localStorage = originalStorage;
  globalThis.fetch = originalFetch;
});

const flush = async () => {
  await new Promise((resolve) => setImmediate(resolve));
  await nextTick();
};

async function submitPayment(t, {
  amount = "40.00", balance = "442.60", summaryStatus = 200, saveStatus = 201, canViewCharge = true,
} = {}) {
  let form, list;
  const calls = [];
  let paymentSaved = false;
  globalThis.fetch = async (url, options) => {
    const { pathname, searchParams } = new URL(url, "http://localhost");
    calls.push({ pathname, searchParams, afterSave: paymentSaved });
    if (pathname === "/api/charges/payment-options") {
      return Response.json({ options: [{ value: "3", label: "Cobrança 3" }], has_more: false });
    }
    if (pathname === "/api/charges/3") {
      return Response.json({ charge: { id: 3, status: "overdue" } });
    }
    if (pathname === "/api/charges/3/financial-summary") {
      return Response.json(
        { financial_summary: { charge_id: 3, total_due_amount: paymentSaved ? balance : "482.60", reference_date: searchParams.get("reference_date") } },
        { status: paymentSaved ? summaryStatus : 200 },
      );
    }
    if (pathname === "/api/payments/create") {
      assert.equal(options.method, "POST");
      assert.equal(JSON.parse(options.body).charge_id, 3);
      paymentSaved = saveStatus === 201;
      return Response.json(
        { payment: { id: 23, charge_id: 3, amount }, msg: "Registro rejeitado" },
        { status: saveStatus },
      );
    }
    if (pathname === "/api/payments") {
      return Response.json({ payments: { data: [], current_page: 1, last_page: 1, total: 0 } });
    }
    assert.fail(`Requisição inesperada: ${pathname}`);
  };

  function capture(component, setState) {
    return {
      setup(props, context) {
        setState(component.setup(props, context));
        return () => null;
      },
    };
  }

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/payments/create", component: capture(Form, (state) => { form = state; }) },
      { path: "/payments", component: capture(List, (state) => { list = state; }) },
    ],
  });
  const pinia = createPinia();
  const permissions = ["payments.view", "payments.create"];
  if (canViewCharge) permissions.push("charges.view");
  useAuthStore(pinia).user = { id: 1, name: "Admin", email: "admin@example.invalid", permissions };
  const renderer = createRenderer({
    createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {},
    parentNode: () => null, nextSibling: () => null,
  });
  const app = renderer.createApp({ render: () => h(RouterView) });
  app.provide(ssrContextKey, {});
  app.use(pinia).use(router);
  await router.push("/payments/create");
  app.mount({});
  t.after(() => app.unmount());

  await flush();
  form.chargeId.value = "3";
  await form.handleChargeChange("3");
  form.amount.value = amount.replace(".", ",");
  await form.submit();
  await flush();

  return { router, form, calls, get list() { return list; } };
}

test("saving a partial payment loads the new balance on the payments page once", async (t) => {
  const flow = await submitPayment(t);
  assert.equal(flow.router.currentRoute.value.path, "/payments");
  assert.deepEqual(flow.list.savedPayment, { charge_id: 3, amount: "40.00" });
  assert.equal(flow.list.updatedBalance.value.total_due_amount, "442.60");
  assert.equal(flow.calls.filter((call) => call.afterSave && call.pathname.endsWith("/financial-summary")).length, 1);

  await flow.router.push("/payments/create");
  await flow.router.push("/payments");
  await flush();
  assert.equal(flow.list.savedPayment, null);
});

test("a settled charge displays the zero balance returned by the API", async (t) => {
  const flow = await submitPayment(t, { amount: "482.60", balance: "0.00" });
  assert.equal(flow.list.updatedBalance.value.total_due_amount, "0.00");
  assert.equal(flow.list.balanceUnavailable.value, false);
});

test("a failed balance request keeps the payment confirmation", async (t) => {
  const flow = await submitPayment(t, { summaryStatus: 503 });
  assert.equal(flow.router.currentRoute.value.path, "/payments");
  assert.equal(flow.list.savedPayment.amount, "40.00");
  assert.equal(flow.list.updatedBalance.value, null);
  assert.equal(flow.list.balanceUnavailable.value, true);
  assert.equal(flow.calls.filter(({ pathname }) => pathname === "/api/payments/create").length, 1);
});

test("the confirmation does not request a balance without permission to view charges", async (t) => {
  const flow = await submitPayment(t, { canViewCharge: false });
  assert.equal(flow.list.savedPayment.amount, "40.00");
  assert.equal(flow.list.canViewCharges.value, false);
  assert.equal(flow.list.updatedBalance.value, null);
  assert.equal(flow.calls.filter((call) => call.afterSave && call.pathname.endsWith("/financial-summary")).length, 0);
});

test("a rejected payment stays on the form without querying a new balance", async (t) => {
  const flow = await submitPayment(t, { saveStatus: 422 });
  assert.equal(flow.router.currentRoute.value.path, "/payments/create");
  assert.equal(flow.form.error.value, "Registro rejeitado");
  assert.equal(flow.list, undefined);
  assert.equal(flow.calls.filter(({ pathname }) => pathname.endsWith("/financial-summary")).length, 1);
});
