import test from 'node:test';
import assert from 'node:assert/strict';
import { isCameroonPhone, normalizeCameroonPhone, customerWhatsAppUrl } from '../../shared/phone.js';
import { validateOrderInput } from '../src/services/orderValidation.service.js';
import { csvText, fetchAllRows } from '../../frontend/src/utils/customerExport.js';
import router from '../src/routes/public.routes.js';
import { validationResult } from 'express-validator';

test('Cameroon numbers require nine ASCII digits starting with 6', () => {
  assert.equal(isCameroonPhone('671286999'), true);
  assert.equal(normalizeCameroonPhone('672765292'), '672765292');
  assert.equal(normalizeCameroonPhone('+237 672 765 292'), '672765292');
  assert.equal(normalizeCameroonPhone('00237 672 765 292'), '672765292');
  assert.equal(normalizeCameroonPhone('771286999'), '');
  for (const value of ['', '67128699', '6712869990', '771286999', '+237671286999', '671 286999', '67128699a', 671286999, null]) {
    assert.equal(isCameroonPhone(value), false);
  }
  assert.equal(customerWhatsAppUrl('671286999'), 'https://wa.me/237671286999');
  assert.equal(customerWhatsAppUrl('+237 671 286 999'), 'https://wa.me/237671286999');
  assert.equal(customerWhatsAppUrl('123'), null);
});

test('API routes reject invalid account, profile, reservation and review phones', async () => {
  for (const [path, field] of [['/public/customers/register', 'phone'], ['/public/customers/session', 'phone'], ['/public/customers/:id', 'phone'], ['/public/reservations', 'customerPhone'], ['/public/menu/:menuItemId/reviews', 'customerPhone']]) {
    const route = router.stack.find(layer => layer.route?.path === path && !layer.route.methods.get).route;
    const validators = route.stack.map(layer => layer.handle).filter(handler => handler.run);
    for (const phone of ['123456', '771286999', '671286999']) {
      const req = { body: { [field]: phone, name: 'Test buyer', email: 'buyer@example.com', region: 'Centre', city: 'Yaoundé' } };
      for (const validator of validators) await validator.run(req);
      const phoneErrors = validationResult(req).array().filter(error => error.path === field);
      assert.equal(phoneErrors.length === 0, phone === '671286999', path);
    }
  }
});

test('checkout rejects invalid customer and gift recipient numbers', () => {
  const order = { customerName: 'Buyer', customerPhone: '671286999', deliveryAddress: 'Douala', items: [{ menuItemId: 'meal', quantity: 1 }] };
  assert.doesNotThrow(() => validateOrderInput(order));
  assert.throws(() => validateOrderInput({ ...order, customerPhone: '123456' }), { statusCode: 422 });
  assert.throws(() => validateOrderInput({ ...order, isGift: true, recipientName: 'Recipient', recipientPhone: '771286999' }), { statusCode: 422 });
});

test('CSV escapes cells and neutralizes spreadsheet formulas', () => {
  const csv = csvText([['Name', row => row.name]], [{ name: 'A,"B"\nC' }, { name: '=HYPERLINK("bad")' }]);
  assert.ok(csv.includes('"A,""B""\nC"'));
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
});

test('export fetches every page, including records beyond the first 100', async () => {
  const calls = [];
  const rows = await fetchAllRows(async ({ page, limit }) => {
    calls.push({ page, limit });
    return { data: { items: Array.from({ length: page === 1 ? 100 : 3 }, (_, i) => ({ id: (page - 1) * 100 + i })), meta: { pages: 2 } } };
  });
  assert.equal(rows.length, 103);
  assert.deepEqual(calls, [{ page: 1, limit: 100 }, { page: 2, limit: 100 }]);
  await assert.rejects(fetchAllRows(async () => { throw new Error('Unavailable'); }));
});
