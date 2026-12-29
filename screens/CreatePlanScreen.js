// screens/CreatePlanScreen.js
import { useCallback, useState, useRef, useEffect } from "react";
import {
  KeyboardAvoidingView,
  Keyboard,
  useWindowDimensions,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { usePreventRemove } from "@react-navigation/native";
import { makePlan, savePlan } from "../firebase/plans";
import { planErrors } from "../utils/formValidation";
import useFormScroll from "../components/useFormScroll";
import { pollEdits } from "../utils/polls";
import { usePlans } from "../context/PlansContext";
import { useToast } from "../context/ToastContext";
import { useDialog } from "../context/DialogContext";
import { planErrorDialog } from "../utils/feedback";
import {
  destructiveAction,
  planSaveWarning,
  discardChanges,
  hasStopDetails,
} from "../utils/confirmations";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VibeIcon } from "../components/VibeTag";
import {
  Monitor,
  MapPin,
  ArrowUp,
  ArrowDown,
  Check,
} from "lucide-react-native";
import { db } from "../firebase/config";
import AppButton from "../components/ui/AppButton";
import { useAuth } from "../context/AuthContext";
import {
  C,
  VIBE_COLORS,
  VIBES,
  Families,
  Brutalist,
  Spacing,
  Touch,
} from "../constants/theme";
import LoadNotice from "../components/ui/LoadNotice";
import DatePickerInput from "../components/DatePickerInput";
import QuickPlan from "../components/QuickPlan";
import SpotPicker from "../components/SpotPicker";
import FormField, { FieldError } from "../components/FormField";
import AppIcon from "../components/AppIcon";
import DateTimeSheet from "../components/ui/DateTimeSheet";

// ─── Constants ────────────────────────────────────────────────────────────────

const VISIBILITY_OPTIONS = [
  {
    value: "private",
    label: "Invite only",
    desc: "Just you and the people you invite",
    icon: "lock",
  },
  {
    value: "friends",
    label: "Friends",
    desc: "Visible to your friends",
    icon: "users",
  },
  {
    value: "public",
    label: "Public",
    desc: "Anyone can discover it",
    icon: "globe",
  },
];

const STEPS = [
  "Who can see it?",
  "When and where?",
  "Itinerary · Optional",
  "Set the vibe",
];

const makeStopId = () => Math.random().toString(36).slice(2, 8);
const makeStop = () => ({
  id: makeStopId(),
  time: "",
  activity: "",
  location: "",
});

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function CreatePlanScreen({ navigation, route }) {
  const { profile, user } = useAuth();
  const { friends, hosted, statuses, refresh } = usePlans();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const insets = useSafeAreaInsets();
  const { edit, copy, invite } = route.params ?? {};
  const initial = edit || copy || {};
  const [quickApplied, setQuickApplied] = useState(false);
  const [quickText, setQuickText] = useState("");
  const unapplied = !quickApplied && !!quickText.trim();
  const [step, setStep] = useState(1);
  const { scrollProps, onFieldFocus, reveal, typing } = useFormScroll({
    alignTop: step === 1,
  });
  const detailRefs = useRef({});
  const [showRequired, setShowRequired] = useState(false);
  const [focusError, setFocusError] = useState(null);
  const [savingAction, setSavingAction] = useState(null);
  const saving = savingAction !== null;
  const saveLock = useRef(false);
  const { width, fontScale } = useWindowDimensions();
  const stackFooter = width / fontScale < 265 && !typing;
  const [visibility, setVisibility] = useState(
    edit?.draftAudience ||
      edit?.visibility ||
      (invite || copy ? "private" : "friends"),
  );
  const [invited, setInvited] = useState(
    edit
      ? (edit.date ? edit.invited : edit.draftInvited) || []
      : invite
        ? [invite.uid]
        : [],
  );
  const [title, setTitle] = useState(initial.title || "");
  const [date, setDate] = useState(() =>
    edit && (edit.date || edit.draftDate)
      ? new Date(edit.date || edit.draftDate)
      : null,
  );
  const [online, setOnline] = useState(initial.mode === "online");
  const [platform, setPlatform] = useState(
    initial.mode === "online" ? initial.location : "Discord",
  );
  const [link, setLink] = useState(edit?.link || "");
  const [location, setLocation] = useState(
    initial.mode === "online" ? "" : initial.location || "",
  );
  const [locationCoord, setLocationCoord] = useState(
    initial.locationCoord || null,
  );
  const [manualPin, setManualPin] = useState(false);
  const [budget, setBudget] = useState(String(initial.budget || ""));
  const [capacity, setCapacity] = useState(String(initial.capacity || ""));
  const [itinerary, setItinerary] = useState(() =>
    (initial.itinerary || []).map((stop) => ({ ...makeStop(), ...stop })),
  );
  const [selectedVibes, setSelectedVibes] = useState(initial.vibes || []);
  const guests = [...friends];
  if (invite && !guests.some((p) => p.uid === invite.uid)) guests.push(invite);
  const place = online ? platform : location;
  function moveStop(i, delta) {
    setItinerary((old) => {
      const rows = [...old];
      const [row] = rows.splice(i, 1);
      rows.splice(i + delta, 0, row);
      return rows;
    });
  }

  const updateStop = useCallback(
    (id, field, val) =>
      setItinerary((prev) =>
        prev.map((item) => (item.id === id ? { ...item, [field]: val } : item)),
      ),
    [],
  );

  function removeStop(stop) {
    const remove = () =>
      setItinerary((prev) => prev.filter((item) => item.id !== stop.id));
    if (!hasStopDetails(stop)) return remove();
    showDialog(
      destructiveAction({
        title: "Delete this stop?",
        message:
          "This removes “" +
          (stop.activity?.trim() || stop.location?.trim() || stop.time) +
          "” from the itinerary.",
        confirmText: "Delete stop",
        onConfirm: remove,
      }),
    );
  }

  const addStop = useCallback(
    () => setItinerary((prev) => [...prev, makeStop()]),
    [],
  );

  // ── Vibes ─────────────────────────────────────────────────────────────────

  const toggleVibe = useCallback(
    (v) =>
      setSelectedVibes((prev) =>
        prev.includes(v)
          ? prev.filter((x) => x !== v)
          : prev.length < 3
            ? [...prev, v]
            : prev,
      ),
    [],
  );

  const snapshot = JSON.stringify([
    title,
    date,
    visibility,
    invited,
    platform,
    online,
    link,
    location,
    locationCoord,
    budget,
    capacity,
    itinerary.filter(hasStopDetails),
    selectedVibes,
  ]);
  const original = useRef(snapshot);
  function applyQuick(plan) {
    function fill() {
      setTitle(plan.title);
      setOnline(plan.online);
      setPlatform(plan.online ? plan.location : "Discord");
      setLocation(plan.online ? "" : plan.location);
      setLocationCoord(plan.pin);
      setManualPin(false);
      setLink("");
      setDate(plan.date);
      setBudget(plan.budget);
      setSelectedVibes(plan.vibes);
      setItinerary(plan.itinerary.map((row) => ({ ...makeStop(), ...row })));
      if (plan.guests.length) {
        setVisibility("private");
        setInvited((previous) => [
          ...new Set([...previous, ...plan.guests.map((f) => f.uid)]),
        ]);
      }
      setQuickApplied(true);
      showToast("Details filled. Review your audience and guests.", "success");
    }
    if (
      title ||
      date ||
      location ||
      link ||
      budget ||
      itinerary.some(hasStopDetails) ||
      selectedVibes.length ||
      online
    ) {
      showDialog(
        destructiveAction({
          title: "Replace plan details?",
          message:
            "Quick Plan replaces your activity, date, place, room link, budget, stops and vibes. Existing guests stay selected.",
          confirmText: "Replace",
          onConfirm: fill,
        }),
      );
    } else fill();
  }
  const [completed, setCompleted] = useState(null);
  usePreventRemove(
    !completed && (saving || unapplied || snapshot !== original.current),
    ({ data }) => {
      if (saving) return;
      showDialog(
        discardChanges(
          "Discard changes?",
          unapplied
            ? "Your Quick Plan text and any unsaved details will be lost."
            : "Your unsaved plan changes will be lost.",
          () => navigation.dispatch(data.action),
        ),
      );
    },
  );
  const hasStops = itinerary.some((x) => x.activity.trim());
  const details = { title, date, place, online, link, budget, capacity };
  const canNext =
    step !== 3 ||
    itinerary.every(
      (x) => x.activity.trim() || (!x.time && !x.location.trim()),
    );
  function checkDetails(draft) {
    const first = Object.keys(planErrors(details, draft))[0];
    if (!first) return true;
    if (!draft) setShowRequired(true);
    setStep(2);
    setFocusError(first);
    return false;
  }
  useEffect(() => {
    if (!focusError || step !== 2) return;
    const target = detailRefs.current[focusError];
    if (focusError === "date") Keyboard.dismiss();
    else target?.focus();
    reveal(target);
    setFocusError(null);
  }, [step, focusError, reveal]);
  function moveTo(next) {
    Keyboard.dismiss();
    setStep(next);
  }
  const source = copy
    ? { planId: copy.id, hostUsername: copy.hostUsername }
    : edit?.forkedFrom;
  async function submit(draft = false, confirmed = false) {
    if (saveLock.current || completed) return;
    if (!checkDetails(draft)) return;
    Keyboard.dismiss();
    const values = {
      title,
      date,
      location: place,
      locationCoord,
      visibility,
      link,
      mode: online ? "online" : "inPerson",
      itinerary,
      vibes: selectedVibes,
      invited,
      budget,
      capacity: Number(capacity),
    };
    try {
      if (!confirmed) {
        // Preview the same result removals as the transaction, without writing.
        const pollChanges = edit?.date
          ? pollEdits(
              hosted.find((plan) => plan.id === edit.id) ?? edit,
              makePlan(values),
              edit,
            )
          : {};
        const message = planSaveWarning({ unapplied, itinerary, pollChanges });
        if (message) {
          showDialog(
            destructiveAction({
              title: edit?.date
                ? "Clear poll results?"
                : draft
                  ? "Save this draft?"
                  : "Post without Quick Plan?",
              message,
              cancelText: "Keep editing",
              confirmText: draft
                ? "Save draft"
                : edit?.date
                  ? "Save changes"
                  : "Post plan",
              loadingLabel: "Saving…",
              onConfirm: () => submit(draft, true),
            }),
          );
          return;
        }
      }
      saveLock.current = true;
      setSavingAction(draft ? "draft" : "plan");
      const id = await savePlan(db, profile, values, {
        editId: edit?.id,
        originalPlan: edit,
        source,
        draft,
      });
      showToast(
        draft
          ? "Draft saved"
          : edit?.date
            ? "Plan updated"
            : "Jom! Plan posted",
        "success",
      );
      setCompleted(id);
    } catch (err) {
      showDialog(
        planErrorDialog(
          draft ? "Couldn’t save your draft" : "Couldn’t save the plan",
          err,
          () => submit(draft, confirmed),
        ),
      );
    } finally {
      saveLock.current = false;
      setSavingAction(null);
    }
  }

  useEffect(() => {
    if (!completed) return;
    if (edit) navigation.goBack();
    else navigation.replace("PlanDetail", { planId: completed });
  }, [completed, navigation, edit]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      {/* Nav */}
      <View style={[styles.navBar, { paddingTop: insets.top + Spacing.xs }]}>
        <TouchableOpacity
          onPress={() => (step > 1 ? moveTo(step - 1) : navigation.goBack())}
          accessibilityRole="button"
          style={Touch.action}
          disabled={saving}
        >
          <Text style={styles.back}>{step > 1 ? "← Back" : "Cancel"}</Text>
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.navTitle}>
          {edit ? "Edit plan" : copy ? "Copy plan" : "New plan"}
        </Text>
        <Text style={styles.stepCount}>
          {step}/{STEPS.length}
        </Text>
      </View>

      {/* Progress bar */}
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Plan progress"
        accessibilityValue={{ min: 1, max: STEPS.length, now: step }}
        style={styles.progressTrack}
      >
        <View
          style={[
            styles.progressFill,
            { width: `${(step / STEPS.length) * 100}%` },
          ]}
        />
      </View>

      <ScrollView
        key={step}
        pointerEvents={saving ? "none" : "auto"}
        {...scrollProps}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          step === 2 && typing && styles.detailInputSpace,
        ]}
        showsVerticalScrollIndicator={false}
      >
        {step === 1 && !edit && !copy && !quickApplied && (
          <QuickPlan
            text={quickText}
            setText={setQuickText}
            uid={user.uid}
            friends={guests}
            onApply={applyQuick}
            onInputFocus={onFieldFocus}
            typing={typing}
          />
        )}
        <Text style={styles.stepTitle}>{STEPS[step - 1]}</Text>

        {step === 1 && (
          <View style={styles.form}>
            <StepVisibility visibility={visibility} onSelect={setVisibility} />
            <Text style={styles.fieldLabel}>
              Invite people · {invited.length} selected
            </Text>
            <LoadNotice
              status={statuses.people}
              subject="friends"
              hasData={!!guests.length}
              retry={refresh}
            />
            {guests.length ? (
              <View style={styles.vibeGrid}>
                {guests.map((person) => (
                  <TouchableOpacity
                    key={person.uid}
                    accessibilityRole="checkbox"
                    accessibilityState={{
                      checked: invited.includes(person.uid),
                    }}
                    style={[
                      styles.choice,
                      invited.includes(person.uid) && styles.chosen,
                    ]}
                    onPress={() =>
                      setInvited((ids) =>
                        ids.includes(person.uid)
                          ? ids.filter((id) => id !== person.uid)
                          : [...ids, person.uid],
                      )
                    }
                  >
                    <Text style={styles.fieldLabel}>
                      {invited.includes(person.uid) ? "✓ " : ""}@
                      {person.username}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <TouchableOpacity
                style={{ minHeight: 48, justifyContent: "center" }}
                accessibilityRole="button"
                onPress={() => navigation.navigate("AddFriend")}
              >
                <Text style={styles.back}>Find friends to invite →</Text>
              </TouchableOpacity>
            )}
            {statuses.people === "ready" &&
              invited.some((id) => !guests.some((p) => p.uid === id)) && (
                <TouchableOpacity
                  accessibilityRole="button"
                  style={Touch.action}
                  onPress={() =>
                    showDialog(
                      destructiveAction({
                        title: "Remove invitations?",
                        message:
                          "People outside your friend list will be removed from this plan’s invitation list.",
                        confirmText: "Remove",
                        onConfirm: () =>
                          setInvited((ids) =>
                            ids.filter((id) =>
                              guests.some((p) => p.uid === id),
                            ),
                          ),
                      }),
                    )
                  }
                >
                  <Text style={styles.back}>
                    Remove invitations outside your friend list
                  </Text>
                </TouchableOpacity>
              )}
          </View>
        )}

        {step === 2 && (
          <StepDetails
            fields={detailRefs.current}
            onFieldFocus={onFieldFocus}
            errors={planErrors(details)}
            showRequired={showRequired}
            online={online}
            setOnline={setOnline}
            platform={platform}
            setPlatform={setPlatform}
            link={link}
            setLink={setLink}
            budget={budget}
            setBudget={setBudget}
            capacity={capacity}
            setCapacity={setCapacity}
            title={title}
            onTitleChange={setTitle}
            date={date}
            onDateChange={setDate}
            location={location}
            locationCoord={locationCoord}
            manualPin={manualPin}
            onChange={(label, pin, manual = false) => {
              setLocation(label);
              setLocationCoord(pin);
              setManualPin(manual);
            }}
          />
        )}

        {step === 3 && (
          <StepItinerary
            onFieldFocus={onFieldFocus}
            itinerary={itinerary}
            onUpdate={updateStop}
            onRemove={removeStop}
            onAdd={addStop}
            mainLocation={place}
            onMove={moveStop}
            online={online}
            date={date}
          />
        )}

        {step === 4 && (
          <View style={styles.form}>
            <View style={styles.stopCardBody}>
              <Text style={styles.back}>
                {online ? "ONLINE" : "IN PERSON"} · {visibility.toUpperCase()}
              </Text>
              <Text style={styles.stepTitle}>{title}</Text>
              <Text style={styles.fieldLabel}>
                {date?.toLocaleString()} · {place}
              </Text>
              <Text style={styles.vibeHint}>
                {hasStops
                  ? itinerary.filter((x) => x.activity.trim()).length + " stops"
                  : "Just hanging out"}{" "}
                · {invited.length} invited
              </Text>
              {!edit?.date && (
                <Text style={styles.vibeHint}>
                  Still deciding? After posting, open Group polls to vote on the
                  time, {online ? "platform" : "place"} or activity.
                </Text>
              )}
            </View>
            <StepVibes selectedVibes={selectedVibes} onToggle={toggleVibe} />
          </View>
        )}
      </ScrollView>

      {/* Footer CTA */}
      {!(step === 1 && typing && !quickApplied) && (
        <View
          style={[
            styles.footer,
            {
              paddingTop: typing ? 6 : 12,
              paddingBottom: typing ? 6 : Math.max(12, insets.bottom),
              flexDirection: stackFooter ? "column" : "row",
              alignItems: stackFooter ? "stretch" : "center",
              gap: Spacing.sm,
            },
          ]}
        >
          {!edit?.date && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{
                busy: savingAction === "draft",
                disabled: saving,
              }}
              disabled={saving}
              onPress={() => submit(true)}
              style={[
                Touch.action,
                { alignItems: "center" },
                !stackFooter && { maxWidth: "38%" },
              ]}
            >
              <Text style={[styles.back, { textAlign: "center" }]}>
                {savingAction === "draft" ? "Saving…" : "Save draft"}
              </Text>
            </TouchableOpacity>
          )}
          {step < STEPS.length ? (
            <AppButton
              style={!stackFooter && { flex: 1 }}
              disabled={!canNext || saving}
              label={step === 3 && !hasStops ? "Skip itinerary →" : "Continue"}
              onPress={() => {
                if (step !== 2 || checkDetails(false)) moveTo(step + 1);
              }}
            />
          ) : (
            <AppButton
              style={!stackFooter && { flex: 1 }}
              disabled={saving}
              onPress={() => submit(false)}
              loading={savingAction === "plan"}
              loadingLabel="Saving…"
              label={edit?.date ? "Save changes" : "Post plan"}
            />
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StepVisibility({ visibility, onSelect }) {
  return (
    <View style={styles.visOptions}>
      {VISIBILITY_OPTIONS.map((opt) => (
        <TouchableOpacity
          key={opt.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: visibility === opt.value }}
          style={[
            styles.visCard,
            visibility === opt.value && styles.visCardActive,
          ]}
          onPress={() => onSelect(opt.value)}
          activeOpacity={0.85}
        >
          <View
            style={[
              styles.visIcon,
              visibility === opt.value && styles.visIconActive,
            ]}
          >
            <AppIcon
              name={opt.icon}
              size={20}
              color={visibility === opt.value ? C.surface : C.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.visLabel,
                visibility === opt.value && { color: C.primary },
              ]}
            >
              {opt.label}
            </Text>
            <Text style={styles.visDesc}>{opt.desc}</Text>
          </View>
          <View
            style={[
              styles.radio,
              visibility === opt.value && styles.radioActive,
            ]}
          >
            {visibility === opt.value && <View style={styles.radioDot} />}
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function StepDetails({
  fields,
  onFieldFocus,
  errors,
  showRequired,
  online,
  setOnline,
  platform,
  setPlatform,
  link,
  setLink,
  budget,
  setBudget,
  capacity,
  setCapacity,
  title,
  onTitleChange,
  date,
  onDateChange,
  location,
  locationCoord,
  manualPin,
  onChange,
}) {
  const { showDialog } = useDialog();
  const { width, fontScale } = useWindowDimensions();
  const stackFields = width / fontScale < 280;
  function switchPlatform(app) {
    if (platform === app) return;
    function change() {
      setLink("");
      setPlatform(app);
    }
    if (!link.trim()) return change();
    showDialog(
      destructiveAction({
        title: "Switch to " + app + "?",
        message: "Switching platforms clears your current room link.",
        confirmText: "Switch",
        onConfirm: change,
      }),
    );
  }
  return (
    <View style={styles.form}>
      <FormField
        label="Plan name"
        required
        error={showRequired && errors.title}
        labelStyle={styles.fieldLabel}
      >
        <TextInput
          ref={(input) => {
            fields.title = input;
          }}
          accessibilityLabel="Plan name"
          onFocus={onFieldFocus}
          returnKeyType="done"
          style={styles.input}
          placeholder="e.g. Genting day trip"
          placeholderTextColor={C.muted}
          value={title}
          onChangeText={onTitleChange}
        />
      </FormField>

      <View
        collapsable={false}
        ref={(view) => {
          fields.date = view;
        }}
        style={{ gap: 6 }}
      >
        <DatePickerInput
          label="Date"
          value={date}
          onChange={onDateChange}
          mode="datetime"
          required
          futureOnly
          placeholder="Pick a date and time"
        />
        <FieldError message={(showRequired || !!date) && errors.date} />
      </View>

      <View style={styles.vibeGrid}>
        {["Today", "Tomorrow", "Weekend"].map((label, i) => (
          <TouchableOpacity
            key={label}
            accessibilityRole="button"
            style={styles.choice}
            onPress={() => {
              const next = new Date();
              next.setDate(
                next.getDate() + (i === 2 ? (6 - next.getDay() + 7) % 7 : i),
              );
              next.setHours(20, 0, 0, 0);
              if (next <= new Date()) next.setTime(Date.now() + 3600000);
              onDateChange(next);
            }}
          >
            <Text style={styles.fieldLabel}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={{ flexDirection: stackFields ? "column" : "row", gap: 10 }}>
        {[false, true].map((value) => (
          <TouchableOpacity
            key={String(value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: online === value }}
            style={[
              styles.choice,
              !stackFields && { flex: 1 },
              online === value && styles.chosen,
            ]}
            onPress={() => setOnline(value)}
          >
            {value ? (
              <Monitor size={19} color={C.ink} />
            ) : (
              <MapPin size={19} color={C.ink} />
            )}
            <Text style={styles.fieldLabel}>
              {value ? "Online" : "In person"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {online ? (
        <View style={styles.stopCardBody}>
          <Text style={styles.visLabel}>Where are we logging in?</Text>
          <View style={styles.vibeGrid}>
            {["Discord", "Google Meet", "Zoom", "WhatsApp"].map((app) => (
              <TouchableOpacity
                key={app}
                accessibilityRole="radio"
                accessibilityState={{ checked: platform === app }}
                style={[styles.choice, platform === app && styles.chosen]}
                onPress={() => switchPlatform(app)}
              >
                <Text style={styles.fieldLabel}>{app}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            ref={(input) => {
              fields.place = input;
            }}
            accessibilityLabel="Platform or channel"
            onFocus={onFieldFocus}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => fields.link?.focus()}
            style={styles.input}
            placeholder="Platform or channel"
            value={platform}
            onChangeText={setPlatform}
          />
          <FieldError message={showRequired && errors.place} />
          <TextInput
            ref={(input) => {
              fields.link = input;
            }}
            accessibilityLabel="Room link (optional)"
            onFocus={onFieldFocus}
            returnKeyType="done"
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://… (optional)"
            value={link}
            onChangeText={setLink}
          />
          {errors.link ? (
            <FieldError message={errors.link} />
          ) : (
            <Text style={styles.vibeHint}>
              Only add a link you're comfortable sharing. Leave private invites
              out.
            </Text>
          )}
        </View>
      ) : (
        <SpotPicker
          inputRef={(input) => {
            fields.place = input;
          }}
          onInputFocus={onFieldFocus}
          error={showRequired && errors.place}
          location={location}
          coord={locationCoord}
          manualPin={manualPin}
          onChange={onChange}
        />
      )}
      <View style={{ flexDirection: stackFields ? "column" : "row", gap: 12 }}>
        <FormField
          containerStyle={!stackFields && { flex: 1 }}
          label="RM per person"
          error={errors.budget}
          labelStyle={styles.fieldLabel}
        >
          <TextInput
            ref={(input) => {
              fields.budget = input;
            }}
            onFocus={onFieldFocus}
            accessibilityLabel="Budget per person in RM"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => fields.capacity?.focus()}
            style={styles.input}
            placeholder="Optional"
            keyboardType="decimal-pad"
            value={budget}
            onChangeText={setBudget}
          />
        </FormField>
        <FormField
          containerStyle={!stackFields && { flex: 1 }}
          label="Max including you"
          error={errors.capacity}
          labelStyle={styles.fieldLabel}
        >
          <TextInput
            ref={(input) => {
              fields.capacity = input;
            }}
            onFocus={onFieldFocus}
            accessibilityLabel="Maximum group size including you"
            returnKeyType="done"
            style={styles.input}
            placeholder="No limit"
            keyboardType="number-pad"
            value={capacity}
            onChangeText={setCapacity}
          />
        </FormField>
      </View>
    </View>
  );
}

function StepItinerary({
  onFieldFocus,
  itinerary,
  onUpdate,
  onRemove,
  onAdd,
  onMove,
  mainLocation,
  online,
  date,
}) {
  const [active, setActive] = useState(null);
  const stopLocations = useRef(new Map());
  const current = itinerary.find((item) => item.id === active);
  const initial = new Date(date || Date.now());
  const time = current?.time?.match(/^(\d+)(?::(\d+))?\s*(AM|PM)?$/i);
  if (time)
    initial.setHours(
      time[3]
        ? (Number(time[1]) % 12) + (time[3].toUpperCase() === "PM" ? 12 : 0)
        : Number(time[1]),
      Number(time[2] || 0),
      0,
      0,
    );
  return (
    <View style={styles.form}>
      <View style={[styles.stopCardBody, { backgroundColor: C.surfaceWarm }]}>
        <Text style={styles.visLabel}>
          {itinerary.length ? "Your running order" : "Just a casual lepak?"}
        </Text>
        <Text style={styles.vibeHint}>
          {itinerary.length
            ? "Move stops with the arrows. Only the activity is required."
            : "Skip straight to vibes or add a few things to do together."}
        </Text>
      </View>
      {itinerary.map((item, i) => (
        <View key={item.id} style={styles.stopCardBody}>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <Text style={[styles.back, { flexGrow: 1, flexBasis: 78 }]}>
              STOP {String(i + 1).padStart(2, "0")}
            </Text>
            <View style={{ flexDirection: "row", marginLeft: "auto" }}>
              {i > 0 && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Move stop ${i + 1} up`}
                  style={Touch.icon}
                  onPress={() => onMove(i, -1)}
                >
                  <ArrowUp size={20} color={C.ink} />
                </TouchableOpacity>
              )}
              {i < itinerary.length - 1 && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Move stop ${i + 1} down`}
                  style={Touch.icon}
                  onPress={() => onMove(i, 1)}
                >
                  <ArrowDown size={20} color={C.ink} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Delete stop ${i + 1}`}
                style={Touch.icon}
                onPress={() => onRemove(item)}
              >
                <AppIcon name="trash" size={20} color={C.errorText} />
              </TouchableOpacity>
            </View>
          </View>
          <TextInput
            onFocus={onFieldFocus}
            accessibilityLabel={`Stop ${i + 1} activity`}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => stopLocations.current.get(item.id)?.focus()}
            style={styles.input}
            placeholder={online ? "e.g. Start a game" : "e.g. Grab dinner"}
            value={item.activity}
            onChangeText={(v) => onUpdate(item.id, "activity", v)}
          />
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
              alignItems: "center",
            }}
          >
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Stop ${i + 1} time, ${item.time || "set time"}`}
              style={styles.choice}
              onPress={() => {
                Keyboard.dismiss();
                setActive(item.id);
              }}
            >
              <AppIcon name="clock" size={15} />
              <Text style={styles.fieldLabel}>{item.time || "Set time"}</Text>
            </TouchableOpacity>
            {item.time ? (
              <TouchableOpacity
                accessibilityRole="button"
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={() => onUpdate(item.id, "time", "")}
              >
                <Text style={styles.back}>Clear time</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TextInput
            ref={(input) => {
              if (input) stopLocations.current.set(item.id, input);
              else stopLocations.current.delete(item.id);
            }}
            onFocus={onFieldFocus}
            accessibilityLabel={`Stop ${i + 1} ${online ? "channel" : "place"} (optional)`}
            returnKeyType="done"
            style={styles.input}
            placeholder={online ? "Channel (optional)" : "Place (optional)"}
            value={item.location}
            onChangeText={(v) => onUpdate(item.id, "location", v)}
          />
          {!item.location && !!mainLocation && (
            <TouchableOpacity
              accessibilityRole="button"
              style={Touch.action}
              onPress={() => onUpdate(item.id, "location", mainLocation)}
            >
              <Text style={styles.back} numberOfLines={1}>
                Use {mainLocation}
              </Text>
            </TouchableOpacity>
          )}
          {!item.activity.trim() && !!(item.time || item.location.trim()) && (
            <FieldError message="Enter an activity or remove this stop." />
          )}
        </View>
      ))}
      <TouchableOpacity
        accessibilityRole="button"
        style={styles.addStopBtn}
        onPress={onAdd}
      >
        <Text style={styles.addStopText}>
          + Add {itinerary.length ? "another" : "a"} stop
        </Text>
      </TouchableOpacity>
      {current && (
        <DateTimeSheet
          mode="time"
          date={initial}
          onCancel={() => setActive(null)}
          onConfirm={(picked) => {
            const hour = picked.getHours();
            onUpdate(
              active,
              "time",
              (hour % 12 || 12) +
                ":" +
                String(picked.getMinutes()).padStart(2, "0") +
                (hour >= 12 ? " PM" : " AM"),
            );
            setActive(null);
          }}
        />
      )}
    </View>
  );
}

function StepVibes({ selectedVibes, onToggle }) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <View style={styles.form}>
      <Text style={styles.visLabel}>
        What's the mood? · {selectedVibes.length}/3
      </Text>
      <View style={styles.vibeGrid}>
        {VIBES.map((v) => {
          const selected = selectedVibes.includes(v);
          return (
            <TouchableOpacity
              key={v}
              accessibilityRole="checkbox"
              accessibilityState={{
                checked: selected,
                disabled: !selected && selectedVibes.length === 3,
              }}
              disabled={!selected && selectedVibes.length === 3}
              onPress={() => onToggle(v)}
              style={[
                styles.choice,
                {
                  width: (width - 48) / fontScale < 240 ? "100%" : "48%",
                  minHeight: 76,
                  flexDirection: "column",
                  backgroundColor: VIBE_COLORS[v].bg,
                  opacity: !selected && selectedVibes.length === 3 ? 0.5 : 1,
                },
                selected && { ...Brutalist.btnShadow, borderWidth: 3 },
              ]}
            >
              <VibeIcon label={v} size={24} />
              <Text
                style={[
                  styles.fieldLabel,
                  { textTransform: "capitalize", color: VIBE_COLORS[v].text },
                ]}
              >
                {v}
              </Text>
              {selected && (
                <Check
                  size={18}
                  color={C.ink}
                  style={{ position: "absolute", top: 6, right: 7 }}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },

  navBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: Spacing.xs,
    gap: Spacing.sm,
  },
  back: { fontSize: 14, color: C.primary, fontFamily: Families.bold },
  navTitle: {
    flexShrink: 1,
    textAlign: "center",
    fontSize: 16,
    fontFamily: Families.display,
    color: C.text,
  },
  stepCount: {
    fontSize: 12,
    fontFamily: Families.bold,
    color: C.muted,
    minWidth: 40,
    textAlign: "right",
  },

  progressTrack: { height: 4, backgroundColor: C.border, borderRadius: 2 },
  progressFill: { height: 4, backgroundColor: C.primary, borderRadius: 2 },

  content: { padding: 24, paddingBottom: 32, gap: 20 },
  // Leave space for validation under the last pair of fields as the keyboard opens.
  detailInputSpace: { paddingBottom: Spacing.xxxl * 2 },
  stepTitle: { fontSize: 20, fontFamily: Families.display, color: C.text },

  // Visibility
  visOptions: { gap: 12 },
  visCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.surface,
    borderRadius: 8,
    borderWidth: 1.8,
    borderColor: C.ink,
    padding: 16,
  },
  visCardActive: {
    backgroundColor: C.surfaceWarm,
    ...Brutalist.cardShadow,
  },
  visIcon: {
    width: 40,
    height: 40,
    borderRadius: 6,
    backgroundColor: C.surfaceWarm,
    borderWidth: 1.5,
    borderColor: C.ink,
    justifyContent: "center",
    alignItems: "center",
  },
  visIconActive: {
    backgroundColor: C.primary,
    borderColor: C.ink,
  },
  visLabel: { fontSize: 15, fontFamily: Families.bold, color: C.text },
  visDesc: {
    fontSize: 12,
    fontFamily: Families.regular,
    color: C.muted,
    marginTop: 2,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: C.ink,
    justifyContent: "center",
    alignItems: "center",
  },
  radioActive: { borderColor: C.primary },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.primary,
  },

  // Form
  form: { gap: 16 },
  choice: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1.6,
    borderColor: C.ink,
    borderRadius: 10,
    backgroundColor: C.surface,
  },
  chosen: { backgroundColor: C.sun, ...Brutalist.btnShadow },
  fieldLabel: {
    flexShrink: 1,
    fontSize: 12,
    fontFamily: Families.bold,
    color: C.text,
  },
  input: {
    backgroundColor: C.surface,
    borderWidth: 1.8,
    borderColor: C.ink,
    borderRadius: 6,
    padding: 13,
    fontSize: 14,
    fontFamily: Families.medium,
    color: C.text,
  },

  // Itinerary
  stopCardBody: {
    backgroundColor: C.surface,
    borderRadius: 8,
    borderWidth: 1.8,
    borderColor: C.ink,
    ...Brutalist.cardShadow,
    padding: 12,
    gap: 8,
  },
  addStopBtn: {
    ...Touch.action,
    borderWidth: 1.8,
    borderColor: C.ink,
    borderStyle: "dashed",
    borderRadius: 8,
    padding: 13,
    alignItems: "center",
    marginTop: 8,
  },
  addStopText: {
    fontSize: 14,
    fontFamily: Families.bold,
    color: C.primary,
  },

  // Vibes
  vibeHint: { fontSize: 13, fontFamily: Families.regular, color: C.muted },
  vibeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  footer: {
    paddingHorizontal: 20,
    backgroundColor: C.surface,
    borderTopWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
  },
});
