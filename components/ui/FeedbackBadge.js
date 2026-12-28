import { View } from "react-native";
import AppIcon from "../AppIcon";
import { C, Brutalist, BorderRadius } from "../../constants/theme";
const variants = {
  success: ["circleCheck", C.success],
  error: ["circleX", C.danger],
  warning: ["alertTriangle", C.warning],
  info: ["info", C.aqua],
  confirm: ["circleHelp", C.sun],
  destructive: ["trash", C.danger],
  logout: ["logout", C.danger],
};
export default function FeedbackBadge({ type, compact = false }) {
  const [icon, backgroundColor] = variants[type] || variants.info;
  const size = compact ? 34 : 56;
  return (
    <View
      accessible={false}
      style={{
        backgroundColor,
        width: size,
        height: size,
        borderRadius: compact ? BorderRadius.lg : BorderRadius.xl,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: Brutalist.borderWidth,
        borderColor: C.ink,
        ...(!compact && Brutalist.btnShadow),
        ...Brutalist.tiltedLabel,
      }}
    >
      <AppIcon name={icon} size={compact ? 19 : 30} color={C.ink} />
    </View>
  );
}
