// The coordinator's number on the volunteer page. Pages can be public in the
// demo, so we only ever show a masked number, never the full one.

/** A made-up Indian mobile number for the demo. Not a real person's. */
export const DEMO_COORDINATOR_PHONE = "+919814052731";

/** "+919814052731" → "+91 98••• ••731". Keeps the country code, 2 leading and 3 trailing digits. */
export function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const local = digits.length > 10 ? digits.slice(-10) : digits;
  if (local.length < 6) return "+91 ••••• •••••";
  return `+91 ${local.slice(0, 2)}••• ••${local.slice(-3)}`;
}
