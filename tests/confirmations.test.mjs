import test from "node:test";
import assert from "node:assert/strict";
import {
  logoutConfirmation,
  discardChanges,
  deletePlanConfirmation,
  hasStopDetails,
  planSaveWarning,
  pollHasChanges,
} from "../utils/confirmations.js";
import { feedbackQueue } from "../utils/feedback.js";
import { pollEdits } from "../utils/polls.js";

test("a single warning covers only the data the plan save would drop", () => {
  const itinerary = [{ activity: "Coffee" }, { activity: "", time: "" }];
  const plan = {
    date: "2027-05-01T10:00Z",
    location: "KLCC",
    datePoll: { winner: 0 },
    placePoll: { winner: 1 },
  };
  const preview = (changes) =>
    planSaveWarning({
      itinerary,
      pollChanges: pollEdits(plan, { ...plan, ...changes }),
    });
  assert.equal(preview({ title: "Kopi" }), "");
  assert.match(preview({ location: "PJ" }), /place or platform/);
  assert.doesNotMatch(preview({ location: "PJ" }), /date poll/);
  assert.match(preview({ date: "2027-05-02T10:00Z" }), /date poll/);
  const message = planSaveWarning({
    itinerary: [{ time: "10:00" }],
    unapplied: true,
  });
  assert.match(message, /Quick Plan/);
  assert.match(message, /without an activity/);
});

test("logout requires explicit confirmation, including when the user has unsaved edits", async () => {
  let calls = 0;
  const signOut = async () => {
    calls++;
  };
  const dialog = logoutConfirmation(signOut, "Unsaved bio");
  assert.equal(dialog.title, "Log out of your account?");
  assert.equal(dialog.message, "Unsaved bio");
  assert.equal(dialog.cancelText, "Cancel");
  assert.equal(dialog.confirmText, "Log out");
  assert.ok(dialog.showCancel && dialog.destructive);
  assert.equal(calls, 0);
  await dialog.onConfirm();
  assert.equal(calls, 1);
});

test("rapid taps show one confirmation and cancelling never runs the action", () => {
  const push = (queue, item) => feedbackQueue(queue, { type: "push", item });
  let calls = 0;
  const make = (id) => ({ id, ...logoutConfirmation(() => calls++) });
  const first = push([], make(1));
  assert.equal(push(first, make(2)), first);
  const next = push(first, {
    id: 3,
    ...discardChanges("Discard edits?", "Unsaved", () => calls++),
  });
  assert.equal(next.length, 2);
  const cancelled = feedbackQueue(next, { type: "dismiss", id: 1 });
  assert.equal(cancelled[0].id, 3);
  assert.equal(calls, 0);
  assert.equal(push(cancelled, make(4)).length, 2);
});

test("private draft deletion and cancellation for all guests describe the right consequences", () => {
  const draft = deletePlanConfirmation({ title: "" }, () => {});
  const published = deletePlanConfirmation(
    { title: "Kopi", date: "2027-01-01" },
    () => {},
  );
  assert.equal(draft.confirmText, "Delete draft");
  assert.match(draft.message, /Untitled draft/);
  assert.equal(published.confirmText, "Cancel plan");
  assert.match(published.message, /Kopi.*everyone/);
  for (const dialog of [
    draft,
    published,
    discardChanges("Discard?", "Editing", () => {}),
  ]) {
    assert.ok(dialog.showCancel && dialog.destructive);
    assert.match(dialog.cancelText, /^Keep/);
  }
});

test("empty itinerary rows need no warning, partially completed ones do", () => {
  assert.equal(
    hasStopDetails({ activity: " ", location: "", time: null }),
    false,
  );
  for (const stop of [
    { activity: "Lunch" },
    { time: "20:00" },
    { location: "KLCC" },
  ])
    assert.equal(hasStopDetails(stop), true);
});

test("untouched poll including prefilled plan options closes immediately", () => {
  for (const initial of [
    [],
    [{ at: 123 }],
    [{ label: "Discord", pin: null }],
  ]) {
    assert.equal(
      pollHasChanges(initial, [...initial], { label: "  " }, ""),
      false,
    );
  }
});

test("poll changes include drafts, timer and changed or removed options", () => {
  const initial = [{ label: "KL" }];
  for (const draft of [
    { at: 123 },
    { label: "Coffee" },
    { pin: { latitude: 3, longitude: 101 } },
  ]) {
    assert.equal(pollHasChanges(initial, initial, draft, ""), true);
  }
  assert.equal(pollHasChanges(initial, initial, {}, "2"), true);
  assert.equal(pollHasChanges(initial, [], {}, ""), true);
  assert.equal(
    pollHasChanges(initial, [...initial, { label: "PJ" }], {}, ""),
    true,
  );
});
