const mockMaybeSingle = jest.fn();
const mockInvoke = jest.fn();
jest.mock("@/lib/supabase", () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => mockInvoke(...args) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }) }),
  },
}));
import { lookupIsbn } from "@/features/library/api";

test("ISBN matches include an uploaded cover from the visible work", async () => {
  mockInvoke.mockResolvedValue({ data: { status: "found", work: { id: "w1", title: "Book", authorNames: [], publisherName: null, isbn: "9780140328721" } }, error: null });
  mockMaybeSingle.mockResolvedValue({ data: { id: "w1", title: "Book", author_names: [], publisher_name: null, isbn: "9780140328721", cover_path: "owner/covers/cover.jpg" }, error: null });
  const result = await lookupIsbn("9780140328721");
  expect(result.status === "found" && result.work.coverPath).toBe("owner/covers/cover.jpg");
});
