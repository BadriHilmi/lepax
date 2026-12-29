import { useState } from "react";
import { ScrollView, View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  C,
  Brutalist,
  Spacing,
  BorderRadius,
  Families,
  Typography,
} from "../constants/theme";
import PollEditor from "../components/PollEditor";
import LoadNotice from "../components/ui/LoadNotice";
import AppButton from "../components/ui/AppButton";
import AppLoader from "../components/ui/AppLoader";
import FeedbackBadge from "../components/ui/FeedbackBadge";
import { useDialog } from "../context/DialogContext";
import { useToast } from "../context/ToastContext";
import loadingAnimation from "../assets/animations/loading.json";

const previewMs =
  (2 * 1000 * (loadingAnimation.op - loadingAnimation.ip)) /
  loadingAnimation.fr;
import { errorDialog } from "../utils/feedback";

const samples = [
  ["success", "Plan saved", "Your friends can see the updated time."],
  [
    "error",
    "Couldn’t load places",
    "Check your connection and try searching again.",
  ],
  [
    "warning",
    "The timer will end early",
    "The plan starts before your two-hour voting timer ends.",
  ],
  [
    "info",
    "One vote per person",
    "Tap a different choice to switch your vote. Tap your selection again to withdraw it.",
  ],
];

// Development-only route. All actions are local examples.
export default function FeedbackPreviewScreen({ navigation }) {
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [poll, setPoll] = useState(null);
  const [pollResult, setPollResult] = useState("");
  const [retryStatus, setRetryStatus] = useState("failed");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [result, setResult] = useState("Try Cancel or Android Back first.");
  function retry() {
    showToast("Preview retry complete", "success");
  }
  function confirm(destructive) {
    showDialog({
      title: destructive ? "Delete this sample?" : "Confirm this time?",
      message: destructive
        ? "This preview leaves your real plans untouched."
        : "Saturday at 8 pm was the most popular choice.",
      type: "confirm",
      showCancel: true,
      destructive,
      confirmText: destructive ? "Delete" : "Confirm",
      loadingLabel: destructive ? "Deleting…" : "Saving…",
      onCancel: () => setResult("Cancelled. No changes made."),
      onConfirm: async () => {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        const msg = destructive ? "Sample deleted" : "Sample time confirmed";
        setResult(msg);
        showToast(msg, "success");
      },
    });
  }
  return (
    <SafeAreaView style={s.root}>
      <ScrollView contentContainerStyle={s.content}>
        <AppButton
          label="← Back to profile"
          style={{ alignSelf: "flex-start" }}
          variant="secondary"
          onPress={() => navigation.goBack()}
        />
        <Text style={s.heading}>UI feedback</Text>
        <Text style={s.body}>
          Development preview · No changes to your account or plans.
        </Text>
        <View style={s.card}>
          <Text style={s.title}>Practice polls</Text>
          <Text style={s.body}>
            Try a custom timer, change a date or discard a choice. Sample votes
            stay on this screen.
          </Text>
          <View style={s.row}>
            <AppButton
              label="Activity"
              style={s.choice}
              onPress={() => setPoll("activityPoll")}
            />
            <AppButton
              label="Date & time"
              style={s.choice}
              variant="secondary"
              onPress={() => setPoll("datePoll")}
            />
          </View>
          {!!pollResult && (
            <Text accessibilityLiveRegion="polite" style={s.body}>
              {pollResult}
            </Text>
          )}
        </View>
        {samples.map(([type, title, message]) => (
          <View key={type} style={s.card}>
            <View style={s.row}>
              <FeedbackBadge compact type={type} />
              <Text style={s.title}>
                {type[0].toUpperCase() + type.slice(1)}
              </Text>
            </View>
            <View style={s.row}>
              <AppButton
                style={s.choice}
                label="Dialog"
                onPress={() =>
                  showDialog(
                    type === "error"
                      ? errorDialog(title, message, retry)
                      : { title, message, type },
                  )
                }
              />
              <AppButton
                style={s.choice}
                variant="secondary"
                label="Toast"
                onPress={() =>
                  showToast(
                    title,
                    type,
                    3000,
                    type === "error"
                      ? { label: "Retry", onPress: retry }
                      : undefined,
                  )
                }
              />
            </View>
          </View>
        ))}
        <View style={s.card}>
          <Text style={s.title}>Confirmations</Text>
          <Text style={s.body}>{result}</Text>
          <AppButton label="Confirm a time" onPress={() => confirm(false)} />
          <AppButton
            label="Delete a sample"
            variant="danger"
            onPress={() => confirm(true)}
          />
        </View>
        <View style={s.card}>
          <Text style={s.title}>Loading</Text>
          <View style={s.loaderSlot}>
            {busy ? (
              <AppLoader size="large" label="Loading sample…" />
            ) : (
              <Text style={s.body}>
                {saved
                  ? "Sample loaded."
                  : "Preview the hourglass and the smaller button spinner."}
              </Text>
            )}
          </View>
          <AppButton
            label={saved ? "Load again" : "Load sample"}
            variant="highlight"
            loading={busy}
            loadingLabel="Loading…"
            onPress={async () => {
              setBusy(true);
              await new Promise((resolve) => setTimeout(resolve, previewMs));
              setBusy(false);
              setSaved(true);
            }}
          />
          <AppButton label="Disabled button" disabled />
          <Text style={s.title}>Connection recovery</Text>
          {retryStatus === "ready" ? (
            <AppButton
              label="Simulate an error"
              variant="secondary"
              onPress={() => setRetryStatus("failed")}
            />
          ) : (
            <LoadNotice
              subject="sample plans"
              status={retryStatus}
              retry={async () => {
                setRetryStatus("loading");
                await new Promise((resolve) => setTimeout(resolve, 900));
                setRetryStatus("ready");
                showToast("Sample plans loaded", "success");
              }}
            />
          )}
        </View>
      </ScrollView>
      {poll && (
        <SamplePoll
          topic={poll}
          onClose={() => setPoll(null)}
          onResult={setPollResult}
        />
      )}
    </SafeAreaView>
  );
}

function SamplePoll({ topic, onClose, onResult }) {
  const [plan] = useState(() => ({
    mode: "online",
    date: new Date(Date.now() + 86400000).toISOString(),
  }));
  const [busy, setBusy] = useState(false);
  return (
    <PollEditor
      topic={topic}
      plan={plan}
      title={topic === "datePoll" ? "Date & time" : "Activity"}
      busy={busy}
      onClose={onClose}
      onStart={async (options, hours) => {
        setBusy(true);
        await new Promise((resolve) => setTimeout(resolve, 900));
        onResult(
          `Sample poll · ${options.length} choices · ${hours} ${hours === 1 ? "hour" : "hours"}`,
        );
        onClose();
      }}
    />
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  loaderSlot: {
    minHeight: 128,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    padding: Spacing.xl,
    gap: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  card: {
    padding: Spacing.lg,
    gap: Spacing.lg,
    backgroundColor: C.surfaceWarm,
    borderWidth: Brutalist.borderWidth,
    borderColor: C.ink,
    borderRadius: BorderRadius.xl,
    ...Brutalist.cardShadow,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  choice: { flexGrow: 1, flexBasis: 100 },
  heading: {
    fontFamily: Families.display,
    fontSize: Typography.huge,
    color: C.ink,
  },
  title: {
    fontFamily: Families.bold,
    fontSize: Typography.xxl,
    color: C.ink,
    flexShrink: 1,
  },
  body: {
    fontFamily: Families.medium,
    fontSize: Typography.md,
    color: C.primaryDark,
  },
});
