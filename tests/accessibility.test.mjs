import test from "node:test";
import assert from "node:assert/strict";
import { C, VIBE_COLORS, VIBES } from "../constants/palette.js";

// Relative luminance of opaque sRGB colours used by the app.
function luminance(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  const channels = hex
    .slice(1)
    .match(/../g)
    .map((pair) => {
      const v = parseInt(pair, 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function readable(label, foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  assert.ok(ratio >= 4.5, label + " contrast is " + ratio.toFixed(2));
}

test("every vibe has a legible label on its own background", () => {
  for (const name of VIBES) {
    const { text, bg } = VIBE_COLORS[name];
    readable(name, text, bg);
  }
});

test("hints, errors and secondary actions remain readable on form surfaces", () => {
  for (const background of [C.bg, C.surface, C.surfaceWarm, C.mint]) {
    for (const text of [
      C.text,
      C.muted,
      C.primary,
      C.primaryDark,
      C.errorText,
    ]) {
      readable(text + " on " + background, text, background);
    }
  }
});

test("button labels and navigation text have sufficient contrast", () => {
  readable("primary button", C.surface, C.primary);
  for (const shade of [C.surfaceWarm, C.danger, C.sun, C.sand])
    readable("button", C.ink, shade);
  for (const text of [C.aqua, C.sand]) readable("tab bar", text, C.ink);
  readable("notification count", C.surface, C.errorText);
});
