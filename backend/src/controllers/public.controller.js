import { getLoyaltyStatus, reserveLoyalty, settleOrderLoyalty, lockOrderForStatus } from '../services/loyalty.service.js';
import { signCustomerSession } from '../middleware/customerSession.js';
import { validateOrderInput, orderIdentity, configuredDeliveryFee } from '../services/orderValidation.service.js';
import { prisma } from '../config/prisma.js';
import { Prisma } from '@prisma/client';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/apiError.js';
import { applyStockDeductions, buildSaleRowsAndDeductions } from '../services/stock.service.js';
import { emitOrderUpdate } from '../services/realtime.service.js';
import { canonicalCameroonLocation, isYaoundeLocation, isWithinYaoundeServiceArea } from '../../../shared/cameroonLocations.js';

const menuInclude = {
  category: true,
  reviews: {
    where: { isVisible: true },
    orderBy: { createdAt: 'desc' },
    take: 3,
    select: {
      id: true,
      menuItemId: true,
      customerName: true,
      rating: true,
      comment: true,
      createdAt: true
    }
  },
  _count: { select: { reviews: { where: { isVisible: true } } } }
};
const orderTransactionOptions = { maxWait: 10000, timeout: 20000 };
const cleanPhone = (phone = '') => String(phone).replace(/\s+/g, '').trim();
const normalizeCameroonPhone = (phone = '') => {
  const digits = String(phone).replace(/\D/g, '');
  const localPhone = digits.startsWith('00237')
    ? digits.slice(5)
    : digits.startsWith('237')
      ? digits.slice(3)
      : digits;
  return /^6\d{8}$/.test(localPhone) ? localPhone : '';
};
const normalizeCustomerName = (name = '') => String(name).trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const cleanReferralCode = (code = '') => String(code).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 24);
const cleanAgentCode = (code = '') => String(code).replace(/[^a-z0-9-]/gi, '').toUpperCase().slice(0, 24);
const deliveryStatusCopy = {
  PENDING: ['Order received', 'Your order has been received.'],
  ACCEPTED: ['Restaurant accepted', 'The restaurant accepted your order.'],
  PREPARING: ['Restaurant preparing', 'Your meal is being prepared.'],
  READY: ['Meal ready', 'Your meal is ready for pickup.'],
  DRIVER_ASSIGNED: ['Driver assigned', 'A driver has been assigned to your order.'],
  DRIVER_TO_RESTAURANT: ['Driver going to restaurant', 'Your driver is heading to the restaurant.'],
  DRIVER_ARRIVED: ['Driver arrived', 'Your driver has arrived at the restaurant.'],
  PICKED_UP: ['Meal picked up', 'Your driver picked up the meal.'],
  OUT_FOR_DELIVERY: ['Driver on the way', 'Your order is on the way.'],
  DRIVER_NEARBY: ['Driver nearby', 'Your driver is nearby.'],
  DELIVERED: ['Delivered', 'Your order has been delivered.'],
  CANCELLED: ['Order cancelled', 'Your order was cancelled.']
};

const trackingInclude = {
  items: { include: { menuItem: true } },
  deliveryAgent: true,
  trackingEvents: { orderBy: { createdAt: 'asc' } },
  notifications: { orderBy: { createdAt: 'desc' }, take: 6 }
};

const statusCopy = (status) => deliveryStatusCopy[status] || [String(status || 'PENDING').replaceAll('_', ' '), 'Order status updated.'];

const createOrderTrackingEvent = async (tx, order, status, options = {}) => {
  const [defaultTitle, defaultMessage] = statusCopy(status);
  const title = options.title || defaultTitle;
  await tx.deliveryTrackingEvent.create({
    data: {
      onlineOrderId: order.id,
      status,
      title,
      message: options.message || defaultMessage,
      latitude: options.latitude === undefined || options.latitude === '' ? null : Number(options.latitude),
      longitude: options.longitude === undefined || options.longitude === '' ? null : Number(options.longitude),
      etaMinutes: options.etaMinutes === undefined || options.etaMinutes === '' ? null : Number(options.etaMinutes),
      distanceKm: options.distanceKm === undefined || options.distanceKm === '' ? null : Number(options.distanceKm),
      metadata: options.metadata || {}
    }
  });
  if (options.notify === false) return;
  await tx.notification.create({
    data: {
      onlineOrderId: order.id,
      customerId: order.customerId || null,
      category: 'ORDERS',
      channel: 'IN_APP',
      title,
      body: options.message || defaultMessage,
      deepLink: `order:${order.id}`,
      deliveredAt: new Date(),
      metadata: { status, orderNo: order.orderNo }
    }
  });
};

const orderWithTracking = (tx, id) => tx.onlineOrder.findUnique({ where: { id }, include: trackingInclude });

const driverAssignmentStatuses = new Set(['PENDING', 'ACCEPTED', 'PREPARING', 'READY']);

const findDeliveryAgent = async (tx, lookup) => {
  const value = String(lookup || '').trim();
  if (!value) return null;
  const normalizedCode = cleanAgentCode(value);
  return tx.deliveryAgent.findFirst({
    where: {
      OR: [
        { id: value },
        ...(normalizedCode ? [{ code: normalizedCode }] : []),
        { name: { contains: value, mode: 'insensitive' } },
        { phone: { contains: value, mode: 'insensitive' } }
      ]
    },
    orderBy: [{ status: 'asc' }, { name: 'asc' }]
  });
};

const driverSnapshot = (agent) => ({
  deliveryAgentId: agent.id,
  driverName: agent.name,
  driverPhone: agent.phone || null,
  driverPhotoUrl: agent.photoUrl || null,
  vehicleInfo: agent.vehicleInfo || null,
  driverLatitude: agent.latitude || null,
  driverLongitude: agent.longitude || null,
  driverHeading: agent.heading || null,
  driverSpeedKph: agent.speedKph || null,
  trackingUpdatedAt: new Date()
});

const driverCommissionFor = (order) => Number((Number(order.deliveryFee || 0) * 0.5).toFixed(2));

const serializeCustomer = async (customer, orderCount = 0, tx = prisma) => ({
  loyalty: await getLoyaltyStatus(tx, customer),
  ...customer,
  phone: normalizeCameroonPhone(customer.phone) || customer.phone,
  orderCount,
  sessionToken: signCustomerSession(customer),
  referralCount: customer._count?.referrals || customer.referralCount || 0
});

const findCustomersByCameroonPhone = async (tx, phone) => {
  const include = { _count: { select: { referrals: true } } };
  const exact = await tx.customer.findUnique({ where: { phone }, include });
  if (exact) return [exact];

  const possibleMatches = await tx.customer.findMany({
    where: { phone: { endsWith: phone } },
    include
  });
  return possibleMatches.filter((customer) => normalizeCameroonPhone(customer.phone) === phone);
};

const reviewSummary = (reviews = [], count = reviews.length) => {
  const averageRating = reviews.length
    ? reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length
    : 0;
  return {
    averageRating: Number(averageRating.toFixed(1)),
    reviewCount: count
  };
};

const serializeMenuItem = (item, summaryOverride) => {
  const reviews = item.reviews || [];
  const summary = summaryOverride || reviewSummary(reviews, item._count?.reviews || reviews.length);
  return {
    ...item,
    reviews,
    averageRating: summary.averageRating,
    reviewCount: summary.reviewCount,
    _count: undefined
  };
};

const baseReferralCode = (name = '', phone = '') => {
  const base = `${name}${phone}`.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 8);
  return base || 'CHOPASAP';
};

const createReferralCode = async (tx, name, phone) => {
  const base = baseReferralCode(name, phone);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const code = cleanReferralCode(`${base}${suffix}`);
    const existing = await tx.customer.findUnique({ where: { referralCode: code } });
    if (!existing) return code;
  }
  return cleanReferralCode(`${base}${Date.now().toString(36).toUpperCase()}`);
};

export const publicMenu = asyncHandler(async (_req, res) => {
  const [items, categories] = await Promise.all([
    prisma.menuItem.findMany({
      where: { isAvailable: true },
      include: menuInclude,
      orderBy: { name: 'asc' }
    }),
    prisma.menuCategory.findMany({ orderBy: { name: 'asc' } })
  ]);

  const reviewStats = items.length
    ? await prisma.mealReview.groupBy({
        by: ['menuItemId'],
        where: { menuItemId: { in: items.map((item) => item.id) }, isVisible: true },
        _avg: { rating: true },
        _count: { _all: true }
      })
    : [];
  const orderStats = items.length
    ? await prisma.$queryRaw`
        SELECT oi."menuItemId",
          COUNT(DISTINCT oi."onlineOrderId")::INTEGER AS "orderCount",
          COALESCE(SUM(oi.quantity), 0)::INTEGER AS "quantityOrdered"
        FROM "OnlineOrderItem" oi
        JOIN "OnlineOrder" o ON o.id = oi."onlineOrderId"
        WHERE oi."menuItemId" IN (${Prisma.join(items.map((item) => item.id))})
          AND o.status <> 'CANCELLED'
        GROUP BY oi."menuItemId"
      `
    : [];
  const summaryByItemId = new Map(reviewStats.map((entry) => [
    entry.menuItemId,
    {
      averageRating: Number(Number(entry._avg.rating || 0).toFixed(1)),
      reviewCount: entry._count._all
    }
  ]));
  const ordersByItemId = new Map(orderStats.map((entry) => [
    entry.menuItemId,
    { orderCount: Number(entry.orderCount), quantityOrdered: Number(entry.quantityOrdered) }
  ]));

  res.json({
    items: items.map((item) => ({
      ...serializeMenuItem(item, summaryByItemId.get(item.id)),
      orderCount: ordersByItemId.get(item.id)?.orderCount || 0,
      quantityOrdered: ordersByItemId.get(item.id)?.quantityOrdered || 0
    })),
    categories
  });
});

export const recordPublicMealView = asyncHandler(async (req, res) => {
  const result = await prisma.menuItem.updateMany({
    where: { id: req.params.menuItemId, isAvailable: true },
    data: { viewCount: { increment: 1 } }
  });
  if (!result.count) throw new ApiError(404, 'Meal not found');
  const item = await prisma.menuItem.findUnique({
    where: { id: req.params.menuItemId },
    select: { id: true, viewCount: true }
  });
  res.json(item);
});

export const listMealReviews = asyncHandler(async (req, res) => {
  const reviews = await prisma.mealReview.findMany({
    where: { menuItemId: req.params.menuItemId, isVisible: true },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      menuItemId: true,
      customerName: true,
      rating: true,
      comment: true,
      createdAt: true
    }
  });
  res.json({ items: reviews, ...reviewSummary(reviews, reviews.length) });
});

export const createMealReview = asyncHandler(async (req, res) => {
  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ApiError(422, 'Rating must be between 1 and 5');
  }

  const menuItem = await prisma.menuItem.findUnique({ where: { id: req.params.menuItemId } });
  if (!menuItem) throw new ApiError(404, 'Menu item not found');

  const reviewerPhone = cleanPhone(req.body.customerPhone || '');
  if (!reviewerPhone) throw new ApiError(422, 'Phone number is required to review an ordered meal');

  const orderedMeal = await prisma.onlineOrder.findFirst({
    where: {
      customerPhone: reviewerPhone,
      items: { some: { menuItemId: req.params.menuItemId } }
    },
    select: { id: true }
  });
  if (!orderedMeal) throw new ApiError(403, 'Only customers who ordered this meal can review it');

  const review = await prisma.mealReview.create({
    data: {
      menuItemId: req.params.menuItemId,
      customerName: req.body.customerName,
      customerPhone: reviewerPhone,
      rating,
      comment: req.body.comment || null
    }
  });
  res.status(201).json(review);
});

export const createOnlineOrder = asyncHandler(async (req, res) => {
  validateOrderInput(req.body);
  if (req.customerSession.phone !== cleanPhone(req.body.customerPhone)) throw new ApiError(403, 'Order phone must match your account');
  const { orderNo, fingerprint } = orderIdentity(req.body);
  const replay = async () => {
    const saved = await prisma.onlineOrder.findUnique({ where: { orderNo }, include: trackingInclude });
    if (!saved) return null;
    if (saved.trackingEvents?.[0]?.metadata?.requestFingerprint !== fingerprint) throw new ApiError(409, 'This request identifier was already used for a different order');
    return saved;
  };
  const existing = await replay();
  if (existing) return res.status(200).json(existing);
  const settings = await prisma.appSettings.findUnique({ where: { id: 'default' } });
  if (settings?.publicOrdering === false) throw new ApiError(403, 'Online ordering is currently unavailable');
  const deliveryFee = configuredDeliveryFee(req.body, settings);
  const { items, latitude, longitude, availabilityLatitude, availabilityLongitude, customerId, ...customer } = req.body;
  if (!items?.length) throw new ApiError(422, 'At least one item is required');
  const customerLocation = await prisma.customer.findUnique({
    where: { id: req.customerSession.sub },
    select: { region: true, city: true }
  });
  if (!isYaoundeLocation(customerLocation?.region, customerLocation?.city)) {
    throw new ApiError(403, 'Online ordering is currently available only in Yaounde. Orders from other locations cannot be processed.');
  }
  if (!isWithinYaoundeServiceArea({
    region: customerLocation.region,
    city: customerLocation.city,
    latitude: availabilityLatitude,
    longitude: availabilityLongitude
  })) {
    throw new ApiError(403, 'We could not confirm that you are in Yaounde. Allow one-time location access at checkout and try again.');
  }

  let order;
  try {
  order = await prisma.$transaction(
    async (tx) => {
      const phone = cleanPhone(customer.customerPhone);
      const referralCode = await createReferralCode(tx, customer.customerName, phone);
      const orderCustomer = await tx.customer.upsert({
        where: { phone },
        update: {
          name: customer.customerName,
          email: customer.customerEmail || undefined,
          address: customer.deliveryAddress || undefined
        },
        create: {
          name: customer.customerName,
          phone,
          email: customer.customerEmail || null,
          address: customer.deliveryAddress || null,
          referralCode
        }
      });
      const { itemRows, deductions } = await buildSaleRowsAndDeductions(tx, items);
      const subtotal = itemRows.reduce((sum, item) => sum + item.total, 0);
      const total = subtotal + Number(deliveryFee || 0);


      const created = await tx.onlineOrder.create({
        data: {
          orderNo,
          customerId: orderCustomer.id,
          customerName: customer.customerName,
          customerPhone: phone,
          customerEmail: customer.customerEmail || null,
          deliveryAddress: customer.deliveryAddress,
          deliveryNote: customer.deliveryNote || null,
          isGift: Boolean(customer.isGift),
          recipientName: customer.isGift ? customer.recipientName || null : null,
          recipientPhone: customer.isGift ? cleanPhone(customer.recipientPhone) || null : null,
          recipientAddress: customer.isGift ? customer.recipientAddress || null : null,
          latitude: latitude === undefined || latitude === '' ? null : Number(latitude),
          longitude: longitude === undefined || longitude === '' ? null : Number(longitude),
          subtotal,
          deliveryFee: Number(deliveryFee || 0),
          total,
          items: {
            create: itemRows.map((row) => ({
              menuItemId: row.menuItem.id,
              variationName: row.variationName,
              quantity: row.quantity,
              unitPrice: row.unitPrice,
              total: row.total
            }))
          }
        },
        include: { items: { include: { menuItem: true } } }
      });

      const rewardPricing = await reserveLoyalty(tx, orderCustomer.id, created.id, { subtotal, deliveryFee, pointsToRedeem: req.body.pointsToRedeem, useMonthlyReward: req.body.useMonthlyReward });
      const pricedOrder = await tx.onlineOrder.update({ where: { id: created.id }, data: rewardPricing, include: { items: { include: { menuItem: true } } } });
      await applyStockDeductions(tx, deductions, `Online order ${created.orderNo}`);
      await createOrderTrackingEvent(tx, created, 'PENDING', { notify: false, metadata: { requestFingerprint: fingerprint } });

      const updatedCustomer = await tx.customer.findUnique({
        where: { id: orderCustomer.id },
        include: { _count: { select: { referrals: true } } }
      });
      const orderCount = await tx.onlineOrder.count({
        where: { OR: [{ customerId: updatedCustomer.id }, { customerPhone: updatedCustomer.phone }] }
      });
      return { order: pricedOrder, customer: await serializeCustomer(updatedCustomer, orderCount, tx) };
    },
    orderTransactionOptions
  );

  } catch (error) {
    if (error.code === 'P2002') {
      const saved = await replay();
      if (saved) return res.status(200).json(saved);
    }
    throw error;
  }
  const responseOrder = { ...order.order, customer: order.customer };
  // Notifications are best effort after the order transaction has committed.
  try {
    await prisma.notification.create({ data: { onlineOrderId: responseOrder.id, customerId: responseOrder.customerId, category: 'ORDERS', channel: 'IN_APP', title: 'Order received', body: `Order ${responseOrder.orderNo} is pending confirmation.`, deepLink: `order:${responseOrder.id}`, deliveredAt: new Date() } });
  } catch { /* The order remains saved if notifications are unavailable. */ }
  try { emitOrderUpdate(responseOrder); } catch { /* Polling still exposes the saved order. */ }
  res.status(201).json(responseOrder);
});

export const registerPublicCustomer = asyncHandler(async (req, res) => {
  const phone = cleanPhone(req.body.phone);
  const name = String(req.body.name || '').trim().replace(/\s+/g, ' ');
  const email = String(req.body.email || '').trim().toLowerCase();
  const location = canonicalCameroonLocation(req.body.region, req.body.city);
  if (!location) throw new ApiError(422, 'Choose a valid Cameroon region and city.');
  const referralCode = cleanReferralCode(req.body.referralCode || req.body.ref);

  let customer;
  try {
    customer = await prisma.$transaction(async (tx) => {
      const existing = await findCustomersByCameroonPhone(tx, phone);
      if (existing.length) throw new ApiError(409, 'An account with this phone number already exists. Log in instead.');

      const referrer = referralCode
        ? await tx.customer.findUnique({ where: { referralCode } })
        : null;
      const ownReferralCode = await createReferralCode(tx, name, phone);
      const created = await tx.customer.create({
        data: {
          name,
          phone,
          email,
          address: req.body.address?.trim() || null,
          region: location.region,
          city: location.city,
          referralCode: ownReferralCode,
          referredById: referrer && referrer.phone !== phone ? referrer.id : null,
          points: referrer && referrer.phone !== phone ? 10 : 0
        },
        include: { _count: { select: { referrals: true } } }
      });

      if (referrer && referrer.phone !== phone) {
        await tx.customer.update({
          where: { id: referrer.id },
          data: { points: { increment: 10 } }
        });
      }

      return created;
    });
  } catch (error) {
    if (error.code === 'P2002' && String(error.meta?.target || '').toLowerCase().includes('phone')) {
      throw new ApiError(409, 'An account with this phone number already exists. Log in instead.');
    }
    throw error;
  }
  const orderCount = await prisma.onlineOrder.count({
    where: { OR: [{ customerId: customer.id }, { customerPhone: customer.phone }] }
  });
  res.json(await serializeCustomer(customer, orderCount));
});

export const loginPublicCustomer = asyncHandler(async (req, res) => {
  const phone = cleanPhone(req.body.phone);
  const matches = await findCustomersByCameroonPhone(prisma, phone);
  const matchingCustomers = matches.filter((customer) => normalizeCustomerName(customer.name) === normalizeCustomerName(req.body.name));
  if (matchingCustomers.length !== 1) {
    throw new ApiError(401, 'Name or phone number does not match an account. Create an account if you are new.');
  }
  const [customer] = matchingCustomers;

  const orderCount = await prisma.onlineOrder.count({
    where: { OR: [{ customerId: customer.id }, { customerPhone: customer.phone }] }
  });
  res.json(await serializeCustomer(customer, orderCount));
});

export const getPublicCustomer = asyncHandler(async (req, res) => {
  const customer = await prisma.customer.findUnique({
    where: { id: req.params.id },
    include: { _count: { select: { referrals: true } } }
  });
  if (!customer) throw new ApiError(404, 'Customer account not found');
  const orderCount = await prisma.onlineOrder.count({
    where: { OR: [{ customerId: customer.id }, { customerPhone: customer.phone }] }
  });
  res.json(await serializeCustomer(customer, orderCount));
});

export const updatePublicCustomer = asyncHandler(async (req, res) => {
  const data = {};
  for (const key of ['name', 'email', 'address', 'profileImageUrl']) {
    if (req.body[key] !== undefined) data[key] = req.body[key] || null;
  }
  if (req.body.phone !== undefined) data.phone = cleanPhone(req.body.phone);
  if (req.body.region !== undefined || req.body.city !== undefined) {
    const location = canonicalCameroonLocation(req.body.region, req.body.city);
    if (!location) throw new ApiError(422, 'Choose a valid Cameroon region and city.');
    data.region = location.region;
    data.city = location.city;
  }

  const customer = await prisma.customer.update({
    where: { id: req.params.id },
    data,
    include: { _count: { select: { referrals: true } } }
  });
  const orderCount = await prisma.onlineOrder.count({
    where: { OR: [{ customerId: customer.id }, { customerPhone: customer.phone }] }
  });
  res.json(await serializeCustomer(customer, orderCount));
});

export const listPublicCustomerOrders = asyncHandler(async (req, res) => {
  const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
  if (!customer) throw new ApiError(404, 'Customer not found');

  const cursor = req.query.cursor ? { id: String(req.query.cursor) } : undefined;
  const where = { OR: [{ customerId: customer.id }, { customerPhone: customer.phone }] };
  const orders = await prisma.onlineOrder.findMany({
    where,
    include: trackingInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 7,
    ...(cursor ? { cursor, skip: 1 } : {})
  });
  const hasMore = orders.length > 6;
  const items = orders.slice(0, 6);
  res.json({
    items,
    hasMore,
    nextCursor: hasMore ? items[items.length - 1]?.id || null : null,
    customer: await serializeCustomer(customer, await prisma.onlineOrder.count({ where }))
  });
});

export const listPublicCustomerNotifications = asyncHandler(async (req, res) => {
  const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
  if (!customer) throw new ApiError(404, 'Customer not found');
  const cursor = req.query.cursor ? { id: String(req.query.cursor) } : undefined;
  const notifications = await prisma.notification.findMany({
    where: {
      OR: [
        { customerId: customer.id },
        { onlineOrder: { is: { OR: [{ customerId: customer.id }, { customerPhone: customer.phone }] } } }
      ]
    },
    include: { onlineOrder: { select: { id: true, orderNo: true } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 7,
    ...(cursor ? { cursor, skip: 1 } : {})
  });
  const hasMore = notifications.length > 6;
  const items = notifications.slice(0, 6);
  res.json({
    items,
    hasMore,
    nextCursor: hasMore ? items[items.length - 1]?.id || null : null
  });
});

export const markCustomerNotificationRead = asyncHandler(async (req, res) => {
  const now = new Date();

  const result = await prisma.notification.updateMany({
    where: {
      id: req.params.notificationId,
      OR: [
        { customerId: req.customerSession.sub },
        {
          onlineOrder: {
            is: {
              OR: [
                { customerId: req.customerSession.sub },
                { customerPhone: req.customerSession.phone }
              ]
            }
          }
        }
      ]
    },
    data: {
      readAt: now,
      openedAt: now,
      clickedAt: now
    }
  });

  if (result.count === 0) {
    throw new ApiError(404, 'Notification not found');
  }

  res.json({ success: true });
});


export const createReservation = asyncHandler(async (req, res) => {
  const reservation = await prisma.reservation.create({
    data: {
      reservationNo: `RSV-${Date.now()}`,
      customerName: req.body.customerName,
      customerPhone: req.body.customerPhone,
      customerEmail: req.body.customerEmail || null,
      partySize: Number(req.body.partySize),
      mealPreference: req.body.mealPreference || null,
      reservationAt: new Date(req.body.reservationAt),
      note: req.body.note || null
    }
  });
  res.status(201).json(reservation);
});

export const listOnlineOrders = asyncHandler(async (_req, res) => {
  const orders = await prisma.onlineOrder.findMany({
    include: trackingInclude,
    orderBy: { createdAt: 'desc' },
    take: 100
  });
  res.json({ items: orders });
});

export const getPublicOnlineOrder = asyncHandler(async (req, res) => {
  const order = await prisma.onlineOrder.findUnique({
    where: { id: req.params.id },
    include: trackingInclude
  });

  if (!order || order.customerId !== req.customerSession.sub) throw new ApiError(404, 'Order not found');
  res.json(order);
});



export const updateOnlineOrderStatus = asyncHandler(async (req, res) => {
  if (!Object.hasOwn(deliveryStatusCopy, req.body.status)) {
    throw new ApiError(422, 'Invalid order status');
  }

  const order = await prisma.$transaction(async (tx) => {
    const existing = await lockOrderForStatus(tx, req.params.id, req.body.status);

    if (!existing) {
      throw new ApiError(404, 'Order not found');
    }

    if (existing.status === req.body.status) {
      return orderWithTracking(tx, existing.id);
    }

    await settleOrderLoyalty(tx, existing, req.body.status);

    const updated = await tx.onlineOrder.update({
      where: { id: req.params.id },
      data: { status: req.body.status },
      include: trackingInclude
    });

    // Create a tracking event and notification only when the status changes.
    await createOrderTrackingEvent(tx, updated, req.body.status, {
      title: req.body.title,
      message: req.body.message,
      etaMinutes: req.body.etaMinutes,
      distanceKm: req.body.distanceKm
    });

    return tx.onlineOrder.findUnique({
      where: { id: req.params.id },
      include: trackingInclude
    });
  });

  emitOrderUpdate(order);
  res.json(order);
});



export const updateOnlineOrderTracking = asyncHandler(async (req, res) => {
  const data = {
    ...(req.body.driverName !== undefined ? { driverName: req.body.driverName || null } : {}),
    ...(req.body.driverPhone !== undefined ? { driverPhone: req.body.driverPhone || null } : {}),
    ...(req.body.driverPhotoUrl !== undefined ? { driverPhotoUrl: req.body.driverPhotoUrl || null } : {}),
    ...(req.body.vehicleInfo !== undefined ? { vehicleInfo: req.body.vehicleInfo || null } : {}),
    ...(req.body.latitude !== undefined ? { driverLatitude: req.body.latitude === '' ? null : Number(req.body.latitude) } : {}),
    ...(req.body.longitude !== undefined ? { driverLongitude: req.body.longitude === '' ? null : Number(req.body.longitude) } : {}),
    ...(req.body.heading !== undefined ? { driverHeading: req.body.heading === '' ? null : Number(req.body.heading) } : {}),
    ...(req.body.speedKph !== undefined ? { driverSpeedKph: req.body.speedKph === '' ? null : Number(req.body.speedKph) } : {}),
    ...(req.body.etaMinutes !== undefined ? { etaMinutes: req.body.etaMinutes === '' ? null : Number(req.body.etaMinutes) } : {}),
    ...(req.body.distanceKm !== undefined ? { distanceKm: req.body.distanceKm === '' ? null : Number(req.body.distanceKm) } : {}),
    trackingUpdatedAt: new Date()
  };
  const order = await prisma.$transaction(async (tx) => {
    const updated = await tx.onlineOrder.update({
      where: { id: req.params.id },
      data,
      include: trackingInclude
    });
    
    await createOrderTrackingEvent(tx, updated, updated.status, {
      message: req.body.message || 'Driver location updated.',
      latitude: req.body.latitude,
      longitude: req.body.longitude,
      etaMinutes: req.body.etaMinutes,
      distanceKm: req.body.distanceKm,
      metadata: { tracking: true, speedKph: req.body.speedKph, heading: req.body.heading },
      notify: false
    });

    return tx.onlineOrder.findUnique({ where: { id: req.params.id }, include: trackingInclude });
  });
  emitOrderUpdate(order);
  res.json(order);
});

export const listDeliveryAgents = asyncHandler(async (req, res) => {
  const search = String(req.query.search || '').trim();
  const agents = await prisma.deliveryAgent.findMany({
    where: search
      ? {
          OR: [
            { code: { contains: cleanAgentCode(search), mode: 'insensitive' } },
            { name: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search, mode: 'insensitive' } }
          ]
        }
      : undefined,
    orderBy: [{ status: 'asc' }, { name: 'asc' }],
    take: 100
  });
  res.json({ items: agents });
});

export const createDeliveryAgent = asyncHandler(async (req, res) => {
  const code = cleanAgentCode(req.body.code || req.body.name);
  if (!code) throw new ApiError(422, 'Delivery agent code is required');

  const agent = await prisma.deliveryAgent.create({
    data: {
      code,
      name: req.body.name,
      phone: req.body.phone || null,
      photoUrl: req.body.photoUrl || null,
      vehicleInfo: req.body.vehicleInfo || null,
      status: req.body.status || 'ONLINE'
    }
  });
  res.status(201).json(agent);
});

export const assignDeliveryAgentToOrder = asyncHandler(async (req, res) => {
  const lookup = req.body.deliveryAgentId || req.body.code || req.body.lookup || req.body.name;
  const order = await prisma.$transaction(async (tx) => {
    const existing = await lockOrderForStatus(tx, req.params.id, 'DRIVER_TO_RESTAURANT');
    if (!existing) throw new ApiError(404, 'Order not found');
    if (['DELIVERED', 'CANCELLED'].includes(existing.status)) {
      throw new ApiError(422, 'Delivered or cancelled orders cannot be assigned to a driver');
    }

    const agent = await findDeliveryAgent(tx, lookup);
    if (!agent) throw new ApiError(404, 'Delivery agent not found. Use the exact driver code or search by name.');

    const nextStatus = driverAssignmentStatuses.has(existing.status) ? 'DRIVER_ASSIGNED' : existing.status;
    const updated = await tx.onlineOrder.update({
      where: { id: existing.id },
      data: {
        ...driverSnapshot(agent),
        status: nextStatus
      },
      include: trackingInclude
    });
    await tx.deliveryAgent.update({
      where: { id: agent.id },
      data: { status: 'BUSY', lastSeenAt: new Date() }
    });
    await createOrderTrackingEvent(tx, updated, nextStatus, {
      message: `${agent.name} has been assigned to deliver this order.`,
      metadata: { deliveryAgentId: agent.id, deliveryAgentCode: agent.code }
    });
    return orderWithTracking(tx, existing.id);
  }, orderTransactionOptions);

  emitOrderUpdate(order);
  res.json(order);
});

export const listDriverDeliveryRequests = asyncHandler(async (req, res) => {
  const code = cleanAgentCode(req.params.code);
  const agent = await prisma.deliveryAgent.findUnique({ where: { code } });
  if (!agent) throw new ApiError(404, 'Delivery agent not found');

  await prisma.deliveryAgent.update({
    where: { id: agent.id },
    data: { status: agent.status === 'OFFLINE' ? 'ONLINE' : agent.status, lastSeenAt: new Date() }
  });

  const orders = await prisma.onlineOrder.findMany({
    where: {
      deliveryAgentId: agent.id,
      status: { notIn: ['DELIVERED', 'CANCELLED'] }
    },
    include: trackingInclude,
    orderBy: { createdAt: 'desc' },
    take: 50
  });

  res.json({ agent: { ...agent, status: agent.status === 'OFFLINE' ? 'ONLINE' : agent.status }, items: orders });
});

export const acceptDriverDelivery = asyncHandler(async (req, res) => {
  const code = cleanAgentCode(req.params.code);
  const order = await prisma.$transaction(async (tx) => {
    const agent = await tx.deliveryAgent.findUnique({ where: { code } });
    if (!agent) throw new ApiError(404, 'Delivery agent not found');
    const existing = await lockOrderForStatus(tx, req.params.id, 'DRIVER_TO_RESTAURANT');
    if (!existing || existing.deliveryAgentId !== agent.id) throw new ApiError(404, 'Assigned delivery request not found');
    if (['DELIVERED', 'CANCELLED'].includes(existing.status)) throw new ApiError(422, 'This delivery is already closed');

    const updated = await tx.onlineOrder.update({
      where: { id: existing.id },
      data: {
        ...driverSnapshot(agent),
        status: 'DRIVER_TO_RESTAURANT',
        driverAcceptedAt: new Date()
      },
      include: trackingInclude
    });
    await tx.deliveryAgent.update({
      where: { id: agent.id },
      data: { status: 'DELIVERING', lastSeenAt: new Date() }
    });
    await createOrderTrackingEvent(tx, updated, 'DRIVER_TO_RESTAURANT', {
      message: `${agent.name} accepted the delivery request and is heading to the restaurant.`,
      metadata: { deliveryAgentId: agent.id, deliveryAgentCode: agent.code }
    });
    return orderWithTracking(tx, existing.id);
  }, orderTransactionOptions);

  emitOrderUpdate(order);
  res.json(order);
});

export const completeDriverDelivery = asyncHandler(async (req, res) => {
  const code = cleanAgentCode(req.params.code);
  const order = await prisma.$transaction(async (tx) => {
    const agent = await tx.deliveryAgent.findUnique({ where: { code } });
    if (!agent) throw new ApiError(404, 'Delivery agent not found');
    const existing = await lockOrderForStatus(tx, req.params.id, 'DELIVERED');
    if (!existing || existing.deliveryAgentId !== agent.id) throw new ApiError(404, 'Assigned delivery request not found');
    if (existing.status === 'DELIVERED') return orderWithTracking(tx, existing.id);
    await settleOrderLoyalty(tx, existing, 'DELIVERED');

    const commission = driverCommissionFor(existing);
    const updated = await tx.onlineOrder.update({
      where: { id: existing.id },
      data: {
        status: 'DELIVERED',
        driverDeliveredAt: new Date(),
        driverCommission: commission,
        trackingUpdatedAt: new Date()
      },
      include: trackingInclude
    });
    await tx.deliveryAgent.update({
      where: { id: agent.id },
      data: { status: 'ONLINE', lastSeenAt: new Date() }
    });
    await createOrderTrackingEvent(tx, updated, 'DELIVERED', {
      message: `${agent.name} marked the order as delivered. Driver commission: ${commission}.`,
      metadata: { deliveryAgentId: agent.id, deliveryAgentCode: agent.code, driverCommission: commission }
    });
    return orderWithTracking(tx, existing.id);
  }, orderTransactionOptions);

  emitOrderUpdate(order);
  res.json(order);
});

export const updateDriverLocation = asyncHandler(async (req, res) => {
  const code = cleanAgentCode(req.params.code);
  const order = await prisma.$transaction(async (tx) => {
    const agent = await tx.deliveryAgent.findUnique({ where: { code } });
    if (!agent) throw new ApiError(404, 'Delivery agent not found');
    const existing = await tx.onlineOrder.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.deliveryAgentId !== agent.id) throw new ApiError(404, 'Assigned delivery request not found');

    const locationData = {
      ...(req.body.latitude !== undefined ? { latitude: req.body.latitude === '' ? null : Number(req.body.latitude) } : {}),
      ...(req.body.longitude !== undefined ? { longitude: req.body.longitude === '' ? null : Number(req.body.longitude) } : {}),
      ...(req.body.heading !== undefined ? { heading: req.body.heading === '' ? null : Number(req.body.heading) } : {}),
      ...(req.body.speedKph !== undefined ? { speedKph: req.body.speedKph === '' ? null : Number(req.body.speedKph) } : {}),
      lastSeenAt: new Date()
    };
    await tx.deliveryAgent.update({ where: { id: agent.id }, data: locationData });
    const updated = await tx.onlineOrder.update({
      where: { id: existing.id },
      data: {
        ...(req.body.latitude !== undefined ? { driverLatitude: req.body.latitude === '' ? null : Number(req.body.latitude) } : {}),
        ...(req.body.longitude !== undefined ? { driverLongitude: req.body.longitude === '' ? null : Number(req.body.longitude) } : {}),
        ...(req.body.heading !== undefined ? { driverHeading: req.body.heading === '' ? null : Number(req.body.heading) } : {}),
        ...(req.body.speedKph !== undefined ? { driverSpeedKph: req.body.speedKph === '' ? null : Number(req.body.speedKph) } : {}),
        ...(req.body.etaMinutes !== undefined ? { etaMinutes: req.body.etaMinutes === '' ? null : Number(req.body.etaMinutes) } : {}),
        ...(req.body.distanceKm !== undefined ? { distanceKm: req.body.distanceKm === '' ? null : Number(req.body.distanceKm) } : {}),
        trackingUpdatedAt: new Date()
      },
      include: trackingInclude
    });
    
    await createOrderTrackingEvent(tx, updated, updated.status, {
      message: req.body.message || 'Driver location updated.',
      latitude: req.body.latitude,
      longitude: req.body.longitude,
      etaMinutes: req.body.etaMinutes,
      distanceKm: req.body.distanceKm,
      metadata: { deliveryAgentId: agent.id, deliveryAgentCode: agent.code, tracking: true },
      notify: false
    });

    return orderWithTracking(tx, existing.id);
  }, orderTransactionOptions);

  emitOrderUpdate(order);
  res.json(order);
});

export const listReservations = asyncHandler(async (_req, res) => {
  const reservations = await prisma.reservation.findMany({ orderBy: { reservationAt: 'asc' }, take: 100 });
  res.json({ items: reservations });
});

export const updateReservationStatus = asyncHandler(async (req, res) => {
  const reservation = await prisma.reservation.update({
    where: { id: req.params.id },
    data: { status: req.body.status }
  });
  res.json(reservation);
});
