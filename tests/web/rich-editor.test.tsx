import type { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { I18nextProvider } from "react-i18next";

import i18n from "@/i18n";
// The web project resolves .web files; the suffix is spelled out for the type checker.
import { RichEditor } from "../../src/features/sharing/rich-editor.web";

// rich-text (for toHtml) also draws cards with SVG, whose web build Jest cannot resolve.
jest.mock("react-native-svg", () => ({ __esModule: true, default: () => null, Defs: () => null, LinearGradient: () => null, Rect: () => null, Stop: () => null, SvgXml: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = React.ComponentProps<typeof RichEditor>;
let root: Root;
let host: HTMLDivElement;
const onChange = jest.fn<void, [string]>();

beforeAll(async () => { await i18n.changeLanguage("en"); });
beforeEach(() => {
  onChange.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

function show(props: Partial<Props> = {}) {
  act(() => root.render(<I18nextProvider i18n={i18n}><RichEditor label="Say something" value="" onChange={onChange} {...props} /></I18nextProvider>));
}
const textbox = () => host.querySelector<HTMLElement>('[role="textbox"]')!;
const editor = () => (textbox() as HTMLElement & { editor: Editor }).editor;
const button = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
const click = (name: string) => act(() => { button(name).click(); });
const selectAll = () => act(() => { editor().commands.selectAll(); });
const html = () => onChange.mock.lastCall?.[0];

test("the writing box is a textbox named by its label, which is also the placeholder", () => {
  show();
  expect(textbox().getAttribute("aria-label")).toBe("Say something");
  expect(textbox().getAttribute("contenteditable")).toBe("true");
  expect(textbox().querySelector("p")!.getAttribute("data-placeholder")).toBe("Say something");
  expect(onChange).not.toHaveBeenCalled();
});

test.each([
  ["Bold", "<p><strong>vers</strong></p>"],
  ["Italic", "<p><em>vers</em></p>"],
  ["Underline", "<p><u>vers</u></p>"],
  ["Strikethrough", "<p><s>vers</s></p>"],
  ["Quote", "<blockquote><p>vers</p></blockquote>"],
  ["Bulleted list", "<ul><li><p>vers</p></li></ul>"],
  ["Numbered list", "<ol><li><p>vers</p></li></ol>"],
  ["Heading", "<h3>vers</h3>"],
])("%s writes the tags the server and RichHtml read, and shows as pressed", (name, expected) => {
  show({ value: "<p>vers</p>" });
  selectAll();
  click(name);
  expect(html()).toBe(expected);
  expect(button(name).getAttribute("aria-pressed")).toBe("true");
});

test("toolbar buttons are real buttons that do not take the selection from the text", () => {
  show();
  const toolbar = host.querySelector('[role="toolbar"]')!;
  expect([...toolbar.querySelectorAll("button")].map((item) => [item.type, item.getAttribute("aria-label")])).toEqual(
    ["Bold", "Italic", "Underline", "Strikethrough", "Quote", "Bulleted list", "Numbered list", "Heading", "Link"].map((name) => ["button", name]),
  );
  const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  button("Bold").dispatchEvent(press);
  expect(press.defaultPrevented).toBe(true);
});

test("toolbar={false} leaves only the text", () => {
  show({ toolbar: false });
  expect(host.querySelector('[role="toolbar"]')).toBeNull();
  expect(textbox()).not.toBeNull();
});

function typeAddress(address: string) {
  const input = host.querySelector<HTMLInputElement>('input[aria-label="Link address"]')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, address);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => { input.form!.requestSubmit(); });
}

test("a link needs selected text, takes https when no scheme is typed, and is removed by an empty address", () => {
  show({ value: "<p>site</p>" });
  expect(button("Link").disabled).toBe(true);
  selectAll();
  click("Link");
  typeAddress(" example.com/a ");
  expect(html()).toContain('href="https://example.com/a"');
  expect(html()).toMatch(/^<p><a [^>]+>site<\/a><\/p>$/);
  selectAll();
  click("Link");
  expect(host.querySelector<HTMLInputElement>("input")!.value).toBe("https://example.com/a");
  typeAddress("");
  expect(html()).toBe("<p>site</p>");
});

test.each([
  ["example.com:8080/a", "https://example.com:8080/a"],
  ["mailto:dan@example.com", "mailto:dan@example.com"],
])("the typed address %s is stored as %s", (typed, stored) => {
  show({ value: "<p>site</p>" });
  selectAll();
  click("Link");
  typeAddress(typed);
  expect(html()).toContain(`href="${stored}"`);
});

test("a script address is never stored", () => {
  show({ value: "<p>site</p>" });
  selectAll();
  click("Link");
  typeAddress("javascript:alert(1)");
  expect(editor().getHTML()).not.toContain("javascript:");
});

test("only the toolbar's formats survive: no images, code, rules or other headings", () => {
  show({ value: '<h1>Titlu</h1><p><code>a</code><img src="x.png"></p><hr><pre><code>b</code></pre>' });
  const out = editor().getHTML();
  expect(out).not.toMatch(/<(h1|code|pre|img|hr)\b/);
  expect(out).toContain("Titlu");
});

test("a plain-text value with markers is shown formatted, with nothing added after a quote", () => {
  show({ value: "Un *vers*" });
  expect(editor().getHTML()).toBe("<p>Un <em>vers</em></p>");
  selectAll();
  click("Quote");
  expect(html()).toBe("<blockquote><p>Un <em>vers</em></p></blockquote>");
});

test("text placed from outside replaces the content without echoing back", () => {
  show({ value: "<p>unu</p>" });
  show({ value: "<p>doi</p>" });
  expect(editor().getHTML()).toBe("<p>doi</p>");
  expect(onChange).not.toHaveBeenCalled();
});

test("typing reports to the latest onChange", () => {
  show();
  const next = jest.fn();
  show({ onChange: next });
  act(() => { editor().commands.insertContent("a"); });
  expect(next).toHaveBeenLastCalledWith("<p>a</p>");
  expect(onChange).not.toHaveBeenCalled();
});
