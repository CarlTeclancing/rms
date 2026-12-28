import test from 'node:test';
import assert from 'node:assert/strict';
import { validateOrderInput, configuredDeliveryFee, orderIdentity } from '../src/services/orderValidation.service.js';
import { buildSaleRowsAndDeductions, applyStockDeductions } from '../src/services/stock.service.js';
import { savedOrderMessage, orderWhatsAppUrl } from '../../shared/orderExperience.js';
import { displayedPopularityCount, mealPopularitySections } from '../../shared/mealPopularity.js';
import { collectCustomerNotifications, pageCustomerNotifications } from '../../shared/customerNotifications.js';
import { loyaltyMonth, loyaltyQuote, loyaltyRules } from '../../shared/loyalty.js';
import { reserveLoyalty, settleOrderLoyalty } from '../src/services/loyalty.service.js';
import { signCustomerSession, readCustomerSession, customerSession } from '../src/middleware/customerSession.js';

const body = () => ({ customerName: 'Test buyer', customerPhone: '600000000', deliveryAddress: 'Test address', fulfillment: 'delivery', requestId: 'test-request-123456789', items: [{ menuItemId: 'meal-1', quantity: 2 }] });
const meal = { id: 'meal-1', name: 'Rice', price: 1500, variations: [{ name: 'Large', price: 2000 }], recipeIngredients: [] };

test('rejects empty carts, invalid quantities and coordinates', () => {
  assert.doesNotThrow(() => validateOrderInput(body()));
  for (const quantity of [0, -1, 1.5, 100, NaN, '2']) assert.throws(() => validateOrderInput({ ...body(), items: [{ menuItemId: 'meal-1', quantity }] }));
  assert.throws(() => validateOrderInput({ ...body(), items: [] }));
  assert.throws(() => validateOrderInput({ ...body(), latitude: 91 }));
  assert.throws(() => validateOrderInput({ ...body(), isGift: true, recipientName: 123, recipientPhone: '600000000' }), { statusCode: 422 });
});

test('fees come from administrator settings, not client totals', () => {
  assert.equal(configuredDeliveryFee({ ...body(), deliveryFee: -10000 }, { deliveryFee: 500 }), 500);
  assert.equal(configuredDeliveryFee({ ...body(), fulfillment: 'onsite' }, { deliveryFee: 500 }), 0);
  assert.equal(configuredDeliveryFee({ deliveryAddress: 'Reserve onsite' }, { deliveryFee: 500 }), 0);
});

test('loyalty month boundaries follow Cameroon time and reset monthly progress', () => {
  assert.equal(loyaltyMonth(new Date('2026-03-31T22:59:59.000Z')).key, '2026-03');
  assert.equal(loyaltyMonth(new Date('2026-03-31T23:00:00.000Z')).key, '2026-04');
  assert.equal(loyaltyRules.monthlyTarget, 10);
  assert.equal(loyaltyRules.pointsPerOrder, 50);
});

test('loyalty pricing caps the monthly meal reward and applies points at one FCFA each', () => {
  assert.deepEqual(loyaltyQuote({ subtotal: 3500, deliveryFee: 1000, points: 1000, useMonthlyReward: true }), {
    mealDiscount: 2000, deliveryDiscount: 1000, pointsRedeemed: 1000, total: 500
  });
  assert.deepEqual(loyaltyQuote({ subtotal: 1500, deliveryFee: 0, points: 1000, useMonthlyReward: true }), {
    mealDiscount: 1500, deliveryDiscount: 0, pointsRedeemed: 0, total: 0
  });
});

test('popular meal sections show actual counts and avoid duplicate meals', () => {
  const meals = Array.from({ length: 10 }, (_, index) => ({
    id: `meal-${index}`,
    name: `Meal ${index}`,
    orderCount: index,
    quantityOrdered: index * 2,
    viewCount: 9 - index
  }));
  const { mostOrdered, mostViewed } = mealPopularitySections(meals);
  assert.equal(mostOrdered.length, 5);
  assert.equal(mostViewed.length, 5);
  assert.equal(mostOrdered.some((meal) => mostViewed.some((viewed) => viewed.id === meal.id)), false);
  assert.equal(mostOrdered[0].id, 'meal-9');
  assert.equal(mostViewed[0].id, 'meal-0');
  assert.deepEqual([0, null, 'invalid', 2].map(displayedPopularityCount), [0, 0, 0, 2]);
});

test('legacy order notifications are deduplicated and paginated by six', () => {
  const orderNotifications = Array.from({ length: 8 }, (_, index) => ({
    id: `note-${index + 1}`,
    createdAt: new Date(Date.UTC(2026, 0, 1, index)).toISOString()
  }));
  const notifications = collectCustomerNotifications([
    { id: 'order-1', orderNo: 'WEB-1', notifications: orderNotifications },
    { id: 'order-2', orderNo: 'WEB-2', notifications: [{ id: 'note-2', createdAt: orderNotifications[1].createdAt }] }
  ]);
  assert.deepEqual(notifications.map((item) => item.id), ['note-8', 'note-7', 'note-6', 'note-5', 'note-4', 'note-3', 'note-2', 'note-1']);
  assert.deepEqual(notifications[0].onlineOrder, { id: 'order-1', orderNo: 'WEB-1' });
  const firstPage = pageCustomerNotifications(notifications, null);
  assert.equal(firstPage.items.length, 6);
  assert.equal(firstPage.hasMore, true);
  assert.equal(firstPage.nextCursor, 'note-3');
  const secondPage = pageCustomerNotifications(notifications, firstPage.nextCursor);
  assert.deepEqual(secondPage.items.map((item) => item.id), ['note-2', 'note-1']);
  assert.equal(secondPage.hasMore, false);
});

test('loyalty redemption requires a 1,000-point balance and debits points transactionally', async () => {
  let balance = 999;
  const tx = {
    $queryRaw: async () => [],
    customer: {
      findUnique: async () => ({ id: 'customer-1', points: balance }),
      update: async ({ data }) => { balance += data.points.decrement ? -data.points.decrement : data.points.increment; return { id: 'customer-1', points: balance }; }
    }
  };
  await assert.rejects(reserveLoyalty(tx, 'customer-1', 'order-1', { subtotal: 2000, deliveryFee: 500, pointsToRedeem: 1 }), { statusCode: 422 });
  balance = 1500;
  const quote = await reserveLoyalty(tx, 'customer-1', 'order-1', { subtotal: 2000, deliveryFee: 500, pointsToRedeem: 1000 });
  assert.equal(quote.total, 1500);
  assert.equal(balance, 500);
});

test('delivered orders award 50 points and increment monthly progress once', async () => {
  let balance = 10;
  let completionTimestamp = null;
  let monthUpdates = 0;
  const tx = {
    $queryRaw: async () => [],
    chopPassSubscription: { findFirst: async () => null },
    onlineOrder: { update: async ({ data }) => { completionTimestamp = data.loyaltyCompletedAt; } },
    customer: { update: async ({ data }) => { balance += data.points.increment; } },
    customerLoyaltyMonth: { upsert: async () => { monthUpdates++; } }
  };
  const order = { id: 'order-1', customerId: 'customer-1', loyaltyCompletedAt: null, status: 'PENDING' };
  await settleOrderLoyalty(tx, order, 'DELIVERED', new Date('2026-03-15T12:00:00.000Z'));
  await settleOrderLoyalty(tx, { ...order, loyaltyCompletedAt: completionTimestamp }, 'DELIVERED');
  assert.equal(balance, 60);
  assert.equal(monthUpdates, 1);
});

test('active ChopPass members earn double points on delivery', async () => {
  let awarded = 0;
  let balance = 0;
  const tx = {
    $queryRaw: async () => [],
    chopPassSubscription: { findFirst: async ({ where }) => { assert.equal(where.status, 'ACTIVE'); return { id: 'pass-1' }; } },
    onlineOrder: { update: async ({ data }) => { awarded = data.pointsAwarded; } },
    customer: { update: async ({ data }) => { balance += data.points.increment; } },
    customerLoyaltyMonth: { upsert: async () => {} }
  };
  await settleOrderLoyalty(tx, { id: 'order-1', customerId: 'customer-1', loyaltyCompletedAt: null }, 'DELIVERED', new Date('2026-03-15T12:00:00.000Z'));
  assert.equal(awarded, 100);
  assert.equal(balance, 100);
});

test('orders that are not delivered do not award loyalty points', async () => {
  let pointsAwarded = 0;
  let completedOrders = 0;
  const tx = {
    $queryRaw: async () => [],
    onlineOrder: { update: async () => { throw new Error('incomplete orders must not update loyalty completion'); } },
    customer: { update: async ({ data }) => { pointsAwarded += data.points.increment || 0; } },
    customerLoyaltyMonth: { upsert: async () => { completedOrders += 1; } }
  };
  for (const status of ['PENDING', 'ACCEPTED', 'PREPARING', 'CANCELLED']) {
    await settleOrderLoyalty(tx, { id: 'order-1', customerId: 'customer-1', status: 'PENDING', loyaltyCompletedAt: null }, status);
  }
  assert.equal(pointsAwarded, 0);
  assert.equal(completedOrders, 0);
});

test('retries share one reference and changed order content has a different fingerprint', () => {
  assert.deepEqual(orderIdentity(body()), orderIdentity(body()));
  const changed = orderIdentity({ ...body(), deliveryNote: 'No pepper' });
  assert.equal(changed.orderNo, orderIdentity(body()).orderNo);
  assert.notEqual(changed.fingerprint, orderIdentity(body()).fingerprint);
});

test('uses database prices, allows two portions of the same meal, rejects invalid options', async () => {
  const tx = { menuItem: { findMany: async () => [meal] } };
  const result = await buildSaleRowsAndDeductions(tx, [{ menuItemId: meal.id, quantity: 2, unitPrice: 1 }, { menuItemId: meal.id, quantity: 1, variationName: 'Large' }]);
  assert.equal(result.itemRows.reduce((sum, row) => sum + row.total, 0), 5000);
  await assert.rejects(buildSaleRowsAndDeductions(tx, [{ menuItemId: meal.id, quantity: 1, variationName: 'Missing' }]));
  await assert.rejects(buildSaleRowsAndDeductions({ menuItem: { findMany: async () => [] } }, body().items));
});

test('stock updates use an atomic lower-bound check and do not record failed deductions', async () => {
  let movement = false;
  const tx = { stockItem: { updateMany: async ({ where, data }) => { assert.equal(where.quantity.gte, 2); assert.equal(data.quantity.decrement, 2); return { count: 0 }; } }, stockMovement: { create: async () => { movement = true; } } };
  await assert.rejects(applyStockDeductions(tx, new Map([['stock', { stockItem: { id: 'stock', name: 'Rice' }, quantity: 2 }]]), 'Test'));
  assert.equal(movement, false);
});

test('WhatsApp uses confirmed prices, options, notes and encoded configured phone', () => {
  const order = { id: 'saved', orderNo: 'WEB-1', customerName: 'Test buyer', customerPhone: '600000000', deliveryAddress: 'Test & address', deliveryNote: 'Rice: no pepper', subtotal: 4000, deliveryFee: 500, total: 4500, items: [{ menuItem: meal, variationName: 'Large', quantity: 2, unitPrice: 2000, total: 4000 }] };
  const message = savedOrderMessage(order);
  assert.match(message, /Large/); assert.match(message, /4,500 FCFA/); assert.match(message, /Rice: no pepper/);
  const url = new URL(orderWhatsAppUrl(order, '+237 600 000 000'));
  assert.equal(url.pathname, '/237600000000'); assert.equal(url.searchParams.get('text'), message);
  assert.equal(orderWhatsAppUrl(order, ''), null);
  assert.equal(orderWhatsAppUrl({}, '+237600000000'), null);
});

test('customer sessions cannot access a different account or use forged tokens', () => {
  const token = signCustomerSession({ id: 'customer-1', phone: '+237600000000' });
  assert.equal(readCustomerSession(token).sub, 'customer-1');
  assert.throws(() => readCustomerSession(token + 'bad'));
  let error;
  customerSession({ headers: { 'x-customer-token': token }, params: { id: 'customer-2' }, path: '/public/customers/customer-2/orders' }, {}, result => { error = result; });
  assert.equal(error.statusCode, 403);
});

test('customer login requires an existing matching name and phone', async () => {
  const { prisma } = await import('../src/config/prisma.js');
  const { loginPublicCustomer } = await import('../src/controllers/public.controller.js');
  const customer = { id: 'customer-login', name: 'Chantal Buyer', phone: '+237600000003', points: 0 };
  const originals = {
    queryRaw: prisma.$queryRaw,
    findCustomer: prisma.customer.findUnique,
    findCustomers: prisma.customer.findMany,
    countOrders: prisma.onlineOrder.count,
    loyaltyMonth: prisma.customerLoyaltyMonth.findUnique
  };
  prisma.customer.findUnique = async () => null;
  prisma.$queryRaw = async (_strings, ...phones) => phones.includes('600000003') ? [{ id: customer.id }] : [];
  prisma.customer.findMany = async ({ where }) => where.id.in.includes(customer.id) ? [customer] : [];
  prisma.onlineOrder.count = async () => 0;
  prisma.customerLoyaltyMonth.findUnique = async () => null;
  const invoke = name => new Promise((resolve, reject) => loginPublicCustomer(
    { body: { name, phone: '600000003' } },
    { json: resolve },
    reject
  ));
  try {
    const response = await invoke('  CHANTAL   BUYER ');
    assert.equal(response.id, customer.id);
    assert.equal(response.phone, '600000003');
    assert.ok(response.sessionToken);
    await assert.rejects(invoke('Someone Else'), { statusCode: 401 });
    await assert.rejects(new Promise((resolve, reject) => loginPublicCustomer(
      { body: { name: customer.name, phone: '600000004' } },
      { json: resolve },
      reject
    )), { statusCode: 401 });
  } finally {
    prisma.$queryRaw = originals.queryRaw;
    prisma.customer.findUnique = originals.findCustomer;
    prisma.customer.findMany = originals.findCustomers;
    prisma.onlineOrder.count = originals.countOrders;
    prisma.customerLoyaltyMonth.findUnique = originals.loyaltyMonth;
  }
});

test('customer registration creates a new account and does not overwrite existing accounts', async () => {
  const { prisma } = await import('../src/config/prisma.js');
  const { registerPublicCustomer } = await import('../src/controllers/public.controller.js');
  const originals = {
    transaction: prisma.$transaction,
    countOrders: prisma.onlineOrder.count,
    loyaltyMonth: prisma.customerLoyaltyMonth.findUnique
  };
  let existing = null;
  let created;
  const tx = {
    customer: {
      findUnique: async ({ where }) => where.phone && where.phone === existing?.phone ? existing : null,
      findMany: async ({ where }) => where.phone.endsWith ? existing ? [existing] : [] : [],
      create: async ({ data }) => {
        created = { id: 'customer-register', ...data, points: data.points, _count: { referrals: 0 } };
        return created;
      }
    }
  };
  prisma.$transaction = async operation => operation(tx);
  prisma.onlineOrder.count = async () => 0;
  prisma.customerLoyaltyMonth.findUnique = async () => null;
  const request = {
    body: { name: ' New Customer ', email: 'NEW@EXAMPLE.COM', phone: '600000005', region: 'Centre', city: 'Yaoundé', address: 'Test Street' }
  };
  const invoke = () => new Promise((resolve, reject) => registerPublicCustomer(request, { json: resolve }, reject));
  try {
    const response = await invoke();
    assert.equal(response.name, 'New Customer');
    assert.equal(response.email, 'new@example.com');
    assert.equal(response.region, 'Centre');
    assert.equal(response.city, 'Yaoundé');
    assert.equal(created.address, 'Test Street');
    existing = { ...response, phone: `+237${response.phone}` };
    await assert.rejects(invoke(), { statusCode: 409 });
    assert.equal(existing.name, 'New Customer');
  } finally {
    prisma.$transaction = originals.transaction;
    prisma.onlineOrder.count = originals.countOrders;
    prisma.customerLoyaltyMonth.findUnique = originals.loyaltyMonth;
  }
});

test('public customer order history returns six-item cursor pages', async () => {
  const { prisma } = await import('../src/config/prisma.js');
  const { listPublicCustomerOrders } = await import('../src/controllers/public.controller.js');
  const customer = { id: 'customer-page', name: 'Page buyer', phone: '+237600000001', points: 0 };
  const originals = {
    customerLookup: prisma.customer.findUnique,
    orderLookup: prisma.onlineOrder.findMany,
    orderCount: prisma.onlineOrder.count,
    loyaltyMonth: prisma.customerLoyaltyMonth.findUnique
  };
  const calls = [];
  prisma.customer.findUnique = async () => customer;
  prisma.onlineOrder.findMany = async (args) => {
    calls.push(args);
    return args.cursor
      ? [{ id: 'order-7' }, { id: 'order-8' }]
      : Array.from({ length: 7 }, (_, index) => ({ id: `order-${index + 1}` }));
  };
  prisma.onlineOrder.count = async () => 8;
  prisma.customerLoyaltyMonth.findUnique = async () => null;
  const callEndpoint = async (cursor) => {
    return new Promise((resolve, reject) => listPublicCustomerOrders(
      { params: { id: customer.id }, query: cursor ? { cursor } : {} },
      { json: resolve },
      reject
    ));
  };
  try {
    const firstPage = await callEndpoint();
    assert.equal(firstPage.items.length, 6);
    assert.equal(firstPage.hasMore, true);
    assert.equal(firstPage.nextCursor, 'order-6');
    assert.equal(firstPage.customer.orderCount, 8);

    const secondPage = await callEndpoint(firstPage.nextCursor);
    assert.deepEqual(secondPage.items.map((order) => order.id), ['order-7', 'order-8']);
    assert.equal(secondPage.hasMore, false);
    assert.deepEqual(calls[1].cursor, { id: 'order-6' });
    assert.equal(calls[1].skip, 1);
  } finally {
    prisma.customer.findUnique = originals.customerLookup;
    prisma.onlineOrder.findMany = originals.orderLookup;
    prisma.onlineOrder.count = originals.orderCount;
    prisma.customerLoyaltyMonth.findUnique = originals.loyaltyMonth;
  }
});

test('public customer notifications return six-item cursor pages', async () => {
  const { prisma } = await import('../src/config/prisma.js');
  const { listPublicCustomerNotifications } = await import('../src/controllers/public.controller.js');
  const customer = { id: 'customer-notifications', phone: '+237600000002' };
  const originalCustomerLookup = prisma.customer.findUnique;
  const originalNotificationLookup = prisma.notification.findMany;
  let query;
  prisma.customer.findUnique = async () => customer;
  prisma.notification.findMany = async (args) => {
    query = args;
    return Array.from({ length: 7 }, (_, index) => ({
      id: `notification-${index + 1}`,
      onlineOrder: { id: 'order-1', orderNo: 'WEB-1' }
    }));
  };
  try {
    const response = await new Promise((resolve, reject) => listPublicCustomerNotifications(
      { params: { id: customer.id }, query: {} },
      { json: resolve },
      reject
    ));
    assert.equal(query.take, 7);
    assert.equal(response.items.length, 6);
    assert.equal(response.items[0].onlineOrder.orderNo, 'WEB-1');
    assert.equal(response.hasMore, true);
    assert.equal(response.nextCursor, 'notification-6');
  } finally {
    prisma.customer.findUnique = originalCustomerLookup;
    prisma.notification.findMany = originalNotificationLookup;
  }
});

test('public meal view tracking increments and returns the persisted count', async () => {
  const { prisma } = await import('../src/config/prisma.js');
  const { recordPublicMealView } = await import('../src/controllers/public.controller.js');
  const originals = { increment: prisma.menuItem.updateMany, lookup: prisma.menuItem.findUnique };
  prisma.menuItem.updateMany = async ({ where, data }) => {
    assert.deepEqual(where, { id: 'meal-view', isAvailable: true });
    assert.deepEqual(data, { viewCount: { increment: 1 } });
    return { count: 1 };
  };
  prisma.menuItem.findUnique = async () => ({ id: 'meal-view', viewCount: 12 });

  try {
    const response = await new Promise((resolve, reject) => recordPublicMealView(
      { params: { menuItemId: 'meal-view' } },
      { json: resolve },
      reject
    ));
    assert.deepEqual(response, { id: 'meal-view', viewCount: 12 });
  } finally {
    prisma.menuItem.updateMany = originals.increment;
    prisma.menuItem.findUnique = originals.lookup;
  }
});

test('order handler commits before optional notifications; replay and admin reads reuse saved data', async () => {
  const { prisma } = await import('../src/config/prisma.js');
  const { createOnlineOrder, listOnlineOrders } = await import('../src/controllers/public.controller.js');
  const customer = { id: 'customer-1', name: 'Test buyer', phone: '600000000', points: 0 };
  const saved = new Map(); let committed = false; let creations = 0;
  const originals = { transaction: prisma.$transaction, find: prisma.onlineOrder.findUnique, list: prisma.onlineOrder.findMany, settings: prisma.appSettings.findUnique, customerLocation: prisma.customer.findUnique, notify: prisma.notification.create };
  const tx = {
    $queryRaw: async () => [],
    customer: { findUnique: async ({ where }) => where.referralCode ? null : customer, upsert: async () => customer, update: async ({ data }) => { if (data.points?.decrement) customer.points -= data.points.decrement; if (data.points?.increment) customer.points += data.points.increment; return customer; } },
    customerLoyaltyMonth: { findUnique: async () => null },
    menuItem: { findMany: async () => [meal] },
    onlineOrder: {
      create: async ({ data }) => { creations++; const result = { ...data, id: 'order-1', status: 'PENDING', createdAt: new Date(), items: data.items.create.map(row => ({ ...row, id: 'row-1', menuItem: meal })), trackingEvents: [] }; saved.set(data.orderNo, result); return result; },
      update: async ({ where, data }) => { const result = [...saved.values()].find(order => order.id === where.id); Object.assign(result, data); return result; },
      count: async () => 1
    },
    deliveryTrackingEvent: { create: async ({ data }) => { [...saved.values()][0].trackingEvents.push(data); } }
  };
  prisma.$transaction = async fn => { const result = await fn(tx); committed = true; return result; };
  prisma.onlineOrder.findUnique = async ({ where }) => saved.get(where.orderNo) || null;
  prisma.onlineOrder.findMany = async () => [...saved.values()];
  prisma.appSettings.findUnique = async () => ({ deliveryFee: 500, publicOrdering: true });
  prisma.customer.findUnique = async () => ({ region: 'Centre', city: 'Yaoundé' });
  prisma.notification.create = async () => { assert.equal(committed, true); throw new Error('Notification unavailable'); };
  const invoke = (handler, request) => new Promise((resolve, reject) => handler(request, { status(code) { this.code = code; return this; }, json(data) { resolve({ data, status: this.code || 200 }); } }, reject));
  try {
    const req = { body: { ...body(), deliveryFee: 0, availabilityLatitude: 3.848, availabilityLongitude: 11.502 }, customerSession: { sub: customer.id, phone: customer.phone } };
    const first = await invoke(createOnlineOrder, req);
    assert.equal(first.status, 201); assert.equal(first.data.total, 3500);
    const retry = await invoke(createOnlineOrder, req);
    assert.equal(retry.data.id, first.data.id); assert.equal(creations, 1);
    await assert.rejects(invoke(createOnlineOrder, { ...req, body: { ...req.body, deliveryNote: 'Changed' } }), { statusCode: 409 });
    const admin = await invoke(listOnlineOrders, {});
    assert.equal(admin.data.items[0].id, first.data.id);
  } finally {
    prisma.$transaction = originals.transaction; prisma.onlineOrder.findUnique = originals.find; prisma.onlineOrder.findMany = originals.list; prisma.appSettings.findUnique = originals.settings; prisma.customer.findUnique = originals.customerLocation; prisma.notification.create = originals.notify;
    await prisma.$disconnect();
  }
});
