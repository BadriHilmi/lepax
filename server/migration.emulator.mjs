import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { migrate } from "./migrate.mjs";

if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:18080")
  throw new Error("This test requires the local demo emulator");
const app = initializeApp({ projectId: "demo-lepax" });
const db = getFirestore(app);
try {
  const ref = db.doc("users/legacy");
  const avatarUrl = "https://api.dicebear.com/7.x/pixel-art/svg?seed=old_profile";
  await ref.set({
    username: "legacy",
    avatarUrl,
    email: "private@example.com",
    friends: [],
  });
  const card = db.doc("publicProfiles/legacy");
  assert.ok((await migrate(db)).writes >= 2);
  assert.equal((await card.get()).exists, false);
  await migrate(db, true);
  assert.deepEqual((await card.get()).data(), {
    uid: "legacy",
    username: "legacy",
    bio: "",
    avatarUrl,
  });
  assert.equal((await db.doc("usernames/legacy").get()).data().uid, "legacy");
  assert.equal((await migrate(db, true)).writes, 0);
  const other = db.doc("users/unsupported");
  await other.set({ username: "unsupported", avatarUrl: avatarUrl + "&extra=true" });
  await assert.rejects(migrate(db, true), /invalid or duplicate/);
  assert.equal((await db.doc("publicProfiles/unsupported").get()).exists, false);
  await other.update({ avatarUrl: "" });
  await db.doc("users/conflict").set({ username: "legacy", friends: [] });
  await assert.rejects(migrate(db, true), /conflicting username reservation/);
  assert.equal((await db.doc("publicProfiles/conflict").get()).exists, false);
  await db.doc("users/conflict").set({ username: "colliding", friends: [] });
  await db.doc("users/another").set({ username: "colliding", friends: [] });
  await assert.rejects(migrate(db, true), /duplicate/);
  console.log(
    "Demo migration, privacy, idempotency and conflict checks passed.",
  );
} finally {
  await deleteApp(app);
}
