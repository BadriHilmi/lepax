import test from "node:test";
import assert from "node:assert/strict";
import {
  confirmDialog,
  errorDialog,
  feedbackQueue,
  planErrorDialog,
  toastDuration,
} from "../utils/feedback.js";
import { pollChange } from "../utils/polls.js";

test("feedback is dismissed in order, ignoring old timeouts and repeated taps", () => {
  const first = { id: 1, message: "One" };
  const second = { id: 2, message: "Two" };
  const push = (queue, item) => feedbackQueue(queue, { type: "push", item });
  const dismiss = (queue, id) => feedbackQueue(queue, { type: "dismiss", id });
  const queue = push(push([], first), second);
  assert.deepEqual(queue, [first, second]);
  assert.equal(dismiss(queue, 2), queue);
  const next = dismiss(queue, 1);
  assert.deepEqual(next, [second]);
  assert.equal(dismiss(next, 1), next);
  assert.deepEqual(dismiss(next, 2), []);
});

test("toasts give actions more time and preserve longer requested durations", () => {
  assert.equal(toastDuration(undefined, false), 3000);
  assert.equal(toastDuration(1500, false), 1500);
  assert.equal(toastDuration(3000, true), 6000);
  assert.equal(toastDuration(10000, true), 10000);
});

test("Retry removes the previous error before an identical failure can recur", async () => {
  let queue = [];
  let attempts = 0;
  const request = () => {
    const item = {
      id: ++attempts,
      ...errorDialog("Search failed", "Try again.", request),
    };
    queue = feedbackQueue(queue, { type: "push", item });
  };
  const dismiss = (id) => {
    queue = feedbackQueue(queue, { type: "dismiss", id });
  };
  request();
  assert.equal(queue[0].confirmText, "Retry");
  assert.equal(queue[0].showCancel, true);
  await confirmDialog(queue[0], dismiss);
  assert.deepEqual(
    queue.map((item) => item.id),
    [2],
  );
  dismiss(2);
  assert.equal(attempts, 2);
  assert.deepEqual(queue, []);
});

test("normal confirmations stay open on failure and dismiss after success", async () => {
  const events = [];
  const dismiss = (id) => events.push(id);
  const item = {
    id: 3,
    onConfirm: async () => {
      throw new Error("No link handler");
    },
  };
  await assert.rejects(confirmDialog(item, dismiss), /No link handler/);
  assert.deepEqual(events, []);
  await confirmDialog(
    {
      ...item,
      onConfirm: async () => {
        await Promise.resolve();
        events.push("opened");
      },
    },
    dismiss,
  );
  assert.deepEqual(events, ["opened", 3]);
  await confirmDialog({ id: 4, type: "info" }, dismiss);
  assert.deepEqual(events, ["opened", 3, 4]);
});

test("plan and poll errors hide service diagnostics and offer retries for network errors", async () => {
  let calls = 0;
  const retry = () => calls++;
  const message = "Firestore internal details";
  const offline = planErrorDialog(
    "Vote failed",
    { code: "unavailable", message },
    retry,
  );
  assert.equal(offline.type, "error");
  assert.doesNotMatch(offline.message, /Firestore/);
  assert.equal(calls, 0);
  await confirmDialog(offline, () => {});
  assert.equal(calls, 1);
  const denied = planErrorDialog(
    "Vote failed",
    { code: "permission-denied", message },
    retry,
  );
  assert.doesNotMatch(denied.message, /Firestore/);
  assert.equal(denied.onRetry, undefined);
});

test("expired poll warnings explain the problem without repeating an invalid vote", () => {
  assert.throws(
    () =>
      pollChange(
        { date: "2020-01-01T12:00:00Z" },
        "user",
        "activityPoll",
        { type: "vote" },
        Date.UTC(2027, 0, 1),
      ),
    (err) => {
      const dialog = planErrorDialog("Vote failed", err, () =>
        assert.fail("unexpected retry"),
      );
      assert.equal(dialog.type, "warning");
      assert.match(dialog.message, /no longer upcoming/);
      assert.equal(dialog.onRetry, undefined);
      return true;
    },
  );
});
