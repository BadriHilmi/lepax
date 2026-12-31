import {
  arrayUnion,
  doc,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { validUsername } from "../utils/accounts.js";

export async function available(db, name, uid) {
  if (!validUsername(name)) return false;
  const claim = await getDocFromServer(doc(db, "usernames", name));
  return !claim.exists() || claim.data().uid === uid;
}

export async function finishProfile(db, uid, username) {
  if (!validUsername(username)) throw { code: "invalid-username" };
  const ref = doc(db, "users", uid);
  const claim = doc(db, "usernames", username);
  await runTransaction(db, async (tx) => {
    const current = await tx.get(ref);
    if (current.data()?.username?.trim()) return;
    const owner = await tx.get(claim);
    if (owner.exists() && owner.data().uid !== uid)
      throw { code: "name-taken" };
    if (!owner.exists()) tx.set(claim, { uid });
    const fields = { uid, username, bio: "", avatarUrl: "" };
    if (current.exists()) tx.update(ref, fields);
    else tx.set(ref, { ...fields, friends: [], createdAt: serverTimestamp() });
    tx.set(doc(db, "publicProfiles", uid), fields);
  });
}

// Keep the searchable directory free of friendship and availability data.
export async function updateProfile(db, uid, fields) {
  const batch = writeBatch(db);
  batch.update(doc(db, "users", uid), fields);
  batch.update(doc(db, "publicProfiles", uid), fields);
  await batch.commit();
}

export async function saveThumbnail(db, uid, jpeg) {
  const photo = doc(db, "avatars", uid);
  const user = doc(db, "users", uid);
  const avatarUrl = "avatar:" + uid;
  // A transaction fails offline instead of leaving a queued upload behind.
  await runTransaction(db, async (tx) => {
    const profile = await tx.get(user);
    if (profile.data()?.avatarUrl !== avatarUrl) {
      tx.update(user, { avatarUrl });
      tx.update(doc(db, "publicProfiles", uid), { avatarUrl });
    }
    tx.set(photo, { jpeg, updatedAt: serverTimestamp() });
  });
}

export async function setAvailability(db, uid, freeStatus, freeUntil) {
  const batch = writeBatch(db);
  const fields = { freeStatus, freeUntil };
  batch.update(doc(db, "users", uid), fields);
  batch.set(doc(db, "availability", uid), { uid, ...fields });
  await batch.commit();
}

export async function respondToFriend(db, uid, req, accept) {
  const request = doc(db, "friendRequests", req.id);
  await runTransaction(db, async (tx) => {
    const row = (await tx.get(request)).data();
    if (
      row?.status !== "pending" ||
      row.toUid !== uid ||
      row.fromUid !== req.fromUid
    )
      return;
    if (accept) {
      // The recipient doesn't need read access to the sender's private profile.
      for (const [id, peer] of [
        [uid, row.fromUid],
        [row.fromUid, uid],
      ]) {
        tx.update(doc(db, "users", id), {
          friends: arrayUnion(peer),
          lastFriendRequest: req.id,
        });
      }
    }
    tx.update(request, { status: accept ? "accepted" : "declined" });
  });
}
