import { useEffect, useState, useRef } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import {
  CalendarDays,
  MapPin,
  Monitor,
  Sparkles,
  ChartNoAxesColumn,
  Check,
  Plus,
  Timer,
} from "lucide-react-native";
import {
  topics,
  isUndecided,
  openTopics,
  pollDeadline,
  remainingTime,
  canVote,
  tally,
} from "../utils/polls";
import { updatePoll } from "../firebase/plans";
import { useDialog } from "../context/DialogContext";
import { useToast } from "../context/ToastContext";
import { destructiveAction } from "../utils/confirmations";
import { planErrorDialog } from "../utils/feedback";
import { db } from "../firebase/config";
import { C, Families, Brutalist, Touch } from "../constants/theme";
import PollEditor, { optionLabel } from "./PollEditor";

export default function PlanPolls({ plan, uid, now: feedTime }) {
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [tick, setTick] = useState(Date.now);
  const now = Math.max(feedTime, tick);
  const liveTopics = openTopics(plan, now);
  const ticking = liveTopics.length > 0;
  useEffect(() => {
    if (!ticking) return;
    setTick(Date.now());
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  const [editor, setEditor] = useState(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const host = uid === plan.hostId;
  const upcoming = Date.parse(plan.date) > now;
  const online = plan.mode === "online";
  const definitions = {
    datePoll: { name: "Date & time", Icon: CalendarDays },
    placePoll: {
      name: online ? "Platform" : "Place",
      Icon: online ? Monitor : MapPin,
    },
    activityPoll: { name: "Activity", Icon: Sparkles },
  };
  const active = topics.filter((k) => plan[k]);
  const available = topics.filter((k) => !plan[k]);
  const manage = host && upcoming;
  const eligible = canVote(plan, uid);
  if (!active.length && !manage) return null;
  async function send(topic, action) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await updatePoll(db, plan.id, uid, topic, action);
      if (action.type === "start") {
        setEditor(null);
        showToast("Poll started", "success");
      }
      if (action.type === "confirm")
        showToast("Poll result confirmed", "success");
      if (action.type === "remove")
        showToast(
          isUndecided(plan[topic]) ? "Poll cancelled" : "Result cleared",
          "success",
        );
    } catch (e) {
      // Only the editor can present a dialog over its native modal.
      if (action.type === "start") throw e;
      if (action.type === "confirm" || action.type === "remove") {
        showToast(
          e.code ? "Couldn't update the poll. Please try again." : e.message,
          "error",
        );
        return;
      }
      showDialog(
        planErrorDialog("Couldn’t save your vote", e, () =>
          send(topic, action),
        ),
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function confirm(topic, poll, index) {
    const option = poll.options[index];
    const consequence =
      topic === "datePoll"
        ? "This changes the plan time. Check any itinerary times afterwards."
        : topic === "placePoll"
          ? online && plan.location !== option.label
            ? "This changes the platform and clears the old room link."
            : "This sets the meeting place."
          : "This adds the activity to your plan.";
    showDialog({
      title: "Confirm " + optionLabel(option) + "?",
      message:
        consequence +
        (pollDeadline(plan, poll) > Date.now() ? " Voting will close." : ""),
      type: "confirm",
      showCancel: true,
      confirmText: "Confirm",
      loadingLabel: "Confirming…",
      onConfirm: () => send(topic, { type: "confirm", id: poll.id, index }),
    });
  }
  function remove(topic, poll) {
    const open = isUndecided(poll);
    showDialog(
      destructiveAction({
        title: open ? "Cancel this poll?" : "Clear this result?",
        message: open
          ? "All votes for this question will be removed."
          : topic === "activityPoll"
            ? "The selected activity and results will be removed."
            : "This removes the vote counts and winner. The plan details will stay in place.",
        cancelText: "Keep",
        confirmText: open ? "Cancel poll" : "Clear result",
        loadingLabel: open ? "Cancelling…" : "Clearing…",
        onConfirm: () => send(topic, { type: "remove", id: poll.id }),
      }),
    );
  }
  return (
    <View style={s.card}>
      <View style={s.row}>
        <ChartNoAxesColumn size={23} color={C.primary} />
        <Text style={s.title}>Group polls</Text>
      </View>
      {ticking && (
        <Text style={s.note}>
          {eligible
            ? "Pick one per poll. Tap again to undo. Votes are linked to accounts."
            : "RSVP Going or Maybe to vote."}
        </Text>
      )}
      {active.map((topic) => {
        const { name, Icon } = definitions[topic];
        const poll = plan[topic];
        const open = isUndecided(poll);
        const live = liveTopics.includes(topic);
        const { counts, leaders } = tally(plan, topic, now);
        const total = counts.reduce((a, b) => a + b, 0);
        return (
          <View key={poll.id} style={s.section}>
            <View style={s.row}>
              <Icon size={17} color={C.ink} />
              <Text style={[s.label, { flex: 1 }]}>{name}</Text>
              <Text style={s.meta}>
                {live
                  ? total + (total === 1 ? " vote" : " votes")
                  : open
                    ? "Ended"
                    : "Confirmed"}
              </Text>
            </View>
            {live && (
              <View style={s.row}>
                <Timer color={C.primaryDark} size={16} />
                <Text style={[s.meta, { fontVariant: ["tabular-nums"] }]}>
                  {remainingTime(pollDeadline(plan, poll) - now)} left
                </Text>
              </View>
            )}
            {open && !live && (
              <Text style={s.note}>
                {total === 0
                  ? "Voting ended without votes."
                  : !upcoming
                    ? "Voting is closed. The plan has started."
                    : !leaders.length
                      ? "All voted times have passed."
                      : manage
                        ? "Voting closed. Confirm the result below."
                        : "Voting closed. Waiting for the host to confirm."}
              </Text>
            )}
            {poll.options.map((item, i) => {
              const selected = open && poll.votes[uid] === i;
              const won = poll.winner === i;
              const expired = open && item.at <= now;
              const percent = total ? Math.round((counts[i] * 100) / total) : 0;
              const disabled =
                busy || !live || !eligible || (expired && !selected);
              return (
                <View key={i} style={{ gap: 5 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={[
                      optionLabel(item),
                      counts[i] + (counts[i] === 1 ? " vote" : " votes"),
                      percent + "%",
                      expired ? "Passed" : won ? "Winner" : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    accessibilityState={{
                      selected: !!(selected || won),
                      disabled: !!disabled,
                    }}
                    disabled={disabled}
                    onPress={() =>
                      send(topic, {
                        type: "vote",
                        id: poll.id,
                        index: selected ? null : i,
                      })
                    }
                    style={[
                      s.choice,
                      (selected || won) && {
                        borderColor: C.primary,
                        backgroundColor: C.mint,
                      },
                    ]}
                  >
                    <View style={s.row}>
                      {(won || selected) && (
                        <Check size={17} color={C.primaryDark} />
                      )}
                      <Text style={[s.label, { flex: 1 }]}>
                        {optionLabel(item)}
                        {expired
                          ? " · Passed"
                          : won
                            ? " · Winner"
                            : selected
                              ? " · Your vote"
                              : ""}
                      </Text>
                      <Text style={s.meta}>
                        {counts[i]} · {percent}%
                      </Text>
                    </View>
                    <View style={s.track}>
                      <View
                        style={{
                          backgroundColor: won || selected ? C.primary : C.sun,
                          width: percent + "%",
                          height: 5,
                        }}
                      />
                    </View>
                  </Pressable>
                  {manage && leaders.includes(i) && (
                    <Pressable
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={
                        (leaders.length > 1
                          ? "Break tie, choose "
                          : "Confirm winner, ") + optionLabel(item)
                      }
                      onPress={() => confirm(topic, poll, i)}
                      style={s.confirm}
                    >
                      <Text style={s.meta}>
                        {leaders.length > 1
                          ? "Break tie · Choose this"
                          : "Confirm winner"}{" "}
                        →
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
            {manage && (
              <Pressable
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={
                  (open ? "Cancel poll, " : "Clear result, ") + name
                }
                onPress={() => remove(topic, poll)}
                style={[Touch.action, { alignSelf: "flex-start" }]}
              >
                <Text style={[s.meta, { color: C.errorText }]}>
                  {open ? "Cancel poll" : "Clear result"}
                </Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {manage && available.length > 0 && (
        <>
          <Text style={s.note}>
            {active.length
              ? "Start another poll"
              : "Let the group decide. Start a poll for…"}
          </Text>
          <View style={s.wrap}>
            {available.map((k) => (
              <Pressable
                accessibilityRole="button"
                key={k}
                style={s.chip}
                disabled={busy}
                accessibilityLabel={"Start a poll, " + definitions[k].name}
                onPress={() => setEditor(k)}
              >
                <Plus size={15} color={C.ink} />
                <Text style={s.label}>{definitions[k].name}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {editor && (
        <PollEditor
          plan={plan}
          topic={editor}
          title={definitions[editor].name}
          busy={busy}
          onClose={() => setEditor(null)}
          onStart={(options, hours) =>
            send(editor, { type: "start", options, hours })
          }
        />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    backgroundColor: C.surfaceWarm,
    borderRadius: 16,
    borderColor: C.ink,
    borderWidth: 2,
    padding: 15,
    gap: 12,
    ...Brutalist.cardShadow,
  },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  wrap: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  section: {
    borderTopWidth: 1,
    borderTopColor: C.sandDeep,
    paddingTop: 12,
    gap: 9,
  },
  title: {
    flexShrink: 1,
    fontFamily: Families.display,
    fontSize: 20,
    color: C.ink,
  },
  note: {
    fontFamily: Families.medium,
    fontSize: 13,
    color: C.primaryDark,
    lineHeight: 19,
  },
  label: {
    flexShrink: 1,
    fontFamily: Families.bold,
    color: C.ink,
    fontSize: 14,
  },
  meta: {
    flexShrink: 1,
    fontFamily: Families.bold,
    color: C.primaryDark,
    fontSize: 13,
  },
  chip: {
    ...Touch.action,
    maxWidth: "100%",
    backgroundColor: C.sun,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    padding: 11,
    borderWidth: 1.5,
    borderRadius: 24,
    borderColor: C.ink,
  },
  choice: {
    ...Touch.action,
    backgroundColor: C.surface,
    borderWidth: 2,
    borderColor: C.sand,
    padding: 11,
    borderRadius: 12,
    gap: 9,
  },
  track: {
    height: 5,
    backgroundColor: C.bg,
    borderRadius: 4,
    overflow: "hidden",
  },
  confirm: {
    ...Touch.action,
    alignSelf: "flex-end",
    padding: 10,
    backgroundColor: C.mint,
    borderRadius: 10,
  },
});
