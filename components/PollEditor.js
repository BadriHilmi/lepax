import { useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Modal,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  Pressable,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Plus, X, Check, Timer } from "lucide-react-native";
import AppButton from "./ui/AppButton";
import { C, Families, Touch } from "../constants/theme";
import { parsePollHours, uniqueOptions } from "../utils/polls";
import DatePickerInput from "./DatePickerInput";
import SpotPicker from "./SpotPicker";
import { formatDateTimeDisplay } from "../utils/date";
import { FieldError } from "./FormField";
import useFormScroll from "./useFormScroll";
import { usePauseToasts } from "../context/ToastContext";
import { useDialogHost } from "../context/DialogContext";
import { planErrorDialog } from "../utils/feedback";
import { discardChanges, pollHasChanges } from "../utils/confirmations";

export function optionLabel(row) {
  return row.at
    ? formatDateTimeDisplay(row.at, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : row.label;
}

export default function PollEditor({
  plan,
  topic,
  title,
  onClose,
  onStart,
  busy,
}) {
  const insets = useSafeAreaInsets();
  usePauseToasts(true);
  const date = topic === "datePoll";
  const place = topic === "placePoll";
  const physical = place && plan.mode !== "online";
  const [options, setOptions] = useState(() =>
    date
      ? [{ at: Date.parse(plan.date) }]
      : place
        ? [{ label: plan.location, pin: plan.locationCoord || null }]
        : [],
  );
  const [draft, setDraft] = useState({});
  const originalOptions = useRef(options);
  const {
    api: { showDialog },
    dialog,
  } = useDialogHost();
  const [custom, setCustom] = useState(false);
  const [customHours, setCustomHours] = useState("");
  const { scrollProps, onFieldFocus, typing } = useFormScroll();
  const [editingHours, setEditingHours] = useState(false);
  const hoursInput = useRef(null);
  const hours = custom ? parsePollHours(customHours) : 1;
  const endsAtStart =
    hours !== null && Date.now() + hours * 3600000 >= Date.parse(plan.date);
  const [error, setError] = useState("");
  const ready = date ? !!draft.at : !!draft.label?.trim();
  function change(value) {
    setError("");
    setDraft(value);
  }
  function add(value = draft) {
    try {
      const rows = uniqueOptions(topic, [...options, value]);
      setOptions(rows);
      change({});
      Keyboard.dismiss();
    } catch (e) {
      setError(e.message);
    }
  }
  const examples = place
    ? ["Discord", "Google Meet", "WhatsApp", "Zoom"]
    : plan.mode === "online"
      ? ["Game night", "Watch party", "Sembang"]
      : ["Mamak", "Karaoke", "Badminton", "Movie night"];
  const close = () => {
    if (busy || dialog) return;
    if (!pollHasChanges(originalOptions.current, options, draft, customHours))
      return onClose();
    showDialog(
      discardChanges(
        "Discard this poll?",
        "Your unsaved choices and timer settings will be lost.",
        onClose,
      ),
    );
  };
  const count = options.length + (ready ? 1 : 0);
  const canStart = count >= 2 && hours !== null && !busy;
  async function start() {
    if (!canStart) return;
    let choices;
    try {
      choices = uniqueOptions(topic, ready ? [...options, draft] : options);
    } catch (e) {
      setError(e.message);
      return;
    }
    Keyboard.dismiss();
    try {
      await onStart(choices, hours);
    } catch (e) {
      showDialog(planErrorDialog("Couldn’t start the poll", e, start));
    }
  }
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}
        behavior="padding"
      >
        <View style={s.header}>
          <Text style={s.title}>{title} poll</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close poll editor"
            onPress={close}
            style={Touch.icon}
            disabled={busy}
          >
            <X size={24} color={C.ink} />
          </Pressable>
        </View>
        <ScrollView
          {...scrollProps}
          pointerEvents={busy ? "none" : "auto"}
          style={{ flex: 1 }}
          contentContainerStyle={s.content}
        >
          <View style={{ gap: 10 }}>
            <View style={s.wrap}>
              <Timer size={18} color={C.primaryDark} />
              <Text style={s.label}>Voting timer</Text>
            </View>
            <View style={s.wrap}>
              {[false, true].map((isCustom) => (
                <Pressable
                  key={String(isCustom)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: custom === isCustom }}
                  disabled={busy}
                  style={[
                    s.row,
                    { flexGrow: 1, flexBasis: 120, justifyContent: "center" },
                    custom === isCustom && { backgroundColor: C.sun },
                  ]}
                  onPress={() => {
                    if (!isCustom) Keyboard.dismiss();
                    else if (custom) {
                      hoursInput.current?.focus();
                    }
                    setCustom(isCustom);
                  }}
                >
                  {custom === isCustom && <Check size={17} color={C.ink} />}
                  <Text style={s.label}>{isCustom ? "Custom" : "1 hour"}</Text>
                </Pressable>
              ))}
            </View>
            {custom && (
              <View
                style={[
                  s.row,
                  { paddingVertical: 0, gap: 8, flexWrap: "wrap" },
                ]}
              >
                <TextInput
                  ref={hoursInput}
                  autoFocus
                  onFocus={() => {
                    setEditingHours(true);
                    onFieldFocus();
                  }}
                  onBlur={() => setEditingHours(false)}
                  accessibilityLabel="Voting duration in hours"
                  keyboardType="number-pad"
                  returnKeyType="done"
                  style={[
                    s.label,
                    { flexGrow: 1, flexBasis: 60, padding: 0, minHeight: 48 },
                  ]}
                  placeholder="e.g. 3"
                  placeholderTextColor={C.muted}
                  value={customHours}
                  onChangeText={setCustomHours}
                  editable={!busy}
                  selectTextOnFocus
                />
                <Text style={s.label}>{hours === 1 ? "hour" : "hours"}</Text>
                {typing && editingHours && (
                  <Pressable
                    accessibilityRole="button"
                    style={Touch.action}
                    onPress={Keyboard.dismiss}
                  >
                    <Text style={[s.label, { color: C.primary }]}>Done</Text>
                  </Pressable>
                )}
              </View>
            )}
            {custom && customHours !== "" && hours === null && (
              <FieldError message="Enter a whole number of hours starting at 1." />
            )}
            <Text style={s.note}>
              {endsAtStart
                ? "Voting will close when the plan starts at " +
                  optionLabel({ at: Date.parse(plan.date) }) +
                  ", unless you confirm a winner earlier."
                : "The timer starts when you post the poll. Confirming a winner ends voting early."}
            </Text>
          </View>
          <Text style={s.label}>Add 2–5 choices</Text>
          <View style={{ gap: 8 }}>
            {options.map((item, i) => (
              <View
                style={[s.row, { paddingVertical: 2, paddingRight: 0 }]}
                key={i}
              >
                <Text style={s.number}>{i + 1}</Text>
                <Text style={[s.label, { flex: 1 }]}>
                  {optionLabel(item)}
                  {item.pin ? " · Pinned" : ""}
                </Text>
                <Pressable
                  style={Touch.icon}
                  disabled={busy}
                  accessibilityLabel={"Remove " + optionLabel(item)}
                  accessibilityRole="button"
                  onPress={() => {
                    setOptions(options.filter((_, j) => i !== j));
                    setError("");
                  }}
                >
                  <X size={19} color={C.ink} />
                </Pressable>
              </View>
            ))}
          </View>
          {options.length < 5 && (
            <View style={{ gap: 12 }}>
              {date ? (
                <DatePickerInput
                  label="Another date & time"
                  value={draft.at ? new Date(draft.at) : null}
                  mode="datetime"
                  futureOnly
                  placeholder="Choose a time"
                  onChange={(d) => change({ at: d.getTime() })}
                />
              ) : physical ? (
                <SpotPicker
                  key={options.length}
                  onInputFocus={onFieldFocus}
                  location={draft.label || ""}
                  coord={draft.pin || null}
                  manualPin={!!draft.manual}
                  onChange={(label, pin, manual = false) =>
                    change({ label, pin, manual })
                  }
                />
              ) : (
                <>
                  <TextInput
                    editable={!busy}
                    onFocus={onFieldFocus}
                    style={[s.row, s.label]}
                    accessibilityLabel={place ? "Platform" : "Activity"}
                    placeholder={
                      place ? "Platform or channel" : "What could you do?"
                    }
                    placeholderTextColor={C.muted}
                    maxLength={120}
                    returnKeyType="done"
                    value={draft.label || ""}
                    onChangeText={(label) => change({ label })}
                    onSubmitEditing={() => {
                      if (ready) add();
                    }}
                  />
                  <View style={s.wrap}>
                    {examples
                      .filter(
                        (label) => !options.some((o) => o.label === label),
                      )
                      .map((label) => (
                        <Pressable
                          key={label}
                          accessibilityRole="button"
                          disabled={busy}
                          style={s.chip}
                          onPress={() =>
                            ready ? change({ label }) : add({ label })
                          }
                        >
                          <Text style={s.label}>{label}</Text>
                        </Pressable>
                      ))}
                  </View>
                </>
              )}

              <FieldError message={error} />
              <Pressable
                accessibilityRole="button"
                style={[s.add, (!ready || busy) && { backgroundColor: C.sand }]}
                disabled={!ready || busy}
                onPress={() => add()}
              >
                <Plus size={18} color={C.ink} />
                <Text style={s.label}>Add option</Text>
              </Pressable>
            </View>
          )}
          {options.length === 5 && <FieldError message={error} />}
          <Text style={s.note}>
            Each person gets one vote. Votes are linked to accounts. Confirm the
            result before the plan starts.
          </Text>
        </ScrollView>
        {(busy || !typing || (canStart && !editingHours)) && (
          <View
            style={{
              paddingHorizontal: 16,
              paddingTop: typing ? 4 : 16,
              paddingBottom: typing ? 4 : Math.max(16, insets.bottom),
            }}
          >
            <AppButton
              label={
                (ready ? "Add & start poll" : "Start poll") +
                " · " +
                count +
                "/5"
              }
              loading={busy}
              loadingLabel="Starting…"
              disabled={!canStart}
              onPress={start}
            />
          </View>
        )}
      </KeyboardAvoidingView>
      {/* Present inside the editor's native modal so Back dismisses the question first. */}
      {dialog}
    </Modal>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    paddingLeft: 20,
    paddingRight: 8,
    borderBottomWidth: 2,
    borderColor: C.ink,
  },
  title: { flex: 1, fontFamily: Families.display, fontSize: 22, color: C.ink },
  content: { padding: 20, gap: 16 },
  note: {
    fontFamily: Families.medium,
    fontSize: 14,
    lineHeight: 20,
    color: C.primaryDark,
  },
  label: {
    flexShrink: 1,
    fontFamily: Families.bold,
    fontSize: 15,
    color: C.ink,
  },
  number: { fontFamily: Families.bold, color: C.primary, fontSize: 16 },
  row: {
    minHeight: 48,
    backgroundColor: C.surface,
    borderWidth: 1.5,
    borderColor: C.ink,
    padding: 14,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  wrap: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: {
    ...Touch.action,
    borderWidth: 1,
    borderColor: C.ink,
    padding: 10,
    borderRadius: 20,
    backgroundColor: C.surfaceWarm,
  },
  add: {
    ...Touch.action,
    backgroundColor: C.sun,
    padding: 14,
    borderRadius: 14,
    borderColor: C.ink,
    borderWidth: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
});
