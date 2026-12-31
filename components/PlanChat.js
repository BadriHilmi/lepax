import { useEffect, useRef, useState } from "react";
import {
  Dimensions,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNetworkState } from "expo-network";
import { doc, onSnapshot } from "firebase/firestore";
import {
  Send,
  ChevronRight,
  MessagesSquare,
  Reply,
  Trash2,
  ArrowLeft,
  X,
} from "lucide-react-native";
import { db } from "../firebase/config";
import {
  latestMessages,
  sendMessage,
  reactToMessage,
  removeMessage,
} from "../firebase/chat";
import {
  CHAT_WINDOW,
  MESSAGE_LIMIT,
  chatBottomInset,
  messageText,
  reactionSummary,
  roomKey,
} from "../utils/chat";
import { useChatPreview, useChatPreviews } from "../context/ChatPreviewContext";
import { isOffline } from "../utils/loadState";
import { discardChanges } from "../utils/confirmations";
import { useDialogHost } from "../context/DialogContext";
import { usePauseToasts } from "../context/ToastContext";
import {
  C,
  Families,
  Spacing,
  Typography,
  Touch,
  Brutalist,
  BorderRadius,
  GlobalStyles,
} from "../constants/theme";
import LoadNotice from "./ui/LoadNotice";
import AppLoader from "./ui/AppLoader";
import MessageActions from "./MessageActions";

function PreviewText({ preview }) {
  return (
    <Text style={[s.note, preview.unread && s.unread]} numberOfLines={1}>
      <Text style={s.sender}>{preview.sender}</Text> · {preview.text}
    </Text>
  );
}

function NewBadge() {
  return (
    <Text accessibilityLabel="Unread message" style={s.badge}>
      New
    </Text>
  );
}

export function ChatPeek({ plan, onPress }) {
  const preview = useChatPreview(plan);
  if (!preview) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens plan chat"
      onPress={onPress}
      style={({ pressed }) => [
        s.peek,
        preview.unread && { backgroundColor: C.mint },
        pressed && { backgroundColor: C.sand },
      ]}
    >
      <MessagesSquare size={18} color={C.primaryDark} />
      <View style={s.grow}>
        <PreviewText preview={preview} />
      </View>
      {preview.unread && <NewBadge />}
      <ChevronRight color={C.ink} size={16} />
    </Pressable>
  );
}

export default function PlanChat({ plan, onOpen }) {
  const preview = useChatPreview(plan);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [
        s.entry,
        pressed && { backgroundColor: C.surfaceWarm },
      ]}
    >
      <View style={s.stamp}>
        <MessagesSquare size={23} color={C.ink} />
      </View>
      <View style={s.grow}>
        <View style={s.heading}>
          <Text style={s.title}>Plan chat</Text>
          {preview?.unread && <NewBadge />}
        </View>
        {preview ? (
          <PreviewText preview={preview} />
        ) : (
          <Text style={s.note}>For the host and everyone going</Text>
        )}
      </View>
      <ChevronRight color={C.ink} size={22} />
    </Pressable>
  );
}

function ChatViewport({ children }) {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const [keyboard, setKeyboard] = useState(() => Keyboard.metrics());
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (event) =>
      setKeyboard(event.endCoordinates),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboard(null),
    );
    setKeyboard(Keyboard.metrics());
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (Platform.OS !== "android") {
    return (
      <KeyboardAvoidingView
        behavior="padding"
        style={[s.room, { paddingTop: insets.top }]}
      >
        {children}
      </KeyboardAvoidingView>
    );
  }

  const bottom = chatBottomInset(
    height,
    Dimensions.get("screen").height,
    insets.bottom,
    keyboard,
  );
  return (
    <View
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      style={[s.room, { paddingTop: insets.top, paddingBottom: bottom }]}
    >
      {children}
    </View>
  );
}

export function ChatRoom({ plan, uid, username, onClose }) {
  usePauseToasts(true);
  const insets = useSafeAreaInsets();
  const offline = isOffline(useNetworkState());
  const { api, dialog } = useDialogHost();
  const list = useRef(null);
  const input = useRef(null);
  const lock = useRef(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("loading");
  const [rows, setRows] = useState([]);
  const [selection, setSelection] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(null);
  const selectedId = selection?.id;
  const [replyId, setReplyId] = useState(null);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const selected = byId.get(selectedId);
  const replying = useReplyTarget(plan.id, replyId, byId.get(replyId));
  const unavailable = !!replyId && (replying === null || !!replying?.deletedAt);
  useEffect(() => {
    if (selectedId && (!selected || selected.deletedAt)) setSelection(null);
  }, [selectedId, selected]);
  const { active, markRead } = useChatPreviews();
  const [visibleLatestId, setVisibleLatestId] = useState(null);
  const viewability = useRef({ viewAreaCoveragePercentThreshold: 1 });
  const onVisible = useRef(({ viewableItems }) => {
    setVisibleLatestId(
      viewableItems.find((item) => item.index === 0)?.item.id ?? null,
    );
  });
  const newest = rows[0];
  const key = roomKey(plan);
  useEffect(() => {
    if (
      active &&
      !dialog &&
      !selectedId &&
      status === "ready" &&
      newest &&
      visibleLatestId === newest.id
    )
      markRead(key, newest);
  }, [
    active,
    visibleLatestId,
    dialog,
    selectedId,
    status,
    newest,
    key,
    markRead,
  ]);
  // The parent keys this room by plan generation and account. Updates to
  // unrelated fields (e.g. votes) shouldn't restart the message listener.
  const [createdAt] = useState(plan.createdAt);
  useEffect(() => {
    setStatus("loading");
    return onSnapshot(
      latestMessages(db, plan.id, createdAt),
      { includeMetadataChanges: true },
      (snap) => {
        // A local cache hit does not confirm this account's membership.
        if (snap.metadata.fromCache) {
          setStatus("cached");
          return;
        }
        setRows(snap.docs.map((doc) => ({ ...doc.data(), id: doc.id })));
        setStatus("ready");
      },
      () => {
        setRows([]);
        setStatus("failed");
      },
    );
  }, [plan.id, createdAt, attempt]);

  function deselect() {
    if (!lock.current) setSelection(null);
  }

  const connected = !offline && status === "ready";
  async function react(key) {
    if (lock.current || !connected) return;
    lock.current = true;
    setPending(key);
    try {
      await reactToMessage(db, plan.id, selected.id, uid, key);
      setSelection(null);
    } catch {
      setError("Couldn’t update your reaction. Try again.");
      setSelection(null);
    } finally {
      lock.current = false;
      setPending(null);
    }
  }

  function confirmDelete() {
    if (lock.current || !connected || selected.senderId !== uid) return;
    api.showDialog({
      type: "warning",
      title: "Delete message?",
      message:
        "This removes the text and reactions for everyone. Replies will stay in the chat. You can’t undo this.",
      showCancel: true,
      destructive: true,
      confirmText: "Delete for everyone",
      loadingLabel: "Deleting…",
      failureMessage: "Couldn’t delete the message. Try again.",
      onConfirm: async () => {
        await removeMessage(db, plan.id, selected.id, uid);
        setSelection(null);
      },
    });
  }

  function close() {
    if (lock.current || dialog) return;
    if (selected) return expanded ? setExpanded(false) : deselect();
    if (!messageText(text)) return onClose();
    api.showDialog(
      discardChanges(
        "Discard message?",
        "Your message hasn’t been sent.",
        onClose,
      ),
    );
  }

  const ready = !!(
    username &&
    messageText(text) &&
    status === "ready" &&
    !offline &&
    (!replyId || (replying && !unavailable)) &&
    !sending
  );
  async function send() {
    if (!ready || lock.current) return;
    lock.current = true;
    setSending(true);
    setError("");
    try {
      await sendMessage(db, plan, uid, username, text, replyId);
      // Keep the keyboard focused during the write. If the user started
      // typing the next message, clear only the part that was sent.
      setText((draft) =>
        draft.startsWith(text) ? draft.slice(text.length) : draft,
      );
      setReplyId(null);
      list.current?.scrollToOffset({ offset: 0, animated: false });
    } catch {
      setError("Couldn’t send. Check your connection and tap Send again.");
    } finally {
      lock.current = false;
      setSending(false);
    }
  }

  return (
    <Modal
      visible
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <ChatViewport>
        <View style={[s.header, selected && { backgroundColor: C.mint }]}>
          {selected && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Deselect message"
              style={Touch.icon}
              disabled={!!pending}
              onPress={deselect}
            >
              <ArrowLeft color={C.ink} size={23} />
            </Pressable>
          )}
          <View style={s.grow}>
            <Text accessibilityRole="header" style={s.title} numberOfLines={1}>
              {selected ? "1 selected" : "Plan chat"}
            </Text>
            <Text style={s.note} numberOfLines={1}>
              {selected && !connected
                ? "Reconnect to react or delete"
                : plan.title}
            </Text>
          </View>
          {selected ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reply"
                style={Touch.icon}
                disabled={!!pending}
                onPress={() => {
                  setReplyId(selected.id);
                  deselect();
                  setError("");
                  requestAnimationFrame(() => input.current?.focus());
                }}
              >
                <Reply color={C.ink} size={23} />
              </Pressable>
              {selected.senderId === uid && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Delete message"
                  style={Touch.icon}
                  disabled={!!pending || !connected}
                  onPress={confirmDelete}
                >
                  <Trash2 color={connected ? C.errorText : C.muted} size={21} />
                </Pressable>
              )}
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close plan chat"
              style={Touch.icon}
              onPress={close}
              disabled={sending}
            >
              <X color={C.ink} size={24} />
            </Pressable>
          )}
        </View>
        <View style={s.thread}>
          <LoadNotice
            status={offline ? "cached" : status}
            subject="messages"
            hasData={rows.length > 0}
            retry={() => setAttempt((n) => n + 1)}
          />
          {rows.length > 0 ? (
            <FlatList
              inverted
              style={s.grow}
              ref={list}
              data={rows}
              viewabilityConfig={viewability.current}
              onViewableItemsChanged={onVisible.current}
              maintainVisibleContentPosition={{
                minIndexForVisible: 0,
                autoscrollToTopThreshold: 12,
              }}
              keyboardShouldPersistTaps="always"
              keyboardDismissMode="on-drag"
              contentContainerStyle={s.list}
              renderItem={({ item }) => (
                <Bubble
                  row={item}
                  uid={uid}
                  plan={plan}
                  original={byId.get(item.replyTo)}
                  selected={selectedId === item.id}
                  onActions={(target) => {
                    if (lock.current) return;
                    setExpanded(false);
                    setSelection({ id: item.id, target });
                  }}
                />
              )}
              ListFooterComponent={
                <Text style={[s.note, s.center]}>
                  {rows.length === CHAT_WINDOW
                    ? "Showing the latest " + CHAT_WINDOW + " messages. "
                    : ""}
                  Hold a message to react or reply.
                </Text>
              }
            />
          ) : status === "ready" && !offline ? (
            <View style={s.empty}>
              <View style={s.stamp}>
                <MessagesSquare color={C.ink} size={24} />
              </View>
              <Text style={[s.title, s.center]}>Jom sembang!</Text>
              <Text style={[s.note, s.center]}>
                Share a quick update. Anyone who joins this plan can read the
                chat.
              </Text>
            </View>
          ) : null}
          {selected && !selected.deletedAt && (
            <MessageActions
              key={selected.id}
              target={selection.target}
              rows={rows}
              outgoing={selected.senderId === uid}
              reaction={selected.reactions?.[uid]}
              connected={connected}
              pending={pending}
              expanded={expanded}
              onExpand={setExpanded}
              onDismiss={deselect}
              onReact={react}
            />
          )}
        </View>
        <View
          style={[
            s.composer,
            {
              paddingBottom:
                Platform.OS === "ios"
                  ? Math.max(insets.bottom, Spacing.sm)
                  : Spacing.sm,
            },
          ]}
        >
          {!!replyId && (
            <View style={s.replyBar}>
              <Reply color={C.primaryDark} size={18} />
              <View style={s.grow}>
                {unavailable ? (
                  <Text style={s.error}>
                    Original unavailable. Cancel the reply to send your text.
                  </Text>
                ) : replying ? (
                  <>
                    <Text style={s.sender} numberOfLines={1}>
                      {replying.senderId === uid
                        ? "Replying to yourself"
                        : "Replying to @" + replying.username}
                    </Text>
                    <Text style={s.note} numberOfLines={1}>
                      {replying.text}
                    </Text>
                  </>
                ) : (
                  <Text style={s.note}>Loading original…</Text>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel reply"
                style={Touch.icon}
                disabled={sending}
                onPress={() => {
                  setReplyId(null);
                  setError("");
                }}
              >
                <X color={C.ink} size={20} />
              </Pressable>
            </View>
          )}
          {!!error && !unavailable && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          {text.length >= MESSAGE_LIMIT - 50 && (
            <Text style={s.note}>
              {text.length} / {MESSAGE_LIMIT}
            </Text>
          )}
          <View style={s.row}>
            <TextInput
              ref={input}
              accessibilityLabel="Message"
              multiline
              maxLength={MESSAGE_LIMIT}
              placeholder="Message the group…"
              placeholderTextColor={C.muted}
              style={s.input}
              value={text}
              onChangeText={(value) => {
                if (selected) deselect();
                setError("");
                setText(value);
              }}
            />
            <Pressable
              accessibilityLabel="Send message"
              accessibilityRole="button"
              accessibilityState={{ busy: sending, disabled: !ready }}
              disabled={!ready}
              onPress={send}
              style={({ pressed }) => [
                s.send,
                !ready && s.disabled,
                pressed && { backgroundColor: C.primaryDark },
              ]}
            >
              {sending ? (
                <AppLoader accessibilityLabel="Sending" />
              ) : (
                <Send
                  size={22}
                  strokeWidth={2.5}
                  color={ready ? C.surface : C.muted}
                />
              )}
            </Pressable>
          </View>
          {selected && (
            <Pressable
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={deselect}
            />
          )}
        </View>
        {dialog}
      </ChatViewport>
    </Modal>
  );
}

// Only subscribe separately when a quoted message falls outside the 50
// most recent rows. Never persist a second copy of the original text.
function useReplyTarget(planId, id, local) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!id || local) {
      setResult(null);
      return;
    }
    return onSnapshot(
      doc(db, "plans", planId, "messages", id),
      { includeMetadataChanges: true },
      (snap) => {
        if (!snap.metadata.fromCache)
          setResult({ id, row: snap.data() ?? null });
      },
      () => setResult({ id, row: null }),
    );
  }, [planId, id, local]);
  return local ?? (result?.id === id ? result?.row : undefined);
}

function Quote({ planId, id, original, uid }) {
  const source = useReplyTarget(planId, id, original);
  return (
    <View style={s.quote}>
      {source && !source.deletedAt ? (
        <>
          <Text numberOfLines={1} style={s.name}>
            {source.senderId === uid ? "You" : "@" + source.username}
          </Text>
          <Text numberOfLines={2} style={s.note}>
            {source.text}
          </Text>
        </>
      ) : (
        <Text style={s.note}>
          {source?.deletedAt
            ? "Message deleted"
            : source === null
              ? "Original unavailable"
              : "Earlier message…"}
        </Text>
      )}
    </View>
  );
}

function Bubble({ row, plan, uid, original, selected, onActions }) {
  const bubble = useRef(null);
  const mine = row.senderId === uid;
  const host = row.senderId === plan.hostId;
  const reactions = reactionSummary(row, uid);
  const date = row.createdAt?.toDate();
  const time = date?.toLocaleString([], {
    ...(date.toDateString() !== new Date().toDateString() && {
      month: "short",
      day: "numeric",
    }),
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <View style={[s.message, mine && s.outgoing]}>
      {!mine && (
        <Text style={s.name}>
          @{row.username}
          {host ? " · Host" : ""}
        </Text>
      )}
      {row.deletedAt ? (
        <Text style={s.deleted}>Message deleted</Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="React, reply or manage this message"
          accessibilityState={{ selected }}
          onPress={() => onActions(bubble)}
          onLongPress={() => onActions(bubble)}
          delayLongPress={320}
          style={({ pressed }) => [s.stack, pressed && { opacity: 0.8 }]}
        >
          <View
            ref={bubble}
            collapsable={false}
            style={[
              s.bubble,
              mine ? s.mine : s.theirs,
              selected && { borderColor: C.sun },
            ]}
          >
            {!!row.replyTo && (
              <Quote
                planId={plan.id}
                id={row.replyTo}
                original={original}
                uid={uid}
              />
            )}
            <Text style={[s.body, mine && { color: C.surface }]}>
              {row.text}
            </Text>
          </View>
          {!!reactions.length && (
            <View style={[s.reactions, mine && { justifyContent: "flex-end" }]}>
              {reactions.map((reaction) => (
                <Text
                  key={reaction.key}
                  style={[s.chip, reaction.mine && s.selectedChip]}
                >
                  {reaction.emoji} {reaction.count}
                </Text>
              ))}
            </View>
          )}
        </Pressable>
      )}
      <Text style={s.time}>{time || "Sending…"}</Text>
    </View>
  );
}

const outline = { borderWidth: Brutalist.borderWidth, borderColor: C.ink };
const s = StyleSheet.create({
  peek: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: C.surfaceWarm,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  sender: { fontFamily: Families.bold, color: C.primaryDark },
  unread: { color: C.ink, fontFamily: Families.semibold },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    flexWrap: "wrap",
  },
  badge: {
    color: C.ink,
    fontFamily: Families.bold,
    fontSize: Typography.sm,
    backgroundColor: C.sun,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  entry: {
    ...GlobalStyles.card,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.mint,
    gap: Spacing.md,
  },
  stamp: {
    ...outline,
    ...Brutalist.tiltedLabel,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.sun,
    borderRadius: BorderRadius.xl,
  },
  grow: { flex: 1 },
  room: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderBottomWidth: Brutalist.borderWidth,
    borderColor: C.ink,
  },
  title: {
    color: C.ink,
    fontFamily: Families.display,
    fontSize: Typography.xxxl,
  },
  note: {
    color: C.muted,
    fontFamily: Families.medium,
    fontSize: Typography.base,
  },
  center: { textAlign: "center" },
  thread: { flex: 1, justifyContent: "center", paddingHorizontal: Spacing.md },
  empty: {
    alignItems: "center",
    alignSelf: "center",
    maxWidth: 270,
    gap: Spacing.sm,
  },
  list: { paddingVertical: Spacing.sm, gap: Spacing.sm },
  message: {
    alignItems: "flex-start",
    alignSelf: "flex-start",
    maxWidth: "88%",
    gap: Spacing.xs,
  },
  outgoing: { alignSelf: "flex-end", alignItems: "flex-end" },
  name: {
    fontFamily: Families.bold,
    color: C.primaryDark,
    fontSize: Typography.base,
  },
  stack: { maxWidth: "100%", gap: Spacing.xs },
  replyBar: {
    backgroundColor: C.mint,
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "center",
    borderRadius: BorderRadius.md,
    paddingLeft: Spacing.md,
  },
  quote: {
    backgroundColor: C.surfaceWarm,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderLeftWidth: Spacing.xs,
    borderLeftColor: C.sun,
  },
  deleted: {
    color: C.muted,
    fontFamily: Families.medium,
    fontSize: Typography.md,
    backgroundColor: C.surfaceWarm,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm,
  },
  reactions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },
  chip: {
    color: C.ink,
    fontSize: Typography.base,
    fontFamily: Families.bold,
    backgroundColor: C.surface,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderWidth: 1,
    borderColor: C.sandDeep,
  },
  selectedChip: { backgroundColor: C.sun, borderColor: C.ink },
  bubble: {
    ...outline,
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    gap: Spacing.sm,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
  },
  mine: {
    borderBottomRightRadius: BorderRadius.sm,
    backgroundColor: C.primary,
  },
  theirs: {
    borderBottomLeftRadius: BorderRadius.sm,
    backgroundColor: C.surface,
  },
  body: { color: C.ink, fontFamily: Families.medium, fontSize: Typography.xl },
  time: {
    color: C.muted,
    fontFamily: Families.medium,
    fontSize: Typography.sm,
  },
  composer: {
    paddingHorizontal: Spacing.sm,
    paddingTop: Spacing.xs,
    gap: Spacing.xs,
    backgroundColor: C.bg,
  },
  row: { flexDirection: "row", alignItems: "flex-end", gap: Spacing.sm },
  input: {
    ...GlobalStyles.input,
    borderRadius: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    fontSize: Typography.xl,
  },
  send: {
    ...Touch.icon,
    ...outline,
    borderRadius: BorderRadius.full,
    backgroundColor: C.primary,
  },
  disabled: { backgroundColor: C.sand, borderColor: C.sandDeep },
  error: {
    fontFamily: Families.semibold,
    color: C.errorText,
    fontSize: Typography.md,
  },
});
