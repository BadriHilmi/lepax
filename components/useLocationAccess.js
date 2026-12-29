import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Text, View } from "react-native";
import * as Location from "expo-location";
import { C, Families, Spacing, Typography } from "../constants/theme";
import AppButton from "./ui/AppButton";

export default function useLocationAccess(enabled = true) {
  const [coords, setCoords] = useState(null);
  const [status, setStatus] = useState("checking");
  const attempt = useRef(0);
  const locate = useCallback(async (ask = false) => {
    const id = ++attempt.current;
    setStatus("checking");
    try {
      const permission = ask
        ? await Location.requestForegroundPermissionsAsync()
        : await Location.getForegroundPermissionsAsync();
      if (id !== attempt.current) return;
      if (!permission.granted) {
        setCoords(null);
        setStatus(permission.canAskAgain ? "optional" : "settings");
        return;
      }
      const { coords: point } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (id !== attempt.current) return;
      setCoords({ latitude: point.latitude, longitude: point.longitude });
      setStatus("ready");
    } catch {
      if (id === attempt.current) setStatus("error");
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    locate();
    return () => {
      attempt.current++;
    };
  }, [enabled, locate]);
  useEffect(() => {
    if (!enabled || status !== "settings") return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") locate();
    });
    return () => sub.remove();
  }, [enabled, status, locate]);

  const settings = status === "settings";
  const error = status === "error";
  const control = enabled && !coords && (
    <View style={{ gap: Spacing.sm }}>
      <Text
        style={{
          color: C.primaryDark,
          fontFamily: Families.medium,
          fontSize: Typography.base,
        }}
      >
        {error
          ? "Couldn’t get your location. Check location services or keep browsing."
          : settings
            ? "Location is off for Lepax. You can still browse all areas."
            : "Use your location for nearby places and distances. It’s optional."}
      </Text>
      <AppButton
        variant="secondary"
        label={
          settings
            ? "Open settings"
            : error
              ? "Retry location"
              : "Use my location"
        }
        loading={status === "checking"}
        loadingLabel="Checking location…"
        onPress={
          settings
            ? () => Linking.openSettings().catch(() => setStatus("error"))
            : () => locate(!error)
        }
      />
    </View>
  );
  return { coords: enabled ? coords : null, control };
}
