import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { C, Families, Spacing, Typography } from "../../constants/theme";
import Hourglass from "./Hourglass";

export default function AppLoader({
  size = "small",
  color = C.primary,
  label,
  accessibilityLabel = label || "Loading",
}) {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    function motion(value) {
      if (active) setReduced(value);
    }
    AccessibilityInfo.isReduceMotionEnabled().then(motion, () => motion(false));
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      motion,
    );
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  return (
    <View
      style={s.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
    >
      {size === "large" ? (
        <Hourglass reduced={reduced}>
          <Ring color={color} reduced={reduced} large />
        </Hourglass>
      ) : (
        <Ring color={color} reduced={reduced} />
      )}
      {label ? <Text style={s.text}>{label}</Text> : null}
    </View>
  );
}

function Ring({ color, reduced, large }) {
  const turn = useRef(new Animated.Value(0)).current;
  const diameter = large ? 36 : 20;
  useEffect(() => {
    turn.setValue(0);
    if (reduced) return;
    const cycle = Animated.loop(
      Animated.timing(turn, {
        toValue: 1,
        duration: 950,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    cycle.start();
    return () => cycle.stop();
  }, [turn, reduced]);
  return (
    <Animated.View
      style={{
        width: diameter,
        height: diameter,
        borderRadius: diameter / 2,
        borderWidth: large ? 5 : 3,
        borderColor: color,
        borderTopColor: color === C.ink ? C.surface : C.sun,
        transform: [
          {
            rotate: turn.interpolate({
              inputRange: [0, 1],
              outputRange: ["0deg", "360deg"],
            }),
          },
        ],
      }}
    />
  );
}
const s = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", gap: Spacing.md },
  text: {
    fontFamily: Families.semibold,
    fontSize: Typography.md,
    color: C.primaryDark,
    textAlign: "center",
  },
});
