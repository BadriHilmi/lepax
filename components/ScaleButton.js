import useReducedMotion from "./useReducedMotion";
import { useRef } from "react";
import { Animated, TouchableWithoutFeedback } from "react-native";

export default function ScaleButton({
  children,
  onPress,
  style,
  disabled = false,
  selected = false,
  busy = false,
  accessibilityLabel,
}) {
  const reduced = useReducedMotion();
  const scaleValue = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    if (disabled || reduced) return;
    Animated.spring(scaleValue, {
      toValue: 0.94,
      useNativeDriver: true,
      tension: 180,
      friction: 7,
    }).start();
  };

  const onPressOut = () => {
    if (reduced) {
      scaleValue.setValue(1);
      return;
    }
    Animated.spring(scaleValue, {
      toValue: 1,
      useNativeDriver: true,
      tension: 180,
      friction: 7,
    }).start();
  };

  return (
    <TouchableWithoutFeedback
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected, busy }}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={disabled}
    >
      <Animated.View
        style={[{ transform: [{ scale: reduced ? 1 : scaleValue }] }, style]}
      >
        {children}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}
