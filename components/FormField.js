import { View, Text } from "react-native";
import { C, Families, Typography } from "../constants/theme";

export function FieldError({ message }) {
  if (!message) return null;
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        color: C.errorText,
        fontFamily: Families.semibold,
        fontSize: Typography.base,
      }}
    >
      {message}
    </Text>
  );
}

export default function FormField({
  label,
  children,
  containerStyle,
  labelStyle,
  required = false,
  error,
}) {
  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      {label ? (
        <Text style={labelStyle}>
          {label}
          {required ? " *" : ""}
        </Text>
      ) : null}
      {children}
      <FieldError message={error} />
    </View>
  );
}
