import test from "node:test";
import assert from "node:assert/strict";
import { linkOK, makePlan } from "../firebase/plans.js";
import { planLists } from "../utils/plans.js";
import { malaysiaHours } from "../utils/spots.js";

const point = { latitude: 3.1555803, longitude: 101.7147801 };
const details = {
  title: "Game night",
  mode: "online",
  location: "Discord",
  locationCoord: point,
  date: new Date(Date.now() + 86400000),
  invited: ["test1", "test1"],
  visibility: "private",
  vibes: ["gaming", "chill"],
  itinerary: [],
};

test("Discord needs neither map, invite link nor itinerary", () => {
  const plan = makePlan(details);
  assert.equal(plan.locationCoord, null);
  assert.equal(plan.link, "");
  assert.deepEqual(plan.itinerary, []);
  assert.deepEqual(plan.invited, ["test1"]);
  assert.ok(linkOK("https://discord.gg/example"));
  assert.throws(
    () => makePlan({ ...details, link: "not a meeting URL" }),
    /https/,
  );
});

test("in-person plans retain the pin, drop stale online links and keep stop minutes", () => {
  const plan = makePlan({
    ...details,
    mode: "inPerson",
    location: "KLCC Park",
    link: "https://example.com",
    itinerary: [
      { id: "tmp", time: "5:45 PM", activity: " Walk " },
      { activity: " " },
    ],
  });
  assert.deepEqual(plan.locationCoord, point);
  assert.equal(plan.link, "");
  assert.deepEqual(plan.itinerary, [
    { time: "5:45 PM", activity: "Walk", location: "" },
  ]);
});

test("unpublished plans keep their audience and date without appearing in invitations", () => {
  const draft = makePlan({ ...details, visibility: "public" }, true);
  assert.equal(draft.visibility, "private");
  assert.equal(draft.date, "");
  assert.equal(draft.draftDate, details.date.toISOString());
  assert.deepEqual(draft.invited, []);
  assert.deepEqual(draft.draftInvited, ["test1"]);
});

test("an invited non-friend can see both samples without joining or exposing them in Explore", () => {
  const samples = [
    { ...makePlan(details), id: "1" },
    {
      ...makePlan({ ...details, mode: "inPerson", location: "KLCC Park" }),
      id: "2",
    },
  ];
  const lists = planLists(samples, "test1", [], Date.now());
  assert.equal(lists.invited.length, 2);
  assert.equal(lists.upcoming.length, 0);
  assert.equal(lists.explore.length, 0);
  assert.equal(planLists(samples, "other", [], Date.now()).invited.length, 0);
});

test("Malaysian venue hours handle overnight and absent schedules", () => {
  const hours = [
    { date: "2026-12-24", timeRanges: [{ start: "18:00", end: "02:00" }] },
  ];
  assert.equal(
    malaysiaHours(hours, Date.parse("2026-12-24T17:00Z")),
    "Open until 02:00",
  );
  assert.equal(
    malaysiaHours(hours, Date.parse("2026-12-24T09:00Z")),
    "Opens at 18:00",
  );
  assert.equal(malaysiaHours(undefined), "");
});
