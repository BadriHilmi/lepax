// Work in local calendar days. Adding 24 hours can skip a day at a DST boundary.
export function monthStart(date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

export function dayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function monthDays(date) {
  const next = monthStart(date, 1);
  next.setDate(0);
  return Array.from(
    { length: next.getDate() },
    (_, i) => new Date(date.getFullYear(), date.getMonth(), i + 1),
  );
}

// Seven-column weeks start on Sunday. Compact grids show the weekday on each
// button, so they can start at the first slot. Always pad the final row.
export function calendarRows(month, columns) {
  const days = monthDays(month);
  const offset = columns === 7 ? days[0].getDay() : 0;
  const count = Math.ceil((offset + days.length) / columns);
  return Array.from({ length: count }, (_, row) =>
    Array.from(
      { length: columns },
      (_, col) => days[row * columns + col - offset] ?? null,
    ),
  );
}

export function hasVisibleDay(date, month) {
  return (
    date.getFullYear() === month.getFullYear() &&
    date.getMonth() === month.getMonth()
  );
}

export function allowedDay(day, min, max) {
  const start = dayStart(day);
  return (!min || start >= dayStart(min)) && (!max || start <= dayStart(max));
}

export function initialSelection(value, min, max, now = Date.now()) {
  const minute = 60_000;
  const original = value?.getTime();
  const start = Number.isFinite(original)
    ? Math.floor(original / minute) * minute
    : Math.ceil(now / minute) * minute;
  const draft = new Date(start);
  if (min && draft < min)
    draft.setTime(Math.ceil(min.getTime() / minute) * minute);
  if (max && draft > max)
    draft.setTime(Math.floor(max.getTime() / minute) * minute);
  return draft;
}

export function setClock(date, hour, minute, pm) {
  const next = new Date(date);
  next.setHours((hour % 12) + (pm ? 12 : 0), minute, 0, 0);
  return next;
}

export function pickerError(
  date,
  { mode, minimumDate, maximumDate, futureOnly },
  now = Date.now(),
) {
  if (futureOnly && date.getTime() <= now)
    return "Choose a time in the future.";
  const compare = (d) => (mode === "date" ? dayStart(d) : d);
  if (minimumDate && compare(date) < compare(minimumDate))
    return "Choose a later " + (mode === "date" ? "date." : "time.");
  if (maximumDate && compare(date) > compare(maximumDate))
    return "Choose an earlier " + (mode === "date" ? "date." : "time.");
  return "";
}

// Adjust the clock without changing the calendar day the user selected.
export function adjustClock(value, deltaMinutes) {
  const minutes = value.getHours() * 60 + value.getMinutes() + deltaMinutes;
  const wrapped = (minutes + 1440) % 1440;
  return setClock(
    value,
    Math.floor(wrapped / 60),
    wrapped % 60,
    wrapped >= 720,
  );
}
