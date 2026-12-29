// components/DatePickerInput.js
import { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Keyboard,
} from "react-native";
import DateTimeSheet from "./ui/DateTimeSheet";
import {
  C,
  Typography,
  Spacing,
  BorderRadius,
  Families,
  Brutalist,
} from "../constants/theme";
import AppIcon from "./AppIcon";
import {
  formatDateDisplay,
  formatDateTimeDisplay,
  formatTimeDisplay,
} from "../utils/date";

const DatePickerInput = ({
  label,
  value,
  onChange,
  mode = "date",
  required = false,
  minimumDate,
  futureOnly = false,
  maximumDate,
  placeholder = "Select date",
}) => {
  const [isPickerVisible, setPickerVisible] = useState(false);

  const showPicker = () => {
    Keyboard.dismiss();
    setPickerVisible(true);
  };
  const hidePicker = () => setPickerVisible(false);

  const handleConfirm = (selectedDate) => {
    hidePicker();
    if (onChange) onChange(selectedDate);
  };

  const formatDate = (date) => {
    if (mode === "time") {
      return formatTimeDisplay(date, { hour: "2-digit", minute: "2-digit" });
    }
    if (mode === "datetime") {
      return formatDateTimeDisplay(date, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    return formatDateDisplay(date, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <View style={styles.container}>
      {label && (
        <Text style={styles.label}>
          {label}
          {required && <Text style={styles.required}> *</Text>}
        </Text>
      )}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={[label, value ? formatDate(value) : placeholder]
          .filter(Boolean)
          .join(", ")}
        style={styles.input}
        onPress={showPicker}
        activeOpacity={0.8}
      >
        <AppIcon
          name={mode === "time" ? "clock" : "calendar"}
          size={18}
          color={C.primaryDark}
        />
        <Text style={[styles.inputText, !value && styles.placeholderText]}>
          {value ? formatDate(value) : placeholder}
        </Text>
        <AppIcon name="chevronDown" size={18} color={C.primaryDark} />
      </TouchableOpacity>
      {isPickerVisible && (
        <DateTimeSheet
          futureOnly={futureOnly}
          mode={mode}
          date={value}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onConfirm={handleConfirm}
          onCancel={hidePicker}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginBottom: Spacing.md },
  label: {
    fontSize: Typography.sm,
    fontFamily: Families.bold,
    color: C.text,
    marginBottom: Spacing.xs,
  },
  required: { color: C.errorText },
  input: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    backgroundColor: C.surface,
    borderWidth: Brutalist.borderWidth,
    borderColor: C.ink,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    minHeight: 48,
  },
  inputText: {
    flex: 1,
    fontFamily: Families.medium,
    fontSize: Typography.md,
    color: C.text,
  },
  placeholderText: {
    color: C.primaryDark,
  },
});

export default DatePickerInput;
