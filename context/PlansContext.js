import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";
import { AppState } from "react-native";
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { db } from "../firebase/config";
import { feedStatus, feedKeys } from "../utils/loadState";
import { chunks, planLists } from "../utils/plans";
import { useToast } from "./ToastContext";
import { useAuth } from "./AuthContext";
import { ChatPreviewProvider } from "./ChatPreviewContext";

const Plans = createContext(null);
export const usePlans = () => useContext(Plans);

export function PlansProvider({ children }) {
  const { user, profile } = useAuth();
  const uid = user.uid;
  const { showToast } = useToast();
  const previous = useRef(null);
  const [now, setNow] = useState(Date.now);
  const [revision, setRevision] = useState(0);
  const [feeds, setFeeds] = useState({});
  const [nudges, setNudges] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [pending, setPending] = useState(0);

  const friendKey = JSON.stringify(profile.friends ?? []);
  const groups = useMemo(() => chunks(JSON.parse(friendKey)), [friendKey]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 30000);
    const sub = AppState.addEventListener("change", tick);
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, []);

  useEffect(() => {
    const requests = query(
      collection(db, "friendRequests"),
      where("toUid", "==", uid),
      where("status", "==", "pending"),
    );
    return onSnapshot(
      requests,
      (snap) => setPending(snap.size),
      () => setPending(null),
    );
  }, [uid, revision]);

  useEffect(() => {
    const listen = (field, setter) =>
      onSnapshot(
        query(collection(db, "nudges"), where(field, "==", uid)),
        (snap) => {
          setter(
            snap.docs
              .map((d) => ({ ...d.data(), id: d.id }))
              .sort(
                (a, b) =>
                  (b.createdAt?.toMillis?.() || 0) -
                  (a.createdAt?.toMillis?.() || 0),
              ),
          );
        },
        () => setter(null),
      );
    const incomingStop = listen("toUid", setNudges);
    const outgoingStop = listen("fromUid", setOutgoing);
    return () => {
      incomingStop();
      outgoingStop();
    };
  }, [uid, revision]);

  useEffect(() => {
    const plans = collection(db, "plans");
    const streams = {
      invited: query(plans, where("invited", "array-contains", uid)),
      maybe: query(plans, where("maybeBy", "array-contains", uid)),
      hosted: query(plans, where("hostId", "==", uid)),
      joined: query(plans, where("joinedBy", "array-contains", uid)),
      public: query(plans, where("visibility", "==", "public")),
    };
    groups.forEach((ids, i) => {
      streams["people" + i] = query(
        collection(db, "publicProfiles"),
        where("uid", "in", ids),
        limit(10),
      );
      streams["availability" + i] = query(
        collection(db, "availability"),
        where("uid", "in", ids),
        limit(10),
      );
      streams["circle" + i] = query(
        plans,
        where("hostId", "in", ids),
        where("visibility", "==", "friends"),
      );
    });

    setFeeds({});
    const stops = Object.entries(streams).map(([key, source]) =>
      onSnapshot(
        source,
        { includeMetadataChanges: true },
        (snap) => {
          const rows = snap.docs.map((row) => ({ ...row.data(), id: row.id }));
          setFeeds((old) => ({
            ...old,
            [key]: { rows, fromCache: snap.metadata.fromCache },
          }));
        },
        (err) => {
          console.warn("Plan feed", key, err.code);
          setFeeds((old) => ({ ...old, [key]: { rows: [], failed: true } }));
        },
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [uid, revision, groups]);

  const friends = useMemo(() => {
    const availability = new Map(
      Object.entries(feeds)
        .filter(([k]) => k.startsWith("availability"))
        .flatMap(([, feed]) => feed.rows.map((row) => [row.uid, row])),
    );
    return Object.entries(feeds)
      .filter(([k]) => k.startsWith("people"))
      .flatMap(([, feed]) => feed.rows)
      .map((person) => ({ ...person, ...availability.get(person.uid) }));
  }, [feeds]);
  const lists = useMemo(
    () =>
      planLists(
        Object.entries(feeds)
          .filter(
            ([key]) =>
              !key.startsWith("people") && !key.startsWith("availability"),
          )
          .flatMap(([, feed]) => feed.rows),
        uid,
        friends.map((person) => person.uid),
        now,
      ),
    [feeds, friends, uid, now],
  );
  const hosted = [...(feeds.hosted?.rows ?? [])].sort(
    (a, b) =>
      (Date.parse(b.date) || b.createdAt?.toMillis?.() || 0) -
      (Date.parse(a.date) || a.createdAt?.toMillis?.() || 0),
  );
  const refresh = () => {
    setNow(Date.now());
    setFeeds({});
    setRevision((n) => n + 1);
  };
  const statuses = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(feedKeys(groups.length)).map(([name, keys]) => [
          name,
          feedStatus(feeds, keys),
        ]),
      ),
    [feeds, groups],
  );
  const loading = Object.keys(feeds).length < 5 + 3 * groups.length;
  const failed = Object.values(feeds).some((feed) => feed.failed);
  useEffect(() => {
    if (loading || failed || !nudges || !outgoing) return;
    const items = [
      ...lists.invited
        .filter((p) => !p.maybeBy?.includes(uid))
        .map((p) => [
          "plan:" + p.id,
          "@" + p.hostUsername + " invited you to " + p.title,
        ]),
      ...nudges
        .filter((n) => !n.read)
        .map((n) => ["nudge:" + n.id, "@" + n.fromUsername + " nudged you"]),
      ...outgoing
        .filter((n) => n.response && !n.seen)
        .map((n) => ["reply:" + n.id, "New nudge reply in your inbox"]),
    ];
    const next = items.find(
      ([id]) => previous.current && !previous.current.has(id),
    );
    previous.current = new Set(items.map(([id]) => id));
    if (next) showToast(next[1], "info");
  }, [lists, nudges, outgoing, loading, failed, uid, showToast]);

  return (
    <Plans.Provider
      value={{
        lists,
        hosted,
        friends,
        pending,
        nudges,
        outgoing,
        statuses,
        refresh,
        now,
      }}
    >
      <ChatPreviewProvider key={uid} uid={uid} upcoming={lists.upcoming}>
        {children}
      </ChatPreviewProvider>
    </Plans.Provider>
  );
}
