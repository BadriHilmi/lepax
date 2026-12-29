import { useEffect, useRef } from "react";
import { StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNetworkState } from "expo-network";
import { WifiOff } from "lucide-react-native";
import { C, Families, Spacing, Typography } from "../../constants/theme";
import { useToast } from "../../context/ToastContext";
import { isOffline } from "../../utils/loadState";

export default function OfflineBar() {
  const state = useNetworkState();
  const offline = isOffline(state);
  const previous = useRef(false);
  const { showToast } = useToast();
  useEffect(() => {
    if (offline) previous.current = true;
    else if (previous.current && state.isConnected === true) {
      previous.current = false;
      showToast("Back online", "success");
    }
  }, [offline, state.isConnected, showToast]);
  if (!offline) return null;
  return (
    <SafeAreaView
      edges={["bottom"]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={s.bar}
    >
      <WifiOff color={C.ink} size={18} />
      <Text style={s.label}>Offline · Updates may be delayed</Text>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    padding: Spacing.sm,
    backgroundColor: C.sun,
  },
  label: {
    fontFamily: Families.bold,
    fontSize: Typography.base,
    color: C.ink,
    flexShrink: 1,
  },
});
