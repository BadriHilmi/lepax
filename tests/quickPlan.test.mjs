import test from "node:test";
import assert from "node:assert/strict";
import { parseQuickPlan } from "../utils/quickPlan.js";
const now = new Date(2026, 11, 24, 17);
const friends = [
  { username: "Amir", uid: "a" },
  { username: "danish", uid: "d" },
];
const parse = (s, options = {}) =>
  parseQuickPlan(s, { now, friends, ...options });
test("BM dictation, names, venue and RM", () => {
  const p = parse(
    "Jom lepak kat Pelita SS15 esok pukul sembilan malam dengan Amir dan Danish, budget RM20 seorang.",
  );
  assert.deepEqual(p.date, new Date(2026, 11, 25, 21));
  assert.equal(p.location, "Pelita SS15");
  assert.equal(p.budget, "20");
  assert.deepEqual(p.guests, friends);
  assert.deepEqual(p.itinerary, []);
  assert.equal(p.notes.length, 1);
});
test("English coffee and lunch", () => {
  const p = parse(
    "Coffee at KLCC tomorrow at 10 am, then lunch at Suria KLCC at 1 pm",
  );
  assert.deepEqual(p.date, new Date(2026, 11, 25, 10));
  assert.deepEqual(p.itinerary, [
    { activity: "Coffee", location: "KLCC", time: "10:00 AM" },
    { activity: "Lunch", location: "Suria KLCC", time: "1:00 PM" },
  ]);
});
test("Manglish and abbreviated online plan", () => {
  const p = parse("Esk mlm main Valorant kat Discord pkl 10 lah dgn @amir");
  assert.equal(p.title, "Main Valorant • Discord");
  assert.equal(p.online, true);
  assert.deepEqual(p.guests, [friends[0]]);
  assert.deepEqual(p.vibes, ["gaming"]);
  assert.equal(p.time, "10:00 PM");
});
test("Malay itinerary leaves unspecified stop time open", () => {
  const p = parse(
    "Sabtu ni pukul 3 kita pergi Sunway Pyramid tengok wayang, lepas tu pukul 6 makan dekat Seoul Garden, malam pergi mamak.",
  );
  assert.deepEqual(p.date, new Date(2026, 11, 26, 15));
  assert.deepEqual(
    p.itinerary.map((x) => x.location),
    ["Sunway Pyramid", "Seoul Garden", "mamak"],
  );
  assert.deepEqual(
    p.itinerary.map((x) => x.time),
    ["3:00 PM", "6:00 PM", ""],
  );
  assert.ok(p.notes.some((x) => x.includes("AM/PM")));
});
test("local dates, spoken hours and 24 hour clock", () => {
  for (const [s, d] of [
    ["lusa jam dua belas tengah hari", new Date(2026, 11, 26, 12)],
    ["29 Disember 2026 pukul 8:30 malam", new Date(2026, 11, 29, 20, 30)],
    ["1/1 at 18:05", new Date(2027, 0, 1, 18, 5)],
    ["next Monday nine am", new Date(2026, 11, 28, 9)],
    ["malam ni pukul lapan setengah", new Date(2026, 11, 24, 20, 30)],
    ["tonight at 10", new Date(2026, 11, 24, 22)],
  ])
    assert.deepEqual(parse(s).date, d, s);
});
test("invalid dates, past and missing fields require manual input", () => {
  for (const s of [
    "esok",
    "9pm",
    "hari ni pukul 10 pagi",
    "31/02/2027 7pm",
    "tomorrow at 25:61",
    "tomorrow 17pm",
    "esok malam",
  ])
    assert.equal(parse(s).date, null, s);
});
test("only unique friend handles match, no automatic link", () => {
  const p = parse(
    "Chill on Discord tomorrow at 9 pm with Amy and Amir https://example.org/example",
  );
  assert.deepEqual(p.guests, [friends[0]]);
  assert.ok(p.notes.some((x) => x.includes("amy")));
  assert.ok(!JSON.stringify(p).includes("example.org"));
  assert.deepEqual(
    parse("dgn Amir", { friends: [...friends, ...friends] }).guests,
    [],
  );
});
test("exact local pin only and Malay chill words", () => {
  const pin = { latitude: 3, longitude: 101 };
  const places = [{ label: "SS 15", pin }];
  const p = parse("Bersantai di SS 15 esok jam 8 malam", { places });
  assert.deepEqual(p.pin, pin);
  assert.equal(p.time, "8:00 PM");
  assert.deepEqual(p.vibes, ["chill"]);
  assert.equal(parse("santai di SS", { places }).pin, null);
});

test("dictation commas do not create stops or guests", () => {
  const p = parse("Jom makan kat Pelita esok, pukul 9 malam.");
  assert.equal(p.itinerary.length, 0);
  assert.equal(p.time, "9:00 PM");
  assert.equal(parse("Coffee with Amir, 9pm tomorrow at KLCC").time, "9:00 PM");
});
