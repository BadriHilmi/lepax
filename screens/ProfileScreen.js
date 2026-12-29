// screens/ProfileScreen.js
import { usePlans } from "../context/PlansContext";
import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { useDialog } from "../context/DialogContext";
import { errorDialog } from "../utils/feedback";
import { discardChanges } from "../utils/confirmations";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  TextInput,
  StyleSheet,
  BackHandler,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { doc, updateDoc } from "firebase/firestore";
import { sendEmailVerification, reload } from "firebase/auth";
import { db } from "../firebase/config";
import AppLoader from "../components/ui/AppLoader";
import { useToast } from "../context/ToastContext";
import LoadNotice from "../components/ui/LoadNotice";
import AppButton from "../components/ui/AppButton";
import { useAuth } from "../context/AuthContext";
import {
  C,
  Typography,
  Families,
  Brutalist,
  Spacing,
} from "../constants/theme";
import Avatar from "../components/Avatar";
import AppIcon from "../components/AppIcon";

const CLOUD_NAME = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

async function uploadToCloudinary(uri, uid) {
  // Build a multipart form — works directly from React Native, no SDK needed
  const formData = new FormData();
  formData.append("file", {
    uri,
    type: "image/jpeg",
    name: `avatar_${uid}.jpg`,
  });
  formData.append("upload_preset", UPLOAD_PRESET);
  // Use uid as public_id so re-uploading replaces the old avatar automatically
  formData.append("public_id", `avatars/${uid}`);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    { method: "POST", body: formData },
  );

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error?.message ?? "Cloudinary upload failed");
  }

  const data = await res.json();
  // Add w_200,c_fill so Firestore stores an already-optimised URL
  return data.secure_url.replace(
    "/upload/",
    "/upload/w_200,h_200,c_fill,q_auto/",
  );
}
// ──────────────────────────────────────────────────────────────────────────────

export default function ProfileScreen({ navigation }) {
  const { user, profile, requestLogout } = useAuth();
  const { showDialog } = useDialog();
  const [verified, setVerified] = useState(user.emailVerified);
  const [sending, setSending] = useState(false);
  async function verify() {
    setSending(true);
    try {
      await reload(user);
      if (user.emailVerified) setVerified(true);
      else {
        await sendEmailVerification(user);
        showDialog({
          type: "success",
          title: "Verification email sent",
          message:
            "Open the link in your email, then come back and tap Verify email again.",
        });
      }
    } catch (err) {
      showDialog(
        errorDialog(
          "Couldn’t verify your email",
          err.code === "auth/too-many-requests"
            ? "Too many attempts. Wait a few minutes before trying again."
            : "Check your connection and try again. If your email is still unverified, we’ll send a new link.",
          err.code === "auth/too-many-requests" ? undefined : verify,
        ),
      );
    } finally {
      setSending(false);
    }
  }
  const scroll = useRef(null);
  const bioTop = useRef(0);
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const { hosted: myPlans, statuses, friends, refresh } = usePlans();
  const { showToast } = useToast();
  const hostedKnown = statuses.Hosting === "ready" || myPlans.length > 0;
  const dirty = editing && bio.trim() !== (profile.bio ?? "").trim();
  const finishEditing = useCallback(
    (leave = false) => {
      if (saving) return;
      function finish() {
        setEditing(false);
        setBio(profile.bio ?? "");
        if (leave) navigation.goBack();
      }
      if (dirty) {
        showDialog(
          discardChanges(
            "Discard bio changes?",
            "Your saved bio will stay as it was.",
            finish,
          ),
        );
      } else finish();
    },
    [dirty, navigation, profile.bio, saving, showDialog],
  );
  // Profile is a tab. Android Back can switch tabs without removing the route.
  useFocusEffect(
    useCallback(() => {
      if (!editing) return;
      const back = BackHandler.addEventListener("hardwareBackPress", () => {
        finishEditing(true);
        return true;
      });
      return () => back.remove();
    }, [editing, finishEditing]),
  );

  const handleAvatarChange = async () => {
    if (uploading) return;
    try {
      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        showDialog({
          type: "warning",
          title: "Photo access needed",
          message:
            "Allow photo access in your device settings to choose a profile picture.",
        });
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: "images",
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!result.canceled) await saveAvatar(result.assets[0].uri);
    } catch {
      showDialog(
        errorDialog(
          "Couldn’t open your photos",
          "Check photo access and try again.",
          handleAvatarChange,
        ),
      );
    }
  };

  async function saveAvatar(uri) {
    if (uploading) return;
    setUploading(true);
    try {
      const url = await uploadToCloudinary(uri, user.uid);
      await updateDoc(doc(db, "users", user.uid), { avatarUrl: url });
      showToast("Profile photo updated", "success");
    } catch {
      showDialog(
        errorDialog(
          "Couldn’t save your photo",
          "Check your connection and retry with the same photo, or cancel to choose another.",
          () => saveAvatar(uri),
        ),
      );
    } finally {
      setUploading(false);
    }
  }

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, "users", user.uid), { bio: bio.trim() });
      showToast("Bio saved", "success");
      setEditing(false);
    } catch {
      showDialog(
        errorDialog(
          "Couldn’t save your bio",
          "Your edits are still here. Check your connection and try again.",
          handleSave,
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <SafeAreaView edges={["top", "left", "right"]} style={styles.root}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          onKeyboardDidShow={() => {
            if (editing)
              scroll.current?.scrollTo({
                y: Math.max(0, bioTop.current - Spacing.md),
                animated: false,
              });
          }}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Avatar */}
          <View style={styles.profileTop}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
              onPress={handleAvatarChange}
              disabled={uploading}
              style={styles.avatarWrap}
            >
              {uploading ? (
                <View style={styles.avatarLoader}>
                  <AppLoader accessibilityLabel="Uploading photo" />
                </View>
              ) : (
                <Avatar
                  uri={profile?.avatarUrl}
                  username={profile?.username}
                  size={80}
                />
              )}
              <View style={styles.editBadge}>
                <AppIcon name="pencil" size={12} color={C.text} />
              </View>
            </TouchableOpacity>
            <Text style={styles.username}>@{profile?.username}</Text>
            <Text style={styles.email}>{user.email}</Text>
            <TouchableOpacity
              accessibilityRole={verified ? "text" : "button"}
              disabled={verified || sending}
              onPress={verify}
              style={{ padding: 10, minHeight: 48, justifyContent: "center" }}
            >
              <Text style={styles.editText}>
                {verified
                  ? "Email verified ✓"
                  : sending
                    ? "Checking…"
                    : "Verify email"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Stats */}
          <View style={styles.statsCard}>
            <Stat
              label="Plans hosted"
              value={hostedKnown ? myPlans.filter((p) => p.date).length : "—"}
            />
            <View style={styles.statDiv} />
            <Stat
              label="Forks received"
              value={
                hostedKnown
                  ? myPlans.reduce((sum, p) => sum + (p.forks ?? 0), 0)
                  : "—"
              }
            />
            <View style={styles.statDiv} />
            <Stat
              label="Friends"
              value={statuses.people === "ready" ? friends.length : "—"}
            />
          </View>

          {["failed", "cached"].includes(statuses.people) && (
            <LoadNotice
              status={statuses.people}
              subject="friends"
              retry={refresh}
              hasData={!!friends.length}
            />
          )}

          {/* Bio */}
          <View
            style={styles.section}
            onLayout={(event) => {
              bioTop.current = event.nativeEvent.layout.y;
            }}
          >
            <View style={styles.bioHeader}>
              <Text style={styles.sectionLabel}>Bio</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={editing ? "Cancel bio editing" : "Edit bio"}
                style={styles.editBio}
                disabled={saving}
                onPress={() => {
                  if (editing) return finishEditing();
                  setBio(profile.bio ?? "");
                  setEditing(true);
                }}
              >
                {!editing && (
                  <AppIcon name="pencil" size={16} color={C.primary} />
                )}
                <Text style={styles.editText}>
                  {editing ? "Cancel" : "Edit"}
                </Text>
              </TouchableOpacity>
            </View>
            {editing ? (
              <>
                <TextInput
                  autoFocus
                  accessibilityLabel="Bio"
                  editable={!saving}
                  style={styles.bioInput}
                  value={bio}
                  onChangeText={setBio}
                  multiline
                  placeholder="Tell people what kind of plans you like..."
                  placeholderTextColor={C.muted}
                  maxLength={160}
                />
                <AppButton
                  label="Save changes"
                  onPress={handleSave}
                  loading={saving}
                  loadingLabel="Saving…"
                />
              </>
            ) : (
              <Text style={styles.bioText}>
                {profile?.bio || "No bio yet."}
              </Text>
            )}
          </View>

          {/* My Plans */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Plans you've made</Text>
            <LoadNotice
              status={statuses.Hosting}
              subject="your plans"
              retry={refresh}
              hasData={!!myPlans.length}
            />
            {statuses.Hosting === "ready" && !myPlans.length && (
              <>
                <Text style={styles.bioText}>
                  No plans yet. Who’s up for a lepak?
                </Text>
                <AppButton
                  label="Create a plan"
                  variant="secondary"
                  onPress={() => navigation.navigate("CreatePlan")}
                />
              </>
            )}
            {!!myPlans.length && (
              <View style={styles.planList}>
                {myPlans.slice(0, 5).map((plan) => (
                  <TouchableOpacity
                    key={plan.id}
                    style={styles.planCard}
                    onPress={() =>
                      navigation.navigate("PlanDetail", { planId: plan.id })
                    }
                    activeOpacity={0.85}
                  >
                    <View style={styles.planTop}>
                      <Text style={styles.planTitle}>{plan.title}</Text>
                      <Text style={styles.planVisibility}>
                        {plan.visibility}
                      </Text>
                    </View>
                    <MetaLine icon="mapPin" text={plan.location} />
                    <MetaLine
                      icon="calendar"
                      text={
                        plan.date
                          ? new Date(plan.date).toLocaleDateString([], {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                            })
                          : "Date TBD"
                      }
                    />
                    <MetaLine
                      icon="users"
                      text={`${plan.joinedBy?.length ?? 0} going · ${
                        plan.forks ?? 0
                      } forks`}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {__DEV__ && (
            <AppButton
              variant="secondary"
              label="Preview UI feedback"
              onPress={() => navigation.navigate("FeedbackPreview")}
            />
          )}

          {/* Logout */}
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.logoutBtn}
            disabled={saving || uploading}
            onPress={() =>
              requestLogout(
                dirty ? "Your unsaved bio changes will be lost." : undefined,
              )
            }
          >
            <Text style={styles.logoutText}>Log out</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function Stat({ label, value }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function MetaLine({ icon, text }) {
  return (
    <View style={styles.metaLine}>
      <AppIcon name={icon} size={13} color={C.muted} />
      <Text style={styles.planMeta} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  bioHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  editBio: {
    minHeight: 48,
    minWidth: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
  },
  editText: {
    fontSize: Typography.md,
    color: C.primary,
    fontFamily: Families.bold,
  },

  content: { padding: 24, gap: 28, paddingBottom: 60 },

  profileTop: { alignItems: "center", gap: 6 },
  avatarWrap: {
    position: "relative",
    marginBottom: 4,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    borderRadius: 44,
    ...Brutalist.cardShadow,
  },
  avatarLoader: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: C.sand,
    justifyContent: "center",
    alignItems: "center",
  },
  editBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: C.surface,
    borderWidth: 1.5,
    borderColor: C.ink,
    justifyContent: "center",
    alignItems: "center",
    ...Brutalist.btnShadow,
  },
  username: {
    textAlign: "center",
    fontSize: 20,
    fontFamily: Families.display,
    color: C.text,
  },
  email: {
    textAlign: "center",
    fontSize: 13,
    fontFamily: Families.regular,
    color: C.muted,
  },

  statsCard: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    ...Brutalist.cardShadow,
    flexDirection: "row",
    padding: 16,
  },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontSize: 20, fontFamily: Families.bold, color: C.text },
  statLabel: {
    fontSize: 12,
    fontFamily: Families.bold,
    color: C.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    textAlign: "center",
  },
  statDiv: { width: 2, backgroundColor: C.ink },

  section: { gap: 10 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Families.bold,
    color: C.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  bioText: {
    fontSize: 14,
    fontFamily: Families.regular,
    color: C.text,
    lineHeight: 20,
  },
  bioInput: {
    backgroundColor: C.surface,
    borderWidth: 1.8,
    borderColor: C.ink,
    borderRadius: 8,
    padding: 13,
    fontSize: 14,
    fontFamily: Families.medium,
    color: C.text,
    minHeight: 80,
    textAlignVertical: "top",
  },
  logoutBtn: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: C.surfaceWarm,
    borderRadius: 8,
    borderWidth: Brutalist.borderWidth,
    borderColor: C.danger,
    padding: 14,
    ...Brutalist.btnShadow,
    alignItems: "center",
  },
  logoutText: {
    fontSize: 14,
    fontFamily: Families.bold,
    color: C.errorText,
  },

  planList: { gap: 12 },
  planCard: {
    backgroundColor: C.surface,
    borderWidth: 1.8,
    borderColor: C.ink,
    borderRadius: 10,
    ...Brutalist.cardShadow,
    padding: 12,
    gap: 6,
  },
  planTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  planTitle: {
    flex: 1,
    fontSize: 15,
    color: C.text,
    fontFamily: Families.bold,
  },
  planVisibility: {
    textTransform: "uppercase",
    fontSize: 10,
    fontFamily: Families.bold,
    color: C.primary,
    backgroundColor: C.surfaceWarm,
    borderWidth: 1.2,
    borderColor: C.ink,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    transform: [{ rotate: "1deg" }],
  },
  metaLine: { flexDirection: "row", alignItems: "center", gap: 5 },
  planMeta: {
    flex: 1,
    fontSize: 12,
    fontFamily: Families.medium,
    color: C.muted,
  },
});
