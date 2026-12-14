import assert from 'node:assert/strict';
import test from 'node:test';
import { submitForm } from '../src/client/submitForm';

test('enhanced forms require an explicit acknowledgement before clearing input', async (t) => {
  const responses = [
    new Response('<html>Fallback</html>'), Response.json({ ok: false }),
    Response.json({ ok: true }, { status: 503 }), new Response(null, { status: 429 }),
    Response.json({ ok: true }),
  ];
  t.mock.method(globalThis, 'fetch', async () => {
    const response = responses.shift();
    if (!response) throw new Error('offline');
    return response;
  });
  for (const expected of ['error', 'error', 'error', 'limited', 'success', 'error']) {
    assert.equal(await submitForm('/api/recommend', { title: 'Test' }), expected);
  }
});
