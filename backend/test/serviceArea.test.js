import test from 'node:test';
import assert from 'node:assert/strict';
import { cameroonRegions, cameroonLocations, canonicalCameroonLocation, isWithinYaoundeServiceArea } from '../../shared/cameroonLocations.js';
import { validateOrderInput } from '../src/services/orderValidation.service.js';

const validOrder = {
  customerName: 'Test customer',
  customerPhone: '600000000',
  deliveryAddress: 'Test address',
  items: [{ menuItemId: 'meal-1', quantity: 1 }]
};

test('lists all Cameroon regions and maps cities to their selected region', () => {
  assert.equal(cameroonRegions.length, 10);
  assert.ok(cameroonLocations.Centre.includes('Yaoundé'));
  assert.deepEqual(canonicalCameroonLocation('centre', 'Yaounde'), { region: 'Centre', city: 'Yaoundé' });
  assert.equal(canonicalCameroonLocation('Littoral', 'Yaoundé'), null);
});

test('service-area validation requires Yaounde and a current location inside its radius', () => {
  assert.equal(isWithinYaoundeServiceArea({ region: 'Centre', city: 'Yaoundé', latitude: 3.848, longitude: 11.502 }), true);
  assert.equal(isWithinYaoundeServiceArea({ region: 'Centre', city: 'Yaoundé', latitude: 4.05, longitude: 9.7 }), false);
  assert.equal(isWithinYaoundeServiceArea({ region: 'Littoral', city: 'Douala', latitude: 3.848, longitude: 11.502 }), false);
  assert.equal(isWithinYaoundeServiceArea({ region: 'Centre', city: 'Yaoundé' }), false);
});

test('current-location coordinates must be sent together and stay within valid bounds', () => {
  assert.doesNotThrow(() => validateOrderInput({ ...validOrder, availabilityLatitude: 3.848, availabilityLongitude: 11.502 }));
  assert.throws(() => validateOrderInput({ ...validOrder, availabilityLatitude: 3.848 }), { statusCode: 422 });
  assert.throws(() => validateOrderInput({ ...validOrder, availabilityLatitude: 91, availabilityLongitude: 11.502 }), { statusCode: 422 });
});
