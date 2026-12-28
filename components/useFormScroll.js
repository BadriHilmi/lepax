import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, TextInput } from "react-native";
import { Spacing } from "../constants/theme";

// Measure inside the scroll content, so the existing scroll offset and the
// keyboard's screen coordinates never get counted a second time.
export default function useFormScroll({ alignTop = false } = {}) {
  const scroll = useRef(null);
  const active = useRef(null);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setTyping(false),
    );
    return () => hide.remove();
  }, []);

  const reveal = useCallback((target) => {
    const view = scroll.current;
    const content = view?.getInnerViewRef();
    if (!target || !content) return;
    target.measureLayout(content, (_, y) => {
      if (scroll.current !== view || (target.isFocused && !target.isFocused()))
        return;
      view.scrollTo({ y: Math.max(0, y - Spacing.xxxl), animated: false });
    });
  }, []);

  const revealFocused = useCallback(() => {
    if (!active.current?.isFocused()) return;
    if (alignTop) scroll.current?.scrollTo({ y: 0, animated: false });
    else reveal(active.current);
  }, [alignTop, reveal]);

  const onFieldFocus = useCallback(() => {
    active.current = TextInput.State.currentlyFocusedInput();
    if (Keyboard.isVisible()) {
      setTyping(true);
      revealFocused();
    }
  }, [revealFocused]);

  return {
    typing,
    reveal,
    onFieldFocus,
    scrollProps: {
      ref: scroll,
      keyboardShouldPersistTaps: "handled",
      onLayout: revealFocused,
      onContentSizeChange() {
        // Wait for Android to update the scroll range after an error wraps.
        if (Keyboard.isVisible()) requestAnimationFrame(revealFocused);
      },
      onKeyboardDidShow() {
        if (!active.current?.isFocused()) return;
        setTyping(true);
        revealFocused();
      },
    },
  };
}
