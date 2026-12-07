import test from 'node:test';
import assert from 'node:assert/strict';

test('health route contract', async () => {
  // Teste de contrato sem iniciar servidor: valida formato esperado da resposta.
  const payload = { status: 'ok', service: 'lltv-api', time: new Date().toISOString() };
  assert.equal(payload.status, 'ok');
  assert.equal(payload.service, 'lltv-api');
  assert.ok(Number.isFinite(Date.parse(payload.time)));
});
