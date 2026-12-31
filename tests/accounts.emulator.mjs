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
  getDocFromServer,
  limit,
  query,
  collection,
  where,
  updateDoc,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  terminate,
  Timestamp,
  serverTimestamp,
} from "firebase/firestore";
import {
  available,
  finishProfile,
  saveThumbnail,
  respondToFriend,
  updateProfile,
  setAvailability,
} from "../firebase/accounts.js";

import { savePlan, rsvp, sendNudges, updatePoll } from "../firebase/plans.js";
import { planLists } from "../utils/plans.js";
import { checkPlanChat } from "./chat.emulator.mjs";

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
  const req = {
    fromUid: a.uid,
    toUid: b.uid,
    status: "pending",
    fromUsername: "amir" + suffix,
    toUsername: "ali" + suffix,
    fromAvatar: "",
    createdAt: serverTimestamp(),
  };
  const ref = doc(a.db, "friendRequests", id);
  await setDoc(ref, req);
  const refuse = (promise) =>
    assert.rejects(promise, { code: "permission-denied" });
  const inbox = await getDocs(
    query(
      collection(b.db, "friendRequests"),
      where("toUid", "==", b.uid),
      where("status", "==", "pending"),
    ),
  );
  assert.equal(inbox.size, 1);
  await refuse(updateDoc(ref, { status: "accepted" }));
  await refuse(
    updateDoc(doc(b.db, "friendRequests", id), { status: "accepted" }),
  );
  await refuse(updateDoc(doc(a.db, "users", a.uid), { friends: [b.uid] }));
  await refuse(
    updateDoc(doc(a.db, "users", a.uid), { username: req.toUsername }),
  );
  await refuse(getDocFromServer(doc(a.db, "users", b.uid)));
  await refuse(getDocs(collection(b.db, "publicProfiles")));
  await updateProfile(a.db, a.uid, { bio: "Coffee" });
  const cards = await getDocs(
    query(
      collection(b.db, "publicProfiles"),
      where("uid", "in", [a.uid]),
      limit(10),
    ),
  );
  assert.deepEqual(cards.docs[0].data(), {
    uid: a.uid,
    username: req.fromUsername,
    bio: "Coffee",
    avatarUrl: "",
  });
  await refuse(updateDoc(doc(a.db, "publicProfiles", a.uid), { friends: [] }));
  await refuse(
    updateProfile(a.db, a.uid, { avatarUrl: "https://example.com/unsafe" }),
  );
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
  await refuse(getDocFromServer(doc(b.db, "plans", planId)));
  assert.equal((await getInvites()).invited.length, 0);
  await savePlan(a.db, profile, values, { editId: planId });
  assert.equal((await getInvites()).invited[0].id, planId);
  const outsider = await account("guest");
  await refuse(getDocFromServer(doc(outsider.db, "plans", planId)));
  await refuse(getDocs(collection(outsider.db, "plans")));
  await refuse(
    sendNudges(
      outsider.db,
      { uid: outsider.uid, username: "guest" + suffix },
      [a.uid],
      "hi",
    ),
  );
  await checkPlanChat(a, b, outsider, profile, values);
  const guestRef = doc(b.db, "plans", planId);
  const alienRef = doc(outsider.db, "plans", planId);
  const denied = (promise) =>
    assert.rejects(promise, { code: "permission-denied" });
  const poll = (u, topic, action) =>
    updatePoll(u.db, planId, u.uid, topic, action);
  for (const [topic, options] of [
    ["datePoll", [2, 3].map((days) => ({ at: Date.now() + days * 86400000 }))],
    ["placePoll", [{ label: "Discord" }, { label: "Zoom" }]],
    ["activityPoll", [{ label: "Games" }, { label: "Movies" }]],
  ]) {
    const hours = { datePoll: 1, placePoll: 2, activityPoll: 6 }[topic];
    if (topic === "activityPoll") {
      for (const invalid of [0, -1, 1.5]) {
        await denied(
          updateDoc(planRef, {
            [topic]: {
              id: "bad",
              hours: invalid,
              startedAt: serverTimestamp(),
              winner: null,
              votes: {},
              options,
            },
          }),
        );
      }
    }
    await poll(a, topic, { type: "start", options, hours });
    const saved = (await getDoc(planRef)).data()[topic];
    const { id } = saved;
    assert.equal(saved.hours, hours);
    assert.ok(saved.startedAt instanceof Timestamp);
    await denied(updateDoc(guestRef, { [topic + ".hours"]: 3 }));
    await denied(updateDoc(planRef, { [topic + ".hours"]: 3 }));
    const vote = (index) => ({ type: "vote", id, index });
    await Promise.all([poll(a, topic, vote(0)), poll(b, topic, vote(1))]);
    assert.deepEqual((await getDoc(planRef)).data()[topic].votes, {
      [a.uid]: 0,
      [b.uid]: 1,
    });
    await denied(updateDoc(guestRef, { [topic + ".votes." + a.uid]: 1 }));
    await denied(updateDoc(guestRef, { [topic + ".votes." + b.uid]: 2 }));
    await denied(updateDoc(guestRef, { [topic + ".winner"]: 0 }));
    await denied(
      updateDoc(alienRef, { [topic + ".votes." + outsider.uid]: 0 }),
    );
    await poll(b, topic, vote(null));
    await poll(b, topic, vote(0));
    await poll(a, topic, { type: "confirm", id, index: 0 });
    const result = (await getDoc(planRef)).data()[topic];
    assert.deepEqual(result.counts, [2, 0]);
    assert.equal(result.winner, 0);
    await denied(updateDoc(guestRef, { [topic + ".votes." + b.uid]: 1 }));
  }
  await denied(updateDoc(guestRef, { hostId: b.uid }));
  // Seed a historic poll to exercise server time without waiting an hour.
  const endedId = "ended-" + suffix;
  const ended = doc(a.db, "plans", endedId);
  await setDoc(ended, {
    ...(await getDoc(planRef)).data(),
    createdAt: serverTimestamp(),
    placePoll: {
      id: "still-running",
      hours: 6,
      startedAt: Timestamp.fromMillis(Date.now() - 4 * 3600000),
      winner: null,
      options: [{ label: "Discord" }, { label: "Zoom" }],
      votes: {},
    },
    activityPoll: {
      id: "expired",
      hours: 3,
      startedAt: Timestamp.fromMillis(Date.now() - 4 * 3600000),
      winner: null,
      options: [{ label: "Movies" }, { label: "Games" }],
      votes: { [b.uid]: 1 },
    },
    invited: [],
    joinedBy: [a.uid, b.uid],
  });
  await updatePoll(b.db, endedId, b.uid, "placePoll", {
    type: "vote",
    id: "still-running",
    index: 1,
  });
  for (const client of [a, b]) {
    await denied(
      updateDoc(doc(client.db, "plans", endedId), {
        ["activityPoll.votes." + client.uid]: 0,
      }),
    );
  }
  await updatePoll(a.db, endedId, a.uid, "activityPoll", {
    type: "confirm",
    id: "expired",
    index: 1,
  });
  assert.equal((await getDoc(ended)).data().activityPoll.winner, 1);
  await updateDoc(ended, { activityPoll: null, placePoll: null });
  console.log(
    "Expired ballots rejected for both host and guest. Confirmation passed.",
  );
  await denied(updateDoc(guestRef, { joinedBy: [b.uid] }));
  await denied(updateDoc(alienRef, { joinedBy: [a.uid, outsider.uid] }));
  const friendsPlan = await savePlan(a.db, profile, {
    ...values,
    invited: [],
    visibility: "friends",
  });
  const circle = (client) =>
    getDocs(
      query(
        collection(client.db, "plans"),
        where("hostId", "in", [a.uid]),
        where("visibility", "==", "friends"),
      ),
    );
  assert.equal((await circle(b)).docs[0].id, friendsPlan);
  await denied(circle(outsider));
  await denied(getDocFromServer(doc(outsider.db, "plans", friendsPlan)));
  await rsvp(b.db, friendsPlan, b.uid, "maybe");
  await denied(rsvp(outsider.db, friendsPlan, outsider.uid, "maybe"));
  const publicPlan = await savePlan(a.db, profile, {
    ...values,
    invited: [],
    visibility: "public",
  });
  for (const [field, op, value] of [
    ["hostId", "==", b.uid],
    ["visibility", "==", "public"],
    ["maybeBy", "array-contains", b.uid],
    ["joinedBy", "array-contains", b.uid],
  ]) {
    await getDocs(query(collection(b.db, "plans"), where(field, op, value)));
  }
  await rsvp(outsider.db, publicPlan, outsider.uid, "going");
  await denied(
    updateDoc(doc(b.db, "plans", publicPlan), {
      joinedBy: [a.uid, outsider.uid, b.uid],
    }),
  );
  console.log(
    "All three polls, concurrent votes, host decisions and guest permissions passed.",
  );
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
  await setAvailability(b.db, b.uid, "Coffee?", Date.now() + 3600000);
  const status = (client) =>
    getDocs(
      query(
        collection(client.db, "availability"),
        where("uid", "in", [b.uid]),
        limit(10),
      ),
    );
  assert.equal((await status(a)).docs[0].data().freeStatus, "Coffee?");
  await denied(status(outsider));
  await sendNudges(a.db, profile, [b.uid, b.uid], "Jom?");
  const nudges = await getDocs(
    query(collection(b.db, "nudges"), where("toUid", "==", b.uid)),
  );
  assert.equal(nudges.size, 1);
  await denied(updateDoc(nudges.docs[0].ref, { message: "Changed" }));
  await denied(
    updateDoc(doc(a.db, "nudges", nudges.docs[0].id), {
      read: true,
      response: "yes",
      seen: false,
    }),
  );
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
  {
    // Exercise the JPEG envelope and size limits without sending a user's photo.
    const jpeg = "/9j/" + "A".repeat(65528) + "/9k=";
    const avatarUrl = "avatar:" + a.uid;
    const photo = doc(a.db, "avatars", a.uid);
    const otherView = doc(b.db, "avatars", a.uid);
    const card = doc(b.db, "publicProfiles", a.uid);
    const record = () => ({ jpeg, updatedAt: serverTimestamp() });
    await denied(setDoc(photo, record()));
    await denied(updateProfile(a.db, a.uid, { avatarUrl }));
    await denied(updateProfile(a.db, a.uid, { avatarUrl: "avatar:" + b.uid }));
    for (const invalid of [
      "not a photo",
      jpeg + "AAAA",
      "/9j/!!!!/9k=",
      "PHN2Zz4=",
    ])
      await denied(saveThumbnail(a.db, a.uid, invalid));
    assert.equal((await getDocFromServer(card)).data().avatarUrl, "");
    await saveThumbnail(a.db, a.uid, jpeg);
    await denied(saveThumbnail(a.db, a.uid, jpeg));
    assert.equal((await getDocFromServer(otherView)).data().jpeg, jpeg);
    assert.equal((await getDocFromServer(card)).data().avatarUrl, avatarUrl);
    assert.equal(
      (await getDocFromServer(doc(a.db, "users", a.uid))).data().avatarUrl,
      avatarUrl,
    );
    await denied(getDocs(collection(b.db, "avatars")));
    await updateProfile(a.db, a.uid, { bio: "Tea" });
    await new Promise((resolve) => setTimeout(resolve, 5100));
    await denied(setDoc(otherView, record()));
    await denied(setDoc(photo, { ...record(), private: "extra" }));
    await denied(
      setDoc(photo, { ...record(), updatedAt: Timestamp.fromMillis(1) }),
    );
    await saveThumbnail(a.db, a.uid, "/9j/AAAAAP/Z");
    assert.equal(
      (await getDocFromServer(otherView)).data().jpeg,
      "/9j/AAAAAP/Z",
    );
    assert.equal((await getDocFromServer(card)).data().bio, "Tea");
    console.log(
      "Profile photo uploads, replacements, ownership and size limits passed.",
    );
  }
  {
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
  console.log("Emulator account and atomic friendship flows passed.");
} finally {
  for (const { app, db } of clients) {
    await terminate(db);
    await deleteApp(app);
  }
}
