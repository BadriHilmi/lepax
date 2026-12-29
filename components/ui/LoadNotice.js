import { useState, useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { RefreshCw, CloudOff, CircleAlert } from "lucide-react-native";
import {
  C,
  Families,
  Spacing,
  Typography,
  BorderRadius,
} from "../../constants/theme";
import AppLoader from "./AppLoader";

// Place above any available rows so a partial failure never hides usable data.
export default function LoadNotice({
  status,
  subject,
  retry,
  hasData = false,
}) {
  // Firestore often serves cached data a moment before the server responds.
  const [showCache, setShowCache] = useState(false);
  useEffect(() => {
    if (status !== "cached") {
      setShowCache(false);
      return;
    }
    const timer = setTimeout(() => setShowCache(true), 1200);
    return () => clearTimeout(timer);
  }, [status]);
  if (status === "loading" || (status === "cached" && !showCache))
    return hasData ? null : (
      <AppLoader size="large" label={"Loading " + subject + "…"} />
    );
  const cached = status === "cached";
  if (!cached && status !== "failed") return null;
  const Icon = cached ? CloudOff : CircleAlert;
  const message = cached
    ? hasData
      ? "Showing saved " + subject + ". Updates may be delayed."
      : "Connect to load " + subject + "."
    : "Couldn’t load " + (hasData ? "all " : "") + subject + ".";
  return (
    <View style={s.card}>
      <View style={s.line}>
        <Icon size={20} color={C.primaryDark} />
        <Text accessibilityLiveRegion="polite" style={s.label}>
          {message}
        </Text>
      </View>
      {!!retry && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"Retry loading " + subject}
          onPress={retry}
          style={s.button}
        >
          <RefreshCw size={16} color={C.primaryDark} />
          <Text style={s.action}>Retry</Text>
        </Pressable>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    alignSelf: "stretch",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: C.surfaceWarm,
    borderColor: C.sandDeep,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    flexGrow: 1,
    flexBasis: 160,
    paddingVertical: Spacing.sm,
  },
  label: {
    flex: 1,
    fontSize: Typography.md,
    color: C.ink,
    fontFamily: Families.medium,
  },
  button: {
    minHeight: 48,
    minWidth: 48,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: Spacing.xs,
  },
  action: {
    fontFamily: Families.bold,
    fontSize: Typography.md,
    color: C.primaryDark,
  },
});
