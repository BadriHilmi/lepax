import {
  collection,
  doc,
  deleteField,
  FieldPath,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { canChat, CHAT_WINDOW, messageText } from "../utils/chat.js";

export function latestMessages(db, planId, createdAt, count = CHAT_WINDOW) {
  return query(
    collection(db, "plans", planId, "messages"),
    where("createdAt", ">=", createdAt),
    orderBy("createdAt", "desc"),
    limit(count),
  );
}

export async function sendMessage(
  db,
  plan,
  uid,
  username,
  value,
  replyTo = null,
) {
  const text = messageText(value);
  if (!text) throw new Error("Enter a message of up to 500 characters.");
  const parent = doc(db, "plans", plan.id);
  const message = doc(collection(parent, "messages"));
  // Transactions fail offline instead of queuing a message for later delivery.
  await runTransaction(db, async (tx) => {
    const current = (await tx.get(parent)).data();
    if (!canChat(current, uid) || !current.createdAt.isEqual(plan.createdAt))
      throw new Error("This chat is no longer available.");
    if (replyTo) {
      const target = (await tx.get(doc(parent, "messages", replyTo))).data();
      if (!target || target.deletedAt)
        throw new Error("The original message is no longer available.");
    }
    tx.set(message, {
      senderId: uid,
      username,
      text,
      ...(replyTo ? { replyTo } : {}),
      createdAt: serverTimestamp(),
    });
  });
  return message.id;
}

export function reactToMessage(db, planId, id, uid, reaction) {
  const ref = doc(db, "plans", planId, "messages", id);
  return runTransaction(db, async (tx) => {
    const row = (await tx.get(ref)).data();
    if (!row || row.deletedAt) throw new Error("Message unavailable.");
    tx.update(
      ref,
      new FieldPath("reactions", uid),
      row.reactions?.[uid] === reaction ? deleteField() : reaction,
    );
  });
}

export function removeMessage(db, planId, id, uid) {
  const ref = doc(db, "plans", planId, "messages", id);
  return runTransaction(db, async (tx) => {
    const row = (await tx.get(ref)).data();
    if (!row || row.senderId !== uid)
      throw new Error("You can only delete your own messages.");
    if (row.deletedAt) return;
    tx.update(ref, {
      text: "",
      reactions: deleteField(),
      replyTo: deleteField(),
      deletedAt: serverTimestamp(),
    });
  });
}
