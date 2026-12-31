import assert from "node:assert/strict";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { rsvp, savePlan } from "../firebase/plans.js";
import {
  latestMessages,
  sendMessage,
  reactToMessage,
  removeMessage,
} from "../firebase/chat.js";

// Called from accounts.emulator.mjs with three independent demo sessions.
export async function checkPlanChat(host, guest, outsider, profile, values) {
  const denied = (promise) =>
    assert.rejects(promise, { code: "permission-denied" });
  const id = await savePlan(host.db, profile, values, { draft: true });
  const ref = doc(host.db, "plans", id);
  const plan = { ...(await getDocFromServer(ref)).data(), id };
  const messages = (client) => collection(client.db, "plans", id, "messages");
  const read = (client) =>
    getDocsFromServer(latestMessages(client.db, id, plan.createdAt));
  const preview = (client) =>
    getDocsFromServer(latestMessages(client.db, id, plan.createdAt, 1));
  const write = (client, overrides = {}) =>
    setDoc(doc(messages(client)), {
      senderId: client.uid,
      username: profile.username,
      text: "Hello",
      createdAt: serverTimestamp(),
      ...overrides,
    });
  await denied(read(host));
  await denied(write(host));
  await savePlan(host.db, profile, values, { editId: id });
  await denied(updateDoc(ref, { createdAt: serverTimestamp() }));
  const first = await sendMessage(
    host.db,
    plan,
    host.uid,
    profile.username,
    "  Jom!  ",
  );
  assert.equal((await read(host)).docs[0].data().text, "Jom!");
  await denied(read(guest));
  await denied(read(outsider));
  await denied(preview(outsider));
  await denied(preview(guest));
  await denied(getDocFromServer(doc(messages(outsider), first)));
  await rsvp(guest.db, id, guest.uid, "maybe");
  await denied(read(guest));
  await denied(preview(guest));
  const username = (
    await getDocFromServer(doc(guest.db, "users", guest.uid))
  ).data().username;
  await denied(write(guest, { username }));
  await rsvp(guest.db, id, guest.uid, "going");
  assert.equal((await read(guest)).size, 1);
  assert.equal((await preview(guest)).docs[0].id, first);
  await denied(getDocsFromServer(messages(guest)));
  for (const invalid of [
    { senderId: host.uid },
    { username: profile.username },
    { text: " \n\t" },
    { text: "\u200b" },
    { text: "a".repeat(501) },
    { extra: true },
    { createdAt: plan.createdAt },
    { replyTo: "not-a-message" },
    { replyTo: "outside/this/plan" },
    { reactions: { [guest.uid]: "love" } },
    { deletedAt: serverTimestamp() },
  ])
    await denied(write(guest, { username, ...invalid }));

  const reply = "Jom!\nJumpa kat sana 👋";
  let stop, timer, replyId;
  try {
    const received = new Promise((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error("Chat listener timed out")),
        10000,
      );
      stop = onSnapshot(
        latestMessages(host.db, id, plan.createdAt, 1),
        (snap) => {
          if (snap.size === 1 && snap.docs[0].id !== first)
            resolve(snap.docs[0].data());
        },
        reject,
      );
    });
    const [row, sentId] = await Promise.all([
      received,
      sendMessage(guest.db, plan, guest.uid, username, reply, first),
    ]);
    replyId = sentId;
    assert.equal(row.replyTo, first);
    assert.equal(row.senderId, guest.uid);
    assert.equal(row.text, reply);
    assert.equal((await read(host)).size, 2);
    const last = await preview(guest);
    assert.equal(last.size, 1);
    assert.equal(last.docs[0].data().text, reply);
  } finally {
    clearTimeout(timer);
    stop?.();
  }
  await denied(updateDoc(doc(messages(host), first), { text: "Edit" }));
  await denied(deleteDoc(doc(messages(host), first)));
  const guestView = doc(messages(guest), first);
  const hostView = doc(messages(host), first);
  const react = (client, reaction) =>
    reactToMessage(client.db, id, first, client.uid, reaction);
  await Promise.all([react(host, "love"), react(guest, "like")]);
  assert.deepEqual((await getDocFromServer(hostView)).data().reactions, {
    [host.uid]: "love",
    [guest.uid]: "like",
  });
  await react(guest, "fire");
  assert.equal(
    (await getDocFromServer(hostView)).data().reactions[guest.uid],
    "fire",
  );
  await react(guest, "fire");
  assert.deepEqual((await getDocFromServer(hostView)).data().reactions, {
    [host.uid]: "love",
  });
  for (const key of [1, 3957]) {
    await react(guest, key);
    assert.equal(
      (await getDocFromServer(hostView)).data().reactions[guest.uid],
      key,
    );
    await react(guest, key);
    assert.deepEqual((await getDocFromServer(hostView)).data().reactions, {
      [host.uid]: "love",
    });
  }
  for (const bad of [0, -1, 3958, 1.5, "1", null, true, ["like"]])
    await denied(updateDoc(guestView, { ["reactions." + guest.uid]: bad }));
  await denied(updateDoc(guestView, { ["reactions." + host.uid]: 1 }));
  await denied(updateDoc(guestView, { reactions: {} }));
  await denied(updateDoc(guestView, { ["reactions." + host.uid]: "wow" }));
  await denied(updateDoc(guestView, { ["reactions." + guest.uid]: "invalid" }));
  await denied(
    updateDoc(guestView, {
      text: "",
      deletedAt: serverTimestamp(),
      reactions: deleteField(),
    }),
  );
  await denied(
    updateDoc(doc(messages(host), replyId), {
      text: "",
      deletedAt: serverTimestamp(),
      replyTo: deleteField(),
    }),
  );
  await denied(
    updateDoc(doc(messages(outsider), first), {
      ["reactions." + outsider.uid]: "like",
    }),
  );
  await denied(updateDoc(hostView, { deletedAt: serverTimestamp() }));
  await denied(updateDoc(doc(messages(guest), replyId), { replyTo: replyId }));
  await removeMessage(host.db, id, first, host.uid);
  const removed = (await getDocFromServer(guestView)).data();
  assert.equal(removed.text, "");
  assert.ok(removed.deletedAt);
  assert.equal(removed.reactions, undefined);
  assert.equal(
    (await getDocFromServer(doc(messages(host), replyId))).data().text,
    reply,
  );
  await denied(write(guest, { username, replyTo: first }));
  await denied(updateDoc(hostView, { text: "Restore" }));
  await denied(updateDoc(guestView, { ["reactions." + guest.uid]: "like" }));
  await reactToMessage(host.db, id, replyId, host.uid, "laugh");
  await removeMessage(guest.db, id, replyId, guest.uid);
  const latest = (await preview(host)).docs[0].data();
  assert.equal(latest.text, "");
  assert.equal(latest.replyTo, undefined);
  assert.equal(latest.reactions, undefined);
  const lastId = await sendMessage(
    host.db,
    plan,
    host.uid,
    profile.username,
    "Later",
  );
  await rsvp(guest.db, id, guest.uid, "no");
  await denied(read(guest));
  await denied(preview(guest));
  await denied(write(guest, { username }));
  await denied(
    updateDoc(doc(messages(guest), lastId), {
      ["reactions." + guest.uid]: "like",
    }),
  );
  await deleteDoc(ref);
  await denied(read(host));
  await denied(preview(host));
  await denied(setDoc(ref, { ...plan, hostId: host.uid }));
  await savePlan(host.db, profile, values, { id });
  await denied(write(host, { replyTo: lastId }));
  await denied(getDocFromServer(doc(messages(host), first)));
  const replacement = (await getDocFromServer(ref)).data();
  assert.equal(
    (
      await getDocsFromServer(
        latestMessages(host.db, id, replacement.createdAt),
      )
    ).size,
    0,
  );
  await deleteDoc(ref);
  console.log(
    "Plan chat delivery, previews, reactions, replies, deletion and plan ID reuse passed.",
  );
}
