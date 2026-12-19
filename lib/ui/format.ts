// Display helpers for the pages. Times are shown in IST, 24-hour, like "23:12".

export { formatIst } from "@/lib/domain/clock";
import { formatIst } from "@/lib/domain/clock";

export const hhmm = (iso: string | null | undefined) => (iso ? formatIst(new Date(iso)) : "--:--");

/** "1h 34m", or "34m" under an hour. Never below zero. */
export function hoursMinutes(minutes: number) {
  const total = Math.max(0, Math.floor(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** "1 h 39 min left" style used by the safety countdown. */
export function hoursMinutesLong(minutes: number) {
  const total = Math.max(0, Math.floor(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/** ["dal", "rice"] → "Dal, rice". */
export function itemsLabel(items: string[] | undefined) {
  const text = (items ?? []).join(", ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Demo Banquet Hall, Sector 17" → "Demo Banquet Hall". */
export const shortPlace = (name: string) => name.split(",")[0].trim();

/** The agent writes a sentence; the page puts it after "Why you:". */
export const lowerFirst = (text: string) =>
  /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;

export const minutesUntil = (iso: string, now: Date) =>
  (new Date(iso).getTime() - now.getTime()) / 60_000;
