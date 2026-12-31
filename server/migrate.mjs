// Backfill the public directory and handle reservations in a maintenance window.
// Use application default credentials. Never put an admin key in the app.
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";

export async function migrate(db, apply = false) {
  const users = await db.collection("users").get();
  const profiles = new Map(users.docs.map((d) => [d.id, d.data()]));
  const names = new Map();
  const changes = [];
  for (const doc of users.docs) {
    const uid = doc.id;
    const p = doc.data();
    const { username, avatarUrl = "", bio = "" } = p;
    if (!username && !p.friends?.length) continue;
    if (
      typeof username !== "string" ||
      !/^[a-z0-9_]{3,24}$/.test(username) ||
      /^__.*__$/.test(username) ||
      names.has(username) ||
      typeof bio !== "string" ||
      bio.length > 160 ||
      typeof avatarUrl !== "string" ||
      avatarUrl.length > 512 ||
      (avatarUrl &&
        avatarUrl !== "avatar:" + uid &&
        !/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[^?#]+$/.test(
          avatarUrl,
        ) &&
        !/^https:\/\/api\.dicebear\.com\/7\.x\/pixel-art\/svg\?seed=[a-zA-Z0-9_-]+$/.test(
          avatarUrl,
        )) ||
      (p.uid && p.uid !== uid) ||
      !Array.isArray(p.friends ?? [])
    )
      throw new Error(
        "Resolve invalid or duplicate profile before rollout: " + uid,
      );
    names.set(username, uid);
    for (const peer of p.friends ?? []) {
      if (peer === uid || !profiles.get(peer)?.friends?.includes(uid))
        throw new Error("Review unmatched friendship before rollout: " + uid);
    }
    const claim = db.collection("usernames").doc(username);
    const card = db.collection("publicProfiles").doc(uid);
    const [existing, current] = await db.getAll(claim, card);
    if (existing.exists && existing.data().uid !== uid)
      throw new Error("Resolve a conflicting username reservation for " + uid);
    const fields = { uid, username, avatarUrl, bio };
    if (!existing.exists) changes.push((batch) => batch.create(claim, { uid }));
    if (current.exists && !isDeepStrictEqual(current.data(), fields))
      throw new Error("Resolve a conflicting directory card for " + uid);
    if (!current.exists) changes.push((batch) => batch.create(card, fields));
    if (
      !p.uid ||
      p.bio === undefined ||
      p.avatarUrl === undefined ||
      !p.friends
    )
      changes.push((batch) =>
        batch.update(
          doc.ref,
          { ...fields, friends: p.friends ?? [] },
          { lastUpdateTime: doc.updateTime },
        ),
      );
    if (
      Number.isSafeInteger(p.freeUntil) &&
      p.freeUntil > Date.now() &&
      typeof p.freeStatus === "string" &&
      p.freeStatus.length <= 60
    ) {
      const status = db.collection("availability").doc(uid);
      if (!(await status.get()).exists)
        changes.push((batch) =>
          batch.create(status, {
            uid,
            freeStatus: p.freeStatus,
            freeUntil: p.freeUntil,
          }),
        );
    }
  }
  if (apply) {
    for (let i = 0; i < changes.length; i += 400) {
      const batch = db.batch();
      for (const change of changes.slice(i, i + 400)) change(batch);
      await batch.commit();
    }
  }
  return { profiles: names.size, writes: changes.length, applied: apply };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Set FIREBASE_PROJECT_ID explicitly");
  const apply = process.argv[2] === "--apply";
  if (apply && process.argv[3] !== projectId)
    throw new Error("Confirm the destination project ID");
  const app = initializeApp({ projectId });
  try {
    console.log(projectId, await migrate(getFirestore(app), apply));
  } finally {
    await deleteApp(app);
  }
}
