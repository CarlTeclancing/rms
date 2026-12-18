import { env } from './env.js';

export const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const allowed = env.frontendUrl.split(',').map(value => value.trim()).filter(Boolean);
  if (allowed.includes(origin)) return true;
  try {
    const hostname = new URL(origin).hostname;
    return hostname === 'app.chopasap.com' || hostname === 'www.app.chopasap.com' || hostname.endsWith('.vercel.app');
  } catch {
    return false;
  }
};
