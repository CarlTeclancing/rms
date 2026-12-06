export const PHONE_MESSAGE = 'Enter a 9-digit Cameroon phone number starting with 6 (for example, 671286999).';
export const isCameroonPhone = value => typeof value === 'string' && /^6[0-9]{8}$/.test(value);
export const normalizeCameroonPhone = value => {
  const digits = String(value || '').replace(/\D/g, '');
  const local = digits.startsWith('00237') ? digits.slice(5) : digits.startsWith('237') ? digits.slice(3) : digits;
  return /^6[0-9]{8}$/.test(local) ? local : '';
};

// Accept existing international-format records when building contact links.
export function customerWhatsAppUrl(value) {
  const digits = String(value || '').replace(/[\s()+-]/g, '');
  const local = digits.startsWith('237') ? digits.slice(3) : digits;
  return isCameroonPhone(local) ? `https://wa.me/237${local}` : null;
}
