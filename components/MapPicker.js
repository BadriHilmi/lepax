import { useEffect, useMemo, useRef, useState } from "react";
import { View, StyleSheet, TouchableOpacity } from "react-native";
import { LocateFixed, Maximize2, Minimize2 } from "lucide-react-native";
import { WebView } from "react-native-webview";
import AppLoader from "./ui/AppLoader";
import useLocationAccess from "./useLocationAccess";
import LoadNotice from "./ui/LoadNotice";
import { C, Spacing, BorderRadius } from "../constants/theme";
import { buildMapHTML } from "../utils/mapDocument";

// ─── Component ────────────────────────────────────────────────────────────────
export default function MapPicker({
  mode = "view", // "view" | "pick"
  initialCoord = null, // { latitude, longitude }
  destination = null, // { latitude, longitude }
  showUserLoc = true,
  showRoute = false,
  onLocationPick,
  onUserLocation,
  results,
  onResult,
  height = 300,
  markerTitle = "Location",
  style,
}) {
  const webViewRef = useRef(null);
  const [large, setLarge] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const { coords: userCoord, control: locationControl } =
    useLocationAccess(showUserLoc);
  const [mapFailed, setMapFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pickedCoord, setPickedCoord] = useState(initialCoord);

  // Keep local picked coord in sync when parent changes it
  useEffect(() => {
    setPickedCoord(initialCoord ?? null);
  }, [initialCoord]);

  useEffect(() => {
    if (showUserLoc) onUserLocation?.(userCoord);
  }, [showUserLoc, userCoord, onUserLocation]);

  // Always prefer the actively picked coord over the original initialCoord
  const effectiveCoord = pickedCoord ?? initialCoord ?? null;

  // In pick mode, move the marker via the bridge instead of reloading tiles.
  const staticCoord = mode === "pick" ? null : effectiveCoord;
  const html = useMemo(() => {
    return buildMapHTML({
      lat: staticCoord?.latitude,
      lng: staticCoord?.longitude,
      destLat: destination?.latitude,
      destLng: destination?.longitude,
      userLat: userCoord?.latitude,
      userLng: userCoord?.longitude,
      mode,
      markerTitle,
      showRoute,
    });
  }, [
    staticCoord?.latitude,
    staticCoord?.longitude,
    destination?.latitude,
    destination?.longitude,
    userCoord?.latitude,
    userCoord?.longitude,
    mode,
    markerTitle,
    showRoute,
  ]);

  const source = useMemo(() => ({ html }), [html]);

  useEffect(() => {
    if (mapReady || mapFailed) return;
    const timer = setTimeout(() => setMapFailed(true), 15000);
    return () => clearTimeout(timer);
  }, [mapReady, mapFailed, source, attempt]);

  const injectSafe = (js) => {
    if (!webViewRef.current || !mapReady) return;
    webViewRef.current.injectJavaScript(`${js}\ntrue;`);
  };

  const handleMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);

      if (data?.type === "result" && results?.[data.index]) {
        onResult?.(results[data.index]);
        return;
      }
      if (data?.type === "mapError") {
        setMapFailed(true);
        return;
      }
      if (data?.type === "ready") {
        setMapFailed(false);
        setMapReady(true);
        return;
      }

      if (
        data?.type === "pick" &&
        typeof data.lat === "number" &&
        typeof data.lng === "number"
      ) {
        const coord = {
          latitude: data.lat,
          longitude: data.lng,
        };

        setPickedCoord(coord);
        onLocationPick?.(coord);
      }
    } catch (err) {
      console.error("Map message error:", err);
    }
  };

  useEffect(() => {
    const points = (results || []).map((r) => [
      r.coord.latitude,
      r.coord.longitude,
    ]);
    injectSafe("window.showResults?.(" + JSON.stringify(points) + ");");
  }, [mapReady, results]);

  // Update popup title without rebuilding whole map
  useEffect(() => {
    injectSafe(`
      if (window.__LEPAX_UPDATE_MARKER_TITLE__) {
        window.__LEPAX_UPDATE_MARKER_TITLE__(${JSON.stringify(
          markerTitle || "Location",
        )});
      }
    `);
  }, [markerTitle]);

  // Update marker position when coord changes
  useEffect(() => {
    if (
      typeof effectiveCoord?.latitude === "number" &&
      typeof effectiveCoord?.longitude === "number"
    ) {
      injectSafe(`
        if (window.__LEPAX_SET_PICKED_COORD__) {
          window.__LEPAX_SET_PICKED_COORD__(
            ${effectiveCoord.latitude},
            ${effectiveCoord.longitude},
            ${JSON.stringify(markerTitle || "Location")},
            ${mode === "pick"}
          );
        }
      `);
    } else if (mode === "pick") {
      injectSafe(`
        if (window.__LEPAX_PICKED_MARKER__) {
          window.__LEPAX_PICKED_MARKER__.remove();
          window.__LEPAX_PICKED_MARKER__ = null;
        }
      `);
    }
  }, [
    effectiveCoord?.latitude,
    effectiveCoord?.longitude,
    markerTitle,
    mode,
    mapReady,
  ]);

  // Update user marker when location arrives
  useEffect(() => {
    if (
      typeof userCoord?.latitude === "number" &&
      typeof userCoord?.longitude === "number"
    ) {
      injectSafe(`
        if (window.__LEPAX_SET_USER_COORD__) {
          window.__LEPAX_SET_USER_COORD__(
            ${userCoord.latitude},
            ${userCoord.longitude}
          );
        }
      `);
    }
  }, [userCoord?.latitude, userCoord?.longitude]);

  return (
    <>
      {locationControl}
      <View style={[styles.container, { height: large ? 415 : height }, style]}>
        <WebView
          key={attempt}
          ref={webViewRef}
          applicationNameForUserAgent="Lepax/1.0 (com.badri.lepax; https://github.com/BadriHilmi/lepax)"
          originWhitelist={["*"]}
          source={source}
          onLoadStart={() => setMapReady(false)}
          onMessage={handleMessage}
          scrollEnabled={false}
          style={styles.webview}
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          onError={() => setMapFailed(true)}
          renderError={() => null}
          renderLoading={() => (
            <View style={styles.loading}>
              <AppLoader size="large" label="Loading map…" />
            </View>
          )}
        />

        <View style={{ position: "absolute", right: 10, top: 10, gap: 9 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={large ? "Shrink map" : "Expand map"}
            style={styles.control}
            onPress={() => setLarge((v) => !v)}
          >
            {large ? (
              <Minimize2 color={C.primaryDark} size={19} />
            ) : (
              <Maximize2 color={C.primaryDark} size={19} />
            )}
          </TouchableOpacity>
          {!!(effectiveCoord || userCoord) && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Recenter map"
              style={styles.control}
              onPress={() => {
                const point = effectiveCoord || userCoord;
                injectSafe(
                  "window.__LEPAX_MAP__.setView(" +
                    JSON.stringify([point.latitude, point.longitude]) +
                    ",16);",
                );
              }}
            >
              <LocateFixed color={C.primaryDark} size={20} />
            </TouchableOpacity>
          )}
        </View>
        {mapFailed && (
          <View style={[styles.loading, { padding: Spacing.md }]}>
            <LoadNotice
              status="failed"
              subject="the map"
              retry={() => {
                setMapReady(false);
                setMapFailed(false);
                setAttempt((n) => n + 1);
              }}
            />
          </View>
        )}
      </View>
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  control: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: "#174C4333",
    borderRadius: 13,
    backgroundColor: "#FFFEFA",
    elevation: 3,
    shadowColor: C.primaryDark,
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    borderRadius: BorderRadius.xl,
    overflow: "hidden",
    backgroundColor: C.sand,
    borderWidth: 2,
    borderColor: C.ink,
  },
  webview: {
    flex: 1,
    backgroundColor: "transparent",
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.sand,
  },
});
