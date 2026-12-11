import { StyleSheet, View } from "react-native";

import { IconButton } from "@/ui/icon-button";
import { space } from "@/ui/theme";

// The two things one does to a photo, as small round icons in its bottom right corner: choose another, and (when
// there is one) remove it. The parent is the photo's box and must not clip.
export function PhotoBadges({ chooseLabel, removeLabel, onChoose, onRemove }: { chooseLabel: string; removeLabel: string; onChoose: () => void; onRemove?: () => void }) {
  return (
    <View style={styles.corner}>
      {onRemove ? <IconButton badge icon="trash" label={removeLabel} onPress={onRemove} /> : null}
      <IconButton badge icon="camera" label={chooseLabel} onPress={onChoose} />
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { position: "absolute", right: -space.xs, bottom: -space.xs, flexDirection: "row", gap: space.xs },
});
