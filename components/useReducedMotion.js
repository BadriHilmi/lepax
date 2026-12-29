import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

// Start still while the system preference is being read.
export default function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let pending = true;
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        pending = false;
        setReduced(value);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => {
        if (pending) setReduced(value);
      },
      () => {},
    );
    return () => {
      pending = false;
      listener.remove();
    };
  }, []);
  return reduced;
}
