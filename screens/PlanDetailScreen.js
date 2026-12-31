// screens/PlanDetailScreen.js
import { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
  Linking,
  Share,
} from "react-native";
import {
  doc,
  deleteDoc,
  onSnapshot,
  getDocs,
  limit,
  collection,
  query,
  where,
} from "firebase/firestore";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { linkOK, rsvp } from "../firebase/plans";
import { chunks } from "../utils/plans";
import { activityResult, topics } from "../utils/polls";
import PlanPolls from "../components/PlanPolls";
import PlanChat, { ChatRoom } from "../components/PlanChat";
import { canChat, roomKey } from "../utils/chat";
import { usePlans } from "../context/PlansContext";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";
import { C, Families, Brutalist } from "../constants/theme";
import VibeTag from "../components/VibeTag";
import Avatar from "../components/Avatar";
import { useDialog } from "../context/DialogContext";
import { deletePlanConfirmation } from "../utils/confirmations";
import LoadNotice from "../components/ui/LoadNotice";
import AppButton from "../components/ui/AppButton";
import { documentState } from "../utils/loadState";
import AppLoader from "../components/ui/AppLoader";
import ScaleButton from "../components/ScaleButton";
import MapPicker from "../components/MapPicker";
import AppIcon from "../components/AppIcon";
import { useToast } from "../context/ToastContext";

export default function PlanDetailScreen({ route, navigation }) {
  const { planId } = route.params;
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [plan, setPlan] = useState(null);
  const [chatOpen, setChatOpen] = useState(!!route.params.openChat);
  const [status, setStatus] = useState("loading");
  const [pendingChoice, setPendingChoice] = useState(null);
  const rsvpLock = useRef(false);
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 265;
  const { showDialog } = useDialog();
  const [retry, setRetry] = useState(0);
  const [peopleStatus, setPeopleStatus] = useState("loading");
  const [peopleRetry, setPeopleRetry] = useState(0);
  const [people, setPeople] = useState([]);
  const { now } = usePlans();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    setStatus("loading");
    return onSnapshot(
      doc(db, "plans", planId),
      { includeMetadataChanges: true },
      (snap) => {
        setPlan(snap.exists() ? { ...snap.data(), id: snap.id } : null);
        setStatus(documentState(snap.exists(), snap.metadata.fromCache));
      },
      () => {
        setStatus("failed");
      },
    );
  }, [planId, retry]);

  const attendeeIds = JSON.stringify([
    ...(plan?.joinedBy || []),
    ...(plan?.maybeBy || []),
  ]);
  useEffect(() => {
    let active = true;
    setPeopleStatus("loading");
    setPeople([]);
    Promise.all(
      chunks(JSON.parse(attendeeIds)).map((ids) =>
        getDocs(
          query(
            collection(db, "publicProfiles"),
            where("uid", "in", ids),
            limit(10),
          ),
        ),
      ),
    )
      .then((snaps) => {
        if (!active) return;
        setPeopleStatus(
          snaps.some((s) => s.metadata.fromCache) ? "cached" : "ready",
        );
        setPeople(snaps.flatMap((snap) => snap.docs.map((d) => d.data())));
      })
      .catch(() => {
        if (active) setPeopleStatus("failed");
      });
    return () => {
      active = false;
    };
  }, [attendeeIds, peopleRetry]);

  function handleDelete() {
    showDialog(
      deletePlanConfirmation(plan, async () => {
        await deleteDoc(doc(db, "plans", planId));
        showToast(plan.date ? "Plan cancelled" : "Draft deleted", "success");
        if (navigation.isFocused()) navigation.goBack();
      }),
    );
  }
  async function respond(choice) {
    if (rsvpLock.current) return;
    rsvpLock.current = true;
    setPendingChoice(choice);
    try {
      await rsvp(db, planId, user.uid, choice);
      showToast(
        choice === "going"
          ? "You're going!"
          : choice === "maybe"
            ? "Marked as maybe"
            : "You're not going",
        "success",
      );
    } catch (e) {
      showToast(e.code ? "Couldn't update your RSVP." : e.message, "error");
    } finally {
      rsvpLock.current = false;
      setPendingChoice(null);
    }
  }
  async function open(url) {
    try {
      await Linking.openURL(url);
    } catch {
      showToast("Couldn't open the link.", "error");
    }
  }
  if (status === "loading")
    return (
      <View style={styles.center}>
        <AppLoader size="large" label="Loading plan…" />
      </View>
    );
  if (!plan || status === "failed")
    return (
      <View style={styles.center}>
        {status === "missing" ? (
          <Text style={styles.navTitle}>This plan is no longer available.</Text>
        ) : (
          <LoadNotice
            status={status}
            subject="this plan"
            retry={() => setRetry((r) => r + 1)}
          />
        )}
        <AppButton
          variant="secondary"
          label="Go back"
          onPress={() => navigation.goBack()}
        />
      </View>
    );
  const isJoined = plan.joinedBy?.includes(user.uid);
  const isHost = plan.hostId === user.uid;
  const online = plan.mode === "online";
  const upcoming = Date.parse(plan.date) > now;
  const full =
    !!plan.capacity && plan.joinedBy?.length >= plan.capacity && !isJoined;
  const destination = encodeURIComponent(
    plan.locationCoord
      ? [plan.locationCoord.latitude, plan.locationCoord.longitude].join(",")
      : plan.location,
  );
  function editor(copy) {
    const { createdAt, updatedAt, ...data } = plan;
    // Keep only the result needed for a loss warning while the live feed loads.
    // Never pass votes, timestamps or poll results into a copied plan.
    for (const topic of topics) {
      const winner = data[topic]?.winner;
      if (!copy && Number.isInteger(winner)) data[topic] = { winner };
      else delete data[topic];
    }
    navigation.navigate("CreatePlan", copy ? { copy: data } : { edit: data });
  }
  async function share() {
    try {
      await Share.share({
        message: [
          plan.title,
          activityResult(plan),
          new Date(plan.date).toLocaleString(),
          plan.location,
          !online &&
            "https://www.google.com/maps/search/?api=1&query=" + destination,
        ]
          .filter(Boolean)
          .join("\n"),
      });
    } catch {
      showToast("Couldn't open sharing.", "error");
    }
  }

  // ── Main render ───────────────────────────────────────────────────────────────
  return (
    <View style={styles.root}>
      {/* Nav bar */}
      <View style={[styles.navBar, { paddingTop: insets.top + 4 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          style={{ minWidth: 60, minHeight: 48, justifyContent: "center" }}
        >
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>{plan.date ? "Plan" : "Draft"}</Text>
        {isHost ? (
          <TouchableOpacity
            onPress={handleDelete}
            accessibilityRole="button"
            style={{
              minWidth: 60,
              minHeight: 48,
              justifyContent: "center",
              alignItems: "flex-end",
            }}
          >
            <Text style={styles.cancelText}>
              {plan.date ? "Cancel" : "Delete"}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 60 }} />
        )}
      </View>

      {/* Scrollable content */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          !isHost && !upcoming && { paddingBottom: insets.bottom + 20 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Title + host */}
        <View style={styles.section}>
          <Text style={styles.hostName}>
            {online ? "ONLINE" : "IN PERSON"} ·{" "}
            {plan.visibility === "private"
              ? "INVITE ONLY"
              : plan.visibility?.toUpperCase()}
          </Text>
          <Text style={styles.planTitle}>{plan.title}</Text>
          <View style={styles.hostRow}>
            <Avatar
              uri={
                (isHost ? profile : people.find((p) => p.uid === plan.hostId))
                  ?.avatarUrl ?? plan.hostAvatarUrl
              }
              username={plan.hostUsername}
              size={32}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.hostName}>@{plan.hostUsername}</Text>
              {plan.forkedFrom && (
                <Text style={styles.forkedFrom}>
                  Copied from @{plan.forkedFrom.hostUsername}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* Details card */}
        <View style={styles.detailsCard}>
          <DetailRow
            icon={online ? "globe" : "mapPin"}
            label={online ? "Online" : "Location"}
            value={plan.location || "TBD"}
          />
          <View style={styles.divider} />
          <DetailRow
            icon="calendar"
            label="Date"
            value={
              plan.date
                ? new Date(plan.date).toLocaleDateString([], {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "TBD"
            }
          />
          <View style={styles.divider} />
          <DetailRow
            icon="users"
            label="Going"
            value={
              (plan.joinedBy?.length ?? 0) +
              (plan.capacity ? " / " + plan.capacity : "") +
              " going · " +
              (plan.maybeBy?.length || 0) +
              " maybe"
            }
          />
          <View style={styles.divider} />
          {!!plan.budget && (
            <DetailRow
              icon="info"
              label="Per person"
              value={"RM " + plan.budget}
            />
          )}
          <DetailRow icon="branch" label="Copies" value={plan.forks ?? 0} />
        </View>

        {canChat(plan, user.uid) && (
          <PlanChat plan={plan} onOpen={() => setChatOpen(true)} />
        )}
        {!!plan.date && (
          <PlanPolls key={plan.id} plan={plan} uid={user.uid} now={now} />
        )}
        {online ? (
          <View
            style={[
              styles.detailsCard,
              { padding: 16, gap: 10, backgroundColor: C.surfaceWarm },
            ]}
          >
            <Text style={styles.hostName}>
              Online hangout · {plan.location}
            </Text>
            {plan.link && linkOK(plan.link) ? (
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.forkBtn}
                onPress={() =>
                  showDialog({
                    type: "confirm",
                    title: "Open external link?",
                    message: plan.link,
                    showCancel: true,
                    confirmText: "Open",
                    loadingLabel: "Opening…",
                    onConfirm: () => Linking.openURL(plan.link),
                    failureMessage:
                      "Couldn’t open this link. Try again or ask the host to check it.",
                  })
                }
              >
                <Text style={styles.forkBtnText}>
                  Open {new URL(plan.link).hostname} ↗
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.timeLoc}>
                No link attached. Check with the host for the room.
              </Text>
            )}
          </View>
        ) : (
          !!plan.location && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Meet here</Text>
              {plan.locationCoord && (
                <MapPicker
                  mode="view"
                  initialCoord={plan.locationCoord}
                  showUserLoc={false}
                  height={250}
                  markerTitle="Meeting point"
                />
              )}
              <View style={styles.vibesRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.forkBtn}
                  onPress={() =>
                    open(
                      "https://www.google.com/maps/dir/?api=1&destination=" +
                        destination,
                    )
                  }
                >
                  <Text style={styles.forkBtnText}>Google Maps ↗</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.forkBtn}
                  onPress={() =>
                    open(
                      "https://www.waze.com/ul?" +
                        (plan.locationCoord ? "ll=" : "q=") +
                        destination +
                        "&navigate=yes",
                    )
                  }
                >
                  <Text style={styles.forkBtnText}>Waze ↗</Text>
                </TouchableOpacity>
              </View>
            </View>
          )
        )}

        {!!plan.date && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Who's in</Text>
            <LoadNotice
              status={peopleStatus}
              subject="guests"
              hasData={!!people.length}
              retry={() => setPeopleRetry((r) => r + 1)}
            />
            {peopleStatus === "ready" && !people.length && (
              <Text style={styles.hostName}>
                {attendeeIds === "[]"
                  ? "No RSVPs yet."
                  : "Guest profiles unavailable."}
              </Text>
            )}
            <View style={styles.vibesRow}>
              {people.map((person) => (
                <View key={person.uid} style={styles.hostRow}>
                  <Avatar
                    uri={person.avatarUrl}
                    username={person.username}
                    size={28}
                  />
                  <Text style={styles.hostName}>
                    @{person.username}
                    {plan.maybeBy?.includes(person.uid) ? " · Maybe" : ""}
                  </Text>
                </View>
              ))}
            </View>
            <View style={styles.vibesRow}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.forkBtn}
                onPress={share}
              >
                <Text style={styles.forkBtnText}>Share details</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.forkBtn}
                onPress={() => editor(true)}
              >
                <Text style={styles.forkBtnText}>Copy plan</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Vibes */}
        {plan.vibes?.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Vibe</Text>
            <View style={styles.vibesRow}>
              {plan.vibes.map((v) => (
                <VibeTag key={v} label={v} />
              ))}
            </View>
          </View>
        )}

        {/* Itinerary */}
        {!plan.itinerary?.length && (
          <Text style={styles.hostName}>
            Just hanging out · No fixed itinerary
          </Text>
        )}
        {plan.itinerary?.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Itinerary</Text>
            {plan.itinerary.map((item, i) => (
              <View key={i} style={styles.timelineItem}>
                <View style={styles.timelineDotCol}>
                  <View style={styles.dot} />
                  {i < plan.itinerary.length - 1 && (
                    <View style={styles.line} />
                  )}
                </View>
                <View style={styles.timelineBody}>
                  <Text style={styles.timeTime}>
                    {item.time || "Stop " + (i + 1)}
                  </Text>
                  <Text style={styles.timeActivity}>{item.activity}</Text>
                  {item.location ? (
                    <View style={styles.timeLocRow}>
                      <AppIcon name="mapPin" size={13} color={C.muted} />
                      <Text style={styles.timeLoc}>{item.location}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Keep the chat outside the scroll responder. Otherwise a tap on
          Send can be consumed by the plan page to dismiss the keyboard. */}
      {chatOpen && canChat(plan, user.uid) && (
        <ChatRoom
          key={roomKey(plan) + ":" + user.uid}
          plan={plan}
          uid={user.uid}
          username={profile?.username}
          onClose={() => setChatOpen(false)}
        />
      )}

      {(isHost || upcoming) && (
        <View
          style={[
            styles.actionBar,
            { paddingBottom: Math.max(14, insets.bottom) },
            compact && { paddingHorizontal: 10, gap: 6 },
          ]}
        >
          {isHost ? (
            <ScaleButton style={styles.joinBtn} onPress={() => editor(false)}>
              <Text style={styles.joinBtnText}>
                {plan.date ? "Edit plan & invites" : "Finish draft"}
              </Text>
            </ScaleButton>
          ) : (
            ["going", "maybe", "no"].map((choice, i) => {
              const active = [
                isJoined,
                plan.maybeBy?.includes(user.uid),
                plan.declinedBy?.includes(user.uid),
              ][i];
              const label = [
                full && !isJoined ? "Full" : "Going",
                "Maybe",
                "Can't go",
              ][i];
              const pending = pendingChoice === choice;
              return (
                <ScaleButton
                  key={choice}
                  accessibilityLabel={pending ? "Saving RSVP, " + label : label}
                  selected={!!active}
                  busy={pending}
                  disabled={
                    !!pendingChoice || !!active || (full && choice === "going")
                  }
                  style={[
                    styles.joinBtn,
                    {
                      paddingHorizontal: 4,
                      backgroundColor: active ? C.primary : C.surfaceWarm,
                    },
                  ]}
                  onPress={() => respond(choice)}
                >
                  {pending ? (
                    <AppLoader
                      color={C.primaryDark}
                      accessibilityLabel="Saving RSVP"
                    />
                  ) : (
                    <Text
                      style={[
                        styles.joinBtnText,
                        { color: active ? C.surface : C.ink, fontSize: 13 },
                      ]}
                    >
                      {label}
                      {active ? " ✓" : ""}
                    </Text>
                  )}
                </ScaleButton>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}

// ── Helper ────────────────────────────────────────────────────────────────────
function DetailRow({ icon, label, value }) {
  const { width, fontScale } = useWindowDimensions();
  const stack = width / fontScale < 275;
  return (
    <View style={[styles.detailRow, stack && { flexWrap: "wrap" }]}>
      <View style={styles.detailIcon}>
        <AppIcon name={icon} size={17} color={C.primary} />
      </View>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text
        style={[
          styles.detailValue,
          stack && { flexBasis: "100%", textAlign: "left" },
        ]}
      >
        {String(value)}
      </Text>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: {
    padding: 20,
    gap: 16,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.bg,
  },

  navBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 4,
    borderBottomWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
  },
  back: { fontSize: 14, color: C.primary, fontFamily: Families.bold },
  cancelText: {
    fontSize: 14,
    color: C.errorText,
    fontFamily: Families.bold,
  },
  navTitle: {
    flexShrink: 1,
    textAlign: "center",
    fontSize: 16,
    fontFamily: Families.display,
    color: C.text,
  },

  content: { padding: 20, gap: 24 },

  section: { gap: 10 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Families.bold,
    color: C.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  planTitle: {
    fontSize: 24,
    fontFamily: Families.display,
    color: C.text,
    lineHeight: 28,
  },
  hostRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  hostName: {
    flexShrink: 1,
    fontSize: 14,
    fontFamily: Families.bold,
    color: C.primary,
  },
  forkedFrom: {
    fontSize: 11,
    fontFamily: Families.regular,
    color: C.muted,
    marginTop: 1,
  },

  detailsCard: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    ...Brutalist.cardShadow,
    overflow: "hidden",
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 10,
  },
  detailIcon: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: C.ink,
    backgroundColor: C.surfaceWarm,
    justifyContent: "center",
    alignItems: "center",
  },
  detailLabel: { fontSize: 13, fontFamily: Families.medium, color: C.muted },
  detailValue: {
    fontSize: 13,
    fontFamily: Families.bold,
    color: C.text,
    flex: 1,
    textAlign: "right",
  },
  divider: { height: 1.5, backgroundColor: C.ink, marginHorizontal: 14 },

  vibesRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },

  timelineItem: { flexDirection: "row", gap: 12, marginBottom: 0 },
  timelineDotCol: { alignItems: "center", width: 14 },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: C.ink,
    backgroundColor: C.sun,
    marginTop: 4,
  },
  line: {
    width: 2,
    flex: 1,
    backgroundColor: C.ink,
    marginTop: 4,
    minHeight: 24,
  },
  timelineBody: { flex: 1, paddingBottom: 20 },
  timeTime: {
    fontSize: 11,
    color: C.errorText,
    fontFamily: Families.bold,
    marginBottom: 2,
  },
  timeActivity: {
    fontSize: 15,
    fontFamily: Families.semibold,
    color: C.text,
  },
  timeLocRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  timeLoc: {
    flexShrink: 1,
    fontSize: 12,
    fontFamily: Families.medium,
    color: C.muted,
  },

  actionBar: {
    flexDirection: "row",
    gap: 10,
    padding: 20,
    paddingTop: 12,
    backgroundColor: C.surface,
    borderTopWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
  },
  joinBtn: {
    minHeight: 48,
    justifyContent: "center",
    flex: 1,
    backgroundColor: C.primary,
    padding: 15,
    borderRadius: 8,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    ...Brutalist.btnShadow,
    alignItems: "center",
  },
  joinBtnText: {
    textAlign: "center",
    color: C.surface,
    fontFamily: Families.bold,
    fontSize: 15,
  },
  forkBtn: {
    minHeight: 48,
    maxWidth: "100%",
    backgroundColor: C.surfaceWarm,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 8,
    ...Brutalist.btnShadow,
    alignItems: "center",
    justifyContent: "center",
  },
  forkBtnContent: { flexDirection: "row", alignItems: "center", gap: 6 },
  forkBtnText: {
    textAlign: "center",
    color: C.text,
    fontFamily: Families.bold,
    fontSize: 15,
  },
});
