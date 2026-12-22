// Vercel Functions cannot host the persistent Socket.IO server.
export function resolveRealtimeUrl(apiUrl, { socketUrl, enabled, origin = 'http://localhost' } = {}) {
  if (enabled === 'false') return null;
  const url = new URL(socketUrl || apiUrl, origin);
  if (url.hostname.endsWith('.vercel.app')) return null;
  return url.href.replace(/\/api\/?$/, '').replace(/\/$/, '');
}
