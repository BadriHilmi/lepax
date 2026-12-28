import { useState } from "react";
import { StyleSheet, View } from "react-native";
import LottieView from "lottie-react-native";
import loading from "../../assets/animations/loading.json";

export default function Hourglass({ reduced, children }) {
  const [failed, setFailed] = useState(false);
  return (
    <View pointerEvents="none" style={s.frame}>
      {failed ? (
        children
      ) : (
        <LottieView
          key={reduced ? "still" : "playing"}
          source={loading}
          style={s.artwork}
          autoPlay={!reduced}
          loop={!reduced}
          onAnimationFailure={() => setFailed(true)}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  frame: {
    width: 88,
    height: 88,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  // The hourglass occupies about one third of the 720px square export.
  artwork: { width: 208, height: 208, flexShrink: 0 },
});
