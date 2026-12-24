// Uses only the local demo project. Run with the emulators described in Readme.
import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  signInWithEmailAndPassword,
} from "firebase/auth";
import {
  getFirestore,
  getDocs,
  query,
  collection,
  where,
  updateDoc,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  terminate,
} from "firebase/firestore";
import {
  available,
  finishProfile,
  respondToFriend,
  atomicAccounts,
} from "../firebase/accounts.js";

import { savePlan, rsvp, sendNudges } from "../firebase/plans.js";
import { planLists } from "../utils/plans.js";

const suffix = Date.now();
const clients = [];
async function account(name) {
  const app = initializeApp(
    { projectId: "demo-lepax", apiKey: "demo-only" },
    name,
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:19099", {
    disableWarnings: true,
  });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 18080);
  clients.push({ app, db });
  const email = name + suffix + "@example.com";
  const password = "Example!123";
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(user);
  await signOut(auth);
  await sendPasswordResetEmail(auth, email);
  await signInWithEmailAndPassword(auth, email, password);
  assert.equal((await getDoc(doc(db, "users", user.uid))).exists(), false);
  await finishProfile(db, user.uid, name + suffix);
  const profile = (await getDoc(doc(db, "users", user.uid))).data();
  assert.equal(profile.username, name + suffix);
  assert.equal(profile.email, undefined);
  return { uid: user.uid, db };
}

try {
  const a = await account("amir");
  const b = await account("ali");
  assert.equal(await available(b.db, "amir" + suffix, b.uid), false);
  const id = [a.uid, b.uid].sort().join(":");
  const req = { fromUid: a.uid, toUid: b.uid, status: "pending" };
  const ref = doc(a.db, "friendRequests", id);
  await setDoc(ref, req);
  await respondToFriend(b.db, b.uid, { ...req, id }, false);
  assert.equal((await getDoc(ref)).data().status, "declined");
  await setDoc(ref, req);
  await respondToFriend(b.db, b.uid, { ...req, id }, true);
  await respondToFriend(b.db, b.uid, { ...req, id }, true);
  assert.equal((await getDoc(ref)).data().status, "accepted");
  assert.deepEqual((await getDoc(doc(a.db, "users", a.uid))).data().friends, [
    b.uid,
  ]);
  assert.deepEqual((await getDoc(doc(b.db, "users", b.uid))).data().friends, [
    a.uid,
  ]);
  const profile = { uid: a.uid, username: "amir" + suffix };
  const values = {
    title: "Test game",
    location: "Discord",
    mode: "online",
    visibility: "private",
    invited: [b.uid],
    date: new Date(Date.now() + 86400000),
    itinerary: [],
    vibes: ["gaming"],
    capacity: 2,
  };
  const planId = await savePlan(a.db, profile, values, { draft: true });
  const planRef = doc(a.db, "plans", planId);
  const getInvites = async () => {
    const rows = await getDocs(
      query(
        collection(b.db, "plans"),
        where("invited", "array-contains", b.uid),
      ),
    );
    return planLists(
      rows.docs.map((d) => ({ ...d.data(), id: d.id })),
      b.uid,
      [],
      Date.now(),
    );
  };
  assert.equal((await getInvites()).invited.length, 0);
  await savePlan(a.db, profile, values, { editId: planId });
  assert.equal((await getInvites()).invited[0].id, planId);
  await rsvp(b.db, planId, b.uid, "maybe");
  assert.equal((await getInvites()).maybe.length, 1);
  await rsvp(b.db, planId, b.uid, "going");
  assert.equal((await getInvites()).invited.length, 0);
  assert.equal((await getInvites()).upcoming[0].id, planId);
  await assert.rejects(
    savePlan(a.db, profile, { ...values, capacity: 1 }, { editId: planId }),
    /limit/,
  );
  await savePlan(
    a.db,
    profile,
    { ...values, title: "Changed" },
    { editId: planId },
  );
  assert.deepEqual((await getDoc(planRef)).data().joinedBy, [a.uid, b.uid]);
  await rsvp(b.db, planId, b.uid, "no");
  assert.equal((await getInvites()).invited.length, 0);
  await savePlan(a.db, profile, { ...values, capacity: 1 }, { editId: planId });
  await assert.rejects(rsvp(b.db, planId, b.uid, "going"), /full/);
  const source = { planId, hostUsername: profile.username };
  const copyId = await savePlan(
    b.db,
    { uid: b.uid, username: "ali" + suffix },
    { ...values, invited: [] },
    { source, draft: true },
  );
  assert.equal((await getDoc(planRef)).data().forks, 0);
  await savePlan(
    b.db,
    { uid: b.uid, username: "ali" + suffix },
    { ...values, invited: [] },
    { source, editId: copyId },
  );
  assert.equal((await getDoc(planRef)).data().forks, 1);
  await updateDoc(doc(b.db, "users", b.uid), {
    freeUntil: Date.now() + 3600000,
    freeStatus: "Coffee?",
  });
  await sendNudges(a.db, profile, [b.uid, b.uid], "Jom?");
  const nudges = await getDocs(
    query(collection(b.db, "nudges"), where("toUid", "==", b.uid)),
  );
  assert.equal(nudges.size, 1);
  await updateDoc(nudges.docs[0].ref, {
    response: "yes",
    read: true,
    seen: false,
  });
  const replies = await getDocs(
    query(collection(a.db, "nudges"), where("fromUid", "==", a.uid)),
  );
  assert.equal(replies.docs[0].data().response, "yes");
  await updateDoc(replies.docs[0].ref, { seen: true });
  console.log(
    "Invitations, RSVP, editing, capacity, copy publishing and nudge replies passed.",
  );
  if (atomicAccounts) {
    const claims = await Promise.allSettled(
      ["a", "b"].map(async (name) => {
        const c = clients[name === "a" ? 0 : 1];
        const { user } = await createUserWithEmailAndPassword(
          getAuth(c.app),
          name + suffix + "@example.org",
          "Example!123",
        );
        await finishProfile(c.db, user.uid, "same" + suffix);
      }),
    );
    assert.equal(claims.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      claims.find((r) => r.status === "rejected").reason.code,
      "name-taken",
    );
  }
  console.log(
    "Emulator account and friendship flows passed. Atomic writes:",
    atomicAccounts,
  );
} finally {
  for (const { app, db } of clients) {
    await terminate(db);
    await deleteApp(app);
  }
}
