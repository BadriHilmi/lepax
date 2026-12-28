// screens/PlanDetailScreen.js
import { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Linking,
  Share,
  StatusBar,
} from "react-native";
import {
  doc,
  deleteDoc,
  onSnapshot,
  getDocs,
  collection,
  query,
  where,
} from "firebase/firestore";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { linkOK, rsvp } from "../firebase/plans";
import { chunks } from "../utils/plans";
import { activityResult, topics } from "../utils/polls";
import PlanPolls from "../components/PlanPolls";
import { usePlans } from "../context/PlansContext";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";
import { C, Typography, Families, Brutalist } from "../constants/theme";
import VibeTag from "../components/VibeTag";
import Avatar from "../components/Avatar";
import { useDialog } from "../context/DialogContext";
import { deletePlanConfirmation } from "../utils/confirmations";
import AppLoader from "../components/ui/AppLoader";
import ScaleButton from "../components/ScaleButton";
import MapPicker from "../components/MapPicker";
import AppIcon from "../components/AppIcon";
import { useToast } from "../context/ToastContext";

export default function PlanDetailScreen({ route, navigation }) {
  const { planId } = route.params;
  const { user } = useAuth();
  const { showToast } = useToast();
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const { showDialog } = useDialog();
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState([]);
  const { now } = usePlans();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    setLoading(true);
    setFailed(false);
    return onSnapshot(
      doc(db, "plans", planId),
      (snap) => {
        setPlan(snap.exists() ? { ...snap.data(), id: snap.id } : null);
        setLoading(false);
      },
      () => {
        setFailed(true);
        setLoading(false);
      },
    );
  }, [planId, retry]);

  const attendeeIds = JSON.stringify([
    ...(plan?.joinedBy || []),
    ...(plan?.maybeBy || []),
  ]);
  useEffect(() => {
    let active = true;
    Promise.all(
      chunks(JSON.parse(attendeeIds)).map((ids) =>
        getDocs(query(collection(db, "users"), where("uid", "in", ids))),
      ),
    )
      .then((snaps) => {
        if (active)
          setPeople(snaps.flatMap((snap) => snap.docs.map((d) => d.data())));
      })
      .catch(() => {
        if (active) setPeople([]);
      });
    return () => {
      active = false;
    };
  }, [attendeeIds]);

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
    if (joining) return;
    setJoining(true);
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
      setJoining(false);
    }
  }
  async function open(url) {
    try {
      await Linking.openURL(url);
    } catch {
      showToast("Couldn't open the link.", "error");
    }
  }
  if (loading)
    return (
      <View style={styles.center}>
        <AppLoader size="large" label="Loading plan…" />
      </View>
    );
  if (!plan || failed)
    return (
      <View style={styles.center}>
        <Text>
          {failed
            ? "Couldn't load the plan."
            : "This plan is no longer available."}
        </Text>
        <TouchableOpacity
          style={{ padding: 16 }}
          onPress={() =>
            failed ? setRetry((r) => r + 1) : navigation.goBack()
          }
        >
          <Text style={styles.back}>{failed ? "Retry" : "Go back"}</Text>
        </TouchableOpacity>
        {failed && (
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.back}>Go back</Text>
          </TouchableOpacity>
        )}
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
      <View style={styles.navBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{ width: 60 }}
        >
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>{plan.date ? "Plan" : "Draft"}</Text>
        {isHost ? (
          <TouchableOpacity
            onPress={handleDelete}
            style={{ width: 60, alignItems: "flex-end" }}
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
        contentContainerStyle={styles.content}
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
              uri={plan.hostAvatarUrl}
              username={plan.hostUsername}
              size={32}
            />
            <View>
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
              <TouchableOpacity style={styles.forkBtn} onPress={share}>
                <Text style={styles.forkBtnText}>Share details</Text>
              </TouchableOpacity>
              <TouchableOpacity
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

      {(isHost || upcoming) && (
        <View
          style={[
            styles.actionBar,
            { paddingBottom: Math.max(14, insets.bottom) },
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
              return (
                <ScaleButton
                  key={choice}
                  disabled={joining || active || (full && choice === "going")}
                  style={[
                    styles.joinBtn,
                    {
                      paddingHorizontal: 4,
                      backgroundColor: active ? C.primary : C.surfaceWarm,
                    },
                  ]}
                  onPress={() => respond(choice)}
                >
                  <Text
                    style={[
                      styles.joinBtnText,
                      { color: active ? C.surface : C.ink, fontSize: 13 },
                    ]}
                  >
                    {[full ? "Full" : "Going", "Maybe", "Can't go"][i]}
                    {active ? " ✓" : ""}
                  </Text>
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
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <AppIcon name={icon} size={17} color={C.primary} />
      </View>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{String(value)}</Text>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: {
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
    paddingTop:
      Platform.OS === "ios" ? 56 : (StatusBar.currentHeight || 0) + 12,
    paddingBottom: 12,
    borderBottomWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
  },
  back: { fontSize: 14, color: C.primary, fontFamily: Families.bold },
  cancelText: {
    fontSize: 14,
    color: C.danger,
    fontFamily: Families.bold,
  },
  navTitle: { fontSize: 16, fontFamily: Families.display, color: C.text },

  content: { padding: 20, paddingBottom: 120, gap: 24 },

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
  hostName: { fontSize: 14, fontFamily: Families.bold, color: C.primary },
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
    color: C.accent,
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
  timeLoc: { fontSize: 12, fontFamily: Families.medium, color: C.muted },

  actionBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 10,
    padding: 20,
    paddingBottom: Platform.OS === "ios" ? 36 : 20,
    backgroundColor: C.surface,
    borderTopWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
  },
  joinBtn: {
    flex: 1,
    backgroundColor: C.primary,
    padding: 15,
    borderRadius: 8,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    ...Brutalist.btnShadow,
    alignItems: "center",
  },
  joinBtnActive: { backgroundColor: "#5A7A4A" },
  joinBtnText: { color: C.surface, fontFamily: Families.bold, fontSize: 15 },
  forkBtn: {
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
  forkBtnText: { color: C.text, fontFamily: Families.bold, fontSize: 15 },
  cancelPlanBtn: {
    flex: 1,
    backgroundColor: C.surfaceWarm,
    borderWidth: Brutalist.borderWidth,
    borderColor: C.danger,
    padding: 15,
    borderRadius: 8,
    ...Brutalist.btnShadow,
    alignItems: "center",
  },
  cancelPlanBtnText: {
    color: C.danger,
    fontFamily: Families.bold,
    fontSize: 15,
  },
});
