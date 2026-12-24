import {
  arrayUnion,
  collection,
  doc,
  getDocsFromServer,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";

// Enable after the accompanying Firestore rules have been deployed.
export const atomicAccounts = process.env.EXPO_PUBLIC_ATOMIC_ACCOUNTS === "1";

export async function available(db, name, uid) {
  const matches = await getDocsFromServer(
    query(collection(db, "users"), where("username", "==", name), limit(2)),
  );
  return matches.docs.every((row) => row.id === uid);
}

export async function finishProfile(db, uid, username) {
  if (!(await available(db, username, uid))) throw { code: "name-taken" };
  const ref = doc(db, "users", uid);
  await runTransaction(db, async (tx) => {
    const current = await tx.get(ref);
    if (current.data()?.username?.trim()) return;
    if (atomicAccounts) {
      const claim = doc(db, "usernames", username);
      const owner = await tx.get(claim);
      if (owner.exists() && owner.data().uid !== uid)
        throw { code: "name-taken" };
      if (!owner.exists()) tx.set(claim, { uid });
    }
    if (current.exists()) tx.update(ref, { uid, username });
    else
      tx.set(ref, {
        uid,
        username,
        bio: "",
        avatarUrl: "",
        friends: [],
        createdAt: serverTimestamp(),
      });
  });
}

export async function respondToFriend(db, uid, req, accept) {
  const request = doc(db, "friendRequests", req.id);
  const mine = doc(db, "users", uid);
  const theirs = doc(db, "users", req.fromUid);
  // Older rules read the recipient's existing profile before allowing
  // the reverse link. Keep the request pending until both links exist.
  if (accept && !atomicAccounts) {
    await runTransaction(db, async (tx) => {
      const row = (await tx.get(request)).data();
      if (
        row?.status !== "pending" ||
        row.toUid !== uid ||
        row.fromUid !== req.fromUid
      )
        return;
      tx.update(mine, { friends: arrayUnion(req.fromUid) });
    });
  }
  await runTransaction(db, async (tx) => {
    const row = (await tx.get(request)).data();
    if (
      row?.status !== "pending" ||
      row.toUid !== uid ||
      row.fromUid !== req.fromUid
    )
      return;
    if (accept) {
      const other = await tx.get(theirs);
      tx.update(mine, { friends: arrayUnion(req.fromUid) });
      if (!other.data()?.friends?.includes(uid))
        tx.update(theirs, { friends: arrayUnion(uid) });
    }
    tx.update(request, { status: accept ? "accepted" : "declined" });
  });
}
