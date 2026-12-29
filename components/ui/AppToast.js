import { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Pressable,
  Text,
  StyleSheet,
  AccessibilityInfo,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import {
  C,
  Brutalist,
  Spacing,
  BorderRadius,
  Families,
  Typography,
} from "../../constants/theme";
import FeedbackBadge from "./FeedbackBadge";
import { toastDuration } from "../../utils/feedback";

function useToastFlip({ message, duration, action, id }, dismiss) {
  // Flip the message directly from edge-on (0) to readable (1) and out (2).
  const flip = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false);
  const close = useRef(null);
  useEffect(() => {
    let active = true;
    let reduced = null;
    let closing = false;
    let timer;
    let revealed = false;
    function finish() {
      if (!active) return;
      active = false;
      dismiss(id);
    }
    function reveal() {
      if (!active || closing || revealed) return;
      revealed = true;
      setReady(true);
      if (Platform.OS === "ios")
        AccessibilityInfo.announceForAccessibility(message);
      const durationMs = toastDuration(duration, !!action);
      function schedule(ms) {
        if (active && !closing)
          timer = setTimeout(() => close.current?.(), Math.max(durationMs, ms));
      }
      if (Platform.OS === "android") {
        AccessibilityInfo.getRecommendedTimeoutMillis(durationMs).then(
          schedule,
          () => schedule(durationMs),
        );
      } else schedule(durationMs);
    }
    function motion(value) {
      if (!active) return;
      const first = reduced === null;
      reduced = value;
      if (value) {
        if (closing) return finish();
        flip.setValue(1);
        reveal();
      } else if (first) {
        Animated.timing(flip, {
          toValue: 1,
          duration: 240,
          easing: Easing.linear,
          useNativeDriver: true,
          isInteraction: false,
        }).start(({ finished }) => {
          if (finished) reveal();
        });
      }
    }
    close.current = (runAction = false) => {
      if (closing || !active) return;
      closing = true;
      clearTimeout(timer);
      if (reduced) finish();
      else {
        Animated.timing(flip, {
          toValue: 2,
          duration: 180,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
          isInteraction: false,
        }).start(({ finished }) => {
          if (finished) finish();
        });
      }
      if (runAction) action?.onPress();
    };
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      motion,
    );
    AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => {
        if (reduced === null) motion(value);
      },
      () => motion(true),
    );
    return () => {
      // A dialog may cover the toast while its exit is still in progress.
      if (closing) finish();
      active = false;
      listener.remove();
      clearTimeout(timer);
      flip.stopAnimation();
      close.current = null;
    };
  }, [id, message, duration, action, dismiss, flip]);

  const cardStyle = useMemo(() => flipStyle(flip), [flip]);
  return { cardStyle, ready, close };
}

function flipStyle(flip) {
  return {
    opacity: flip.interpolate({
      inputRange: [0, 0.04, 1.8, 2],
      outputRange: [0, 1, 1, 0],
    }),
    transform: [
      { perspective: 1000 },
      {
        rotateX: flip.interpolate({
          inputRange: [0, 0.5, 0.75, 1, 2],
          outputRange: ["-90deg", "-10deg", "4deg", "0deg", "90deg"],
        }),
      },
    ],
  };
}

export default function AppToast({ item, dismiss }) {
  const { message, type, action } = item;
  const { top } = useSafeAreaInsets();
  const { cardStyle, ready, close } = useToastFlip(item, dismiss);
  return (
    <View
      style={[s.wrap, { top: top + Spacing.sm }]}
      pointerEvents={ready ? "box-none" : "none"}
    >
      <Animated.View style={[s.card, cardStyle]}>
        <View style={s.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={message}
            accessibilityHint="Dismiss notification"
            accessibilityLiveRegion="polite"
            style={s.body}
            onPress={() => close.current?.()}
          >
            <FeedbackBadge type={type} compact />
            <Text style={s.text}>{message}</Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Dismiss notification"
            accessibilityRole="button"
            onPress={() => close.current?.()}
            style={s.close}
          >
            <X color={C.ink} size={20} />
          </Pressable>
        </View>
        {action && (
          <Pressable
            accessibilityRole="button"
            onPress={() => close.current?.(true)}
            style={s.action}
          >
            <Text style={[s.text, { color: C.primaryDark }]}>
              {action.label} →
            </Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: Spacing.lg,
    right: Spacing.lg,
    zIndex: 100,
  },
  card: {
    backgroundColor: C.surfaceWarm,
    borderColor: C.ink,
    borderWidth: Brutalist.borderWidth,
    borderRadius: BorderRadius.xl,
    ...Brutalist.cardShadow,
  },
  row: { flexDirection: "row", alignItems: "center" },
  body: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingLeft: Spacing.md,
    paddingVertical: Spacing.md,
    minHeight: 48,
  },
  text: {
    flexShrink: 1,
    fontFamily: Families.bold,
    color: C.ink,
    fontSize: Typography.md,
  },
  close: {
    width: 48,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  action: {
    borderTopWidth: 1,
    borderColor: C.sandDeep,
    paddingHorizontal: Spacing.lg,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "flex-end",
  },
});
