import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustClock,
  allowedDay,
  initialSelection,
  calendarRows,
  hasVisibleDay,
  monthDays,
  monthStart,
  pickerError,
  setClock,
} from "../utils/picker.js";

test("calendar covers leap years, short months and year changes from the 31st", () => {
  assert.equal(monthDays(new Date(2028, 1, 1)).length, 29);
  assert.equal(monthDays(new Date(2027, 1, 1)).length, 28);
  const end = new Date(2027, 11, 31);
  assert.deepEqual(monthStart(end, 1), new Date(2028, 0, 1));
  assert.deepEqual(monthStart(end, -1), new Date(2027, 10, 1));
  assert.deepEqual(monthDays(end).at(-1), end);
});

test("calendar includes boundary days and blocks out-of-range days", () => {
  const min = new Date(2027, 3, 4, 20);
  const max = new Date(2027, 3, 8, 12);
  for (const day of [3, 4, 5, 8, 9]) {
    assert.equal(
      allowedDay(new Date(2027, 3, day), min, max),
      day >= 4 && day <= 8,
    );
  }
  const start = new Date(2027, 3, 4);
  const limits = { minimumDate: min, maximumDate: max };
  assert.equal(pickerError(start, { ...limits, mode: "date" }), "");
  assert.ok(pickerError(start, { ...limits, mode: "datetime" }));
  assert.ok(pickerError(new Date(+max + 60000), limits));
  assert.equal(pickerError(max, limits), "");
});

test("AM, PM and individual minutes preserve the local day without changing the original", () => {
  const source = new Date(2027, 11, 31, 17, 11, 37);
  for (const [hour, pm, expected] of [
    [12, false, 0],
    [12, true, 12],
    [1, false, 1],
    [11, true, 23],
  ]) {
    assert.deepEqual(
      setClock(source, hour, 59, pm),
      new Date(2027, 11, 31, expected, 59),
    );
  }
  assert.deepEqual(source, new Date(2027, 11, 31, 17, 11, 37));
});

test("initial draft retains a valid minute and rounds up to the first available minute across midnight", () => {
  const before = new Date(2027, 11, 31, 23, 59, 30);
  const next = new Date(2028, 0, 1);
  assert.deepEqual(initialSelection(null, before, undefined, +before), next);
  assert.deepEqual(initialSelection(new Date(2027, 2, 1), before), next);
  const later = new Date(2028, 2, 5, 9, 48);
  assert.deepEqual(initialSelection(later, before), later);
  assert.deepEqual(initialSelection(later, undefined, next), next);
});

test("a plan or poll time can expire while editing, itinerary clock stays unrestricted", () => {
  const draft = new Date(2027, 4, 6, 19, 34);
  const options = { mode: "datetime", futureOnly: true };
  assert.equal(pickerError(draft, options, +draft - 1), "");
  assert.ok(pickerError(draft, options, +draft));
  assert.ok(pickerError(draft, options, +draft + 1));
  assert.equal(pickerError(draft, { mode: "time" }, +draft + 1), "");
});

test("clock adjustments carry across hours and noon, wrapping on the selected day", () => {
  const at = (h, m) => new Date(2027, 0, 1, h, m);
  assert.deepEqual(adjustClock(at(8, 59), 1), at(9, 0));
  assert.deepEqual(adjustClock(at(11, 45), 60), at(12, 45));
  assert.deepEqual(adjustClock(at(12, 0), -1), at(11, 59));
  assert.deepEqual(adjustClock(at(23, 59), 1), at(0, 0));
  assert.deepEqual(adjustClock(at(0, 0), -1), at(23, 59));
});

test("calendar keeps each day in the correct weekday column across year boundaries", () => {
  for (const year of [2026, 2027, 2028])
    for (let month = 0; month < 12; month++) {
      const start = new Date(year, month, 1);
      const rows = calendarRows(start, 7);
      for (const row of rows) {
        assert.equal(row.length, 7);
        row.forEach((day, col) => {
          if (day) assert.equal(day.getDay(), col);
        });
      }
      assert.deepEqual(rows.flat().filter(Boolean), monthDays(start));
    }
  const january = calendarRows(new Date(2027, 0, 1), 7);
  assert.equal(january[0][5].getDate(), 1);
  assert.equal(january.at(-1)[0].getDate(), 31);
});
test("compact calendars label consecutive days and pad only the last row", () => {
  for (const columns of [3, 4]) {
    const month = new Date(2026, 11, 1);
    const rows = calendarRows(month, columns);
    assert.equal(rows[0][0].getDate(), 1);
    assert.ok(rows.every((row) => row.length === columns));
    assert.deepEqual(rows.flat().filter(Boolean), monthDays(month));
  }
});
test("browsing ahead cannot confirm a hidden date, and going back restores the selection", () => {
  const draft = new Date(2026, 11, 29, 20, 30);
  const january = monthStart(draft, 1);
  assert.equal(hasVisibleDay(draft, january), false);
  assert.equal(hasVisibleDay(draft, monthStart(draft, 12)), false);
  assert.equal(hasVisibleDay(draft, monthStart(january, -1)), true);
  assert.equal(hasVisibleDay(new Date(2027, 0, 1), january), true);
});
