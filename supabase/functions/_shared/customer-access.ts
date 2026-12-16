export type EntryState = 'pin' | 'register' | 'activate' | 'support';

export function entryState(value: unknown): EntryState {
  return value === 'pin' || value === 'register' || value === 'activate' ? value : 'support';
}

export function validCustomerPin(pin: string, confirmation: string): boolean {
  return /^\d{6}$/.test(pin) && pin === confirmation;
}

export function validAccessCode(code: string): boolean {
  return /^[A-Fa-f0-9]{8}$/.test(code);
}

export function intlPhoneDigits(country: string, local: string): string | null {
  let digits = local.replace(/\D/g, '');
  if (digits.startsWith(country)) digits = digits.slice(country.length);
  digits = digits.replace(/^0+/, '');
  if (digits.length < 7 || digits.length > 12 || (country === '62' && !digits.startsWith('8'))) return null;
  const phone = country + digits;
  return phone.length <= 15 ? phone : null;
}