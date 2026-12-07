import test from 'node:test';
import assert from 'node:assert/strict';
import { findCustomerForLogin } from '../src/services/customerLogin.service.js';

const customer = { id: 'existing-customer', name: 'Jane   Doe', email: 'Jane@Example.com', phone: '671234567' };
const database = rows => ({
  $queryRaw: async (_strings, ...phones) => rows.filter(row => phones.includes(row.phone.replace(/\D/g, ''))),
  customer: { findMany: async ({ where }) => rows.filter(row => where.id.in.includes(row.id)) }
});

test('existing customer logs in with name and phone without email or password', async () => {
  const result = await findCustomerForLogin(database([customer]), { name: '  JANE doe ', phone: '+237 671 234 567' });
  assert.equal(result.id, customer.id);
  assert.equal(result.phone, customer.phone);
});

test('wrong name, wrong phone, and missing account are rejected without creating an account', async () => {
  for (const input of [{ name: 'Someone Else', phone: customer.phone }, { name: customer.name, phone: '699999999' }]) {
    await assert.rejects(findCustomerForLogin(database([customer]), input), { statusCode: 401 });
  }
  await assert.rejects(findCustomerForLogin(database([]), customer), { statusCode: 401 });
});

test('ambiguous duplicate name and phone never select an arbitrary account', async () => {
  await assert.rejects(findCustomerForLogin(database([customer, { ...customer, id: 'duplicate' }]), customer), { statusCode: 401 });
});

test('invalid credentials fail before accessing the database', async () => {
  for (const input of [{ name: 'Jane Doe' }, { name: '', email: customer.email }, { name: customer.name, phone: 'invalid' }]) {
    await assert.rejects(findCustomerForLogin({}, input), { statusCode: 422 });
  }
});

for (const storedPhone of ['671234567', '+237 671 234 567', '00237-671-234-567', '671 234 567']) {
 test('matches legacy stored phone ' + storedPhone, async () => {
   const record = { ...customer, phone: storedPhone };
   for (const phone of ['671234567', '+237671234567', '00237 671234567']) {
     assert.equal((await findCustomerForLogin(database([record]), { name: customer.name, phone })).id, customer.id);
   }
 });
}
