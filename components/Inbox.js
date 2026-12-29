import LoadNotice from "./ui/LoadNotice";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { doc, updateDoc } from "firebase/firestore";
import { Bell, Monitor, MapPin } from "lucide-react-native";
import { db } from "../firebase/config";
import { usePlans } from "../context/PlansContext";
import { openTopics } from "../utils/polls";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../context/DialogContext";
import { errorDialog } from "../utils/feedback";
import { C, Families, Brutalist } from "../constants/theme";

export default function Inbox({ navigation }) {
  const { statuses, lists, nudges, outgoing, friends, refresh, now } =
    usePlans();
  const { user } = useAuth();
  const { showDialog } = useDialog();
  const invitations = lists.invited.filter(
    (p) => !p.maybeBy?.includes(user.uid),
  );
  const replies = (outgoing || []).filter((n) => n.response && !n.seen);
  const incoming = (nudges || []).filter((n) => !n.read);
  const accepted = (nudges || []).filter(
    (n) => n.response === "yes" && !n.planned,
  );
  async function update(n, fields) {
    try {
      await updateDoc(doc(db, "nudges", n.id), fields);
    } catch {
      showDialog(
        errorDialog(
          fields.response
            ? "Couldn’t save your reply"
            : "Couldn’t dismiss the nudge",
          `Check your connection and try again.\n\n${n.message}`,
          () => update(n, fields),
        ),
      );
    }
  }
  function create(uid, username) {
    navigation.navigate("CreatePlan", { invite: { uid, username } });
  }
  return (
    <View style={{ gap: 14, paddingBottom: 20 }}>
      <LoadNotice
        status={statuses.Invited}
        subject="invitations"
        hasData={!!invitations.length}
        retry={refresh}
      />
      {!!invitations.length && <Text style={s.heading}>Plan invitations</Text>}
      {invitations.map((p) => (
        <Pressable
          style={[s.card, { backgroundColor: C.surfaceWarm }]}
          key={p.id}
          onPress={() => navigation.navigate("PlanDetail", { planId: p.id })}
        >
          <View style={s.row}>
            {p.mode === "online" ? (
              <Monitor color={C.primary} size={20} />
            ) : (
              <MapPin color={C.primary} size={20} />
            )}
            <Text style={s.subtitle}>
              {p.mode === "online" ? "Online" : "In person"} · @{p.hostUsername}
            </Text>
          </View>
          <Text style={s.heading}>{p.title}</Text>
          <Text style={s.body}>
            {new Date(p.date).toLocaleString()}
            {"\n"}
            {p.location}
          </Text>
          <Text style={s.subtitle}>
            {openTopics(p, now).length ? "Vote & RSVP →" : "View & RSVP →"}
          </Text>
        </Pressable>
      ))}
      {(!nudges || !outgoing) && (
        <LoadNotice status="failed" subject="nudges" retry={refresh} />
      )}
      {!!(incoming.length + accepted.length + replies.length) && (
        <Text style={s.heading}>Nudges</Text>
      )}
      {incoming.map((n) => (
        <View style={s.card} key={n.id}>
          <Text style={s.subtitle}>@{n.fromUsername}</Text>
          <Text style={s.heading}>{n.message}</Text>
          <View style={s.row}>
            <Pressable
              style={s.button}
              onPress={() =>
                update(n, { read: true, response: "yes", seen: false })
              }
            >
              <Text style={s.subtitle}>Jom!</Text>
            </Pressable>
            <Pressable
              style={s.button}
              onPress={() =>
                update(n, { read: true, response: "no", seen: false })
              }
            >
              <Text style={s.subtitle}>Not now</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {accepted.map((n) => (
        <View style={s.card} key={n.id}>
          <Text style={s.body}>You said yes to @{n.fromUsername}.</Text>
          <View style={s.row}>
            <Pressable
              style={s.button}
              onPress={() => create(n.fromUid, n.fromUsername)}
            >
              <Text style={s.subtitle}>Create plan</Text>
            </Pressable>
            <Pressable
              style={s.button}
              onPress={() => update(n, { planned: true })}
            >
              <Text style={s.subtitle}>Dismiss</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {replies.map((n) => {
        const username =
          friends.find((f) => f.uid === n.toUid)?.username || "friend";
        return (
          <View style={s.card} key={n.id}>
            <Text style={s.body}>
              @{username} {n.response === "yes" ? "is in!" : "can't make it."}
            </Text>
            <View style={s.row}>
              {n.response === "yes" && (
                <Pressable
                  style={s.button}
                  onPress={() => create(n.toUid, username)}
                >
                  <Text style={s.subtitle}>Create plan</Text>
                </Pressable>
              )}
              <Pressable
                style={s.button}
                onPress={() => update(n, { seen: true })}
              >
                <Text style={s.subtitle}>Dismiss</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
      <View style={s.row}>
        <Bell size={18} color={C.ink} />
        <Text style={s.heading}>Friend requests</Text>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  heading: { fontFamily: Families.display, fontSize: 18, color: C.ink },
  subtitle: { fontFamily: Families.bold, fontSize: 14, color: C.primaryDark },
  card: {
    gap: 9,
    padding: 16,
    borderWidth: 2,
    borderColor: C.ink,
    borderRadius: 12,
    backgroundColor: C.surface,
    ...Brutalist.btnShadow,
  },
  button: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: C.sun,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: C.ink,
  },
  body: { fontFamily: Families.medium, color: C.ink, lineHeight: 21 },
});
