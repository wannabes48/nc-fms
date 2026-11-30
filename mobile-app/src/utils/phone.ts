// Mirrors backend users/phone.py so mistakes are caught before a network call.

/** Returns 2547XXXXXXXX / 2541XXXXXXXX, or null when not a valid Kenyan mobile. */
export function normalizePhone(raw: string): string | null {
  const digits = (raw || '').replace(/\D/g, '');
  let national: string;
  if (digits.startsWith('254') && digits.length === 12) national = digits.slice(3);
  else if (digits.startsWith('0') && digits.length === 10) national = digits.slice(1);
  else if (digits.length === 9) national = digits;
  else return null;
  if (national[0] !== '7' && national[0] !== '1') return null;
  return `254${national}`;
}

/** 254712345678 -> "0712 345 678" */
export function formatPhoneLocal(canonical: string): string {
  if (!canonical || !canonical.startsWith('254') || canonical.length !== 12) return canonical || '';
  const n = `0${canonical.slice(3)}`;
  return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
}

/** 254712345678 -> "+254 712 345 678" */
export function formatPhoneIntl(canonical: string): string {
  if (!canonical || canonical.length !== 12) return canonical || '';
  return `+254 ${canonical.slice(3, 6)} ${canonical.slice(6, 9)} ${canonical.slice(9)}`;
}

/** Group what the user typed after +254 as "712 345 678". */
export function groupNational(input: string): string {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('254') && d.length >= 12) d = d.slice(3);
  d = d.replace(/^0/, '').slice(0, 9);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean).join(' ');
}
