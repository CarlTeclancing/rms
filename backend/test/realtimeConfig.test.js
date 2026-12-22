import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRealtimeUrl } from '../../shared/realtimeConfig.js';

test('Vercel APIs use HTTP polling without attempting sockets', () => {
  assert.equal(resolveRealtimeUrl('https://rms-ruddy-nine.vercel.app/api'), null);
  assert.equal(resolveRealtimeUrl('/api', { origin: 'https://preview.vercel.app' }), null);
});

test('persistent servers and a separate socket host support realtime', () => {
  assert.equal(resolveRealtimeUrl('http://localhost:5001/api'), 'http://localhost:5001');
  assert.equal(resolveRealtimeUrl('https://api.vercel.app/api', { socketUrl: 'https://realtime.example.com/' }), 'https://realtime.example.com');
});

test('custom domain serverless deployments can explicitly disable realtime', () => {
  assert.equal(resolveRealtimeUrl('https://api.example.com/api', { enabled: 'false' }), null);
});
