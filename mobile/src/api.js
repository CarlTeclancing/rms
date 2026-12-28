import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { collectCustomerNotifications, pageCustomerNotifications } from '../../shared/customerNotifications';

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;
const productionApiUrl = 'https://rms-ruddy-nine.vercel.app/api';
const localApiUrl = 'http://localhost:5001/api';

function getExpoHost() {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost ||
    Constants.manifest?.debuggerHost;

  return hostUri?.split(':')[0];
}

function isLocalApiUrl(url) {
  return url.includes('localhost') || url.includes('127.0.0.1');
}

function updateLocalApiPort(url) {
  return url.replace(/:5000(?=\/|$)/, ':5001');
}

function getApiUrl() {
  const expoHost = getExpoHost();

  if (__DEV__) {
    if (Platform.OS === 'web') {
      return configuredApiUrl && isLocalApiUrl(configuredApiUrl)
        ? updateLocalApiPort(configuredApiUrl)
        : localApiUrl;
    }

    if (expoHost) {
      return `http://${expoHost}:5001/api`;
    }
  }

  if (configuredApiUrl) {
    return configuredApiUrl;
  }

  if (Platform.OS === 'web') {
    return productionApiUrl;
  }

  if (expoHost) {
    return `http://${expoHost}:5001/api`;
  }

  if (Platform.OS === 'android') {
    return productionApiUrl;
  }

  return productionApiUrl;
}

export const API_URL = getApiUrl();

let customerToken = '';
let agentToken = '';
export const setAgentToken = token => { agentToken = token || ''; };
let notificationFallbackCustomerId = null;
let notificationFallbackItems = [];
export const setCustomerToken = token => { customerToken = token || ''; };

async function request(path, options = {}) {
  const url = `${API_URL}${path}`;
  let response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(customerToken ? { 'X-Customer-Token': customerToken } : {}),
        ...(options.headers || {})
      }
    });
  } catch (error) {
    throw new Error(error.name === 'AbortError' ? 'The request took too long. Please try again.' : 'Could not connect. Check your internet connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || 'Request failed');
    error.status = response.status;
    throw error;
  }
  return data;
}

async function getLegacyCustomerNotifications(customerId, cursor) {
  if (notificationFallbackCustomerId !== customerId || !cursor) {
    const orders = [];
    let orderCursor = null;
    let response;
    do {
      const query = orderCursor ? `?cursor=${encodeURIComponent(orderCursor)}` : '';
      response = await request(`/public/customers/${customerId}/orders${query}`);
      orders.push(...(response.items || []));
      orderCursor = response.hasMore ? response.nextCursor : null;
    } while (orderCursor);
    notificationFallbackCustomerId = customerId;
    notificationFallbackItems = collectCustomerNotifications(orders);
  }

  return pageCustomerNotifications(notificationFallbackItems, cursor);
}

export const api = {
  delivery: (path, data, method = 'GET') => request(`/delivery-agent${path}`, { method, ...(data ? { body: JSON.stringify(data) } : {}), headers: agentToken ? { Authorization: `Bearer ${agentToken}` } : {} }),
  settings: () => request('/public/settings'),
  menu: () => request('/public/menu'),
  chopPassPlans: () => request('/choppass/plans?platform=mobile'),
  chopPassQuote: id => request(`/choppass/plans/${id}/quote?platform=mobile`),
  chopPassSubscriptions: () => request('/choppass/subscriptions'),
  chopPassAddresses: () => request('/choppass/addresses'),
  createChopPassAddress: data => request('/choppass/addresses', { method: 'POST', body: JSON.stringify(data) }),
  editChopPassDelivery: (subscriptionId, deliveryId, data) => request(`/choppass/subscriptions/${subscriptionId}/deliveries/${deliveryId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  applyChopPassRecurring: (subscriptionId, data) => request(`/choppass/subscriptions/${subscriptionId}/recurring`, { method: 'POST', body: JSON.stringify(data) }),
  createChopPassOrder: data => request('/public/orders', { method: 'POST', body: JSON.stringify(data) }),
  flashSale: () => request('/public/flash-sale'),
  promotions: () => request('/public/promotions'),
  marketing: () => request('/public/marketing'),
  claimReward: (id, data) => request(`/public/marketing/${id}/claim`, { method: 'POST', body: JSON.stringify(data) }),
  registerCustomer: (data) => request('/public/customers/register', { method: 'POST', body: JSON.stringify(data) }),
  customerSession: (data) => request('/public/customers/session', { method: 'POST', body: JSON.stringify(data) }),
  customer: (id) => request(`/public/customers/${id}`),
  updateCustomer: (id, data) => request(`/public/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  customerOrders: (id, cursor) => request(`/public/customers/${id}/orders${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`),
  customerNotifications: async (id, cursor) => {
    try {
      return await request(`/public/customers/${id}/notifications${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
    } catch (error) {
      if (error.status !== 404) throw error;
      return getLegacyCustomerNotifications(id, cursor);
    }
  },
  markNotificationRead: (notificationId) =>request(`/public/customers/notifications/${notificationId}/read`, { method: 'PATCH' }),
  order: (id) => request(`/public/orders/${id}`),
  driverRequests: (code) => request(`/public/drivers/${encodeURIComponent(code)}/requests`),
  acceptDelivery: (code, id) => request(`/public/drivers/${encodeURIComponent(code)}/orders/${id}/accept`, { method: 'POST' }),
  completeDelivery: (code, id) => request(`/public/drivers/${encodeURIComponent(code)}/orders/${id}/deliver`, { method: 'POST' }),
  updateDriverLocation: (code, id, data) => request(`/public/drivers/${encodeURIComponent(code)}/orders/${id}/location`, { method: 'PUT', body: JSON.stringify(data) }),
  mealReviews: (id) => request(`/public/menu/${id}/reviews`),
  recordMealView: (id) => request(`/public/menu/${id}/view`, { method: 'POST' }),
  createMealReview: (id, data) => request(`/public/menu/${id}/reviews`, { method: 'POST', body: JSON.stringify(data) }),
  createOrder: (data) => request('/public/orders', { method: 'POST', body: JSON.stringify(data) }),
  createReservation: (data) => request('/public/reservations', { method: 'POST', body: JSON.stringify(data) }),
  submitPromotionRequest: (data) => request('/public/promotions', { method: 'POST', body: JSON.stringify(data) })
};

const normalizeUploadAsset = (file) => {
  const asset = Array.isArray(file) ? file[0] : file;
  if (!asset || typeof asset.uri !== 'string') return null;
  return {
    uri: asset.uri,
    name: asset.fileName || 'image.jpg',
    type: asset.mimeType || 'image/jpeg'
  };
};

export const uploadCustomerAvatar = async (file) => {
  const image = normalizeUploadAsset(file);
  if (!image) throw new Error('Invalid upload asset');

  const form = new FormData();
  form.append('image', image);

  const url = `${API_URL}/public/upload/customer-avatar`;
  let response;

  try {
    response = await fetch(url, { method: 'POST', body: form });
  } catch (error) {
    throw new Error(`Network request failed: ${url}`);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Upload failed');
  return data;
};

export const uploadPromotionImage = async (file) => {
  const image = normalizeUploadAsset(file);
  if (!image) throw new Error('Invalid upload asset');

  const form = new FormData();
  form.append('image', image);

  const url = `${API_URL}/public/upload/promotion-image`;
  let response;

  try {
    response = await fetch(url, { method: 'POST', body: form });
  } catch (error) {
    throw new Error(`Network request failed: ${url}`);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Upload failed');
  return data;
};
