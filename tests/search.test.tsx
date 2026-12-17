import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";

import type { PostCard } from "@/features/community/api";

import { createFakeSupabase, type FakeSupabase } from "./helpers/fake-supabase";

const mockDeviceStorage = new Map<string, string>();
let mockSupabase: FakeSupabase;

jest.mock("@/features/manuscripts/pdf-reader", () => ({ PdfReader: () => null }));
jest.mock("@/lib/storage", () => ({
  getItem: async (key: string) => mockDeviceStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockDeviceStorage.set(key, value),
  removeItem: async (key: string) => void mockDeviceStorage.delete(key),
}));
jest.mock("@/lib/supabase", () => ({
  get supabase() {
    return mockSupabase;
  },
}));
jest.mock("@/ui/launch-video", () => ({ LaunchVideo: () => null }));
jest.mock("@/features/submissions/catalogue-api", () => ({
  ...jest.requireActual("@/features/submissions/catalogue-api"),
  listOpenCalls: jest.fn(async () => []),
  listPublications: jest.fn(async () => []),
}));
jest.mock("@/features/calls/api", () => ({
  ...jest.requireActual("@/features/calls/api"),
  listGenres: jest.fn(async () => []),
}));
jest.mock("@/features/community/api", () => ({
  ...jest.requireActual("@/features/community/api"),
  feedPage: jest.fn(async () => []),
}));
jest.mock("@/features/search/api", () => ({
  ...jest.requireActual("@/features/search/api"),
  search: jest.fn(async () => []),
  hiddenFromSearch: jest.fn(async () => false),
  setHiddenFromSearch: jest.fn(async () => undefined),
}));

const api = jest.requireMock("@/features/search/api");
const community = jest.requireMock("@/features/community/api");
const catalogue = jest.requireMock("@/features/submissions/catalogue-api");

const result = (category: string, id: string, title: string, subtitle: string | null = null, body: string | null = null) => ({
  category,
  id,
  title,
  subtitle,
  body,
});

const post: PostCard = {
  id: "p1",
  accountId: "ana",
  authorName: "Ana Pop",
  authorKind: null,
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-01T10:00:00Z",
  body: "Am terminat capitolul trei.",
  workId: null,
  workTitle: null,
  images: [],
  reactions: {},
  myReaction: null,
  commentCount: 0,
  reshareOf: null,
  source: null,
};

async function openAs(author: boolean, initialUrl = "/discover") {
  const user = mockSupabase.addVerifiedUser("person@example.test", "correct-horse-1", "en");
  user.authorEnabled = author;
  mockSupabase.signInAs(user.email);
  await renderRouter("./src/app", { initialUrl });
}

async function type(text: string) {
  await fireEvent.changeText(await screen.findByLabelText("Search"), text);
  await act(() => jest.advanceTimersByTime(400));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDeviceStorage.clear();
  mockDeviceStorage.set("lisette.locale", "en");
  mockSupabase = createFakeSupabase();
});

describe("Discover", () => {
  test("opens on everyone's posts", async () => {
    community.feedPage.mockResolvedValue([post]);
    await openAs(false);

    expect(await screen.findByText("Am terminat capitolul trei.")).toBeOnTheScreen();
    expect(community.feedPage).toHaveBeenCalledWith(undefined, "everyone", undefined);
    expect(screen.getByRole("button", { name: "Posts", selected: true })).toBeOnTheScreen();
  });

  test("a reader gets no Calls pill; a writer does", async () => {
    await openAs(false);
    expect(await screen.findByRole("button", { name: "Readers" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Calls" })).toBeNull();
  });

  test("a writer's Calls pill browses open calls before any search", async () => {
    await openAs(true);
    await fireEvent.press(await screen.findByRole("button", { name: "Calls" }));

    await waitFor(() => expect(catalogue.listOpenCalls).toHaveBeenCalled());
  });

  test("the Books pill lists books before anything is typed", async () => {
    api.search.mockResolvedValueOnce([result("work", "b1", "Gara de la miezul nopții")]);
    await openAs(false);
    await fireEvent.press(await screen.findByRole("button", { name: "Books" }));

    expect(await screen.findByText("Gara de la miezul nopții")).toBeOnTheScreen();
    expect(api.search).toHaveBeenCalledWith("", ["work"], 50, 0);
  });

  test("the Writers pill lists people before anything is typed, then narrow them as the person types", async () => {
    api.search
      .mockResolvedValueOnce([result("author", "a1", "Ana Pop")])
      .mockResolvedValueOnce([result("author", "a2", "Dan Ionescu")]);
    await openAs(false);
    await fireEvent.press(await screen.findByRole("button", { name: "Writers" }));

    expect(await screen.findByRole("button", { name: /^Ana Pop/ })).toBeOnTheScreen();
    expect(api.search).toHaveBeenCalledWith("", ["author"], 50, 0);

    await type("dan");
    expect(await screen.findByRole("button", { name: /^Dan Ionescu/ })).toBeOnTheScreen();
    expect(api.search).toHaveBeenCalledWith("dan", ["author"], 50, 0);
    expect(screen.queryByRole("button", { name: /^Ana Pop/ })).toBeNull();
  });

  test("a reader's Publications pill lists publications before anything is typed", async () => {
    await openAs(false);
    await fireEvent.press(await screen.findByRole("button", { name: "Publications" }));

    await waitFor(() => expect(api.search).toHaveBeenCalledWith("", ["publisher"], 50, 0));
  });

  test("searching posts narrows everyone's posts; one letter does not search", async () => {
    await openAs(false);
    await type("a");
    expect(community.feedPage).not.toHaveBeenCalledWith(undefined, "everyone", "a");

    await type("  capitol ");
    await waitFor(() => expect(community.feedPage).toHaveBeenLastCalledWith(undefined, "everyone", "capitol"));
    expect(api.search).not.toHaveBeenCalled();
  });

  test("another pill searches only its own category, and a result opens its page", async () => {
    // The first answer is the list shown before anything is typed.
    api.search.mockResolvedValueOnce([]).mockResolvedValueOnce([result("author", "a1", "Ana Pop")]);
    await openAs(false);
    await fireEvent.press(await screen.findByRole("button", { name: "Writers" }));
    await type("ana");

    await fireEvent.press(await screen.findByRole("button", { name: /^Ana Pop/ }));
    expect(api.search).toHaveBeenCalledWith("ana", ["author"], 50, 0);
    expect(screen).toHavePathname("/account/a1");
  });

  test("a writer finds calls, and a call opens its page", async () => {
    api.search.mockResolvedValueOnce([result("call", "c1", "Concurs de debut", "Editura Pagina Albă")]);
    await openAs(true);
    await fireEvent.press(await screen.findByRole("button", { name: "Calls" }));
    await type("concurs");

    await fireEvent.press(await screen.findByRole("button", { name: /^Concurs de debut/ }));
    expect(api.search).toHaveBeenCalledWith("concurs", ["call"], 50, 0);
    expect(screen).toHavePathname("/open-call/c1");
  });

  test("says when nothing was found, and when the search failed", async () => {
    await openAs(false);
    await fireEvent.press(await screen.findByRole("button", { name: "Books" }));
    await type("xyz");
    expect(await screen.findByText("Nothing found for “xyz”.")).toBeOnTheScreen();

    api.search.mockRejectedValueOnce(new Error("offline"));
    await type("xyzw");
    expect(await screen.findByText("You seem to be offline. Check your connection and try again.")).toBeOnTheScreen();
  });
});

describe("hiding from search", () => {
  test("a person turns it on in Settings", async () => {
    await openAs(false, "/settings");

    const toggle = await screen.findByRole("switch", { name: "Don't show me in search" });
    await fireEvent(toggle, "valueChange", true);
    await waitFor(() => expect(api.setHiddenFromSearch).toHaveBeenCalledWith(expect.any(String), true));
  });
});
