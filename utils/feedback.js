// An old timeout or a repeated dismiss must never close the next message.
export function feedbackQueue(queue, action) {
  switch (action.type) {
    case "push":
      // Two rapid taps before the modal mounts must not queue a second confirmation.
      if (
        action.item.showCancel &&
        queue.some(
          (item) =>
            item.showCancel &&
            item.title === action.item.title &&
            item.message === action.item.message,
        )
      )
        return queue;
      return [...queue, action.item];
    case "dismiss":
      return queue[0]?.id === action.id ? queue.slice(1) : queue;
    default:
      return queue;
  }
}

export function toastDuration(duration, hasAction) {
  const ms = Number.isFinite(duration) && duration > 0 ? duration : 3000;
  return hasAction ? Math.max(ms, 6000) : ms;
}

export function errorDialog(title, message, retry) {
  const dialog = { type: "error", title, message };
  if (!retry) return dialog;
  return {
    ...dialog,
    showCancel: true,
    confirmText: "Retry",
    onRetry: retry,
  };
}

// Plan and poll validators throw instructions that the user can act on.
// Firebase errors have codes and their raw messages contain internal details.
export function planErrorDialog(title, error, retry) {
  if (!error?.code && error?.constructor === Error && error.message) {
    return { type: "warning", title, message: error.message };
  }
  if (error?.code === "permission-denied") {
    return errorDialog(
      title,
      "You don’t have access to make this change. Check your account or ask the host.",
    );
  }
  return errorDialog(title, "Check your connection and try again.", retry);
}

export async function confirmDialog(item, dismiss) {
  // Retry runs the original screen handler, which owns loading and any new
  // errors. Remove this message first so the same failure can be shown again.
  if (item.onRetry) {
    dismiss(item.id);
    return item.onRetry();
  }
  await item.onConfirm?.();
  dismiss(item.id);
}
