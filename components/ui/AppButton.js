import { useRef } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import {
  C,
  Families,
  Brutalist,
  Spacing,
  BorderRadius,
  Typography,
} from "../../constants/theme";
import AppLoader from "./AppLoader";

const variants = {
  primary: [C.primary, C.surface],
  secondary: [C.surfaceWarm, C.ink],
  danger: [C.danger, C.ink],
  highlight: [C.sun, C.ink],
};

export default function AppButton({
  label,
  variant = "primary",
  onPress,
  disabled = false,
  loading = false,
  loadingLabel,
  style,
}) {
  const [backgroundColor, color] = variants[variant] || variants.primary;
  const locked = useRef(false);
  const title = loading && loadingLabel ? loadingLabel : label;
  // Block repeated presses while an asynchronous handler is settling,
  // including the time before React renders its loading state.
  async function press() {
    if (locked.current || disabled || loading) return;
    locked.current = true;
    try {
      await onPress();
    } finally {
      locked.current = false;
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={press}
      style={({ pressed }) => [
        s.button,
        { backgroundColor },
        style,
        disabled && !loading && s.disabled,
        pressed && s.pressed,
      ]}
    >
      {loading && <AppLoader color={color} />}
      <Text style={[s.label, { color: disabled && !loading ? C.ink : color }]}>
        {title}
      </Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  button: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderColor: Brutalist.borderColor,
    borderWidth: Brutalist.borderWidth,
    ...Brutalist.btnShadow,
  },
  label: {
    fontFamily: Families.bold,
    fontSize: Typography.lg,
    textAlign: "center",
    flexShrink: 1,
  },
  disabled: {
    backgroundColor: C.sand,
    borderColor: C.sandDeep,
    shadowOpacity: 0,
    elevation: 0,
  },
  pressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    shadowOpacity: 0,
    elevation: 0,
  },
});
