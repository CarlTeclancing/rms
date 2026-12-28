import { isCameroonPhone, normalizeCameroonPhone, PHONE_MESSAGE } from '../../../shared/phone.js';
import { customerSession } from '../middleware/customerSession.js';
import { Router } from 'express';
import { body } from 'express-validator';

import {
  createOnlineOrder,
  createMealReview,
  createReservation,
  getPublicCustomer,
  getPublicOnlineOrder,
  loginPublicCustomer,
  listMealReviews,
  listPublicCustomerNotifications,
  listPublicCustomerOrders,
  listOnlineOrders,
  listReservations,
  publicMenu,
  recordPublicMealView,
  registerPublicCustomer,
  updatePublicCustomer,
  updateOnlineOrderStatus,
  updateOnlineOrderTracking,
  updateReservationStatus,
  markCustomerNotificationRead
} from '../controllers/public.controller.js';

import { validate } from '../middleware/errorHandler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { authenticateAgent } from '../services/deliveryAccess.service.js';
import { createAgent as createDeliveryAgent, agents as listDeliveryAgents, assignments as listDriverDeliveryRequests, dispatch as assignDeliveryAgentToOrder, changeStatus as acceptDriverDelivery, changeStatus as completeDriverDelivery, location as updateDriverLocation } from '../controllers/delivery.controller.js';

const router = Router();

router.get('/public/menu', publicMenu);
router.post('/public/menu/:menuItemId/view', recordPublicMealView);
router.get('/public/menu/:menuItemId/reviews', listMealReviews);
router.post(
  '/public/menu/:menuItemId/reviews',
  [
    body('customerName').notEmpty(),
    body('customerPhone').custom(isCameroonPhone).withMessage(PHONE_MESSAGE),
    body('rating').isInt({ min: 1, max: 5 }),
    validate
  ],
  createMealReview
);
router.post('/public/customers/register', [
  body('name').trim().isLength({ min: 2 }),
  body('email').trim().isEmail(),
  body('phone').custom(isCameroonPhone).withMessage(PHONE_MESSAGE),
  body('address').optional({ checkFalsy: true }).isString(),
  body('region').notEmpty(),
  body('city').notEmpty(),
  body('referralCode').optional().isString(),
  validate
], registerPublicCustomer);
router.post('/public/customers/session', [body('name').trim().isLength({ min: 2 }), body('phone').custom(value => Boolean(normalizeCameroonPhone(value))).withMessage(PHONE_MESSAGE), validate], loginPublicCustomer);
router.get('/public/customers/:id', customerSession, getPublicCustomer);
router.put('/public/customers/:id', customerSession, [body('phone').optional().custom(isCameroonPhone).withMessage(PHONE_MESSAGE), body('region').optional().isString(), body('city').optional().isString(), validate], updatePublicCustomer);
router.get('/public/customers/:id/orders', customerSession, listPublicCustomerOrders);
router.get('/public/customers/:id/notifications', customerSession, listPublicCustomerNotifications);
router.patch( '/public/customers/notifications/:notificationId/read', customerSession, markCustomerNotificationRead );
router.get('/public/orders/:id', customerSession, getPublicOnlineOrder);
router.get('/public/drivers/:code/requests', authenticateAgent, listDriverDeliveryRequests);
router.post('/public/drivers/:code/orders/:id/accept', authenticateAgent, acceptDriverDelivery);
router.post('/public/drivers/:code/orders/:id/deliver', authenticateAgent, completeDriverDelivery);
router.put('/public/drivers/:code/orders/:id/location', authenticateAgent, updateDriverLocation);
router.post(
  '/public/orders',
  customerSession,
  [
    body('customerName').if((_, { req }) => !req.body.chopPass).notEmpty(),
    body('customerPhone').if((_, { req }) => !req.body.chopPass).custom(isCameroonPhone).withMessage(PHONE_MESSAGE),
    body('deliveryAddress').if((_, { req }) => !req.body.chopPass).notEmpty(),
    body('items').if((_, { req }) => !req.body.chopPass).isArray({ min: 1 }),
    validate
  ],
  createOnlineOrder
);
router.post(
  '/public/reservations',
  [
    body('customerName').notEmpty(),
    body('customerPhone').custom(isCameroonPhone).withMessage(PHONE_MESSAGE),
    body('partySize').isInt({ min: 1 }),
    body('reservationAt').isISO8601(),
    validate
  ],
  createReservation
);

router.get('/online-orders', authenticate, authorize('sales:read'), listOnlineOrders);
router.put('/online-orders/:id/status', authenticate, authorize('sales:write'), body('status').notEmpty(), validate, updateOnlineOrderStatus);
router.put('/online-orders/:id/tracking', authenticate, authorize('sales:write'), updateOnlineOrderTracking);
router.get('/delivery-agents', authenticate, authorize('sales:read'), listDeliveryAgents);
router.post('/delivery-agents', authenticate, authorize('sales:write'), [body('name').notEmpty(), validate], createDeliveryAgent);
router.put('/online-orders/:id/driver', authenticate, authorize('sales:write'), assignDeliveryAgentToOrder);
router.get('/reservations', authenticate, authorize('sales:read'), listReservations);
router.put('/reservations/:id/status', authenticate, authorize('sales:write'), body('status').notEmpty(), validate, updateReservationStatus);

export default router;
