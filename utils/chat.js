import { reactionEmoji } from "../constants/reactionEmoji.js";

export const MESSAGE_LIMIT = 500;
export const CHAT_WINDOW = 50;

// The chat modal starts at the top of the screen. Android can shrink the
// modal, cover it with the IME, or do a little of both during a transition.
export function chatBottomInset(
  roomHeight,
  screenHeight,
  safeBottom,
  keyboard,
) {
  const safeEdge = screenHeight - safeBottom;
  if (!roomHeight) return safeBottom;
  if (!keyboard?.height) return Math.max(0, roomHeight - safeEdge);
  // Some Android windows already include the IME in the safe area. The
  // two edges can differ by a fraction of a pixel. Never stack the insets.
  const keyboardTop =
    keyboard.screenY > 0 && keyboard.screenY < screenHeight
      ? keyboard.screenY
      : safeBottom >= keyboard.height
        ? safeEdge
        : safeEdge - keyboard.height;
  return Math.max(0, roomHeight - Math.min(safeEdge, keyboardTop));
}

export const REACTIONS = [
  { key: "like", emoji: "👍", label: "Like" },
  { key: "love", emoji: "❤️", label: "Love" },
  { key: "laugh", emoji: "😂", label: "Laugh" },
  { key: "fire", emoji: "🔥", label: "Fire" },
  { key: "sad", emoji: "😢", label: "Sad" },
  { key: "wow", emoji: "😮", label: "Wow" },
];

// Keep existing keys for the six shortcuts, including when selected via search.
export const ALL_REACTIONS = [
  ...REACTIONS,
  ...reactionEmoji.map(([emoji, label], index) => ({
    key: index + 1,
    emoji,
    label,
  })),
];
const byKey = new Map(ALL_REACTIONS.map((item) => [item.key, item]));

export function quickReactions(key) {
  const current = byKey.get(key);
  return current && typeof key === "number"
    ? [...REACTIONS.slice(0, -1), current]
    : REACTIONS;
}

export function reactionSummary(row, uid) {
  if (row.deletedAt) return [];
  const counts = new Map();
  for (const key of Object.values(row.reactions ?? {})) {
    if (byKey.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts, ([key, count]) => ({
    ...byKey.get(key),
    count,
    mine: row.reactions?.[uid] === key,
  }));
}

export function reactionPosition(frame, bubble, outgoing, expanded) {
  const width = Math.min(348, frame.width - 16);
  const height = Math.min(expanded ? 284 : 56, frame.height);
  const edge = outgoing ? bubble.x + bubble.width - width : bubble.x;
  const above = bubble.y - height - 8;
  const below = bubble.y + bubble.height + 8;
  const top = above >= 0 || bubble.y > frame.height - below ? above : below;
  return {
    width,
    height,
    left: Math.max(8, Math.min(edge, frame.width - width - 8)),
    top: Math.max(0, Math.min(top, frame.height - height)),
  };
}

export function canChat(plan, uid) {
  return !!(
    uid &&
    plan?.date &&
    plan.createdAt?.toMillis &&
    (plan.hostId === uid || plan.joinedBy?.includes(uid))
  );
}

export function messageText(value) {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (text.length > MESSAGE_LIMIT || !/[^\s\u200b-\u200f\u2060]/.test(text))
    return "";
  return text;
}

// Firestore orders equal timestamps by document ID. Keep that precision even
// when several messages arrive in the same millisecond.
function stamp(timestamp) {
  return (
    String(timestamp.seconds).padStart(12, "0") +
    "." +
    String(timestamp.nanoseconds).padStart(9, "0")
  );
}

export function roomKey(plan) {
  return plan.id + ":" + stamp(plan.createdAt);
}

export function messageCursor(row) {
  return row?.createdAt ? stamp(row.createdAt) + ":" + row.id : "";
}

export function chatPreview(row, uid, seen) {
  if (!row?.createdAt) return null;
  const mine = row.senderId === uid;
  return {
    sender: mine ? "You" : "@" + row.username,
    text: row.deletedAt
      ? "Message deleted"
      : row.text.replace(/\s+/g, " ").trim(),
    unread:
      !row.deletedAt &&
      !mine &&
      seen !== undefined &&
      messageCursor(row) > (seen || ""),
  };
}
