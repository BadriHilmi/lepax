import { useRef, useState } from "react";
import {
  Modal,
  KeyboardAvoidingView,
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  C,
  Typography,
  Families,
  Brutalist,
  Spacing,
  BorderRadius,
} from "../constants/theme";
import { usePauseToasts } from "../context/ToastContext";
import AppButton from "./ui/AppButton";
import FeedbackBadge from "./ui/FeedbackBadge";

// Keep the controlled AlertBox API for screens that already own visibility.
export default function AlertBox({ visible = false, ...props }) {
  usePauseToasts(visible);
  return visible ? <Dialog {...props} /> : null;
}
function Dialog({
  type = "info",
  title,
  message,
  confirmText = "OK",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  showCancel = false,
  destructive = false,
  loadingLabel = "Working…",
  failureMessage = "That didn't work. Please try again.",
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);
  const { width, fontScale } = useWindowDimensions();
  const stack =
    width < 370 ||
    fontScale > 1.15 ||
    confirmText.length + cancelText.length > 22;
  function cancel() {
    if (locked.current) return;
    locked.current = true;
    onCancel?.();
  }
  async function confirm() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm?.();
    } catch {
      locked.current = false;
      setBusy(false);
      setFailed(true);
    }
  }
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={cancel}
    >
      <KeyboardAvoidingView style={s.overlay} behavior="padding">
        <Pressable
          accessible={false}
          style={StyleSheet.absoluteFill}
          onPress={cancel}
        />
        <SafeAreaView style={s.frame} pointerEvents="box-none">
          <View style={s.card} accessibilityViewIsModal>
            <ScrollView
              style={s.scroll}
              contentContainerStyle={s.content}
              keyboardShouldPersistTaps="handled"
            >
              <FeedbackBadge
                type={destructive && type === "confirm" ? "destructive" : type}
              />
              <Text style={s.title} accessibilityRole="header">
                {title}
              </Text>
              {!!message && <Text style={s.message}>{message}</Text>}
              {failed && (
                <Text accessibilityRole="alert" style={s.failure}>
                  {failureMessage}
                </Text>
              )}
              <View style={[s.actions, showCancel && !stack && s.row]}>
                {showCancel && (
                  <AppButton
                    style={!stack && s.half}
                    label={cancelText}
                    variant="secondary"
                    onPress={cancel}
                    disabled={busy}
                  />
                )}
                <AppButton
                  style={showCancel && !stack && s.half}
                  variant={destructive ? "danger" : "primary"}
                  label={confirmText}
                  onPress={confirm}
                  loading={busy}
                  loadingLabel={loadingLabel}
                />
              </View>
            </ScrollView>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: C.overlay },
  frame: {
    flex: 1,
    padding: Spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "100%",
    backgroundColor: C.surfaceWarm,
    borderRadius: BorderRadius.xl,
    borderColor: Brutalist.borderColor,
    borderWidth: Brutalist.borderWidth,
    ...Brutalist.cardShadow,
  },
  scroll: { flexGrow: 0 },
  content: { alignItems: "center", padding: Spacing.xl, gap: Spacing.lg },
  title: {
    fontFamily: Families.display,
    fontSize: Typography.huge,
    textAlign: "center",
    color: C.ink,
  },
  message: {
    fontFamily: Families.medium,
    fontSize: Typography.lg,
    textAlign: "center",
    color: C.ink,
  },
  failure: {
    fontFamily: Families.bold,
    fontSize: Typography.md,
    color: C.ink,
    backgroundColor: C.warning,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  actions: { width: "100%", gap: Spacing.md, paddingTop: Spacing.sm },
  row: { flexDirection: "row" },
  half: { flex: 1 },
});
