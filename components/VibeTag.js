import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { VIBE_COLORS, C, Families, Touch } from "../constants/theme";

import {
  Coffee,
  Utensils,
  Compass,
  Wallet,
  Zap,
  Trophy,
  Gem,
  Landmark,
  Trees,
  Moon,
  Heart,
  Car,
  Gamepad2,
  Clapperboard,
  Sparkles,
} from "lucide-react-native";

const icons = {
  chill: Coffee,
  foodie: Utensils,
  adventure: Compass,
  budget: Wallet,
  spontaneous: Zap,
  sports: Trophy,
  luxury: Gem,
  culture: Landmark,
  nature: Trees,
  nightlife: Moon,
  wellness: Heart,
  roadtrip: Car,
  gaming: Gamepad2,
  movies: Clapperboard,
};
export function VibeIcon({ label, size = 16 }) {
  const Icon = icons[label] || Sparkles;
  return <Icon size={size} color={VIBE_COLORS[label]?.text || C.ink} />;
}

const TILT_MAPPING = {
  chill: "-1.5deg",
  foodie: "1.2deg",
  adventure: "-1deg",
  budget: "1.8deg",
  spontaneous: "-2.2deg",
  luxury: "-0.8deg", // Subtle, elegant tilt
  culture: "1.5deg", // Artistic and historical
  nature: "-1.7deg", // Earthy, outdoorsy
  nightlife: "2.5deg", // High energy, dynamic tilt
  wellness: "-0.5deg", // Calming, almost perfectly balanced
  roadtrip: "2.0deg", // Quirky, on-the-move vibe
  sports: "1.0deg",
  Sports: "1.0deg", // Active, energetic tilt
};

export default function VibeTag({ label, onPress }) {
  const vc = VIBE_COLORS[label] || {
    bg: C.surfaceWarm,
    text: C.muted,
    border: C.border,
  };
  const rotation = TILT_MAPPING[label] ?? "0deg";

  const Content = (
    <View
      style={[
        styles.tag,
        {
          backgroundColor: vc.bg,
          transform: [{ rotate: rotation }],
        },
      ]}
    >
      <VibeIcon label={label} size={13} />
      <Text style={[styles.text, { color: vc.text }]}>{label}</Text>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={"Filter by " + label}
        style={Touch.action}
        onPress={onPress}
        activeOpacity={0.8}
      >
        {Content}
      </TouchableOpacity>
    );
  }
  return Content;
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 4,
    borderWidth: 1.8,
    borderColor: C.ink,
    shadowColor: C.ink,
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 1,
  },
  text: {
    fontSize: 12,
    fontFamily: Families.bold,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});
