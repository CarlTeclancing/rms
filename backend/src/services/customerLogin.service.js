import { ApiError } from '../utils/apiError.js';
import { normalizeCameroonPhone, PHONE_MESSAGE } from '../../../shared/phone.js';

const normalizeName = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export const findCustomerForLogin = async (db, { name, phone }) => {
  const localPhone = normalizeCameroonPhone(phone);
  if (normalizeName(name).length < 2 || !localPhone) {
    throw new ApiError(422, `Enter your full name. ${PHONE_MESSAGE}`);
  }
  // Legacy records may contain spaces, punctuation, or either international prefix.
  const ids = await db.$queryRaw`
    SELECT "id" FROM "Customer"
    WHERE regexp_replace("phone", '[^0-9]', '', 'g') IN (${localPhone}, ${`237${localPhone}`}, ${`00237${localPhone}`})
  `;
  const matches = await db.customer.findMany({
    where: { id: { in: ids.map(customer => customer.id) } },
    include: { _count: { select: { referrals: true } } }
  });
  const matchingCustomers = matches.filter(customer => normalizeName(customer.name) === normalizeName(name));
  if (matchingCustomers.length !== 1) {
    throw new ApiError(401, 'Name or phone number does not match an account. Use the full name and phone number you registered with.');
  }
  return matchingCustomers[0];
};
