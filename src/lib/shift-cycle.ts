// One shift = one closed stock cycle (receive → sell → return). All dates in Asia/Jakarta.
export const jakartaDate = (iso: string | Date): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
};

/** Adds/subtracts whole calendar days from a YYYY-MM-DD date string. */
export const addDaysYmd = (ymd: string, days: number): string => {
  const d = new Date(`${ymd}T12:00:00+07:00`);
  if (isNaN(d.getTime())) return ymd;
  d.setUTCDate(d.getUTCDate() + days);
  return jakartaDate(d);
};

/** Parses shift time values that may be full ISO timestamps or bare "HH:mm[:ss]" (Jakarta-local). */
export const shiftTimeMs = (value: string | null | undefined, shiftDate: string): number | null => {
  if (!value) return null;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(value)) {
    const [h, m, s = '00'] = value.split(':');
    const t = new Date(`${shiftDate}T${h.padStart(2, '0')}:${m}:${s}+07:00`).getTime();
    return isNaN(t) ? null : t;
  }
  const t = new Date(value).getTime();
  return isNaN(t) ? null : t;
};

export interface ShiftLike {
  id: string;
  rider_id: string;
  shift_date: string;
  shift_number?: number | null;
  shift_start_time?: string | null;
  shift_end_time?: string | null;
  status?: string | null;
}

const MAX_OVERNIGHT_SHIFT_MS = 36 * 60 * 60 * 1000; // 36 hours cap for unclosed overnight shifts
const END_GRACE_MS = 5 * 60 * 1000;

/**
 * Builds a picker that assigns an event timestamp to exactly one shift of that rider.
 * Supports overnight shifts (started yesterday evening, selling/returning past 00:00 WIB)
 * while staying backward-compatible with same-day multi-shift cycles.
 */
export const buildShiftPicker = <T extends ShiftLike>(shifts: T[]) => {
  type Entry = { s: T; start: number; end: number | null; effectiveEnd: number };
  const byRider: Record<string, Entry[]> = {};
  const byDay: Record<string, Entry[]> = {};

  shifts.forEach(s => {
    const start = shiftTimeMs(s.shift_start_time, s.shift_date) ?? new Date(`${s.shift_date}T00:00:00+07:00`).getTime();
    const end = shiftTimeMs(s.shift_end_time, s.shift_date);
    const entry: Entry = { s, start, end, effectiveEnd: end !== null ? end + END_GRACE_MS : start + MAX_OVERNIGHT_SHIFT_MS };
    (byRider[s.rider_id] ||= []).push(entry);
    (byDay[`${s.rider_id}-${s.shift_date}`] ||= []).push(entry);
  });

  Object.values(byRider).forEach(arr => {
    arr.sort((a, b) => (a.start - b.start) || ((a.s.shift_number || 0) - (b.s.shift_number || 0)));
    for (let i = 0; i < arr.length; i++) {
      const cur = arr[i];
      const next = arr[i + 1];
      if (cur.end === null) {
        // An unclosed/overnight shift stays open until the next shift starts (or max 36h)
        cur.effectiveEnd = next
          ? Math.min(cur.start + MAX_OVERNIGHT_SHIFT_MS, next.start - 1)
          : cur.start + MAX_OVERNIGHT_SHIFT_MS;
      }
    }
  });
  Object.values(byDay).forEach(arr => arr.sort((a, b) => (a.start - b.start) || ((a.s.shift_number || 0) - (b.s.shift_number || 0))));

  return (riderId: string, whenISO: string | null | undefined): T | null => {
    if (!whenISO) return null;
    const t = new Date(whenISO).getTime();
    if (isNaN(t)) return null;

    // 1) Check chronological shift windows for this rider (handles overnight shifts crossing midnight!)
    const riderShifts = byRider[riderId];
    if (riderShifts?.length) {
      // Walk newest-first so if a real shift started at t, it wins over a prior grace window
      for (let i = riderShifts.length - 1; i >= 0; i--) {
        const x = riderShifts[i];
        if (x.start <= t && t <= x.effectiveEnd) {
          return x.s;
        }
      }
    }

    // 2) Fallback: same Jakarta calendar day (latest shift started before t, else first shift of the day)
    const dayArr = byDay[`${riderId}-${jakartaDate(whenISO)}`];
    if (!dayArr?.length) return null;
    let chosen = dayArr[0];
    for (const x of dayArr) if (x.start <= t) chosen = x;
    return chosen.s;
  };
};
