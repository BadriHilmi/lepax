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
import { C, Families } from "../constants/theme";
import Avatar from "../components/Avatar";
import AppIcon from "../components/AppIcon";
import AppButton from "../components/ui/AppButton";
import { useToast } from "../context/ToastContext";
import LoadNotice from "../components/ui/LoadNotice";

export default function FriendRequestsScreen({ navigation }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [requests, setRequests] = useState([]);
  const [status, setStatus] = useState("loading");
  const [retry, setRetry] = useState(0);

  const [processing, setProcessing] = useState(null);

  useEffect(() => {
    setStatus("loading");
    const q = query(
      collection(db, "friendRequests"),
      where("toUid", "==", user.uid),
      where("status", "==", "pending"),
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        setRequests(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setStatus(snap.metadata.fromCache ? "cached" : "ready");
      },
      () => {
        setStatus("failed");
      },
    );
    return unsub;
  }, [user.uid, retry]);

  async function respond(req, accept) {
    if (processing) return;
    setProcessing({ uid: req.fromUid, accept });
    try {
      await respondToFriend(db, user.uid, req, accept);
      showToast(
        accept
          ? "You’re now friends with @" + req.fromUsername
          : "Request declined",
        "success",
      );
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
          accessibilityRole="button"
          style={{ minWidth: 60, minHeight: 48, justifyContent: "center" }}
        >
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>Inbox</Text>
        <View style={{ width: 60 }} />
      </View>

      <FlatList
        ListHeaderComponent={
          <>
            <Inbox navigation={navigation} />
            <LoadNotice
              status={status}
              subject="friend requests"
              retry={() => setRetry((r) => r + 1)}
              hasData={!!requests.length}
            />
          </>
        }
        data={requests}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const isProcessing = processing?.uid === item.fromUid;
          return (
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Avatar
                  uri={item.fromAvatar}
                  username={item.fromUsername}
                  size={44}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>@{item.fromUsername}</Text>
                  <Text style={styles.rowSub}>wants to be your friend</Text>
                </View>
              </View>
              <View style={styles.rowActions}>
                <AppButton
                  label="Decline"
                  variant="secondary"
                  disabled={!!processing}
                  loading={isProcessing && !processing.accept}
                  loadingLabel="Declining…"
                  onPress={() => respond(item, false)}
                />
                <AppButton
                  label="Accept"
                  disabled={!!processing}
                  loading={isProcessing && processing.accept}
                  loadingLabel="Accepting…"
                  onPress={() => respond(item, true)}
                />
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          status === "ready" && (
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
  back: { fontSize: 15, color: C.primary, fontFamily: Families.semibold },
  navTitle: { fontSize: 15, fontFamily: Families.bold, color: C.text },

  list: { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 60 },

  row: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: C.border,
    gap: 10,
  },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowName: { fontSize: 15, fontFamily: Families.semibold, color: C.text },
  rowSub: { fontSize: 12, color: C.primaryDark, marginTop: 2 },
  rowActions: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
    justifyContent: "flex-end",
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
    fontFamily: Families.bold,
    color: C.text,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 14,
    color: C.primaryDark,
    textAlign: "center",
    lineHeight: 20,
  },
});
