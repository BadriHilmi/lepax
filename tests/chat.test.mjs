import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import {
  ALL_REACTIONS,
  quickReactions,
  reactionPosition,
  canChat,
  chatBottomInset,
  chatPreview,
  messageCursor,
  messageText,
  reactionSummary,
  roomKey,
} from "../utils/chat.js";

test("chat lifts the composer only by the keyboard overlap left by Android", () => {
  // The keyboard starts at row 817 of the 1356-high screen.
  const keyboard = { screenY: 817, height: 515 };
  assert.equal(chatBottomInset(1356, 1356, 24, keyboard), 539);
  assert.equal(chatBottomInset(817, 1356, 24, keyboard), 0);
  assert.equal(chatBottomInset(1000, 1356, 24, keyboard), 183);
  assert.equal(chatBottomInset(800, 1356, 24, keyboard), 0);
});

test("safe area updates that already include the keyboard never double its height", () => {
  const keyboard = { screenY: 511.781, height: 275 };
  assert.equal(chatBottomInset(811, 811, 299.22, keyboard), 299.22);
  assert.equal(chatBottomInset(811, 811, 299, { height: 275 }), 299);
  assert.equal(
    chatBottomInset(512, 811, 299, { screenY: 512, height: 275 }),
    0,
  );
});

test("chat follows keyboard height changes and restores the navigation area on hide", () => {
  const inset = (keyboard) => chatBottomInset(800, 800, 24, keyboard);
  assert.equal(inset({ screenY: 510, height: 266 }), 290);
  assert.equal(inset({ screenY: 420, height: 356 }), 380);
  assert.equal(inset({ screenY: 800, height: 356 }), 380);
  assert.equal(inset({ height: 356 }), 380);
  assert.equal(inset(null), 24);
  assert.equal(chatBottomInset(776, 800, 24, null), 0);
});
import { createChatPreviews } from "../utils/chatPreviews.js";

const plan = {
  id: "game",
  hostId: "host",
  joinedBy: ["going"],
  invited: ["invited"],
  maybeBy: ["maybe"],
  date: "2027-01-01",
  createdAt: { seconds: 1, nanoseconds: 0, toMillis: () => 1000 },
};

test("only hosts and Going members have a chat entry on published plans", () => {
  for (const uid of ["host", "going"]) assert.equal(canChat(plan, uid), true);
  for (const uid of ["invited", "maybe", "stranger", null])
    assert.equal(canChat(plan, uid), false);
  assert.equal(canChat({ ...plan, date: "" }, "host"), false);
  assert.equal(canChat({ ...plan, createdAt: null }, "host"), false);
  assert.equal(canChat(null, "going"), false);
});

const row = {
  id: "a",
  senderId: "host",
  username: "amir",
  text: " Jom!\n  Kat mana? 👋 ",
  createdAt: { seconds: 12, nanoseconds: 1000 },
};

test("previews collapse whitespace and only flag other senders after loading the marker", () => {
  assert.equal(chatPreview(null, "going", null), null);
  assert.equal(chatPreview(row, "going", undefined).unread, false);
  assert.deepEqual(chatPreview(row, "going", null), {
    sender: "@amir",
    text: "Jom! Kat mana? 👋",
    unread: true,
  });
  assert.equal(chatPreview(row, "host", null).sender, "You");
  assert.equal(chatPreview(row, "host", null).unread, false);
});

test("read markers follow timestamp precision and Firestore's document ID tiebreak", () => {
  const seen = messageCursor(row);
  assert.equal(chatPreview(row, "going", seen).unread, false);
  assert.equal(chatPreview({ ...row, id: "b" }, "going", seen).unread, true);
  assert.equal(
    chatPreview(
      { ...row, createdAt: { seconds: 12, nanoseconds: 2000 } },
      "going",
      seen,
    ).unread,
    true,
  );
  assert.equal(
    chatPreview(
      { ...row, createdAt: { seconds: 9, nanoseconds: 999000000 } },
      "going",
      seen,
    ).unread,
    false,
  );
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("reaction chips group members and highlight only my reaction without an unread event", () => {
  const reacted = {
    ...row,
    reactions: { host: "like", going: "like", third: "fire" },
  };
  assert.deepEqual(
    reactionSummary(reacted, "going").map(({ key, count, mine }) => [
      key,
      count,
      mine,
    ]),
    [
      ["like", 2, true],
      ["fire", 1, false],
    ],
  );
  assert.deepEqual(reactionSummary(row, "going"), []);
  assert.equal(chatPreview(reacted, "going", messageCursor(row)).unread, false);
});

test("the picker preserves all persisted emoji IDs, including legacy keys", () => {
  const catalog = ALL_REACTIONS.filter(({ key }) => typeof key === "number");
  assert.equal(catalog.length, 3957);
  assert.equal(
    new Set(ALL_REACTIONS.map((item) => item.emoji)).size,
    ALL_REACTIONS.length,
  );
  const glyphs = catalog.map((item) => item.emoji);
  // Existing IDs must still resolve to the same emoji if the catalog grows.
  assert.equal(
    createHash("sha256")
      .update(JSON.stringify(glyphs.slice(0, 3957)))
      .digest("hex"),
    "893b35451420de501e4498cb43ec358eea5f4638569461b9a0398e294c838de4",
  );
  assert.equal(ALL_REACTIONS.find((item) => item.emoji === "❤️").key, "love");
  for (const emoji of ["🇲🇾", "🫶🏽", "👨‍👩‍👧‍👦", "🎉"]) {
    const { key } = catalog.find((item) => item.emoji === emoji);
    assert.equal(quickReactions(key).at(-1).emoji, emoji);
    const message = {
      reactions: { a: key, b: key, c: "like", d: 3958, e: "1" },
    };
    const summary = reactionSummary(message, "a");
    assert.equal(summary.length, 2);
    assert.deepEqual(summary[0], { ...catalog[key - 1], mine: true, count: 2 });
  }
});

test("reaction bar stays near the selected bubble and inside the visible thread", () => {
  const frame = { width: 410, height: 560 };
  const top = { x: 12, y: 4, width: 70, height: 48 };
  assert.deepEqual(reactionPosition(frame, top, false, false), {
    left: 12,
    top: 60,
    width: 348,
    height: 56,
  });
  const bottom = { ...top, x: 328, y: 510 };
  assert.deepEqual(reactionPosition(frame, bottom, true, false), {
    left: 50,
    top: 446,
    width: 348,
    height: 56,
  });
  const small = { width: 320, height: 184 };
  assert.deepEqual(
    reactionPosition(small, { ...top, height: 580 }, false, true),
    { left: 8, top: 0, width: 304, height: 184 },
  );
});

test("deleted previews never show the old text or flag the deletion as unread", () => {
  const deleted = { ...row, reactions: { going: "like" }, deletedAt: {} };
  assert.deepEqual(reactionSummary(deleted, "going"), []);
  assert.deepEqual(chatPreview(deleted, "going", null), {
    sender: "@amir",
    text: "Message deleted",
    unread: false,
  });
});

test("reading an older bubble cannot clear a newer preview", async () => {
  let deliver, preview;
  const store = createChatPreviews(
    "going",
    { getItem: async () => null, setItem: async () => {} },
    (_, cb) => {
      deliver = cb;
      return () => {};
    },
    (_, value) => (preview = value),
  );
  const close = store.watch(plan);
  await flush();
  const newer = { ...row, id: "b", text: "OTW" };
  deliver(newer);
  store.markRead(roomKey(plan), row);
  assert.equal(preview.text, "OTW");
  assert.equal(preview.unread, true);
  store.markRead(roomKey(plan), newer);
  assert.equal(preview.unread, false);
  deliver(null);
  assert.equal(preview, null);
  close();
});

test("shared listeners stop with the last viewer and ignore late results", async () => {
  let stops = 0;
  const callbacks = [];
  const storage = { getItem: async () => null };
  let preview;
  const store = createChatPreviews(
    "going",
    storage,
    (_, cb) => {
      callbacks.push(cb);
      return () => stops++;
    },
    (_, value) => (preview = value),
  );
  const closeCard = store.watch(plan);
  const closeDetails = store.watch(plan);
  assert.equal(callbacks.length, 1);
  callbacks[0](row);
  await flush();
  assert.equal(preview.unread, true);
  closeCard();
  assert.equal(stops, 0);
  closeDetails();
  assert.equal(stops, 1);
  assert.equal(preview, null);
  const stop = store.watch(plan);
  callbacks[0](row);
  await flush();
  assert.equal(preview, null);
  stop();
});

test("only read cursors persist, scoped to the account and plan creation time", async () => {
  const disk = new Map();
  const storage = {
    getItem: async (key) => disk.get(key) ?? null,
    setItem: async (key, value) => disk.set(key, value),
  };
  let preview;
  const open = (uid) =>
    createChatPreviews(
      uid,
      storage,
      (_, cb) => {
        cb(row);
        return () => {};
      },
      (_, value) => (preview = value),
    );
  const store = open("going");
  const stop = store.watch(plan);
  store.markRead(roomKey(plan), row);
  store.markRead(roomKey(plan), { ...row, id: "0" });
  await flush();
  assert.equal(preview.unread, false);
  assert.deepEqual([...disk.values()], [messageCursor(row)]);
  stop();
  for (const [account, current, unread] of [
    ["going", plan, false],
    ["another", plan, true],
    ["going", { ...plan, createdAt: { seconds: 2, nanoseconds: 0 } }, true],
  ]) {
    const close = open(account).watch(current);
    await flush();
    assert.equal(preview.unread, unread);
    close();
  }
});

test("chat preserves multiline text and emoji, refusing empty and oversized input", () => {
  assert.equal(messageText("  Jom!\nKat mana? 👋  "), "Jom!\nKat mana? 👋");
  assert.equal(messageText("x".repeat(500)).length, 500);
  for (const value of ["", " \n\t", "\u200B", "x".repeat(501), null])
    assert.equal(messageText(value), "");
});
