import test from 'node:test';
import assert from 'node:assert/strict';
import { validateInputUrl } from '../src/broadcast.js';

test('rejects unsupported and local source URLs', async () => {
  await assert.rejects(() => validateInputUrl('file:///etc/passwd'));
  await assert.rejects(() => validateInputUrl('http://localhost:8080/live.m3u8'));
  await assert.rejects(() => validateInputUrl('https://user:pass@example.com/live.m3u8'));
});

test('accepts RTMP URL syntax', async () => {
  assert.equal(await validateInputUrl('rtmp://stream.example.com/live/key'), 'rtmp://stream.example.com/live/key');
});
