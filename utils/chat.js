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

export function reactionSummary(row, uid) {
  if (row.deletedAt) return [];
  const values = Object.values(row.reactions ?? {});
  return REACTIONS.map((reaction) => ({
    ...reaction,
    mine: row.reactions?.[uid] === reaction.key,
    count: values.filter((value) => value === reaction.key).length,
  })).filter((reaction) => reaction.count > 0);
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
