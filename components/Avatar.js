// components/Avatar.js
import { View, Text, Image, StyleSheet } from "react-native";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase/config";
import { C, Typography } from "../constants/theme";

export default function Avatar({ uri, username, size = 40 }) {
  const radius = size / 2;
  const fontSize = size * 0.38;
  const owner = /^avatar:([a-zA-Z0-9_-]{1,128})$/.exec(uri)?.[1];
  const [thumbnail, setThumbnail] = useState(null);
  const [failed, setFailed] = useState(null);
  useEffect(() => {
    if (!owner) return;
    return onSnapshot(
      doc(db, "avatars", owner),
      (snap) => {
        const jpeg = snap.data()?.jpeg;
        setThumbnail(
          jpeg ? { owner, source: "data:image/jpeg;base64," + jpeg } : null,
        );
      },
      () => setThumbnail(null),
    );
  }, [owner]);
  const source = owner
    ? thumbnail?.owner === owner
      ? thumbnail.source
      : null
    : uri;

  if (source && source !== failed) {
    return (
      <Image
        source={{ uri: source }}
        onError={() => setFailed(source)}
        style={[
          styles.image,
          { width: size, height: size, borderRadius: radius },
        ]}
      />
    );
  }
  return (
    <View
      style={[
        styles.fallback,
        { width: size, height: size, borderRadius: radius },
      ]}
    >
      <Text style={[styles.letter, { fontSize }]}>
        {username?.[0]?.toUpperCase() ?? "?"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    borderWidth: 2,
    borderColor: C.surface,
  },
  fallback: {
    backgroundColor: C.primary,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: C.surface,
  },
  letter: { fontWeight: Typography.bold, color: C.surface },
});
