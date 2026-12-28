import {
  arrayUnion,
  arrayRemove,
  collection,
  deleteField,
  doc,
  FieldPath,
  increment,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { pollChange, pollEdits } from "../utils/polls.js";

export async function updatePoll(db, planId, uid, topic, action) {
  const ref = doc(db, "plans", planId);
  const change =
    action.type === "start"
      ? { ...action, id: doc(collection(db, "plans")).id }
      : action;
  await runTransaction(db, async (tx) => {
    const plan = (await tx.get(ref)).data();
    const fields = pollChange(plan, uid, topic, change);
    if (change.type === "start") fields[topic].startedAt = serverTimestamp();
    if (change.type === "vote") {
      tx.update(
        ref,
        new FieldPath(topic, "votes", uid),
        change.index ?? deleteField(),
      );
      return;
    }
    if (change.type === "confirm") fields.updatedAt = serverTimestamp();
    tx.update(ref, fields);
  });
}

export function linkOK(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !!url.hostname &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function makePlan(values, draft = false) {
  const online = values.mode === "online";
  const date = values.date ? new Date(values.date).toISOString() : "";
  const link = online ? values.link?.trim() || "" : "";
  if (!linkOK(link)) throw new Error("Use an https:// link or leave it blank.");
  if (
    !draft &&
    (!values.title.trim() ||
      !date ||
      Date.parse(date) <= Date.now() ||
      !values.location.trim())
  ) {
    throw new Error("Choose a name, a future date and a place or platform.");
  }
  const invited = [...new Set(values.invited ?? [])];
  return {
    title: values.title.trim() || "Untitled lepak",
    mode: online ? "online" : "inPerson",
    location: values.location.trim(),
    locationCoord: online ? null : (values.locationCoord ?? null),
    link,
    date: draft ? "" : date,
    visibility: draft ? "private" : values.visibility,
    invited: draft ? [] : invited,
    draftDate: draft ? date : "",
    draftAudience: draft ? values.visibility : "",
    draftInvited: draft ? invited : [],
    vibes: values.vibes.slice(0, 3),
    itinerary: values.itinerary
      .filter((stop) => stop.activity.trim())
      .map((stop) => ({
        time: stop.time || "",
        activity: stop.activity.trim(),
        location: stop.location?.trim() || "",
      })),
    budget: values.budget || "",
    capacity: values.capacity || 0,
  };
}

export async function savePlan(
  db,
  profile,
  values,
  { editId, source, draft = false, id, originalPlan } = {},
) {
  const data = makePlan(values, draft);
  const ref =
    editId || id
      ? doc(db, "plans", editId || id)
      : doc(collection(db, "plans"));
  const credit = source
    ? { planId: source.planId, hostUsername: source.hostUsername }
    : null;
  await runTransaction(db, async (tx) => {
    const existing = (await tx.get(ref)).data();
    if (editId) {
      if (!existing || existing.hostId !== profile.uid)
        throw new Error("This plan can't be edited.");
      if (draft && existing.date)
        throw new Error("This plan is already published.");
      if (data.capacity && data.capacity < existing.joinedBy?.length)
        throw new Error("Increase the limit to fit everyone already going.");
    } else if (existing) throw new Error("Plan already exists.");
    const original =
      credit && !draft && !existing?.date
        ? doc(db, "plans", credit.planId)
        : null;
    if (original && (await tx.get(original)).exists())
      tx.update(original, { forks: increment(1) });
    const fields = { ...data, updatedAt: serverTimestamp() };
    if (editId)
      tx.update(ref, { ...fields, ...pollEdits(existing, data, originalPlan) });
    else
      tx.set(ref, {
        ...fields,
        hostId: profile.uid,
        hostUsername: profile.username,
        hostAvatarUrl: profile.avatarUrl || "",
        joinedBy: [profile.uid],
        forks: 0,
        forkedFrom: credit,
        createdAt: serverTimestamp(),
      });
  });
  return ref.id;
}

export async function rsvp(db, planId, uid, choice) {
  const ref = doc(db, "plans", planId);
  await runTransaction(db, async (tx) => {
    const plan = (await tx.get(ref)).data();
    if (!plan || !(Date.parse(plan.date) > Date.now()))
      throw new Error("This plan is no longer upcoming.");
    if (uid === plan.hostId) throw new Error("You're hosting this plan.");
    if (
      choice === "going" &&
      plan.capacity &&
      !plan.joinedBy.includes(uid) &&
      plan.joinedBy.length >= plan.capacity
    )
      throw new Error("This plan is full.");
    tx.update(ref, {
      joinedBy: choice === "going" ? arrayUnion(uid) : arrayRemove(uid),
      maybeBy: choice === "maybe" ? arrayUnion(uid) : arrayRemove(uid),
      declinedBy: choice === "no" ? arrayUnion(uid) : arrayRemove(uid),
    });
  });
}

export async function sendNudges(db, profile, recipients, message) {
  const unique = [...new Set(recipients)].filter((id) => id !== profile.uid);
  for (let start = 0; start < unique.length; start += 400) {
    const batch = writeBatch(db);
    for (const toUid of unique.slice(start, start + 400)) {
      batch.set(doc(collection(db, "nudges")), {
        fromUid: profile.uid,
        fromUsername: profile.username,
        toUid,
        message,
        createdAt: serverTimestamp(),
        read: false,
      });
    }
    await batch.commit();
  }
}
