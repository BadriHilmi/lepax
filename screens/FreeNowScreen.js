// screens/FreeNowScreen.js
// Invite friends without inferring their availability.
import { usePlans } from "../context/PlansContext";
import { useRef, useState } from "react";
import {
  View,
  Text,
  KeyboardAvoidingView,
  TextInput,
  Keyboard,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar,
} from "react-native";
import { doc, updateDoc } from "firebase/firestore";
import { sendNudges } from "../firebase/plans";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";
import { C, Typography, Families, Brutalist } from "../constants/theme";
import Avatar from "../components/Avatar";
import AppIcon from "../components/AppIcon";
import { useToast } from "../context/ToastContext";

const NUDGE_MSGS = [
  "jom mamak?",
  "anyone free?",
  "jom keluar!",
  "bored. jom?",
  "free tak?",
];
const randMsg = () => NUDGE_MSGS[Math.floor(Math.random() * NUDGE_MSGS.length)];

export default function FreeNowScreen({ navigation }) {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const { friends, loading, failed, refresh, now, outgoing } = usePlans();
  const [status, setStatus] = useState(profile.freeStatus || "");
  const list = useRef(null);
  const [editing, setEditing] = useState(false);
  function showStatus() {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }
  const [busy, setBusy] = useState(false);
  const free = (person) => person.freeUntil > now;
  const eligible = friends.filter(free);
  const nudgedIds = (outgoing || [])
    .filter((n) => !n.read && n.createdAt?.toMillis?.() > now - 3600000)
    .map((n) => n.toUid);
  async function publish(hours) {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(true);
    try {
      await updateDoc(doc(db, "users", profile.uid), {
        freeStatus: hours ? status.trim() : "",
        freeUntil: hours ? Date.now() + hours * 3600000 : 0,
      });
      if (!hours) setStatus("");
      showToast(
        hours ? "Availability updated" : "Availability cleared",
        "success",
      );
    } catch {
      showToast("Couldn't update availability", "error");
    } finally {
      setBusy(false);
    }
  }
  async function nudge(ids) {
    if (!ids.length || busy) return;
    setBusy(true);
    try {
      await sendNudges(db, profile, ids, randMsg());
      showToast(
        "Nudge sent to " +
          ids.length +
          (ids.length === 1 ? " friend" : " friends"),
        "success",
      );
    } catch {
      showToast("Couldn't send all nudges", "error");
    } finally {
      setBusy(false);
    }
  }
  const targets = eligible
    .filter((p) => !nudgedIds.includes(p.uid))
    .map((p) => p.uid);
  function until(p) {
    return new Date(p.freeUntil).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.title}>Free now</Text>
            <Text style={styles.subtitle}>Ask your friends to lepak</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => navigation.navigate("FriendRequests")}
            >
              <AppIcon name="mail" size={18} color={C.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.headerBtn, styles.headerBtnPrimary]}
              onPress={() => navigation.navigate("AddFriend")}
            >
              <AppIcon name="userPlus" size={18} color={C.surface} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <FlatList
        ref={list}
        onKeyboardDidShow={() => {
          if (editing) showStatus();
        }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 18 }}>
            <View
              style={{
                padding: 16,
                backgroundColor: C.surfaceWarm,
                borderColor: C.ink,
                borderWidth: 2,
                borderRadius: 12,
                gap: 12,
                ...Brutalist.btnShadow,
              }}
            >
              <Text style={[styles.broadcastTitle, { color: C.ink }]}>
                {free(profile)
                  ? "Free until " + until(profile)
                  : "Free to lepak?"}
              </Text>
              <TextInput
                accessibilityLabel="Availability status (optional)"
                onFocus={() => {
                  setEditing(true);
                  showStatus();
                }}
                onBlur={() => setEditing(false)}
                returnKeyType="done"
                editable={!busy}
                style={{
                  padding: 12,
                  borderRadius: 8,
                  borderWidth: 1.5,
                  backgroundColor: C.surface,
                  color: C.ink,
                }}
                placeholder="Coffee or Discord? (optional)"
                placeholderTextColor={C.muted}
                value={status}
                onChangeText={setStatus}
                maxLength={60}
              />
              <Text style={styles.rowStatus}>
                Choose how long to show your status on your profile. Avoid
                private details.
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {[1, 2, 4, ...(free(profile) ? [0] : [])].map((h) => (
                  <TouchableOpacity
                    key={h}
                    disabled={busy}
                    style={styles.nudgeBtn}
                    onPress={() => publish(h)}
                  >
                    <Text style={styles.nudgeBtnText}>
                      {h ? h + "h" : "Clear"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <TouchableOpacity
              style={[
                styles.broadcast,
                {
                  marginHorizontal: 0,
                  marginVertical: 0,
                  opacity: targets.length ? 1 : 0.65,
                },
              ]}
              disabled={!targets.length || busy || loading || failed}
              onPress={() => nudge(targets)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.broadcastTitle}>
                  Jom everyone · {targets.length}
                </Text>
                <Text style={styles.broadcastSub}>
                  Nudge available friends you haven't nudged recently
                </Text>
              </View>
              <AppIcon name="send" color={C.sun} />
            </TouchableOpacity>
            <Text style={[styles.broadcastTitle, { color: C.ink }]}>
              Free now · {eligible.length}
            </Text>
          </View>
        }
        data={[...friends].sort((a, b) => Number(free(b)) - Number(free(a)))}
        keyExtractor={(item) => item.uid}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const nudged = nudgedIds.includes(item.uid);
          return (
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Avatar
                  uri={item.avatarUrl}
                  username={item.username}
                  size={40}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    @{item.username}
                  </Text>
                  <Text style={styles.rowStatus}>
                    {free(item)
                      ? (item.freeStatus || "Free") + " · Until " + until(item)
                      : "Availability unknown"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={[styles.nudgeBtn, nudged && styles.nudgeBtnDone]}
                onPress={() => nudge([item.uid])}
                disabled={busy || nudged}
              >
                <Text
                  style={[
                    styles.nudgeBtnText,
                    nudged && styles.nudgeBtnTextDone,
                  ]}
                >
                  {nudged ? "Sent ✓" : "Nudge"}
                </Text>
              </TouchableOpacity>
            </View>
          );
        }}
        ListEmptyComponent={
          failed ? (
            <TouchableOpacity onPress={refresh}>
              <Text>Friends unavailable. Tap to retry.</Text>
            </TouchableOpacity>
          ) : (
            !loading && (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <AppIcon name="users" size={30} color={C.primary} />
                </View>
                <Text style={styles.emptyTitle}>No friends yet</Text>
                <Text style={styles.emptySub}>
                  Tap the add friend button to find your geng.
                </Text>
              </View>
            )
          )
        }
      />

      {!editing && (
        <View style={styles.chatNote}>
          <Text style={styles.chatNoteText}>
            For actual chatting, use WhatsApp or Telegram — Lepax keeps it
            simple.
          </Text>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },

  header: {
    paddingHorizontal: 20,
    paddingTop:
      Platform.OS === "ios" ? 56 : (StatusBar.currentHeight || 0) + 16,
    paddingBottom: 16,
    borderBottomWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerActions: { flexDirection: "row", gap: 8 },
  headerBtn: {
    borderWidth: 1.8,
    borderColor: C.ink,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
    backgroundColor: C.surface,
    minWidth: 42,
    alignItems: "center",
    ...Brutalist.btnShadow,
  },
  headerBtnPrimary: { backgroundColor: C.primary, borderColor: C.ink },
  title: { fontSize: 24, fontFamily: Families.display, color: C.text },
  subtitle: {
    fontSize: 13,
    fontFamily: Families.regular,
    color: C.muted,
    marginTop: 2,
  },

  broadcast: {
    margin: 20,
    backgroundColor: C.ink,
    borderRadius: 10,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    ...Brutalist.btnShadow,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  broadcastTitle: {
    fontSize: 15,
    fontFamily: Families.bold,
    color: C.surface,
  },
  broadcastSub: {
    fontSize: 12,
    fontFamily: Families.medium,
    color: "rgba(255,255,255,0.85)",
    marginTop: 2,
  },
  broadcastArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: C.ink,
    backgroundColor: C.sun,
    justifyContent: "center",
    alignItems: "center",
  },

  list: { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 80 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1.2,
    borderColor: C.border,
  },
  rowLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  rowName: { fontSize: 14, fontFamily: Families.bold, color: C.text },
  rowStatus: {
    fontSize: 12,
    fontFamily: Families.regular,
    color: C.muted,
    marginTop: 1,
  },

  nudgeBtn: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1.8,
    borderColor: C.ink,
    backgroundColor: C.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 6,
    ...Brutalist.btnShadow,
  },
  nudgeBtnDone: {
    borderColor: C.border,
    backgroundColor: C.sand,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  nudgeBtnText: {
    fontSize: 12,
    fontFamily: Families.bold,
    color: C.surface,
  },
  nudgeBtnTextDone: { color: C.muted },

  empty: { alignItems: "center", paddingTop: 48, paddingHorizontal: 32 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 10,
    marginBottom: 12,
    backgroundColor: C.surfaceWarm,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: Families.bold,
    color: C.text,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    fontFamily: Families.regular,
    color: C.muted,
    textAlign: "center",
    lineHeight: 18,
  },

  chatNote: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: C.surface,
    borderTopWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
  },
  chatNoteText: {
    fontSize: 11,
    fontFamily: Families.regular,
    color: C.muted,
    textAlign: "center",
  },
});
