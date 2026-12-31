// Meetup slots: 30 minutes, inside the lender's weekly availability.
export const SLOT_MINUTES = 30;
const toMinutes = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** All slot start times (ISO/UTC) on a local calendar date such as "2027-01-04". */
export function slotsForDate(availability, date, tzOffset) {
  const midnight = Date.parse(`${date}T00:00:00Z`);
  const window = availability?.[new Date(midnight).getUTCDay()];
  if (!window) return [];
  const slots = [];
  for (let m = toMinutes(window.from); m + SLOT_MINUTES <= toMinutes(window.to); m += SLOT_MINUTES) {
    slots.push(new Date(midnight + (m - tzOffset) * 60000).toISOString());
  }
  return slots;
}

export function localDate(iso, tzOffset) {
  return new Date(Date.parse(iso) + tzOffset * 60000).toISOString().slice(0, 10);
}
