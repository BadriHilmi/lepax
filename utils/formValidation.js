import { usernameFor, validUsername } from "./accounts.js";
import { checkSignupPassword } from "./signupPassword.js";
import { linkOK } from "../firebase/plans.js";

export function authErrors({ setup, mode, username, email, password }) {
  if (setup) {
    const name = usernameFor(username);
    if (validUsername(name)) return {};
    return {
      username: /^__.*__$/.test(name)
        ? "Choose a name that doesn’t start and end with two underscores."
        : "Use 3–24 letters, numbers or underscores.",
    };
  }
  const errors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (mode === "reset") return errors;
  if (!password) errors.password = "Enter your password.";
  else if (mode === "signup") {
    const { longEnough, hasSpecial } = checkSignupPassword(password);
    if (!longEnough || !hasSpecial)
      errors.password = "Meet both password requirements to continue.";
  }
  return errors;
}

// Keep field order aligned with the form so submission can focus the first error.
export function planErrors(
  { title, date, place, online, link, budget, capacity },
  draft = false,
  now = Date.now(),
) {
  const errors = {};
  if (!draft) {
    if (!title.trim()) errors.title = "Enter a plan name.";
    if (!date || !Number.isFinite(date.getTime()) || date.getTime() <= now)
      errors.date = "Choose a future date and time.";
    if (!place.trim())
      errors.place = online
        ? "Enter a platform or channel."
        : "Enter a place name or address.";
  }
  if (online && !linkOK(link.trim()))
    errors.link = "Use an https:// link or leave this blank.";
  if (budget && !/^\d+(\.\d{1,2})?$/.test(budget))
    errors.budget = "Use an amount like 15 or 15.50.";
  if (capacity && (!Number.isInteger(Number(capacity)) || Number(capacity) < 1))
    errors.capacity = "Use a whole number of at least 1.";
  return errors;
}
