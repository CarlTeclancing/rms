import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { customerSession } from '../middleware/customerSession.js';
import { asyncHandler as wrap } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/apiError.js';
import { generateDueChopPassOrders } from '../services/chopPass.service.js';

const router = Router();
const planInclude = { meals: { include: { menuItem: true } } };

router.get('/choppass/plans', wrap(async (_req, res) => {
  res.json(await prisma.chopPassPlan.findMany({ where: { published: true }, include: planInclude, orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }] }));
}));
router.get('/choppass/categories', wrap(async (_req, res) => res.json((await prisma.chopPassPlan.findMany({ where: { published: true }, distinct: ['category'], select: { category: true } })).map(row => row.category))));
router.get('/choppass/plans/:id', wrap(async (req, res) => {
  const plan = await prisma.chopPassPlan.findFirst({ where: { id: req.params.id, published: true }, include: planInclude });
  if (!plan) throw new ApiError(404, 'Plan not found');
  res.json(plan);
}));
router.get('/choppass/plans/:id/quote', wrap(async (req, res) => {
  const plan = await prisma.chopPassPlan.findFirst({ where: { id: req.params.id, published: true } });
  if (!plan) throw new ApiError(404, 'Plan not found');
  const settings = await prisma.appSettings.findUnique({ where: { id: 'default' } });
  const deliveryFee = Number(settings?.deliveryFee ?? 1000) * plan.mealCount;
  res.json({ subtotal: Number(plan.price), deliveryFee, total: Number(plan.price) + deliveryFee });
}));
router.get('/choppass/subscriptions', customerSession, wrap(async (req, res) => res.json(await prisma.chopPassSubscription.findMany({ where: { customerId: req.customerSession.sub }, include: { deliveries: { orderBy: { scheduledAt: 'asc' } }, purchaseOrder: { select: { orderNo: true, total: true, status: true } } }, orderBy: { createdAt: 'desc' } }))));
router.get('/choppass/subscriptions/:id', customerSession, wrap(async (req, res) => {
  const row = await prisma.chopPassSubscription.findFirst({ where: { id: req.params.id, customerId: req.customerSession.sub }, include: { deliveries: { orderBy: { scheduledAt: 'asc' } }, purchaseOrder: { select: { orderNo: true, total: true, status: true } } } });
  if (!row) throw new ApiError(404, 'Subscription not found');
  res.json(row);
}));

router.get('/admin/choppass/plans', authenticate, authorize('sales:read'), wrap(async (_req, res) => res.json(await prisma.chopPassPlan.findMany({ include: planInclude, orderBy: { createdAt: 'desc' } }))));
router.post('/admin/choppass/plans', authenticate, authorize('sales:write'), wrap(async (req, res) => {
  const { name, description, category, imageUrl, price, mealCount, durationDays, mealIds, rules, featured } = req.body;
  if (!String(name || '').trim() || !String(category || '').trim() || !Number.isInteger(mealCount) || mealCount < 1 || mealCount > 365 || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365 || !Number.isFinite(Number(price)) || Number(price) <= 0 || !Array.isArray(mealIds) || !mealIds.length || !Array.isArray(rules?.timeWindows) || !rules.timeWindows.length || rules.timeWindows.some(value => !/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(value))) throw new ApiError(422, 'Complete the plan details, eligible meals and delivery windows');
  const ids = [...new Set(mealIds)];
  if (await prisma.menuItem.count({ where: { id: { in: ids } } }) !== ids.length) throw new ApiError(422, 'An eligible meal does not exist');
  const plan = await prisma.chopPassPlan.create({ data: { name: name.trim(), description: description || null, category: category.trim(), imageUrl: imageUrl || null, price: Number(price), mealCount, durationDays, rules, featured: Boolean(featured), meals: { create: ids.map(menuItemId => ({ menuItemId })) } }, include: planInclude });
  res.status(201).json(plan);
}));
router.patch('/admin/choppass/plans/:id', authenticate, authorize('sales:write'), wrap(async (req, res) => {
  const existing = await prisma.chopPassPlan.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Plan not found');
  if (existing.published) throw new ApiError(409, 'Archive this version and create a new plan to change purchased terms');
  const { name, description, imageUrl, featured } = req.body;
  res.json(await prisma.chopPassPlan.update({ where: { id: existing.id }, data: { ...(name !== undefined ? { name: String(name).trim() } : {}), ...(description !== undefined ? { description } : {}), ...(imageUrl !== undefined ? { imageUrl } : {}), ...(featured !== undefined ? { featured: Boolean(featured) } : {}) } }));
}));
router.post('/admin/choppass/plans/:id/publish', authenticate, authorize('sales:write'), wrap(async (req, res) => res.json(await prisma.chopPassPlan.update({ where: { id: req.params.id }, data: { published: true } }))));
router.post('/admin/choppass/plans/:id/archive', authenticate, authorize('sales:write'), wrap(async (req, res) => res.json(await prisma.chopPassPlan.update({ where: { id: req.params.id }, data: { published: false } }))));
router.get('/admin/choppass/subscribers', authenticate, authorize('sales:read'), wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  res.json(await prisma.chopPassSubscription.findMany({ skip: (page - 1) * 30, take: 30, include: { customer: { select: { name: true, phone: true } }, plan: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }));
}));
router.post('/admin/choppass/generate-orders', authenticate, authorize('sales:write'), wrap(async (_req, res) => res.json({ orders: await generateDueChopPassOrders() })));
export default router;
