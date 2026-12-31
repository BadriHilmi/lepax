import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ChevronLeft, Plus, Search } from "lucide-react-native";
import { ALL_REACTIONS, quickReactions, reactionPosition } from "../utils/chat";
import {
  C,
  Families,
  Typography,
  Spacing,
  Touch,
  BorderRadius,
} from "../constants/theme";
import AppLoader from "./ui/AppLoader";

// This view is a sibling of the inverted list, so both the bubble and the
// available space must be measured in the same window coordinates.
export default function MessageActions({
  target,
  rows,
  outgoing,
  reaction,
  pending,
  connected,
  expanded,
  onExpand,
  onDismiss,
  onReact,
}) {
  const layer = useRef(null);
  const [frame, setFrame] = useState(null);
  const [bubble, setBubble] = useState(null);
  const [query, setQuery] = useState("");
  const grid = useRef(null);

  useLayoutEffect(() => {
    if (!frame) return;
    let active = true;
    layer.current?.measureInWindow((left, top) => {
      target.current?.measureInWindow((x, y, width, height) => {
        if (active && width && height)
          setBubble({ x: x - left, y: y - top, width, height });
      });
    });
    return () => {
      active = false;
    };
  }, [target, rows, frame]);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return ALL_REACTIONS;
    return ALL_REACTIONS.filter(
      ({ label, emoji }) =>
        label.toLowerCase().includes(term) || emoji.includes(term),
    );
  }, [query]);

  const disabled = !!pending || !connected;
  const position =
    frame && bubble && reactionPosition(frame, bubble, outgoing, expanded);
  function choice(item) {
    const { key, emoji, label } = item;
    const selected = key === reaction;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={selected ? "Remove " + label + " reaction" : label}
        accessibilityState={{ selected, disabled, busy: pending === key }}
        disabled={disabled}
        onPress={() => onReact(key)}
        style={({ pressed }) => [
          s.choice,
          selected && s.selected,
          pressed && s.pressed,
        ]}
      >
        {pending === key ? (
          <AppLoader color={C.surface} />
        ) : (
          <Text allowFontScaling={false} style={s.emoji}>
            {emoji}
          </Text>
        )}
      </Pressable>
    );
  }

  return (
    <View
      ref={layer}
      collapsable={false}
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setFrame(event.nativeEvent.layout)}
    >
      <Pressable
        accessible={false}
        style={StyleSheet.absoluteFill}
        onPress={onDismiss}
      />
      {position && (
        <View style={[s.float, position, expanded ? s.picker : s.bar]}>
          {expanded ? (
            <>
              <View style={s.search}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Quick reactions"
                  style={Touch.icon}
                  onPress={() => {
                    setQuery("");
                    onExpand(false);
                  }}
                >
                  <ChevronLeft size={24} color={C.surface} />
                </Pressable>
                <Search size={17} color={C.sand} />
                <TextInput
                  value={query}
                  placeholder="Search emoji"
                  accessibilityLabel="Search emoji"
                  placeholderTextColor={C.sand}
                  autoCorrect={false}
                  autoCapitalize="none"
                  style={s.input}
                  maxLength={60}
                  onChangeText={(value) => {
                    grid.current?.scrollToOffset({
                      offset: 0,
                      animated: false,
                    });
                    setQuery(value);
                  }}
                />
              </View>
              <FlatList
                ref={grid}
                data={results}
                numColumns={7}
                keyboardShouldPersistTaps="always"
                keyExtractor={(item) => String(item.key)}
                initialNumToRender={6}
                windowSize={3}
                renderItem={({ item }) => choice(item)}
                ListEmptyComponent={
                  <Text style={s.empty}>No matching emoji</Text>
                }
              />
            </>
          ) : (
            <>
              {quickReactions(reaction).map(choice)}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="More emoji"
                disabled={disabled}
                onPress={() => onExpand(true)}
                style={({ pressed }) => [s.choice, pressed && s.pressed]}
              >
                <View style={s.plus}>
                  <Plus size={23} strokeWidth={2.5} color={C.ink} />
                </View>
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  float: {
    position: "absolute",
    backgroundColor: C.ink,
    padding: Spacing.xs,
    shadowColor: C.ink,
    shadowOpacity: 0.23,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 7,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.full,
  },
  picker: { borderRadius: Spacing.xl },
  search: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderColor: "#ffffff33",
  },
  input: {
    flex: 1,
    height: 48,
    paddingHorizontal: Spacing.sm,
    color: C.surface,
    fontSize: Typography.xl,
    fontFamily: Families.medium,
  },
  empty: { color: C.sand, textAlign: "center", marginTop: Spacing.lg },
  choice: {
    width: "14.2857%",
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: BorderRadius.full,
  },
  emoji: { fontSize: 27, includeFontPadding: false, color: C.surface },
  plus: {
    backgroundColor: C.sand,
    borderRadius: BorderRadius.full,
    width: 33,
    height: 33,
    justifyContent: "center",
    alignItems: "center",
  },
  selected: {
    backgroundColor: C.primary,
    borderWidth: 1.5,
    borderColor: C.aqua,
  },
  pressed: { backgroundColor: "#ffffff33", transform: [{ scale: 1.08 }] },
});
