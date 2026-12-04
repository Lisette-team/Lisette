// The contact details a publication receives with a submission. The database accepts a phone number only in the
// international form (private_contacts.phone) and an email of the form a@b.c, so the screen checks the same.

// What was typed, as the stored international number, or null when it cannot be one. A Romanian mobile written
// the usual way (07xx xxx xxx) gets its +40, since the app is for Romanian and English readers; any other country
// is typed with its + (or 00).
export function normalizePhone(typed: string): string | null {
  let digits = typed.replace(/[\s.\-()]/g, "");
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  else if (/^0\d{9}$/.test(digits)) digits = `+40${digits.slice(1)}`;
  return /^\+[1-9]\d{6,14}$/.test(digits) ? digits : null;
}

export const isEmail = (typed: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(typed.trim());
