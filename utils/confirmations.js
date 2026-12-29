export function destructiveAction(options) {
  return {
    type: "confirm",
    showCancel: true,
    destructive: true,
    cancelText: "Cancel",
    ...options,
  };
}

export function logoutConfirmation(onConfirm, unsaved = "") {
  return destructiveAction({
    type: "logout",
    title: "Log out of your account?",
    message: unsaved || "You can log back in anytime.",
    confirmText: "Log out",
    loadingLabel: "Logging out…",
    failureMessage: "Couldn't log out. Check your connection and try again.",
    onConfirm,
  });
}

export function discardChanges(title, message, onConfirm) {
  return destructiveAction({
    title,
    message,
    onConfirm,
    cancelText: "Keep editing",
    confirmText: "Discard",
  });
}

export function deletePlanConfirmation(plan, onConfirm) {
  const published = !!plan.date;
  return destructiveAction({
    title: published ? "Cancel plan?" : "Delete draft?",
    message: published
      ? "This permanently removes “" +
        plan.title +
        "” and its polls for everyone. Everyone will lose access to the plan chat."
      : "This permanently removes “" +
        (plan.title || "Untitled draft") +
        "” from your drafts.",
    cancelText: published ? "Keep plan" : "Keep draft",
    confirmText: published ? "Cancel plan" : "Delete draft",
    loadingLabel: published ? "Cancelling…" : "Deleting…",
    failureMessage: published
      ? "Couldn't cancel the plan. Please try again."
      : "Couldn't delete the draft. Please try again.",
    onConfirm,
  });
}

export function hasStopDetails(stop) {
  return [stop.activity, stop.time, stop.location].some((value) =>
    value?.trim(),
  );
}

export function planSaveWarning({ unapplied, itinerary, pollChanges = {} }) {
  const losses = [];
  if (unapplied) losses.push("Your unused Quick Plan text will be lost.");
  if (
    itinerary.some((stop) => !stop.activity?.trim() && hasStopDetails(stop))
  ) {
    losses.push("Stops without an activity won’t be saved.");
  }
  if (pollChanges.datePoll === null)
    losses.push("Changing the time clears the date poll result.");
  if (pollChanges.placePoll === null)
    losses.push(
      "Changing the meeting spot clears the place or platform poll result.",
    );
  return losses.join("\n\n");
}

export function pollHasChanges(initial, options, draft, customHours) {
  return !!(
    customHours.trim() ||
    draft.label?.trim() ||
    draft.at ||
    draft.pin ||
    JSON.stringify(options) !== JSON.stringify(initial)
  );
}
