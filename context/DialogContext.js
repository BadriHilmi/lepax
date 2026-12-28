import { createContext, useContext, useMemo } from "react";
import { Keyboard } from "react-native";
import AlertBox from "../components/AlertBox";
import useFeedbackQueue from "./useFeedbackQueue";
import { confirmDialog } from "../utils/feedback";

const DialogContext = createContext(null);

// Native modals can render their own host above the screen-level dialogs.
export function useDialogHost() {
  const { current, push, dismiss } = useFeedbackQueue();
  const api = useMemo(
    () => ({
      showDialog(options) {
        Keyboard.dismiss();
        push(options);
      },
    }),
    [push],
  );
  const dialog = current && (
    <AlertBox
      key={current.id}
      {...current}
      visible
      onCancel={() => {
        dismiss(current.id);
        current.onCancel?.();
      }}
      onConfirm={() => confirmDialog(current, dismiss)}
    />
  );
  return { api, dialog };
}

export function DialogProvider({ children }) {
  const { api, dialog } = useDialogHost();
  return (
    <DialogContext.Provider value={api}>
      {children}
      {dialog}
    </DialogContext.Provider>
  );
}
export function useDialog() {
  const api = useContext(DialogContext);
  if (!api) throw new Error("useDialog must be used within a DialogProvider");
  return api;
}
