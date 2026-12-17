import { Editor } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { StarterKit } from "@tiptap/starter-kit";
import { useEffect, useReducer, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";

import { colors, fonts, radius, space } from "@/ui/theme";

import { toHtml } from "./rich-text";

// The browser build of rich-editor.tsx: TenTap's WebView does not exist on web, so the same TipTap runs in the page.
// No editor-focus registration: a browser already blurs the text when the tap or click lands elsewhere.

// The text box carries the label; the placeholder reads it from there, so both follow a language change.
const textboxProps = (label: string) => ({ attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label } });

type Props = { label: string; value: string; onChange(html: string): void; reading?: boolean; toolbar?: boolean; bare?: boolean };

// The same tools and icons as the Android toolbar; the server and RichHtml accept exactly these tags.
const TOOLS: { key: string; icon: number; mark: string; attrs?: { level: 3 }; run(editor: Editor): void }[] = [
  { key: "bold", icon: require("@10play/tentap-editor/src/assets/bold.png"), mark: "bold", run: (e) => e.chain().focus().toggleBold().run() },
  { key: "italic", icon: require("@10play/tentap-editor/src/assets/italic.png"), mark: "italic", run: (e) => e.chain().focus().toggleItalic().run() },
  { key: "underline", icon: require("@10play/tentap-editor/src/assets/underline.png"), mark: "underline", run: (e) => e.chain().focus().toggleUnderline().run() },
  { key: "strike", icon: require("@10play/tentap-editor/src/assets/strikethrough.png"), mark: "strike", run: (e) => e.chain().focus().toggleStrike().run() },
  { key: "quote", icon: require("@10play/tentap-editor/src/assets/quote.png"), mark: "blockquote", run: (e) => e.chain().focus().toggleBlockquote().run() },
  { key: "bulletList", icon: require("@10play/tentap-editor/src/assets/ul.png"), mark: "bulletList", run: (e) => e.chain().focus().toggleBulletList().run() },
  { key: "orderedList", icon: require("@10play/tentap-editor/src/assets/ol.png"), mark: "orderedList", run: (e) => e.chain().focus().toggleOrderedList().run() },
  { key: "heading", icon: require("@10play/tentap-editor/src/assets/Aa.png"), mark: "heading", attrs: { level: 3 }, run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
];
const LINK_ICON: number = require("@10play/tentap-editor/src/assets/link.png");

// A typed address without a scheme gets https, a bare email gets mailto, as on Android.
function address(typed: string): string {
  const value = typed.trim();
  // A colon followed by digits is a port, not a scheme. TipTap refuses unsafe schemes such as javascript:.
  if (!value || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return value;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(value)) return `mailto:${value}`;
  return `https://${value.replace(/^\/\//, "")}`;
}

// Metro gives an image as an object or a URL on web; the icon is painted through a mask so it takes the theme colour.
const iconUrl = (icon: unknown) => (typeof icon === "string" ? icon : (icon as { uri?: string })?.uri ?? "");

function ToolButton({ label, icon, active, disabled, onPress }: { label: string; icon: number; active: boolean; disabled?: boolean; onPress(): void }) {
  const mask = `url("${iconUrl(icon)}") center / contain no-repeat`;
  return (
    // Keeping the mouse from taking focus leaves the selection in the text; the keyboard still reaches the button.
    <button type="button" className="lisette-tool" aria-label={label} title={label} aria-pressed={active} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onPress}>
      <span aria-hidden style={{ mask, WebkitMask: mask }} />
    </button>
  );
}

export function RichEditor({ label, value, onChange, reading = true, toolbar = true, bare = false }: Props) {
  const { t } = useTranslation();
  const emitted = useRef(value);
  const latest = useRef(onChange);
  const text = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<string | null>(null);
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  const [editor] = useState(() => new Editor({
    element: null,
    content: toHtml(value),
    editorProps: textboxProps(label),
    extensions: [
      // Only the toolbar's formats; no trailing empty paragraph, which the Android editor does not add either.
      StarterKit.configure({ code: false, codeBlock: false, horizontalRule: false, trailingNode: false, heading: { levels: [3] }, link: { openOnClick: false, autolink: true } }),
      Placeholder.configure({ placeholder: ({ editor }) => editor.view.dom.getAttribute("aria-label") ?? "" }),
    ],
  }));

  useEffect(() => { latest.current = onChange; }, [onChange]);
  useEffect(() => { editor.setOptions({ editorProps: textboxProps(label) }); }, [editor, label]);

  useEffect(() => {
    const changed = () => {
      emitted.current = editor.getHTML();
      latest.current(emitted.current);
    };
    editor.on("update", changed);
    editor.on("transaction", redraw);
    editor.mount(text.current!);
    redraw();
    return () => {
      editor.off("update", changed);
      editor.off("transaction", redraw);
      editor.unmount();
    };
  }, [editor]);

  // Text placed from outside (a PDF selection) replaces the editor's content.
  useEffect(() => {
    if (value === emitted.current) return;
    emitted.current = value;
    editor.commands.setContent(toHtml(value), { emitUpdate: false });
  }, [editor, value]);

  function submitLink(event: FormEvent) {
    event.preventDefault();
    const href = address(link ?? "");
    const chain = editor.chain().focus().extendMarkRange("link");
    (href ? chain.setLink({ href }) : chain.unsetLink()).run();
    setLink(null);
  }

  const linked = editor.isActive("link");
  return (
    <View style={bare ? undefined : styles.box}>
      <style>{CSS}</style>
      {!toolbar ? null : link === null ? (
        <div role="toolbar" aria-label={t("sharing.formatting")} className="lisette-toolbar">
          {TOOLS.map((tool) => <ToolButton key={tool.key} label={t(`sharing.${tool.key}`)} icon={tool.icon} active={editor.isActive(tool.mark, tool.attrs)} onPress={() => tool.run(editor)} />)}
          <ToolButton label={t("sharing.link")} icon={LINK_ICON} active={linked} disabled={!linked && editor.state.selection.empty} onPress={() => setLink((editor.getAttributes("link").href as string | undefined) ?? "")} />
        </div>
      ) : (
        <form className="lisette-toolbar" onSubmit={submitLink} onKeyDown={(event) => { if (event.key === "Escape") { setLink(null); editor.commands.focus(); } }}>
          <ToolButton label={t("common.close")} icon={LINK_ICON} active onPress={() => { setLink(null); editor.commands.focus(); }} />
          <input aria-label={t("sharing.linkAddress")} placeholder="https://" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus value={link} onChange={(event) => setLink(event.target.value)} />
          <button type="submit" className="lisette-insert">{t("sharing.linkAdd")}</button>
        </form>
      )}
      <View style={[styles.text, bare && styles.bare]}>
        <div ref={text} className={`lisette-text${reading ? " lisette-reading" : ""}${bare ? " lisette-bare" : ""}`} />
      </View>
    </View>
  );
}

// The same measures and colours as the Android editor's page; on web the app's own fonts are loaded.
const CSS = `
  .lisette-toolbar { display: flex; align-items: center; min-height: 44px; margin: 0; background: ${colors.primarySoft}; border-bottom: 1px solid ${colors.lineSoft}; }
  .lisette-tool { display: flex; flex: 0 1 44px; min-width: 0; align-items: center; justify-content: center; height: 44px; padding: 0; border: 0; border-radius: ${radius.field}px; background: transparent; color: ${colors.burgundy}; cursor: pointer; }
  .lisette-tool span { width: 22px; height: 22px; background: currentColor; }
  .lisette-tool[aria-pressed="true"] { background: ${colors.burgundy}; color: ${colors.onBurgundy}; }
  .lisette-tool:disabled { color: ${colors.line}; opacity: 0.4; cursor: default; }
  .lisette-tool:focus-visible, .lisette-insert:focus-visible, .lisette-toolbar input:focus-visible { outline: 2px solid ${colors.burgundy}; outline-offset: -2px; }
  .lisette-toolbar input { flex: 1; min-width: 0; height: 36px; margin: 0 ${space.xs}px; padding: 0 ${space.sm}px; border: 1px solid ${colors.lineSoft}; border-radius: ${radius.field}px; background: ${colors.field}; color: ${colors.ink}; font: 16px ${fonts.ui}, system-ui, sans-serif; }
  .lisette-insert { height: 44px; padding: 0 ${space.md}px; border: 0; background: transparent; color: ${colors.burgundy}; font: 15px ${fonts.uiSemiBold}, system-ui, sans-serif; cursor: pointer; }
  .lisette-text .ProseMirror { min-height: 124px; color: ${colors.ink}; font: 16px/1.45 ${fonts.ui}, system-ui, sans-serif; overflow-wrap: anywhere; outline: none; }
  .lisette-text.lisette-reading .ProseMirror { min-height: 184px; font: 17px/1.6 ${fonts.reading}, Georgia, serif; }
  .lisette-text.lisette-bare .ProseMirror { min-height: 104px; }
  .lisette-text .ProseMirror:focus-visible { outline: 2px solid ${colors.burgundy}; outline-offset: 4px; border-radius: 2px; }
  .lisette-text p { margin: 0 0 8px; }
  .lisette-text h3 { font-size: 20px; font-weight: 600; margin: 4px 0 6px; }
  .lisette-text blockquote { margin: 6px 0; padding: 12px 16px; background: ${colors.paper}; border: 1px solid ${colors.lineSoft}; border-radius: ${radius.field}px; }
  .lisette-text blockquote p { margin: 0 0 6px; }
  .lisette-text ul, .lisette-text ol { margin: 0 0 8px; padding-left: ${space.lg}px; }
  .lisette-text a { color: ${colors.burgundy}; }
  .lisette-text p.is-editor-empty:first-child::before { content: attr(data-placeholder); float: left; height: 0; pointer-events: none; color: ${colors.inkMuted}; }
`;

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.lineSoft, borderRadius: radius.field, backgroundColor: colors.field, overflow: "hidden" },
  text: { paddingHorizontal: space.md, paddingVertical: space.sm },
  bare: { paddingHorizontal: 0 },
});
