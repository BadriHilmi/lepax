// screens/FriendRequestsScreen.js
import Inbox from "../components/Inbox";
import { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar,
} from "react-native";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { respondToFriend } from "../firebase/accounts";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../context/DialogContext";
import { errorDialog } from "../utils/feedback";
import { C, Typography } from "../constants/theme";
import Avatar from "../components/Avatar";
import AppIcon from "../components/AppIcon";
import AppLoader from "../components/ui/AppLoader";

export default function FriendRequestsScreen({ navigation }) {
  const { user } = useAuth();
  const { showDialog } = useDialog();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [processing, setProcessing] = useState(null); // uid being processed

  useEffect(() => {
    setFailed(false);
    setLoading(true);
    const q = query(
      collection(db, "friendRequests"),
      where("toUid", "==", user.uid),
      where("status", "==", "pending"),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setRequests(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => {
        setFailed(true);
        setLoading(false);
      },
    );
    return unsub;
  }, [user.uid, retry]);

  async function respond(req, accept) {
    if (processing) return;
    setProcessing(req.fromUid);
    try {
      await respondToFriend(db, user.uid, req, accept);
    } catch {
      showDialog(
        errorDialog(
          "Couldn't update this request",
          `Check your connection and try ${accept ? "accepting" : "declining"} the request from @${req.fromUsername} again.`,
          () => respond(req, accept),
        ),
      );
    } finally {
      setProcessing(null);
    }
  }

  return (
    <View style={styles.root}>
      {/* Nav */}
      <View style={styles.navBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{ width: 60 }}
        >
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>Inbox</Text>
        <View style={{ width: 60 }} />
      </View>

      <FlatList
        ListHeaderComponent={<Inbox navigation={navigation} />}
        data={requests}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const isProcessing = processing === item.fromUid;
          return (
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Avatar
                  uri={item.fromAvatar}
                  username={item.fromUsername}
                  size={44}
                />
                <View>
                  <Text style={styles.rowName}>@{item.fromUsername}</Text>
                  <Text style={styles.rowSub}>wants to be your friend</Text>
                </View>
              </View>
              <View style={styles.rowActions}>
                {isProcessing ? (
                  <AppLoader accessibilityLabel="Updating request" />
                ) : (
                  <>
                    <TouchableOpacity
                      style={styles.acceptBtn}
                      onPress={() => respond(item, true)}
                    >
                      <Text style={styles.acceptBtnText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.declineBtn}
                      onPress={() => respond(item, false)}
                    >
                      <Text style={styles.declineBtnText}>Decline</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          failed ? (
            <TouchableOpacity
              onPress={() => setRetry((r) => r + 1)}
              style={{ padding: 20 }}
            >
              <Text>Requests unavailable · Retry</Text>
            </TouchableOpacity>
          ) : loading ? (
            <AppLoader size="large" label="Loading requests…" />
          ) : (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <AppIcon name="mailOpen" size={30} color={C.primary} />
              </View>
              <Text style={styles.emptyTitle}>No pending requests</Text>
              <Text style={styles.emptySub}>
                When someone adds you, their request will show up here.
              </Text>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },

  navBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop:
      Platform.OS === "ios" ? 56 : (StatusBar.currentHeight || 0) + 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  back: { fontSize: 15, color: C.primary, fontWeight: Typography.semibold },
  navTitle: { fontSize: 15, fontWeight: Typography.bold, color: C.text },

  list: { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 60 },

  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: C.border,
    gap: 10,
  },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  rowName: { fontSize: 15, fontWeight: Typography.semibold, color: C.text },
  rowSub: { fontSize: 12, color: C.muted, marginTop: 2 },
  rowActions: { flexDirection: "row", gap: 8, alignItems: "center" },

  acceptBtn: {
    backgroundColor: C.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  acceptBtnText: {
    color: C.surface,
    fontWeight: Typography.bold,
    fontSize: 13,
  },

  declineBtn: {
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  declineBtnText: {
    color: C.muted,
    fontWeight: Typography.semibold,
    fontSize: 13,
  },

  empty: { alignItems: "center", paddingTop: 60, paddingHorizontal: 32 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    marginBottom: 12,
    backgroundColor: C.surfaceWarm,
    borderWidth: 1,
    borderColor: C.border,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: Typography.bold,
    color: C.text,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 14,
    color: C.muted,
    textAlign: "center",
    lineHeight: 20,
  },
});
