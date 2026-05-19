const LOCALE_BY_CURRENCY = {
  AED: 'en-AE',
  USD: 'en-US',
  GBP: 'en-GB',
  EUR: 'en-IE',
  CAD: 'en-CA',
  AUD: 'en-AU',
};

export function formatMoney(amount, currency = 'AED') {
  const locale = LOCALE_BY_CURRENCY[currency] || 'en-AE';
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}
