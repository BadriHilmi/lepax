import test from "node:test";
import assert from "node:assert/strict";
import {
  activityResult,
  canVote,
  openTopics,
  parsePollHours,
  pollDeadline,
  remainingTime,
  pollChange,
  pollEdits,
  tally,
} from "../utils/polls.js";
const now = Date.UTC(2027, 0, 1);
const hour = 3600000;
const host = "a";
const plan = {
  hostId: host,
  mode: "inPerson",
  location: "KLCC",
  locationCoord: { latitude: 3, longitude: 101 },
  date: new Date(now + 10 * hour).toISOString(),
  invited: ["b"],
  joinedBy: ["a", "c"],
  maybeBy: ["d"],
};
const start = (options) => ({ type: "start", options, id: "test" });
const vote = (index) => ({ type: "vote", id: "test", index });
const confirm = (index) => ({ type: "confirm", id: "test", index });
const apply = (p, uid, action, topic = "activityPoll") => ({
  ...p,
  ...pollChange(p, uid, topic, action, now),
});
const activities = [{ label: " Futsal " }, { label: "Badminton" }];
const active = apply(plan, host, start(activities));
test("per-poll timers expire independently at the exact cutoff", () => {
  const p = apply(
    active,
    host,
    { ...start(activities), hours: 2 },
    "placePoll",
  );
  assert.equal(pollDeadline(p, p.activityPoll), now + hour);
  assert.deepEqual(openTopics(p, now + hour - 1), [
    "placePoll",
    "activityPoll",
  ]);
  assert.deepEqual(openTopics(p, now + hour), ["placePoll"]);
  assert.deepEqual(openTopics(p, now + 2 * hour), []);
  assert.equal(remainingTime(2 * hour), "2:00:00");
  assert.equal(remainingTime(1), "00:01");
  assert.equal(remainingTime(-1), "00:00");
});
test("custom duration accepts whole hours and respects the plan cutoff", () => {
  for (const hours of [1, 2, 3, 6, 24, 48]) {
    assert.equal(parsePollHours(String(hours)), hours);
    const p = apply(plan, host, { ...start(activities), hours });
    const cutoff = now + Math.min(hours, 10) * hour;
    assert.equal(pollDeadline(p, p.activityPoll), cutoff);
    assert.deepEqual(openTopics(p, cutoff - 1), ["activityPoll"]);
    assert.deepEqual(openTopics(p, cutoff), []);
  }
  for (const text of [
    "",
    "0",
    "-1",
    "1.5",
    "2h",
    "1e3",
    " ",
    "9007199254740992",
  ])
    assert.equal(parsePollHours(text), null);
  for (const hours of [null, 0, -1, 1.5, NaN, Infinity, "3"])
    assert.throws(
      () => apply(plan, host, { ...start(activities), hours }),
      /whole number/,
    );
});
test("closing blocks new and changed votes but still permits confirming a result", () => {
  const p = apply(active, "b", vote(1));
  for (const uid of [host, "b"]) {
    for (const index of [0, null])
      assert.throws(
        () => pollChange(p, uid, "activityPoll", vote(index), now + hour),
        /closed/,
      );
  }
  const decision = pollChange(p, host, "activityPoll", confirm(1), now + hour);
  assert.equal(activityResult(decision), "Badminton");
});
test("server timestamps, earlier plan times and legacy polls use the right cutoff", () => {
  const poll = {
    ...active.activityPoll,
    startedAt: { toMillis: () => now + 5000 },
  };
  assert.equal(pollDeadline(plan, poll), now + hour + 5000);
  assert.equal(
    pollDeadline({ ...plan, date: new Date(now + 10000).toISOString() }, poll),
    now + 10000,
  );
  assert.equal(pollDeadline(plan, {}), Date.parse(plan.date));
});
test("only upcoming published plans can start a poll with 2–5 unique choices", () => {
  for (const date of ["", new Date(now).toISOString()])
    assert.throws(
      () => apply({ ...plan, date }, host, start(activities)),
      /upcoming/,
    );
  for (const rows of [[], activities.slice(0, 1), Array(6).fill(activities[0])])
    assert.throws(() => apply(plan, host, start(rows)), /2 to 5/);
  assert.throws(
    () => apply(plan, host, start([...activities, { label: "futsal" }])),
    /already/,
  );
  assert.throws(
    () =>
      apply(plan, host, start([{ at: now }, { at: now + hour }]), "datePoll"),
    /future/,
  );
  assert.throws(() => apply(active, host, start(activities)), /exists/);
  assert.deepEqual(openTopics(active, now), ["activityPoll"]);
  assert.deepEqual(openTopics(active, now + 11 * hour), []);
});
test("invitees can vote before joining, change their mind or withdraw", () => {
  for (const uid of ["a", "b", "c", "d"]) assert.ok(canVote(plan, uid));
  assert.throws(() => apply(active, "e", vote(0)), /RSVP/);
  const first = apply(active, "b", vote(0));
  const second = apply(first, "b", vote(1));
  assert.deepEqual(tally(second, "activityPoll", now).counts, [0, 1]);
  assert.deepEqual(
    tally({ ...second, invited: [] }, "activityPoll", now).counts,
    [0, 0],
  );
  assert.deepEqual(apply(second, "b", vote(null)).activityPoll.votes, {});
  assert.throws(() => apply(first, "b", vote(2)), /available/);
  assert.throws(() => apply(first, "b", { ...vote(1), id: "old" }), /changed/);
});
test("only a host can confirm a leader, break ties or cancel", () => {
  assert.throws(() => apply(active, host, confirm(0)), /changed/);
  const first = apply(active, "b", vote(0));
  assert.throws(() => apply(first, "b", confirm(0)), /host/);
  assert.throws(() => apply(first, host, confirm(1)), /changed/);
  const tie = apply(first, "c", vote(1));
  assert.deepEqual(tally(tie, "activityPoll", now).leaders, [0, 1]);
  const done = apply(tie, host, confirm(0));
  assert.equal(activityResult(done), "Futsal");
  assert.equal(done.activityPoll.votes, undefined);
  assert.deepEqual(tally(done, "activityPoll", now).counts, [1, 1]);
  assert.throws(() => apply(done, "b", vote(1)), /closed/);
  const remove = { type: "remove", id: "test" };
  assert.throws(() => apply(tie, "c", remove), /host/);
  assert.equal(apply(tie, host, remove).activityPoll, null);
});
test("the winning place replaces stale pins or links", () => {
  const pin = { latitude: 3.11, longitude: 101.1 };
  for (const target of [{ label: "Cafe", pin }, { label: "Market" }]) {
    const p = apply(
      plan,
      host,
      start([{ label: "KLCC" }, target]),
      "placePoll",
    );
    const done = apply(
      apply(p, "c", vote(1), "placePoll"),
      host,
      confirm(1),
      "placePoll",
    );
    assert.equal(done.location, target.label);
    assert.deepEqual(done.locationCoord, target.pin ?? null);
  }
  const online = {
    ...plan,
    mode: "online",
    location: "Zoom",
    link: "https://example.com",
  };
  const p = apply(
    online,
    host,
    start([{ label: "Zoom" }, { label: "Discord" }]),
    "placePoll",
  );
  assert.equal(
    apply(apply(p, "b", vote(1), "placePoll"), host, confirm(1), "placePoll")
      .link,
    "",
  );
});
test("date results skip expired options and update the voting cutoff for other topics", () => {
  const p = apply(
    active,
    host,
    start([{ at: now + hour }, { at: now + 2 * hour }]),
    "datePoll",
  );
  const both = apply(
    apply(p, "b", vote(0), "datePoll"),
    "d",
    vote(1),
    "datePoll",
  );
  assert.deepEqual(tally(both, "datePoll", now + hour).leaders, [1]);
  assert.throws(
    () => pollChange(both, host, "datePoll", confirm(0), now + hour),
    /changed/,
  );
  const done = apply(both, host, confirm(1), "datePoll");
  assert.equal(done.pollEnd, now + 2 * hour);
  assert.equal(Date.parse(done.date), done.pollEnd);
  assert.deepEqual(openTopics(done, now), ["activityPoll"]);
});
test("manual edits preserve votes and never contradict a meeting place poll", () => {
  const p = apply(
    active,
    host,
    start([{ label: "KLCC" }, { label: "Pavilion" }]),
    "placePoll",
  );
  assert.deepEqual(pollEdits(p, { ...p, title: "New title" }), {
    pollEnd: Date.parse(plan.date),
  });
  assert.throws(() => pollEdits(p, { ...p, location: "Subang" }), /cancel/);
  const done = apply(
    apply(p, "b", vote(1), "placePoll"),
    host,
    confirm(1),
    "placePoll",
  );
  assert.equal(
    pollEdits(done, { ...done, location: "Subang" }).placePoll,
    null,
  );
  assert.throws(() => pollEdits(done, plan, plan), /while you were editing/);
});
