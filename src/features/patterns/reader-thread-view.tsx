import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";

import { colors } from "@/ui/theme";

// The tracker's clock: one step a second, eased over that second so the line creeps rather than jumps.
const STEP_MS = 1000;
const PAUSED_OPACITY = 0.4;

// S-53, while the session is recorded: a thin Gold line in the left margin of one paragraph part, filled
// by the time credited to it over its expected time. Decorative: the consent sheet and Settings explain it
// in words, and screen readers skip it.
export function ReaderThread({ fill, paused }: { fill: number; paused: boolean }) {
  const reduced = useReducedMotion();
  const height = useSharedValue(fill);
  const opacity = useSharedValue(paused ? PAUSED_OPACITY : 1);

  useEffect(() => {
    // Paused: the line stops where it is and dims; it never jumps back.
    height.value = reduced ? fill : withTiming(fill, { duration: STEP_MS, easing: Easing.linear });
  }, [fill, reduced, height]);
  useEffect(() => {
    const target = paused ? PAUSED_OPACITY : 1;
    opacity.value = reduced ? target : withTiming(target, { duration: STEP_MS / 2 });
  }, [paused, reduced, opacity]);

  const line = useAnimatedStyle(() => ({ height: `${height.value * 100}%`, opacity: opacity.value }));
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.track} testID="reader-thread">
      <Animated.View style={[styles.line, line]} />
    </View>
  );
}

const styles = StyleSheet.create({
  // In the frame's left padding, clear of the text.
  track: { position: "absolute", left: -10, top: 4, bottom: 4, width: 1.5 },
  line: { width: 1.5, borderRadius: 1, backgroundColor: colors.gold },
});
