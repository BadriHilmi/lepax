import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { onSnapshot, Timestamp } from "firebase/firestore";
import { db } from "../firebase/config";
import { latestMessages } from "../firebase/chat";
import { canChat, roomKey } from "../utils/chat";
import { createChatPreviews } from "../utils/chatPreviews";

function listen(plan, onChange) {
  return onSnapshot(
    latestMessages(db, plan.id, plan.createdAt, 1),
    { includeMetadataChanges: true },
    (snap) => {
      // A cache hit alone doesn't verify the current account's access.
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      const latest = snap.docs[0];
      onChange(latest && { ...latest.data(), id: latest.id });
    },
    () => onChange(null),
  );
}

const Previews = createContext(null);

// Keep just one subscription even when Home, My plans and Details display
// the same room. Past rooms are watched only while a screen needs them.
function useWatch(plan, watch, enabled) {
  const id = plan.id;
  const { seconds, nanoseconds } = plan.createdAt;
  useEffect(() => {
    if (!enabled) return;
    return watch({ id, createdAt: new Timestamp(seconds, nanoseconds) });
  }, [enabled, watch, id, seconds, nanoseconds]);
}

function UpcomingRoom({ plan, watch }) {
  useWatch(plan, watch, true);
  return null;
}

export function ChatPreviewProvider({ uid, upcoming, children }) {
  const [active, setActive] = useState(AppState.currentState !== "background");
  const [entries, setEntries] = useState({});
  const { watch, markRead } = useMemo(
    () =>
      createChatPreviews(uid, AsyncStorage, listen, (key, preview) => {
        setEntries((old) => {
          if (!preview && !old[key]) return old;
          const next = { ...old };
          if (preview) next[key] = preview;
          else delete next[key];
          return next;
        });
      }),
    [uid],
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => sub.remove();
  }, []);

  const plans = useMemo(
    () => upcoming.filter((p) => canChat(p, uid)),
    [upcoming, uid],
  );
  const unread = plans.filter((p) => entries[roomKey(p)]?.unread);
  return (
    <Previews.Provider value={{ entries, watch, markRead, active, unread }}>
      {active &&
        plans.map((plan) => (
          <UpcomingRoom key={roomKey(plan)} plan={plan} watch={watch} />
        ))}
      {children}
    </Previews.Provider>
  );
}

export function useChatPreview(plan) {
  const { entries, active, watch } = useContext(Previews);
  const focused = useIsFocused();
  useWatch(plan, watch, active && focused);
  return entries[roomKey(plan)];
}

export const useChatPreviews = () => useContext(Previews);
