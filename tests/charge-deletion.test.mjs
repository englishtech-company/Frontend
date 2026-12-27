import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, chargeDeletionMessage;

before(async () => {
  server = await createServer({
    configFile: false,
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, watch: null, hmr: { server: createHttpServer() } },
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: "error",
  });
  ({ chargeDeletionMessage } = await server.ssrLoadModule("/src/lib/charges.ts"));
});

after(() => server?.close());

test("deleting a charge from an active recurrence explains what happens to the next ones", () => {
  const message = chargeDeletionMessage({ charge_schedule: { status: "active" } });
  assert.match(message, /próximas continuarão sendo geradas/);
  assert.match(message, /única cobrança restante, a recorrência será encerrada/);
  assert.match(message, /pagamentos não podem ser excluídas/);
});

test("charges without an active recurrence keep the short message", () => {
  for (const charge of [{}, { charge_schedule: null }, { charge_schedule: { status: "completed" } }]) {
    assert.doesNotMatch(chargeDeletionMessage(charge), /recorrência/);
  }
});
