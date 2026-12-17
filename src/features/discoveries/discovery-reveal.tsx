import { type ReactNode, useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { STAR } from "@/ui/frame-ornaments";
import { colors, radius, space } from "@/ui/theme";

export function DiscoveryReveal({ active, ready, children, onFinish }: { active: boolean; ready: boolean; children: ReactNode; onFinish: () => void }) {
  const [offset] = useState(() => new Animated.Value(0));
  const [height, setHeight] = useState(0);
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [waitExpired, setWaitExpired] = useState(false);
  const canStart = ready || waitExpired;

  useEffect(() => {
    if (!active || ready) return;
    const timer = setTimeout(() => setWaitExpired(true), 2500);
    return () => clearTimeout(timer);
  }, [active, ready]);

  useEffect(() => {
    if (!active) return;
    let mounted = true;
    const update = (enabled: boolean) => { if (mounted) setReduced(enabled); };
    void AccessibilityInfo.isReduceMotionEnabled().then(update, () => update(true));
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", update);
    return () => { mounted = false; subscription.remove(); };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    if (reduced) {
      onFinish();
      return;
    }
    if (reduced === null || height === 0 || !canStart) return;
    const animation = Animated.timing(offset, {
      toValue: height + space.sm,
      duration: 900,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start(({ finished }) => { if (finished) onFinish(); });
    return () => animation.stop();
  }, [active, canStart, height, offset, onFinish, reduced]);

  return (
    <View style={active && styles.stage} onLayout={active ? (event) => setHeight(event.nativeEvent.layout.height) : undefined}>
      {children}
      {active ? <Animated.View testID="discovery-curtain" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.curtain, { transform: [{ translateY: offset }] }]}>
        {Array.from({ length: 7 }, (_, index) => <View key={index} style={[styles.fold, index % 2 === 0 && styles.foldShade]} />)}
        <View style={styles.clasp}><SvgXml xml={STAR} width={30} height={30} /></View>
      </Animated.View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { overflow: "hidden", borderRadius: radius.card },
  curtain: { ...StyleSheet.absoluteFill, flexDirection: "row", backgroundColor: colors.burgundy, borderTopColor: colors.gold, borderTopWidth: 3 },
  fold: { flex: 1 },
  foldShade: { backgroundColor: colors.nightBurgundy, opacity: 0.24 },
  clasp: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
