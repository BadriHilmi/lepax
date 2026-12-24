export function usernameFor(value) {
  return value.trim().replace(/^@/, "").toLowerCase();
}

export function validUsername(name) {
  return /^[a-z0-9_]{3,24}$/.test(name) && !/^__.*__$/.test(name);
}

export function accountMessage(code) {
  switch (code) {
    case "name-taken":
      return "That username is taken. Try another one.";
    case "auth/email-already-in-use":
      return "This email already has an account. Log in or reset your password.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Check your email and password, or reset your password.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a few minutes before trying again.";
    case "auth/weak-password":
    case "auth/password-does-not-meet-requirements":
      return "Try a longer password with a mix of letters, numbers and symbols.";
    case "unavailable":
    case "auth/network-request-failed":
      return "Check your connection and try again.";
    default:
      return "We couldn't finish that. Please try again.";
  }
}
