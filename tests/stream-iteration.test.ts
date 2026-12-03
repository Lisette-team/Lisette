import { bookHtml } from "@/features/manuscripts/book-html";
import { STREAM_ITERATION_JS, readerHtml } from "@/features/manuscripts/reader-html";

// A ReadableStream as older WebKit (iOS WebViews) has it: a reader, but no async iteration, which
// PDF.js's getTextContent() needs.
function oldStream(chunks: unknown[]) {
  class OldReadableStream {
    released = false;
    getReader() {
      let index = 0;
      return {
        read: async () => (index < chunks.length ? { done: false, value: chunks[index++] } : { done: true, value: undefined }),
        releaseLock: () => {
          this.released = true;
        },
      };
    }
  }
  new Function("ReadableStream", STREAM_ITERATION_JS)(OldReadableStream);
  return new OldReadableStream();
}

test("a stream without async iteration can be read with for await", async () => {
  const stream = oldStream([{ items: [1] }, { items: [2, 3] }]);
  const seen: unknown[] = [];
  for await (const chunk of stream as unknown as AsyncIterable<unknown>) seen.push(chunk);
  expect(seen).toEqual([{ items: [1] }, { items: [2, 3] }]);
  expect(stream.released).toBe(true);
});

test("both reader pages add it before PDF.js loads", () => {
  const request = { url: "", token: "", apikey: "", body: {} };
  const labels = { pages: "", text: "", smaller: "", bigger: "", progress: "", pageOf: "", textProgress: "", preparing: "", noText: "", textFailed: "" };
  for (const html of [readerHtml(request, "white", true), bookHtml(request, { mode: "text", fontSize: 18, reduceMotion: false, labels })]) {
    const at = html.indexOf(STREAM_ITERATION_JS);
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(html.indexOf("pdf.min.mjs"));
  }
});
