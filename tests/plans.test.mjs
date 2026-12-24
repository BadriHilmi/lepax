import test from "node:test";
import assert from "node:assert/strict";
import {
  chunks,
  countdown,
  distanceKm,
  matchesDay,
  planLists,
} from "../utils/plans.js";
import {
  usernameFor,
  validUsername,
  accountMessage,
} from "../utils/accounts.js";

const now = new Date(2026, 11, 25, 15).getTime();
const date = (hours) => new Date(now + hours * 3600000).toISOString();
const plan = (id, hostId, visibility, hours, joinedBy = []) => ({
  id,
  hostId,
  visibility,
  date: date(hours),
  joinedBy,
});

test("friend feed separates strangers, own private plans and past events", () => {
  const all = [
    plan("a", "me", "private", 1),
    plan("b", "pal", "friends", 2),
    plan("c", "other", "public", 1),
    plan("d", "pal", "public", -1),
    plan("e", "pal", "private", 3),
    plan("f", "me", "public", 4),
  ];
  const lists = planLists(all, "me", ["pal"], now);
  assert.deepEqual(
    lists.friends.map((p) => p.id),
    ["b", "f"],
  );
  assert.deepEqual(
    lists.explore.map((p) => p.id),
    ["c", "f"],
  );
});

test("upcoming uses chronological order across joined and hosted plans with no duplicates", () => {
  const late = plan("later", "pal", "friends", 168, ["me"]);
  const early = plan("first", "me", "private", 24);
  const draft = { id: "draft", hostId: "me", date: "" };
  const past = plan("past", "me", "public", -1);
  const lists = planLists([late, early, draft, late, past], "me", ["pal"], now);
  assert.deepEqual(lists.upcoming, [early, late]);
  assert.deepEqual(lists.drafts, [draft]);
  assert.deepEqual(lists.past, [past]);
});

test("weekend means the upcoming Saturday and Sunday in device time", () => {
  assert.ok(matchesDay(date(1), "Today", now));
  assert.ok(matchesDay(date(24), "Weekend", now));
  assert.ok(matchesDay(date(48), "Weekend", now));
  assert.ok(!matchesDay(date(72), "Weekend", now));
  assert.ok(!matchesDay(date(24 * 8), "Weekend", now));
  assert.equal(countdown(date(2.5), now), "2h 30m");
});

test("missing coordinates do not count as nearby", () => {
  const a = { latitude: 3, longitude: 101 };
  assert.equal(distanceKm(a, null), null);
  assert.equal(distanceKm(a, a), 0);
  assert.ok(distanceKm(a, { ...a, latitude: 4 }) > 110);
});

test("large friend lists retain every unique user", () => {
  const ids = Array.from({ length: 24 }, (_, i) => "friend" + i);
  assert.deepEqual(chunks([...ids, ids[1]]).flat(), ids);
});

test("handles normalize and errors are readable", () => {
  assert.equal(usernameFor(" @Ali_Lepak "), "ali_lepak");
  assert.ok(validUsername("ali_lepak"));
  for (const invalid of ["  ", "me", "a/b", "__a__", "abc def", "x".repeat(25)])
    assert.ok(!validUsername(invalid));
  assert.match(
    accountMessage("auth/invalid-credential"),
    /reset your password/,
  );
});
