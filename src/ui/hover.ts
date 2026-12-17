// react-native-web adds `hovered` to a Pressable's state; the native types do not know about it.
export const isHovered = (state: object): boolean => (state as { hovered?: boolean }).hovered === true;
