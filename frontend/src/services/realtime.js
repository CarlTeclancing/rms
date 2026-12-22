import { io } from 'socket.io-client';
import { resolveRealtimeUrl } from '../../../shared/realtimeConfig.js';
import { apiBaseUrl } from './api.js';

export function createRealtimeSocket() {
  const url = resolveRealtimeUrl(apiBaseUrl, {
    socketUrl: import.meta.env.VITE_SOCKET_URL,
    enabled: import.meta.env.VITE_REALTIME_ENABLED,
    origin: window.location.origin
  });
  return url ? io(url, { transports: ['websocket'], reconnection: true, reconnectionAttempts: 3 }) : null;
}
