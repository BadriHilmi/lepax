import { useState } from "react";
import {
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Sparkles, ChevronDown, ChevronUp } from "lucide-react-native";
import { C, Touch, Families } from "../constants/theme";
import { parseQuickPlan } from "../utils/quickPlan";
import { useDialog } from "../context/DialogContext";
import { destructiveAction } from "../utils/confirmations";

const examples = [
  [
    "BM",
    "Jom makan kat Pelita SS15 esok pukul sembilan malam, bajet RM20 seorang",
  ],
  [
    "English",
    "Coffee at KLCC tomorrow at 10 am, then lunch at Suria KLCC at 1 pm",
  ],
  ["Manglish", "Esok mlm main Valorant kat Discord pkl 10 lah"],
];

export default function QuickPlan({
  uid,
  friends,
  onApply,
  onInputFocus,
  typing,
  text,
  setText,
}) {
  const { showDialog } = useDialog();
  const [expanded, setExpanded] = useState(() => !!text.trim());
  const [preview, setPreview] = useState(null);
  function change(value) {
    setText(value);
    setPreview(null);
  }
  function loadExample(value) {
    if (!text.trim() || examples.some(([, sample]) => sample === text))
      return change(value);
    showDialog(
      destructiveAction({
        title: "Replace your text?",
        message: "This example will replace what you typed in Quick Plan.",
        confirmText: "Replace",
        onConfirm: () => change(value),
      }),
    );
  }
  async function previewPlan() {
    Keyboard.dismiss();
    let places = [];
    try {
      const saved = JSON.parse(
        await AsyncStorage.getItem("lepax:places:" + uid),
      );
      if (saved)
        places = [
          ...saved.stars,
          ...saved.recent.filter(
            (item) => !saved.stars.some((s) => s.label === item.label),
          ),
        ];
    } catch {
      /* Saved pins are optional. */
    }
    setPreview({
      input: text,
      plan: parseQuickPlan(text, { friends, places }),
    });
  }
  const plan = preview?.input === text ? preview.plan : null;
  const Toggle = expanded ? ChevronUp : ChevronDown;
  const previewButton = (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={!text.trim()}
      style={[s.button, !text.trim() && { opacity: 0.5 }]}
      onPress={previewPlan}
    >
      <Text style={s.cta}>Preview plan</Text>
    </TouchableOpacity>
  );
  return (
    <View style={s.card}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => {
          if (expanded) Keyboard.dismiss();
          setExpanded(!expanded);
        }}
        style={s.header}
      >
        <Sparkles size={22} color={C.primaryDark} />
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Quick plan</Text>
          <Text style={s.body}>Type or use your keyboard mic</Text>
        </View>
        <Toggle size={20} color={C.ink} />
      </TouchableOpacity>
      {expanded && (
        <>
          <TextInput
            autoFocus
            onFocus={onInputFocus}
            style={[s.input, typing && { maxHeight: 120 }]}
            accessibilityLabel="Describe your plan"
            multiline
            maxLength={500}
            placeholder={examples[0][1]}
            placeholderTextColor={C.muted}
            value={text}
            onChangeText={change}
          />
          {typing && !plan && previewButton}
          <View style={s.row}>
            <Text style={s.body}>Try</Text>
            {examples.map(([label, value]) => (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={label + " example"}
                key={label}
                style={s.chip}
                onPress={() => loadExample(value)}
              >
                <Text style={s.bold}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.body}>
            Lepax reads the text on this phone. Your keyboard may use the
            internet for dictation.
          </Text>
          {plan ? (
            <View style={s.preview}>
              <Text style={s.title}>{plan.title}</Text>
              <Text style={s.bold}>
                {plan.day?.toLocaleDateString("en-GB", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }) || "Date needed"}{" "}
                · {plan.time || "Time needed"}
              </Text>
              <Text style={s.body}>
                {plan.online ? "Online" : "In person"}
                {plan.pin ? " · Saved pin" : ""}
                {plan.budget ? " · RM" + plan.budget + " each" : ""}
              </Text>
              {plan.vibes.length > 0 && (
                <Text style={s.body}>
                  {plan.vibes.map((v) => "#" + v).join("  ")}
                </Text>
              )}
              {plan.guests.length > 0 && (
                <Text style={s.bold}>
                  Select {plan.guests.map((f) => "@" + f.username).join(", ")}{" "}
                  for invite only
                </Text>
              )}
              {plan.itinerary.map((stop, i) => (
                <Text key={i} style={s.body}>
                  {[stop.time || "Any time", stop.activity, stop.location]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ))}
              {plan.notes.map((note, i) => (
                <Text key={i} style={s.note}>
                  {note}
                </Text>
              ))}
              <TouchableOpacity
                accessibilityRole="button"
                style={s.button}
                onPress={() => onApply(plan)}
              >
                <Text style={s.cta}>Use details & review</Text>
              </TouchableOpacity>
            </View>
          ) : (
            !typing && previewButton
          )}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    backgroundColor: C.mint,
    borderRadius: 18,
    borderColor: C.ink,
    borderWidth: 2,
    padding: 14,
    gap: 12,
    marginBottom: 20,
  },
  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  title: { color: C.ink, fontFamily: Families.bold, fontSize: 17 },
  body: {
    color: C.primaryDark,
    fontFamily: Families.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  bold: { color: C.ink, fontFamily: Families.bold, fontSize: 13 },
  input: {
    backgroundColor: C.surface,
    borderColor: C.ink,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
    fontFamily: Families.medium,
    color: C.ink,
    fontSize: 16,
    minHeight: 98,
    maxHeight: 180,
    textAlignVertical: "top",
  },
  chip: {
    ...Touch.action,
    alignItems: "center",
    backgroundColor: C.surfaceWarm,
    borderColor: C.ink,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  button: {
    ...Touch.action,
    backgroundColor: C.primary,
    borderRadius: 12,
    alignItems: "center",
    padding: 13,
  },
  cta: { fontFamily: Families.bold, color: C.surface, fontSize: 15 },
  preview: {
    gap: 8,
    backgroundColor: C.surface,
    borderRadius: 12,
    padding: 12,
  },
  note: { color: C.errorText, fontFamily: Families.semibold, fontSize: 13 },
});
