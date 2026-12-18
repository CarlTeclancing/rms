import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { isAllowedOrigin } from '../src/config/origins.js';

test('HTTP and realtime origin policy accepts configured clients and rejects unrelated domains', () => {
  const original = env.frontendUrl;
  env.frontendUrl = 'http://localhost:5173, https://admin.example.com';
  try {
    for (const origin of [undefined, 'http://localhost:5173', 'https://admin.example.com', 'https://app.chopasap.com', 'https://www.app.chopasap.com', 'https://preview.vercel.app']) {
      assert.equal(isAllowedOrigin(origin), true, String(origin));
    }
    for (const origin of ['https://unrelated.example', 'https://app.chopasap.com.attacker.example', 'invalid']) {
      assert.equal(isAllowedOrigin(origin), false, origin);
    }
  } finally {
    env.frontendUrl = original;
  }
});
