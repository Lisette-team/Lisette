import { bookHtml } from "@/features/manuscripts/book-html";

const request = { url: "https://example.test", token: "t", apikey: "k", body: {} };
const labels = { pages: "Pages", text: "Text", smaller: "-", bigger: "+", progress: "p", pageOf: "{page}/{total}", textProgress: "{percent}", preparing: "{percent}", noText: "n", textFailed: "f" };

// Requested 2026-12-17: the beta pages' PDF tab shows no Pages | Text switch of its own.
test("pages only hides the page's own Pages | Text switch", () => {
  expect(bookHtml(request, { mode: "pages", fontSize: 18, reduceMotion: false, labels, pagesOnly: true })).toContain('class="seg" role="radiogroup" style="display:none"');
  expect(bookHtml(request, { mode: "pages", fontSize: 18, reduceMotion: false, labels })).not.toContain('style="display:none"');
});
