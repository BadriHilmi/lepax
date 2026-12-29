// screens/AuthScreen.js
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  ScrollView,
  Image,
  Keyboard,
  AppState,
} from "react-native";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { auth, db } from "../firebase/config";
import AppButton from "../components/ui/AppButton";
import { useAuth } from "../context/AuthContext";
import { available, finishProfile } from "../firebase/accounts";
import { accountMessage, usernameFor, validUsername } from "../utils/accounts";
import { C, Families, Brutalist } from "../constants/theme";
import { Eye, EyeOff } from "lucide-react-native";
import { checkSignupPassword } from "../utils/signupPassword";
import FormField from "../components/FormField";
import useFormScroll from "../components/useFormScroll";
import { authErrors } from "../utils/formValidation";

const HERO_IMAGE = require("../assets/background.jpg");

export default function AuthScreen() {
  const { user, profileError, retryProfile, requestLogout } = useAuth();
  const setup = !!user;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [availability, setAvailability] = useState("");
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);

  const [visible, setVisible] = useState(false);
  const { scrollProps, onFieldFocus, reveal } = useFormScroll();
  const [touched, setTouched] = useState({});
  const submitting = useRef(false);
  const usernameInput = useRef(null);
  const emailInput = useRef(null);
  const passwordInput = useRef(null);
  const signup = !setup && mode === "signup";
  const { longEnough, hasSpecial } = checkSignupPassword(password);
  const name = usernameFor(username);
  const reset = !setup && mode === "reset";
  const lengthGoal =
    longEnough && hasSpecial && Array.from(password).length >= 12;
  const VisibilityIcon = visible ? EyeOff : Eye;

  const errors = authErrors({ setup, mode, username, email, password });
  function touch(field) {
    setTouched((previous) => ({ ...previous, [field]: true }));
  }

  useEffect(() => {
    const state = AppState.addEventListener("change", (next) => {
      if (next !== "active") setVisible(false);
    });
    return () => state.remove();
  }, []);

  useEffect(() => {
    if (!setup || !validUsername(name)) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const ok = await available(db, name, user.uid);
        if (active) setAvailability(ok ? "Available" : "Already taken");
      } catch {
        if (active) setAvailability("We'll check again when you save.");
      }
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [setup, name, user?.uid, username]);

  function switchMode(next) {
    Keyboard.dismiss();
    setTouched({});
    setVisible(false);
    setPassword("");
    setError("");
    setNotice("");
    setMode(next);
  }

  const handleAuth = async () => {
    if (submitting.current || loading) return;
    setError("");
    setNotice("");
    const address = email.trim();
    const first = Object.keys(errors)[0];
    if (first) {
      setTouched({ email: true, password: true, username: true });
      const field = {
        email: emailInput,
        password: passwordInput,
        username: usernameInput,
      }[first].current;
      field?.focus();
      reveal(field);
      return;
    }
    submitting.current = true;
    Keyboard.dismiss();
    setVisible(false);
    setLoading(true);
    try {
      if (setup) await finishProfile(db, user.uid, name);
      else if (reset) {
        await sendPasswordResetEmail(auth, address);
        switchMode("login");
        setNotice("If you have an account, check your inbox for a reset link.");
      } else if (signup)
        await createUserWithEmailAndPassword(auth, address, password);
      else await signInWithEmailAndPassword(auth, address, password);
    } catch (err) {
      if (reset && err.code === "auth/user-not-found") {
        switchMode("login");
        setNotice("If you have an account, check your inbox for a reset link.");
      } else setError(accountMessage(err.code));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <ScrollView
        {...scrollProps}
        style={{ flex: 1 }}
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Image
            source={HERO_IMAGE}
            style={styles.heroImage}
            resizeMode="cover"
          />
          <View style={styles.heroScrim} />
          <Image
            source={require("../assets/jom.png")}
            style={styles.brandMark}
            accessibilityLabel="Lepax"
          />
          <View>
            <Text style={styles.brandKicker}>social plans, lightly held</Text>
            <Text style={styles.brandName}>Lepax</Text>
            <Text style={styles.brandTagline}>Plan less. Lepak more.</Text>
          </View>
        </View>

        <View style={styles.panel}>
          {setup || reset ? (
            <Text style={styles.title}>
              {profileError
                ? "Couldn't load your profile"
                : setup
                  ? "Choose your username"
                  : "Reset password"}
            </Text>
          ) : (
            <View style={styles.toggleRow}>
              {["login", "signup"].map((m) => (
                <TouchableOpacity
                  key={m}
                  accessibilityRole="tab"
                  accessibilityState={{
                    selected: mode === m,
                    disabled: loading,
                  }}
                  disabled={loading || mode === m}
                  style={[
                    styles.toggleTab,
                    mode === m && styles.toggleTabActive,
                  ]}
                  onPress={() => switchMode(m)}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      mode === m && styles.toggleTextActive,
                    ]}
                  >
                    {m === "login" ? "Log in" : "Sign up"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          <View style={styles.form}>
            {profileError ? (
              <Text style={styles.rule}>
                Check your connection, then retry.
              </Text>
            ) : setup ? (
              <FormField
                label="How friends find you"
                labelStyle={styles.label}
                error={touched.username && errors.username}
              >
                <TextInput
                  style={styles.input}
                  placeholder="e.g. ali_lepak"
                  placeholderTextColor={C.muted}
                  autoCapitalize="none"
                  ref={usernameInput}
                  onFocus={onFieldFocus}
                  onBlur={() => touch("username")}
                  editable={!loading}
                  accessibilityLabel="Username"
                  autoCorrect={false}
                  returnKeyType="done"
                  submitBehavior="submit"
                  onSubmitEditing={handleAuth}
                  value={username}
                  onChangeText={(value) => {
                    setUsername(value);
                    setAvailability("");
                    setError("");
                  }}
                />
                {!(touched.username && errors.username) && (
                  <Text
                    style={[
                      styles.rule,
                      availability === "Available" && styles.met,
                      availability === "Already taken" && styles.error,
                    ]}
                  >
                    {availability ||
                      (validUsername(name)
                        ? "Checking…"
                        : "3–24 letters, numbers or underscores")}
                  </Text>
                )}
              </FormField>
            ) : (
              <>
                <FormField
                  label="Email"
                  labelStyle={styles.label}
                  error={touched.email && errors.email}
                >
                  <TextInput
                    style={styles.input}
                    placeholder="you@email.com"
                    placeholderTextColor={C.muted}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    ref={emailInput}
                    onFocus={onFieldFocus}
                    onBlur={() => touch("email")}
                    editable={!loading}
                    accessibilityLabel="Email"
                    autoCorrect={false}
                    autoComplete="email"
                    returnKeyType={reset ? "done" : "next"}
                    submitBehavior="submit"
                    onSubmitEditing={
                      reset ? handleAuth : () => passwordInput.current?.focus()
                    }
                    value={email}
                    onChangeText={(value) => {
                      setEmail(value);
                      setError("");
                      setNotice("");
                    }}
                  />
                </FormField>
                {!reset && (
                  <FormField
                    label="Password"
                    labelStyle={styles.label}
                    error={touched.password && errors.password}
                  >
                    <View style={styles.passwordRow}>
                      <TextInput
                        ref={passwordInput}
                        style={[styles.input, styles.passwordInput]}
                        placeholder={
                          signup ? "Create a password" : "Enter your password"
                        }
                        accessibilityLabel="Password"
                        placeholderTextColor={C.muted}
                        secureTextEntry={!visible}
                        autoCorrect={false}
                        autoCapitalize="none"
                        autoComplete={
                          signup ? "new-password" : "current-password"
                        }
                        returnKeyType="done"
                        onFocus={onFieldFocus}
                        onBlur={() => touch("password")}
                        submitBehavior="submit"
                        editable={!loading}
                        onSubmitEditing={handleAuth}
                        value={password}
                        onChangeText={(value) => {
                          setPassword(value);
                          setError("");
                        }}
                      />
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={
                          visible ? "Hide password" : "Show password"
                        }
                        style={styles.eye}
                        onPress={() => setVisible((value) => !value)}
                      >
                        <VisibilityIcon size={21} color={C.primaryDark} />
                      </TouchableOpacity>
                    </View>
                    {signup && (
                      <View accessibilityLiveRegion="polite">
                        <View
                          style={{
                            flexDirection: "row",
                            gap: 4,
                            marginBottom: 6,
                          }}
                        >
                          {[longEnough, hasSpecial, lengthGoal].map((_, i) => (
                            <View
                              key={i}
                              style={{
                                flex: 1,
                                height: 4,
                                borderRadius: 4,
                                backgroundColor:
                                  i <
                                  Number(longEnough) +
                                    Number(hasSpecial) +
                                    Number(lengthGoal)
                                    ? lengthGoal
                                      ? C.primary
                                      : C.sun
                                    : C.sand,
                              }}
                            />
                          ))}
                        </View>
                        <Text style={[styles.rule, longEnough && styles.met]}>
                          {longEnough ? "✓" : "•"} At least 8 characters
                        </Text>
                        <Text style={[styles.rule, hasSpecial && styles.met]}>
                          {hasSpecial ? "✓" : "•"} A special character like ! @
                          # $
                        </Text>
                        <Text style={[styles.rule, lengthGoal && styles.met]}>
                          {lengthGoal
                            ? "✓ 12+ characters"
                            : "Tip: aim for 12 or more characters"}
                        </Text>
                      </View>
                    )}
                  </FormField>
                )}
              </>
            )}
            {!!notice && (
              <Text style={[styles.rule, styles.met]}>{notice}</Text>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}
            <AppButton
              style={{ marginTop: 8 }}
              variant="highlight"
              loading={loading}
              onPress={profileError ? retryProfile : handleAuth}
              loadingLabel={
                setup
                  ? "Finishing setup…"
                  : reset
                    ? "Sending…"
                    : signup
                      ? "Creating account…"
                      : "Logging in…"
              }
              label={
                profileError
                  ? "Retry"
                  : setup
                    ? "Finish setup"
                    : reset
                      ? "Send reset link"
                      : signup
                        ? "Create account"
                        : "Log in"
              }
            />
            {!signup && (
              <TouchableOpacity
                disabled={loading}
                accessibilityRole="button"
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={() =>
                  setup
                    ? requestLogout(
                        username.trim()
                          ? "Your unfinished username won't be saved."
                          : undefined,
                      )
                    : switchMode(reset ? "login" : "reset")
                }
              >
                <Text style={styles.link}>
                  {setup
                    ? "Log out"
                    : reset
                      ? "Back to login"
                      : "Forgot password?"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {signup && (
          <Text style={styles.footNote}>
            Choose your username in the next step.
          </Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
    paddingTop: 64,
    paddingBottom: 40,
  },

  title: {
    fontFamily: Families.display,
    fontSize: 22,
    color: C.ink,
    marginBottom: 14,
  },
  link: {
    fontFamily: Families.bold,
    textAlign: "center",
    color: C.primaryDark,
  },
  error: { fontFamily: Families.semibold, fontSize: 13, color: C.errorText },
  hero: {
    minHeight: 182,
    borderRadius: 12,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    ...Brutalist.cardShadow,
    overflow: "hidden",
    padding: 20,
    justifyContent: "space-between",
    marginBottom: 20,
    backgroundColor: C.sand,
  },
  heroImage: {
    position: "absolute",
    width: "100%",
    height: "100%",
    top: 0,
    left: 0,
    opacity: 0.95,
  },
  heroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(37,35,35,0.2)",
  },
  brandMark: {
    width: 56,
    height: 56,
    borderRadius: 13,
    borderWidth: Brutalist.borderWidth,
    borderColor: C.ink,
  },
  passwordRow: { justifyContent: "center" },
  passwordInput: { paddingRight: 52, minHeight: 48 },
  eye: {
    position: "absolute",
    right: 0,
    height: 48,
    width: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  rule: {
    fontSize: 12,
    lineHeight: 19,
    fontFamily: Families.medium,
    color: C.ink,
  },
  met: { color: C.primary, fontFamily: Families.bold },
  brandKicker: {
    alignSelf: "flex-start",
    backgroundColor: C.ink,
    color: C.surface,
    fontSize: 10,
    fontFamily: Families.bold,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 4,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  brandName: {
    fontSize: 44,
    fontFamily: Families.display,
    color: C.surface,
    textShadowColor: C.ink,
    textShadowOffset: { width: 3, height: 3 },
    textShadowRadius: 0,
  },
  brandTagline: {
    fontSize: 15,
    color: C.surface,
    fontFamily: Families.semibold,
    marginTop: 2,
  },

  panel: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: Brutalist.borderWidth,
    borderColor: Brutalist.borderColor,
    padding: 18,
    ...Brutalist.cardShadow,
  },

  toggleRow: {
    flexDirection: "row",
    backgroundColor: C.surfaceWarm,
    borderRadius: 8,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1.8,
    borderColor: C.ink,
  },
  toggleTab: {
    minHeight: 48,
    justifyContent: "center",
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: 6,
  },
  toggleTabActive: {
    backgroundColor: C.primary,
    borderWidth: 1.5,
    borderColor: C.ink,
    transform: [{ rotate: "-1deg" }],
  },
  toggleText: {
    textAlign: "center",
    fontSize: 13,
    fontFamily: Families.bold,
    color: C.muted,
  },
  toggleTextActive: { color: C.surface },

  form: { gap: 16 },
  label: {
    fontSize: 12,
    fontFamily: Families.bold,
    color: C.text,
    marginBottom: 4,
  },
  input: {
    minHeight: 48,
    backgroundColor: C.surface,
    borderWidth: 1.8,
    borderColor: C.ink,
    borderRadius: 6,
    padding: 13,
    fontSize: 14,
    fontFamily: Families.medium,
    color: C.text,
  },
  footNote: {
    textAlign: "center",
    marginTop: 24,
    fontSize: 11,
    fontFamily: Families.regular,
    color: C.muted,
  },
});
