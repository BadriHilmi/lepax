// screens/AddFriendScreen.js
import { useState } from "react";
import {
  View,
  Text,
  KeyboardAvoidingView,
  TextInput,
  Keyboard,
  TouchableOpacity,
  StyleSheet,
  Platform,
  FlatList,
  StatusBar,
} from "react-native";
import {
  collection,
  query,
  where,
  getDocs,
  setDoc,
  doc,
  limit,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../context/DialogContext";
import { errorDialog } from "../utils/feedback";
import { usernameFor } from "../utils/accounts";
import { FieldError } from "../components/FormField";
import { C, Families, Brutalist } from "../constants/theme";
import Avatar from "../components/Avatar";
import AppIcon from "../components/AppIcon";
import LoadNotice from "../components/ui/LoadNotice";
import { useToast } from "../context/ToastContext";
import AppLoader from "../components/ui/AppLoader";

export default function AddFriendScreen({ navigation }) {
  const { user, profile } = useAuth();
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [searchStatus, setSearchStatus] = useState("idle");
  const [search, setSearch] = useState("");
  const [searchError, setSearchError] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(null);
  const [sentIds, setSentIds] = useState([]);

  const handleSearch = async () => {
    if (loading) return;
    const text = usernameFor(search);
    if (!text) {
      setSearchError("Enter at least part of a username after @.");
      return;
    }
    Keyboard.dismiss();
    setSearchStatus("loading");
    setLoading(true);
    setResults([]);
    try {
      const q = query(
        collection(db, "publicProfiles"),
        where("username", ">=", text),
        where("username", "<=", text + "\uf8ff"),
        limit(30),
      );
      const snap = await getDocs(q);
      const found = snap.docs
        .map((d) => d.data())
        .filter((u) => u.uid !== user.uid); // exclude self
      setResults(found);
      setSearchStatus(snap.metadata.fromCache ? "cached" : "ready");
    } catch {
      setSearchStatus("failed");
    } finally {
      setLoading(false);
    }
  };

  const sendRequest = async (toUser) => {
    // Check if already friends
    if (profile?.friends?.includes(toUser.uid)) {
      showDialog({
        type: "info",
        title: "Already friends",
        message: `You and @${toUser.username} are already friends.`,
      });
      return;
    }

    if (sending) return;
    setSending(toUser.uid);
    try {
      // Check if request already sent
      const existing = await getDocs(
        query(
          collection(db, "friendRequests"),
          where("fromUid", "==", user.uid),
          where("toUid", "==", toUser.uid),
          where("status", "==", "pending"),
        ),
      );
      if (!existing.empty) {
        showDialog({
          type: "info",
          title: "Request pending",
          message: `You already sent a request to @${toUser.username}.`,
        });
        return;
      }

      const incoming = await getDocs(
        query(
          collection(db, "friendRequests"),
          where("toUid", "==", user.uid),
          where("fromUid", "==", toUser.uid),
          where("status", "==", "pending"),
        ),
      );
      if (!incoming.empty) {
        navigation.navigate("FriendRequests");
        return;
      }
      const pair = [user.uid, toUser.uid].sort().join(":");
      await setDoc(doc(db, "friendRequests", pair), {
        fromUid: user.uid,
        fromUsername: profile.username,
        fromAvatar: profile.avatarUrl || "",
        toUid: toUser.uid,
        toUsername: toUser.username,
        status: "pending",
        createdAt: serverTimestamp(),
      });

      setSentIds((p) => [...p, toUser.uid]);
      showToast("Request sent to @" + toUser.username, "success");
    } catch {
      showDialog(
        errorDialog(
          "Couldn’t send request",
          `Check your connection and try adding @${toUser.username} again.`,
          () => sendRequest(toUser),
        ),
      );
    } finally {
      setSending(null);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      {/* Nav */}
      <View style={styles.navBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          style={{ minWidth: 60, minHeight: 48, justifyContent: "center" }}
        >
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>Add friend</Text>
        <View style={{ width: 60 }} />
      </View>

      {/* Search */}
      <View style={styles.searchRow}>
        <TextInput
          accessibilityLabel="Search by username"
          autoCorrect={false}
          editable={!loading}
          style={styles.input}
          placeholder="Search by username"
          placeholderTextColor={C.muted}
          autoCapitalize="none"
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setResults([]);
            setSearchStatus("idle");
            setSearchError("");
          }}
          onSubmitEditing={handleSearch}
          returnKeyType="search"
        />
        <TouchableOpacity
          accessibilityLabel="Search"
          accessibilityRole="button"
          style={[styles.searchBtn, loading && { opacity: 0.6 }]}
          onPress={handleSearch}
          disabled={loading}
        >
          {loading ? (
            <AppLoader
              color={C.surface}
              accessibilityLabel="Searching for friends"
            />
          ) : (
            <AppIcon name="search" size={18} color={C.surface} />
          )}
        </TouchableOpacity>
      </View>
      {!!searchError && (
        <View style={{ paddingHorizontal: 20 }}>
          <FieldError message={searchError} />
        </View>
      )}

      {/* Results */}
      <FlatList
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <LoadNotice
            status={searchStatus}
            subject="search results"
            retry={handleSearch}
            hasData={!!results.length}
          />
        }
        data={results}
        keyExtractor={(item) => item.uid}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const sent = sentIds.includes(item.uid);
          const isFriend = profile?.friends?.includes(item.uid);
          return (
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Avatar
                  uri={item.avatarUrl}
                  username={item.username}
                  size={44}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>@{item.username}</Text>
                  {item.bio ? (
                    <Text style={styles.rowBio} numberOfLines={1}>
                      {item.bio}
                    </Text>
                  ) : null}
                </View>
              </View>
              {isFriend ? (
                <View style={styles.friendTag}>
                  <AppIcon name="check" size={15} color={C.primary} />
                  <Text style={styles.friendTagText}>Friends</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={[styles.addBtn, sent && styles.addBtnSent]}
                  onPress={() => sendRequest(item)}
                  disabled={sent || !!sending}
                >
                  <Text
                    style={[styles.addBtnText, sent && styles.addBtnTextSent]}
                  >
                    {sending === item.uid
                      ? "Sending…"
                      : sent
                        ? "Sent ✓"
                        : "Add"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          searchStatus === "ready" || searchStatus === "idle" ? (
            <View style={styles.hint}>
              <View style={styles.hintIcon}>
                <AppIcon name="search" size={28} color={C.primary} />
              </View>
              <Text style={styles.hintText}>
                {searchStatus === "ready"
                  ? "No matching usernames. Check the spelling or try fewer letters."
                  : "Search for a friend by username"}
              </Text>
            </View>
          ) : null
        }
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },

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
  navTitle: { fontSize: 16, fontFamily: Families.display, color: C.text },

  searchRow: {
    flexDirection: "row",
    gap: 10,
    padding: 20,
    paddingBottom: 12,
  },
  input: {
    flex: 1,
    backgroundColor: C.surface,
    borderWidth: 1.8,
    borderColor: C.ink,
    borderRadius: 6,
    padding: 13,
    fontSize: 14,
    fontFamily: Families.medium,
    color: C.text,
  },
  searchBtn: {
    minHeight: 48,
    backgroundColor: C.primary,
    paddingHorizontal: 16,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: C.ink,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 52,
    ...Brutalist.btnShadow,
  },
  list: { paddingHorizontal: 20, paddingBottom: 60 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1.2,
    borderColor: C.border,
  },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  rowName: { fontSize: 14, fontFamily: Families.bold, color: C.text },
  rowBio: {
    fontSize: 12,
    fontFamily: Families.regular,
    color: C.muted,
    marginTop: 2,
    maxWidth: 180,
  },

  addBtn: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1.8,
    borderColor: C.ink,
    backgroundColor: C.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    ...Brutalist.btnShadow,
  },
  addBtnSent: {
    borderColor: C.border,
    backgroundColor: C.sand,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  addBtnText: {
    fontSize: 12,
    fontFamily: Families.bold,
    color: C.surface,
  },
  addBtnTextSent: { color: C.primaryDark },

  friendTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: C.surfaceWarm,
    borderWidth: 1.5,
    borderColor: C.ink,
    borderRadius: 6,
    transform: [{ rotate: "1deg" }],
  },
  friendTagText: {
    fontSize: 12,
    fontFamily: Families.bold,
    color: C.primary,
  },

  hint: { alignItems: "center", paddingTop: 60, gap: 10 },
  hintIcon: {
    width: 62,
    height: 62,
    borderRadius: 10,
    backgroundColor: C.surfaceWarm,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    justifyContent: "center",
    alignItems: "center",
  },
  hintText: {
    fontSize: 13,
    fontFamily: Families.medium,
    color: C.muted,
    textAlign: "center",
  },
});
