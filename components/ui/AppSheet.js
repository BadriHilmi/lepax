import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import {
  C,
  Families,
  Typography,
  Spacing,
  Brutalist,
} from "../../constants/theme";
import { usePauseToasts } from "../../context/ToastContext";

// Mount only while open. Keep the actions reachable even with a tall list.
export default function AppSheet({ title, onClose, footer, children, page }) {
  const insets = useSafeAreaInsets();
  usePauseToasts(true);
  return (
    <Modal
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={[s.overlay, { paddingTop: insets.top + Spacing.md }]}>
        <Pressable
          accessible={false}
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View accessibilityViewIsModal style={s.panel}>
          <View style={s.header}>
            <Text accessibilityRole="header" style={s.title}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={s.close}
              onPress={onClose}
            >
              <X color={C.ink} size={22} />
            </Pressable>
          </View>
          <ScrollView
            key={page}
            style={s.scroll}
            contentContainerStyle={s.body}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          <View
            style={[
              s.footer,
              { paddingBottom: Math.max(insets.bottom, Spacing.lg) },
            ]}
          >
            {footer}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    backgroundColor: C.overlay,
  },
  panel: {
    width: "100%",
    maxWidth: 540,
    flexShrink: 1,
    backgroundColor: C.bg,
    borderTopLeftRadius: Spacing.xxl,
    borderTopRightRadius: Spacing.xxl,
    borderTopWidth: Brutalist.borderWidth,
    borderColor: C.ink,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  title: {
    flex: 1,
    fontSize: Typography.xxxl,
    fontFamily: Families.display,
    color: C.ink,
  },
  close: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.lg,
  },
  footer: {
    borderTopColor: C.border,
    borderTopWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
    backgroundColor: C.surfaceWarm,
  },
});
