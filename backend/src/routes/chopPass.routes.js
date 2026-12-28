import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { customerSession } from '../middleware/customerSession.js';
import { asyncHandler as wrap } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/apiError.js';
import { generateDueChopPassOrders, editChopPassDelivery, applyRecurringChopPassPreferences } from '../services/chopPass.service.js';
import { parseSlot } from '../services/chopPassSchedule.service.js';
import { capacityForSlot } from '../services/chopPassCapacity.service.js';

const router = Router();
const planInclude = { meals: { include: { menuItem: true } } };
const publicPlanInclude = { meals: { where: { isActive: true }, include: { menuItem: true } } };
const publishedFor = req => ({ published: true, state: 'PUBLISHED', ...(req.query.platform === 'mobile' ? { availableOnMobile: true } : { availableOnWeb: true }) });

router.get('/choppass/plans', wrap(async (_req, res) => {
  res.json(await prisma.chopPassPlan.findMany({ where: publishedFor(_req), include: publicPlanInclude, orderBy: [{ featured: 'desc' }, { displayOrder: 'asc' }, { createdAt: 'desc' }] }));
}));
router.get('/choppass/categories', wrap(async (req, res) => res.json((await prisma.chopPassPlan.findMany({ where: publishedFor(req), distinct: ['category'], select: { category: true } })).map(row => row.category))));
router.get('/choppass/plans/:id', wrap(async (req, res) => {
  const plan = await prisma.chopPassPlan.findFirst({ where: { id: req.params.id, ...publishedFor(req) }, include: publicPlanInclude });
  if (!plan) throw new ApiError(404, 'Plan not found');
  res.json(plan);
}));
router.get('/choppass/plans/:id/quote', wrap(async (req, res) => {
  const plan = await prisma.chopPassPlan.findFirst({ where: { id: req.params.id, ...publishedFor(req) } });
  if (!plan) throw new ApiError(404, 'Plan not found');
  const settings = await prisma.appSettings.findUnique({ where: { id: 'default' } });
  const deliveryFee = plan.deliveryFeeIncluded ? 0 : Number(settings?.deliveryFee ?? 1000) * Math.ceil(plan.mealCount / plan.mealsPerDelivery);
  res.json({ subtotal: Number(plan.price), deliveryFee, total: Number(plan.price) + deliveryFee });
}));
router.get('/choppass/subscriptions', customerSession, wrap(async (req, res) => res.json(await prisma.chopPassSubscription.findMany({ where: { customerId: req.customerSession.sub }, include: { deliveries: { orderBy: { scheduledAt: 'asc' } }, purchaseOrder: { select: { orderNo: true, total: true, status: true } } }, orderBy: { createdAt: 'desc' } }))));
router.get('/choppass/subscriptions/:id', customerSession, wrap(async (req, res) => {
  const row = await prisma.chopPassSubscription.findFirst({ where: { id: req.params.id, customerId: req.customerSession.sub }, include: { deliveries: { orderBy: { scheduledAt: 'asc' } }, purchaseOrder: { select: { orderNo: true, total: true, status: true } } } });
  if (!row) throw new ApiError(404, 'Subscription not found');
  res.json(row);
}));
router.get('/choppass/addresses', customerSession, wrap(async (req, res) => res.json(await prisma.customerAddress.findMany({ where: { customerId: req.customerSession.sub }, orderBy: { createdAt: 'desc' } }))));
router.post('/choppass/addresses', customerSession, wrap(async (req, res) => {
  const line = String(req.body.line || '').trim();
  const zone = String(req.body.zone || '').trim();
  if (!line || line.length > 500 || !zone || zone.length > 100) throw new ApiError(422, 'Address and delivery zone are required');
  res.status(201).json(await prisma.customerAddress.create({ data: { customerId: req.customerSession.sub, line, zone, label: String(req.body.label || 'Home').slice(0, 60) } }));
}));
router.get('/choppass/plans/:id/slots', customerSession, wrap(async (req, res) => {
  const plan = await prisma.chopPassPlan.findFirst({ where: { id: req.params.id, state: 'PUBLISHED', published: true } });
  const address = await prisma.customerAddress.findFirst({ where: { id: String(req.query.addressId || ''), customerId: req.customerSession.sub } });
  if (!plan || !address) throw new ApiError(404, 'Plan or address not found');
  const slots = [];
  for (let hour = 10; hour < 19; hour++) for (const minute of ['00', '30']) {
    const time = `${String(hour).padStart(2, '0')}:${minute}`;
    const slot = parseSlot(req.query.date, time);
    const capacity = await capacityForSlot(prisma, plan, slot, address.zone);
    slots.push({ time, available: capacity.kitchenRemaining >= plan.mealsPerDelivery && capacity.deliveryRemaining > 0, ...capacity });
  }
  res.json(slots);
}));
router.patch('/choppass/subscriptions/:id/deliveries/:deliveryId', customerSession, wrap(async (req, res) => res.json(await editChopPassDelivery(req.customerSession.sub, req.params.id, req.params.deliveryId, req.body))));
router.post('/choppass/subscriptions/:id/recurring', customerSession, wrap(async (req, res) => res.json(await applyRecurringChopPassPreferences(req.customerSession.sub, req.params.id, req.body))));

router.get('/admin/choppass/plans', authenticate, authorize('sales:read'), wrap(async (_req, res) => res.json(await prisma.chopPassPlan.findMany({ include: planInclude, orderBy: { createdAt: 'desc' } }))));
router.post('/admin/choppass/plans', authenticate, authorize('sales:write'), wrap(async (req, res) => {
  const { name, description, category, imageUrl, price, mealCount, durationDays, mealIds, rules, featured, mealsPerDelivery = 1, beneficiaries = 1, durationValue = 1, durationUnit = 'week', maxSubscribers, deliveryFeeIncluded, availableOnWeb, availableOnMobile, termsAndConditions, originalPrice, displayOrder } = req.body;
  if (!String(name || '').trim() || !String(category || '').trim() || !Number.isInteger(mealCount) || mealCount < 1 || mealCount > 5000 || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365 || !Number.isFinite(Number(price)) || Number(price) <= 0 || !Array.isArray(mealIds) || !mealIds.length || !Array.isArray(rules?.timeWindows) || !rules.timeWindows.length || rules.timeWindows.some(value => !/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(value))) throw new ApiError(422, 'Complete the plan details, eligible meals and delivery windows');
  const ids = [...new Set(mealIds)];
  if (!Number.isInteger(mealsPerDelivery) || mealsPerDelivery < 1 || mealsPerDelivery > mealCount || !Number.isInteger(beneficiaries) || beneficiaries < 1 || !Number.isInteger(durationValue) || durationValue < 1 || !['day','week','month'].includes(durationUnit) || (maxSubscribers != null && (!Number.isInteger(maxSubscribers) || maxSubscribers < 1))) throw new ApiError(422, 'Invalid plan quantity or duration policy');
  if (await prisma.menuItem.count({ where: { id: { in: ids }, category: { kind: 'FOOD' } } }) !== ids.length) throw new ApiError(422, 'An eligible food meal does not exist');
  const plan = await prisma.chopPassPlan.create({ data: { name: name.trim(), description: description || null, category: category.trim(), imageUrl: imageUrl || null, price: Number(price), mealCount, mealsPerDelivery, beneficiaries, durationDays, durationValue, durationUnit, maxSubscribers: maxSubscribers ?? null, deliveryFeeIncluded: Boolean(deliveryFeeIncluded), availableOnWeb: availableOnWeb !== false, availableOnMobile: availableOnMobile !== false, termsAndConditions: termsAndConditions || null, originalPrice: originalPrice == null ? null : Number(originalPrice), displayOrder: Number(displayOrder) || 0, rules, featured: Boolean(featured), meals: { create: ids.map(menuItemId => ({ menuItemId })) } }, include: planInclude });
  res.status(201).json(plan);
}));
router.patch('/admin/choppass/plans/:id', authenticate, authorize('sales:write'), wrap(async (req, res) => {
  const existing = await prisma.chopPassPlan.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Plan not found');
  if (existing.published) throw new ApiError(409, 'Archive this version and create a new plan to change purchased terms');
  const { name, description, category, imageUrl, featured, price, mealCount, durationDays, rules, mealIds, mealsPerDelivery, beneficiaries, durationValue, durationUnit, maxSubscribers, deliveryFeeIncluded, availableOnWeb, availableOnMobile, termsAndConditions, originalPrice, displayOrder } = req.body;
  if (name !== undefined && !String(name).trim()) throw new ApiError(422, 'Plan name is required');
  if (category !== undefined && !String(category).trim()) throw new ApiError(422, 'Category is required');
  if (price !== undefined && (!Number.isFinite(Number(price)) || Number(price) <= 0)) throw new ApiError(422, 'Invalid price');
  if (mealCount !== undefined && (!Number.isInteger(mealCount) || mealCount < 1 || mealCount > 365)) throw new ApiError(422, 'Invalid meal allowance');
  if (durationDays !== undefined && (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365)) throw new ApiError(422, 'Invalid duration');
  if (mealsPerDelivery !== undefined && (!Number.isInteger(mealsPerDelivery) || mealsPerDelivery < 1 || mealsPerDelivery > (mealCount ?? existing.mealCount))) throw new ApiError(422, 'Invalid meals per delivery');
  if (beneficiaries !== undefined && (!Number.isInteger(beneficiaries) || beneficiaries < 1)) throw new ApiError(422, 'Invalid beneficiaries');
  if (mealIds !== undefined && (!Array.isArray(mealIds) || !mealIds.length || await prisma.menuItem.count({ where: { id: { in: [...new Set(mealIds)] }, category: { kind: 'FOOD' } } }) !== new Set(mealIds).size)) throw new ApiError(422, 'Invalid eligible food meals');
  const data = { ...(name !== undefined ? { name: String(name).trim() } : {}), ...(description !== undefined ? { description } : {}), ...(category !== undefined ? { category: String(category).trim() } : {}), ...(imageUrl !== undefined ? { imageUrl } : {}), ...(featured !== undefined ? { featured: Boolean(featured) } : {}), ...(price !== undefined ? { price: Number(price) } : {}), ...(mealCount !== undefined ? { mealCount } : {}), ...(mealsPerDelivery !== undefined ? { mealsPerDelivery } : {}), ...(beneficiaries !== undefined ? { beneficiaries } : {}), ...(durationDays !== undefined ? { durationDays } : {}), ...(durationValue !== undefined ? { durationValue } : {}), ...(durationUnit !== undefined ? { durationUnit } : {}), ...(maxSubscribers !== undefined ? { maxSubscribers } : {}), ...(deliveryFeeIncluded !== undefined ? { deliveryFeeIncluded: Boolean(deliveryFeeIncluded) } : {}), ...(availableOnWeb !== undefined ? { availableOnWeb: Boolean(availableOnWeb) } : {}), ...(availableOnMobile !== undefined ? { availableOnMobile: Boolean(availableOnMobile) } : {}), ...(termsAndConditions !== undefined ? { termsAndConditions } : {}), ...(originalPrice !== undefined ? { originalPrice: originalPrice == null ? null : Number(originalPrice) } : {}), ...(displayOrder !== undefined ? { displayOrder: Number(displayOrder) } : {}), ...(rules !== undefined ? { rules } : {}) };
  res.json(await prisma.chopPassPlan.update({ where: { id: existing.id }, data: { ...data, ...(mealIds !== undefined ? { meals: { deleteMany: {}, create: [...new Set(mealIds)].map(menuItemId => ({ menuItemId })) } } : {}) }, include: planInclude }));
}));
router.post('/admin/choppass/plans/:id/publish', authenticate, authorize('sales:write'), wrap(async (req, res) => {
  const plan = await prisma.chopPassPlan.findUnique({ where: { id: req.params.id }, include: { meals: { include: { menuItem: true } } } });
  if (!plan) throw new ApiError(404, 'Plan not found');
  if (plan.state === 'ARCHIVED') throw new ApiError(409, 'Archived plans cannot be republished');
  if (!plan.meals.some(row => row.isActive && row.menuItem.isAvailable)) throw new ApiError(422, 'Associate an available food meal before publishing');
  if (Number(plan.rules?.kitchenCapacityPerSlot ?? 20) < plan.mealsPerDelivery) throw new ApiError(422, 'Kitchen capacity must cover meals per delivery');
  res.json(await prisma.chopPassPlan.update({ where: { id: plan.id }, data: { published: true, state: 'PUBLISHED' } }));
}));
router.post('/admin/choppass/plans/:id/suspend', authenticate, authorize('sales:write'), wrap(async (req, res) => res.json(await prisma.chopPassPlan.update({ where: { id: req.params.id }, data: { published: false, state: 'SUSPENDED' } }))));
router.post('/admin/choppass/plans/:id/archive', authenticate, authorize('sales:write'), wrap(async (req, res) => res.json(await prisma.chopPassPlan.update({ where: { id: req.params.id }, data: { published: false, state: 'ARCHIVED' } }))));
router.get('/admin/choppass/subscribers', authenticate, authorize('sales:read'), wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  res.json(await prisma.chopPassSubscription.findMany({ skip: (page - 1) * 30, take: 30, include: { customer: { select: { name: true, phone: true } }, plan: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }));
}));
router.get('/admin/choppass/subscribers/:id/activity', authenticate, authorize('sales:read'), wrap(async (req, res) => {
  const subscription = await prisma.chopPassSubscription.findUnique({ where: { id: req.params.id }, select: { id: true } });
  if (!subscription) throw new ApiError(404, 'Subscription not found');
  res.json(await prisma.chopPassActivity.findMany({ where: { subscriptionId: subscription.id }, include: { actorCustomer: { select: { name: true } }, actorUser: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 200 }));
}));
router.post('/admin/choppass/generate-orders', authenticate, authorize('sales:write'), wrap(async (_req, res) => res.json({ orders: await generateDueChopPassOrders() })));
export default router;
