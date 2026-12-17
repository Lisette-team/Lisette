import { router, useCanGoBack } from "expo-router";
import { createContext, useContext, type ReactNode, type Ref } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { blurEditorsOutside } from "./editor-focus";
import { Icon } from "./icon";
import { useWide } from "./layout";
import { colors, contentMaxWidth, desk, fonts, formMaxWidth, gutter, pageMaxWidth, readingMaxWidth, space } from "./theme";

type Props = {
  title?: string;
  backLabel?: string;
  // Shown at the right of the title, such as the Profile button.
  action?: ReactNode;
  children: ReactNode;
  // Actions stay pinned to the bottom of the column, as in the designs.
  footer?: ReactNode;
  // Lets a screen scroll itself, for example to a field at the bottom once the keyboard is open.
  scrollRef?: Ref<ScrollViewInstance>;
  // Pin actions for lists and multi-step flows that do not open the keyboard.
  pinFooter?: boolean;
  // A drawing that fills the screen behind the content, under the top bar.
  behind?: ReactNode;
  // Wide screens only: "reading" is a centred column, "page" a left-aligned one for lists and panes,
  // "form" a left-aligned one narrow enough to fill in.
  width?: "reading" | "page" | "form";
};

// Set around the tab navigator: its tab bar already pads the bottom inset, so tab screens skip it.
export const InTabsContext = createContext(false);
// Set around the signed-out screens: on laptops they are a small form beside the brand panel.
export const InAuthContext = createContext(false);

export function Screen({ title, backLabel, action, children, footer, scrollRef, pinFooter = false, behind, width = "reading" }: Props) {
  const inTabs = useContext(InTabsContext);
  const wide = useWide();
  const auth = useContext(InAuthContext) && wide;
  const shape = wide ? styles[width] : null;
  const back = backLabel ? <BackArrow label={backLabel} wide={wide} /> : null;
  if (auth) {
    return (
      <ScrollView style={styles.authPane} contentContainerStyle={styles.authScroll} keyboardShouldPersistTaps="handled">
        <View testID="screen-column" style={styles.authColumn}>
          {back}
          {title ? <Text accessibilityRole="header" style={styles.authTitle}>{title}</Text> : null}
          <View style={styles.authBody}>{children}</View>
          {footer ? <View testID="screen-footer" style={styles.authFooter}>{footer}</View> : null}
        </View>
      </ScrollView>
    );
  }
  return (
    <SafeAreaView style={[styles.safeArea, wide && styles.sheet]} edges={inTabs ? ["top", "left", "right"] : undefined}>
      {/* Android draws edge to edge, so the window no longer shrinks for the keyboard: make room here. */}
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "web" ? undefined : "padding"}>
        {behind}
        {title ? (
          <TopBar wide={wide}>
            {backLabel ? <BackArrow label={backLabel} wide={wide} /> : null}
            <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[titleStyle, wide && styles.titleWide]}>{title}</Text>
            {wide && action ? <View>{action}</View> : action}
          </TopBar>
        ) : null}
        <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" onTouchStart={(event) => blurEditorsOutside(event.nativeEvent.pageX, event.nativeEvent.pageY)}>
          <View testID="screen-column" style={[styles.column, shape, wide && styles.columnWide]}>
            <View style={[styles.body, wide && width === "form" && styles.bodyForm]}>{children}</View>
            {footer && !pinFooter ? <View testID="screen-footer" style={[styles.footer, wide && styles.footerRow, wide && width === "form" && styles.footerForm]}>{footer}</View> : null}
          </View>
        </ScrollView>
        {footer && pinFooter ? (
          <View testID="screen-footer" style={styles.pinned}>
            <View style={[styles.pinnedColumn, shape, wide && styles.footerRow]}>{footer}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>

    </SafeAreaView>
  );
}

// Its own component so that it follows the navigation history: reading `router.canGoBack()` while a page renders
// missed a page just opened, and the arrow only appeared once something else redrew the page.
function BackArrow({ label, wide = false }: { label: string; wide?: boolean }) {
  if (!useCanGoBack()) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={12} onPress={() => router.back()}>
      <Icon name="arrowLeft" color={colors.ink} size={wide ? 18 : 28} />
    </Pressable>
  );
}

export function TopBar({ children, style, wide = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; wide?: boolean }) {
  return (
    <View testID="screen-header" style={[styles.topBar, wide && styles.topBarWide]}>
      <View style={[styles.topBarColumn, wide && styles.topBarColumnWide, style]}>{children}</View>
    </View>
  );
}

export const titleStyle = { flex: 1, minWidth: 0, fontFamily: fonts.heading, fontSize: 28, color: colors.ink } as const;

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.paper },
  fill: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: "center" },
  column: {
    flex: 1,
    width: "100%",
    maxWidth: contentMaxWidth,
    paddingHorizontal: gutter,
    paddingVertical: space.lg,
  },
  topBar: { alignItems: "center", backgroundColor: colors.paper, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  topBarColumn: { width: "100%", maxWidth: contentMaxWidth, minHeight: 56, paddingHorizontal: gutter, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.md },
  sheet: { backgroundColor: colors.surface },
  reading: { maxWidth: readingMaxWidth },
  page: { maxWidth: pageMaxWidth, alignSelf: "flex-start" },
  form: { maxWidth: formMaxWidth, alignSelf: "flex-start" },
  // A form's actions end where its fields end, a short way under them.
  footerForm: { justifyContent: "flex-end", paddingTop: space.lg, borderTopWidth: 1, borderTopColor: desk.rule },
  authPane: { flex: 1, backgroundColor: colors.surface },
  authScroll: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  authColumn: { width: "100%", maxWidth: 400, gap: space.md },
  authTitle: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, color: colors.ink },
  authBody: { gap: space.md },
  authFooter: { gap: space.sm, paddingTop: space.sm },
  columnWide: { paddingHorizontal: desk.pad, paddingVertical: space.lg },
  // The header runs the width of the sheet, with the title at its left whatever the column below.
  topBarWide: { backgroundColor: colors.surface, borderBottomColor: desk.rule },
  topBarColumnWide: { maxWidth: "100%", minHeight: desk.header, paddingHorizontal: desk.pad },
  titleWide: { fontSize: 22 },
  // Actions sit side by side at their own width instead of stretching across the window.
  footerRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  body: { flex: 1, gap: space.md },
  bodyForm: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  footer: { gap: space.sm, paddingTop: space.xl },
  pinned: {
    alignItems: "center",
    paddingTop: space.md,
    paddingBottom: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.paper,
  },
  pinnedColumn: { width: "100%", maxWidth: contentMaxWidth, paddingHorizontal: gutter, gap: space.sm },
  error: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.burgundy },
});
