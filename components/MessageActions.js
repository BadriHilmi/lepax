import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import AppSheet from "./ui/AppSheet";
import AppButton from "./ui/AppButton";
import AppLoader from "./ui/AppLoader";
import { db } from "../firebase/config";
import { reactToMessage, removeMessage } from "../firebase/chat";
import { REACTIONS } from "../utils/chat";
import {
  C,
  Families,
  Typography,
  Spacing,
  Touch,
  BorderRadius,
  Brutalist,
} from "../constants/theme";

export default function MessageActions({
  planId,
  row,
  uid,
  connected,
  onReply,
  onClose,
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const mine = row.senderId === uid;
  const reaction = row.reactions?.[uid];
  const disabled = !!pending || !connected;

  function close() {
    if (locked.current) return;
    if (!confirming) return onClose();
    setConfirming(false);
    setError("");
  }

  async function apply(action) {
    if (locked.current || disabled) return;
    locked.current = true;
    setPending(action);
    setError("");
    try {
      if (action === "delete") await removeMessage(db, planId, row.id, uid);
      else await reactToMessage(db, planId, row.id, uid, action);
      onClose();
    } catch {
      setError(
        action === "delete"
          ? "Couldn’t delete the message. Try again."
          : "Couldn’t update your reaction. Try again.",
      );
    } finally {
      locked.current = false;
      setPending(null);
    }
  }

  return (
    <AppSheet
      title={
        confirming
          ? "Delete message?"
          : mine
            ? "Your message"
            : "@" + row.username
      }
      page={String(confirming)}
      onClose={close}
      footer={
        confirming ? (
          <>
            <AppButton
              label="Cancel"
              variant="secondary"
              onPress={close}
              disabled={!!pending}
            />
            <AppButton
              label="Delete for everyone"
              variant="danger"
              onPress={() => apply("delete")}
              disabled={disabled}
              loading={pending === "delete"}
              loadingLabel="Deleting…"
            />
          </>
        ) : (
          <>
            <AppButton label="Reply" onPress={onReply} disabled={!!pending} />
            {mine && (
              <AppButton
                label="Delete message"
                variant="secondary"
                disabled={disabled}
                onPress={() => {
                  setError("");
                  setConfirming(true);
                }}
              />
            )}
          </>
        )
      }
    >
      <Text style={s.quote} selectable numberOfLines={3}>
        {row.text}
      </Text>
      {confirming ? (
        <Text style={s.note}>
          This removes the text and reactions for everyone. Replies will stay in
          the chat. You can’t undo this.
        </Text>
      ) : (
        <View style={s.stack}>
          <Text style={s.note}>
            {reaction
              ? "Tap your reaction again to remove it."
              : "React to this message"}
          </Text>
          <View style={s.choices}>
            {REACTIONS.map(({ key, emoji, label }) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={
                  reaction === key ? "Remove " + label + " reaction" : label
                }
                accessibilityState={{
                  selected: reaction === key,
                  disabled,
                  busy: pending === key,
                }}
                disabled={disabled}
                onPress={() => apply(key)}
                style={({ pressed }) => [
                  s.choice,
                  reaction === key && s.selected,
                  pressed && s.pressed,
                ]}
              >
                {pending === key ? (
                  <AppLoader />
                ) : (
                  <Text style={s.emoji}>{emoji}</Text>
                )}
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {(!connected || !!error) && (
        <Text accessibilityRole="alert" style={s.error}>
          {connected ? error : "Reconnect to react or delete."}
        </Text>
      )}
    </AppSheet>
  );
}

const s = StyleSheet.create({
  quote: {
    backgroundColor: C.mint,
    color: C.primaryDark,
    fontFamily: Families.semibold,
    fontSize: Typography.lg,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  stack: { gap: Spacing.sm },
  note: { color: C.ink, fontFamily: Families.medium, fontSize: Typography.md },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  choice: {
    ...Touch.action,
    alignItems: "center",
    borderRadius: BorderRadius.xl,
    borderWidth: Brutalist.borderWidth,
    borderColor: C.border,
    backgroundColor: C.surface,
  },
  selected: {
    borderColor: C.ink,
    backgroundColor: C.sun,
    ...Brutalist.btnShadow,
  },
  pressed: { backgroundColor: C.sand },
  emoji: { fontSize: Typography.huge },
  error: {
    color: C.errorText,
    fontFamily: Families.semibold,
    fontSize: Typography.md,
  },
});
