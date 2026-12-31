import { useEffect, useState } from "react";
import {
  Keyboard,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { C, Families } from "../constants/theme";
import { categories, searchSpots } from "../utils/spots";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Star, List, Map as MapIcon, Search } from "lucide-react-native";
import { useAuth } from "../context/AuthContext";
import MapPicker from "./MapPicker";
import LoadNotice from "./ui/LoadNotice";
import AppLoader from "./ui/AppLoader";
import { FieldError } from "./FormField";

function distanceLabel(meters) {
  if (meters == null) return "";
  return meters < 1000 ? meters + " m" : (meters / 1000).toFixed(1) + " km";
}

export default function SpotPicker({
  location,
  coord,
  manualPin,
  onChange,
  inputRef,
  onInputFocus,
  error,
}) {
  const { user } = useAuth();
  const key = "lepax:places:" + user.uid;
  const [saved, setSaved] = useState({ recent: [], stars: [] });
  const [view, setView] = useState("List");
  const [area, setArea] = useState(null);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key)
      .then((value) => {
        if (active && value) setSaved(JSON.parse(value));
      })
      .catch(() => setStorageError(true));
    return () => {
      active = false;
    };
  }, [key]);
  function persist(next) {
    setSaved(next);
    AsyncStorage.setItem(key, JSON.stringify(next)).catch(() =>
      setStorageError(true),
    );
  }
  function remember(label, pin, star = false) {
    const field = star ? "stars" : "recent";
    const rows = saved[field].filter((item) => item.label !== label);
    const remove = star && rows.length < saved.stars.length;
    persist({
      ...saved,
      [field]: remove
        ? rows
        : [{ label, pin }, ...rows].slice(0, star ? 30 : 5),
    });
  }
  const [origin, setOrigin] = useState(null);
  const [search, setSearch] = useState(null);
  const [result, setResult] = useState(null);
  const category = search?.category;

  useEffect(() => {
    if (!search) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const next = await searchSpots(
            {
              ...search,
              origin: area || origin,
              saved,
              onPreview: (preview) => setResult({ ...preview, pending: true }),
            },
            controller.signal,
          );
          if (!controller.signal.aborted) setResult(next);
        } catch {
          if (!controller.signal.aborted) setResult({ error: true });
        }
      },
      search.submitted || search.category ? 0 : 450,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, origin, area, saved]);

  function start(next) {
    if (next && view === "Saved") setView("List");
    setResult(
      next?.submitted && result?.local && next.text === search?.text
        ? { ...result, pending: true }
        : null,
    );
    setSearch(next);
  }

  function select(label, pin, manual = false) {
    Keyboard.dismiss();
    start(null);
    if (!manual) remember(label, pin);
    setArea(null);
    onChange(label, pin, manual);
  }

  function submit() {
    Keyboard.dismiss();
    if (location.trim()) start({ text: location, submitted: true });
  }

  const starred = saved.stars.some((item) => item.label === location);
  const map = (
    <MapPicker
      mode="pick"
      initialCoord={coord}
      height={view === "Map" ? 295 : 225}
      results={view === "Map" ? result?.rows : undefined}
      onResult={(item) => select(item.label, item.coord)}
      onUserLocation={setOrigin}
      markerTitle="Plan location"
      onLocationPick={(pin) => select(location, pin, true)}
    />
  );
  const showBelowInput = view === "List" && !category;
  const suggestions = (
    <>
      {search && !result && <AppLoader label="Searching for places…" />}
      {result?.error && (
        <LoadNotice
          status="failed"
          subject="online suggestions"
          retry={() => start({ ...search })}
        />
      )}
      {result?.error && (
        <Text style={s.note}>
          You can still enter a name and tap the map to pin it.
        </Text>
      )}
      {result?.rows?.length === 0 && (
        <Text style={s.note}>
          No matches. Try another name or pin the spot yourself.
        </Text>
      )}
      {!!result?.rows?.length && (
        <View style={s.list}>
          {result.rows.map((item, index) => (
            <TouchableOpacity
              key={item.id}
              style={s.row}
              accessibilityRole="button"
              onPress={() => select(item.label, item.coord)}
            >
              <View style={s.nameLine}>
                {view === "Map" && <Text style={s.label}>{index + 1}.</Text>}
                <Text style={s.name} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={s.meta}>{distanceLabel(item.meters)}</Text>
              </View>
              {!!item.address && (
                <Text numberOfLines={2} style={s.note}>
                  {item.address}
                </Text>
              )}
              <Text style={s.meta}>
                {[item.type, item.hours].filter(Boolean).join(" · ")}
              </Text>
            </TouchableOpacity>
          ))}
          {result.local && (
            <Text style={[s.note, { padding: 8 }]}>
              {result.pending
                ? "Searching online…"
                : result.offline
                  ? "Online search unavailable. Showing matches on this device."
                  : search?.submitted || category
                    ? "Showing matches on this device."
                    : "Tap Search for more places online."}
            </Text>
          )}
          {result.local ? (
            <Text style={s.credit}>
              <Text
                accessibilityRole="link"
                onPress={() =>
                  Linking.openURL("https://www.openstreetmap.org/copyright")
                }
              >
                © OpenStreetMap contributors
              </Text>
              {" · "}
              <Text
                accessibilityRole="link"
                onPress={() =>
                  Linking.openURL("https://www.geonames.org/export/")
                }
              >
                GeoNames
              </Text>
            </Text>
          ) : (
            <Text style={s.credit}>© {result.source}</Text>
          )}
        </View>
      )}
    </>
  );
  return (
    <View style={s.group}>
      <View style={[s.nameLine, { flexWrap: "wrap" }]}>
        <Text style={[s.heading, { flexGrow: 1, flexBasis: 140 }]}>
          Discover spots
        </Text>
        {["List", "Map", "Saved"].map((label, i) => {
          const Icon = [List, MapIcon, Star][i];
          return (
            <TouchableOpacity
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: view === label }}
              onPress={() => {
                setView(label);
                if (label === "Saved") start(null);
              }}
              style={[s.switch, view === label && s.active]}
            >
              <Icon size={17} color={C.ink} />
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={s.field}>
        <TextInput
          ref={inputRef}
          onFocus={onInputFocus}
          style={s.input}
          accessibilityLabel="Venue name or address"
          placeholder="Search a café, mamak or town"
          placeholderTextColor={C.muted}
          value={location}
          onChangeText={(text) => {
            onChange(text, manualPin ? coord : null, manualPin);
            start(text.trim().length >= 3 ? { text } : null);
          }}
          onSubmitEditing={submit}
          returnKeyType="search"
          autoCorrect={false}
        />
        <TouchableOpacity
          style={s.button}
          onPress={submit}
          accessibilityRole="button"
          accessibilityLabel="Search Malaysia"
        >
          <Search size={19} color={C.surface} />
        </TouchableOpacity>
      </View>
      <FieldError message={error} />
      {showBelowInput && suggestions}
      <Text style={s.note}>
        {area
          ? "Explore within 10 km of the search pin"
          : origin
            ? "Explore within 10 km of you"
            : "Explore Malaysia · Add a town to narrow your search"}
      </Text>
      {view === "Saved" &&
        ["stars", "recent"].map((field) => (
          <View key={field} style={s.group}>
            <Text style={s.label}>
              {field === "stars" ? "Favourites" : "Recently selected"} · This
              device
            </Text>
            {!saved[field].length && <Text style={s.note}>No places yet.</Text>}
            {saved[field].map((item) => (
              <TouchableOpacity
                key={item.label}
                style={s.chip}
                onPress={() => {
                  select(item.label, item.pin);
                  setView("List");
                }}
              >
                <Text style={s.note} numberOfLines={2}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      {storageError && (
        <Text style={s.meta}>Couldn't access saved places on this device.</Text>
      )}
      <View style={s.chips}>
        {Object.keys(categories).map((label) => (
          <TouchableOpacity
            key={label}
            accessibilityRole="button"
            accessibilityState={{ selected: category === label }}
            style={[s.chip, category === label && s.active]}
            onPress={() => {
              Keyboard.dismiss();
              start(category === label ? null : { category: label });
            }}
          >
            <Text style={s.label}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {view === "Map" && map}
      {!!coord && (
        <View style={s.field}>
          <View style={{ padding: 10, flex: 1, gap: 4 }}>
            <Text style={s.meta}>MEETING POINT</Text>
            <Text style={s.label} numberOfLines={2}>
              {location.trim() || "Name this pin above"}
            </Text>
          </View>
          {!!location.trim() && (
            <TouchableOpacity
              accessibilityLabel={
                starred ? "Remove favourite" : "Save favourite"
              }
              style={[s.switch, { alignSelf: "center", marginRight: 10 }]}
              onPress={() => remember(location, coord, true)}
            >
              <Star
                size={20}
                color={C.ink}
                fill={starred ? C.sun : "transparent"}
              />
            </TouchableOpacity>
          )}
        </View>
      )}
      <View style={s.chips}>
        {!!coord && (
          <TouchableOpacity
            style={s.chip}
            onPress={() => {
              setArea(coord);
              setView("Map");
              start({ category: category || "Cafés" });
            }}
          >
            <Text style={s.meta}>Search around pin</Text>
          </TouchableOpacity>
        )}
        {area && (
          <TouchableOpacity
            style={s.chip}
            onPress={() => {
              setArea(null);
              start(null);
            }}
          >
            <Text style={s.meta}>Reset area</Text>
          </TouchableOpacity>
        )}
        {!!coord && (
          <TouchableOpacity
            style={s.chip}
            onPress={() => {
              onChange("", null);
              start(null);
            }}
          >
            <Text style={s.meta}>Clear pin</Text>
          </TouchableOpacity>
        )}
      </View>
      {!showBelowInput && suggestions}
      {view !== "Map" && (
        <>
          <Text style={s.label}>
            {coord
              ? "Tap to adjust the meeting point"
              : "Or tap the map to pin a spot"}
          </Text>
          {map}
        </>
      )}
      {coord && !location.trim() && (
        <Text style={s.note}>Give your pin a name above.</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  switch: {
    width: 48,
    height: 48,
    borderWidth: 1.5,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surface,
    borderColor: C.ink,
  },
  group: { gap: 10 },
  heading: { color: C.ink, fontFamily: Families.display, fontSize: 21 },
  field: {
    flexDirection: "row",
    borderRadius: 8,
    borderWidth: 2,
    borderColor: C.ink,
    backgroundColor: C.surface,
    overflow: "hidden",
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    fontFamily: Families.medium,
    color: C.ink,
  },
  button: {
    width: 48,
    minHeight: 48,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    minHeight: 48,
    justifyContent: "center",
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: C.ink,
    backgroundColor: C.surfaceWarm,
  },
  active: { backgroundColor: C.sun },
  label: { fontFamily: Families.bold, fontSize: 13, color: C.ink },
  list: {
    borderWidth: 2,
    borderRadius: 9,
    borderColor: C.ink,
    backgroundColor: C.surface,
  },
  row: { padding: 12, gap: 3, borderBottomWidth: 1, borderColor: C.sand },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1, fontFamily: Families.bold, fontSize: 15, color: C.ink },
  note: { fontFamily: Families.regular, fontSize: 13, color: C.ink },
  meta: { fontFamily: Families.bold, fontSize: 12, color: C.primaryDark },
  credit: { padding: 8, textAlign: "right", color: C.ink, fontSize: 11 },
});
