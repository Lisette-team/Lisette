import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";

import type { PostCard } from "@/features/community/api";
import type { ExcerptPatterns, ReadingContext } from "@/features/patterns/api";

import { createFakeSupabase, type FakeSupabase } from "./helpers/fake-supabase";

// Screens of 03.5. What may be stored and who may read it is decided in the database
// (patterns_are_opt_in_and_aggregate.test.sql); these tests check what the screens send and show.
const mockDeviceStorage = new Map<string, string>();
let mockSupabase: FakeSupabase;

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
jest.mock("@/features/manuscripts/pdf-reader", () => ({ PdfReader: () => null }));
jest.mock("@/ui/launch-video", () => ({ LaunchVideo: () => null }));
jest.mock("@/features/community/api", () => ({
  ...jest.requireActual("@/features/community/api"),
  getPost: jest.fn(),
  getComments: jest.fn(),
  isFollowing: jest.fn(),
}));
jest.mock("@/features/patterns/api", () => ({
  getReadingContext: jest.fn(),
  getConsent: jest.fn(),
  setConsent: jest.fn(),
  recordSession: jest.fn(),
  getPatterns: jest.fn(),
  sharePatterns: jest.fn(),
}));
jest.mock("@/features/submissions/catalogue-api", () => ({
  ...jest.requireActual("@/features/submissions/catalogue-api"),
  listPublications: jest.fn(),
}));
// The microphone source (expo-audio's AudioStream on the phone) is replaced here.
let mockNoiseSupported = true;
jest.mock("@/features/patterns/noise-source", () => ({
  get noiseSupported() {
    return mockNoiseSupported;
  },
  requestMicrophone: jest.fn(),
  microphoneGranted: jest.fn(),
  startNoiseBuffers: jest.fn(),
}));
// Every paragraph sits at the top of the window, so the first one is at the reading line.
jest.mock("@/features/patterns/measure", () => ({
  measureInWindow: (_view: unknown, callback: (y: number, height: number) => void) => callback(0, 400),
}));

const community = jest.requireMock("@/features/community/api") as Record<string, jest.Mock>;
const patterns = jest.requireMock("@/features/patterns/api") as Record<string, jest.Mock>;
const mic = jest.requireMock("@/features/patterns/noise-source") as Record<string, jest.Mock>;
const catalogue = jest.requireMock("@/features/submissions/catalogue-api") as Record<string, jest.Mock>;

const BODY = "<p>My note</p><blockquote><p>First paragraph</p><p>Second paragraph</p></blockquote>";

function excerpt(overrides: Partial<PostCard> = {}): PostCard {
  return {
    id: "ex1",
    accountId: "ana",
    authorName: "Ana",
    authorKind: null,
    createdAt: "2026-11-10T10:00:00Z",
    updatedAt: "2026-11-10T10:00:00Z",
    body: BODY,
    shareKind: "excerpt",
    workId: "w1",
    workTitle: "Primele pagini",
    images: [],
    reactions: {},
    myReaction: null,
    commentCount: 0,
    reshareOf: null,
    source: null,
    ...overrides,
  };
}

function context(overrides: Partial<ReadingContext> = {}): ReadingContext {
  return {
    recordable: true,
    consent: "standard",
    noiseAllowed: false,
    canSeePatterns: false,
    textVersionId: "tv1",
    body: BODY,
    ...overrides,
  };
}

function aggregate(overrides: Partial<ExcerptPatterns> = {}): ExcerptPatterns {
  return {
    textVersionId: "tv1",
    body: BODY,
    belowThreshold: false,
    readers: 34,
    segments: [
      { segment: 0, shade: 1, reread: 0, stopped: 0 },
      { segment: 1, shade: 3, reread: 0.4, stopped: 0 },
      { segment: 2, shade: 2, reread: 0, stopped: 0.3 },
    ],
    context: { motion: { still: 0.72, moving: 0.28 }, noise: null },
    shares: [{ publisherId: "pub1", name: "Editura Malul de Argint", sharedAt: "2026-11-12T10:00:00Z" }],
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDeviceStorage.clear();
  mockDeviceStorage.set("lisette.locale", "en");
  mockSupabase = createFakeSupabase();
  community.getPost.mockResolvedValue(excerpt());
  community.getComments.mockResolvedValue([]);
  community.isFollowing.mockResolvedValue(false);
  patterns.getReadingContext.mockResolvedValue(context());
  patterns.setConsent.mockResolvedValue(undefined);
  patterns.recordSession.mockResolvedValue(true);
  patterns.getPatterns.mockResolvedValue(aggregate());
  patterns.sharePatterns.mockResolvedValue(undefined);
  patterns.getConsent.mockResolvedValue(null);
  catalogue.listPublications.mockResolvedValue([]);
  mockNoiseSupported = true;
  mic.requestMicrophone.mockResolvedValue(true);
  mic.microphoneGranted.mockResolvedValue(true);
  mic.startNoiseBuffers.mockReturnValue(null);
});

function signedIn(initialUrl: string) {
  const user = mockSupabase.addVerifiedUser("reader@example.test", "correct-horse-1", "en");
  mockSupabase.signInAs(user.email);
  return renderRouter("./src/app", { initialUrl });
}

describe("S-53 excerpt reader", () => {
  test("first open asks once; nothing is recorded before the reader says yes", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    await signedIn("/post/ex1");

    expect(await screen.findByText("Share your reading patterns with authors?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("radio", { name: "Also when few people read" }));
    await fireEvent.press(screen.getByRole("button", { name: "Yes, share" }));

    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("no_threshold", false));
    expect(mic.requestMicrophone).not.toHaveBeenCalled();
    expect(patterns.recordSession).not.toHaveBeenCalled();
  });

  test("ticking the noise level asks Android for the microphone; a refusal still shares position", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    mic.requestMicrophone.mockResolvedValue(false);
    await signedIn("/post/ex1");

    await fireEvent.press(await screen.findByRole("checkbox", { name: "Include the noise level around me" }));
    await fireEvent.press(screen.getByRole("button", { name: "Yes, share" }));

    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("standard", false));
    expect(mic.requestMicrophone).toHaveBeenCalledTimes(1);
  });

  test("the noise switch is not offered where there is no microphone source", async () => {
    mockNoiseSupported = false;
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    await signedIn("/post/ex1");

    expect(await screen.findByText("Share your reading patterns with authors?")).toBeOnTheScreen();
    expect(screen.queryByRole("checkbox", { name: "Include the noise level around me" })).toBeNull();
  });

  test("no, thanks is saved as off so the question is not asked again", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    await signedIn("/post/ex1");

    await fireEvent.press(await screen.findByRole("button", { name: "No, thanks" }));
    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("off", false));
  });

  test("an opted-in reader sends one session of paragraph times when leaving, with no noise", async () => {
    jest.useFakeTimers();
    try {
      const app = await signedIn("/post/ex1");
      expect(await screen.findByText("First paragraph")).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      await act(async () => {
        app.unmount();
      });

      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      const [excerptId, versionId, payload, ctx] = patterns.recordSession.mock.calls[0];
      expect([excerptId, versionId]).toEqual(["ex1", "tv1"]);
      expect(payload.segments[0]).toEqual(expect.objectContaining({ segment: 0, revisits: 0 }));
      expect(payload.segments[0].ms).toBeGreaterThanOrEqual(3000);
      expect(payload.stopSegment).toBe(0);
      expect(ctx).toEqual({ motion: null, noise: null });
      expect(mic.startNoiseBuffers).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("with the noise level allowed, the session carries the reduced level and the microphone is released", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ noiseAllowed: true }));
    const stop = jest.fn();
    mic.startNoiseBuffers.mockImplementation((onBuffer: (buffer: Float32Array, rate: number) => void) => {
      // Two seconds of loud sound, in memory only.
      onBuffer(Float32Array.from({ length: 100 }, (_, i) => (i % 2 ? 0.5 : -0.5)), 100);
      onBuffer(Float32Array.from({ length: 100 }, (_, i) => (i % 2 ? 0.5 : -0.5)), 100);
      return stop;
    });
    jest.useFakeTimers();
    try {
      const app = await signedIn("/post/ex1");
      expect(await screen.findByText("First paragraph")).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(2000);
      });
      await act(async () => {
        app.unmount();
      });

      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      expect(patterns.recordSession.mock.calls[0][3]).toEqual({ motion: null, noise: "loud" });
      expect(stop).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  test("a refused microphone keeps recording position with noise empty", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ noiseAllowed: true }));
    mic.microphoneGranted.mockResolvedValue(false);
    jest.useFakeTimers();
    try {
      const app = await signedIn("/post/ex1");
      expect(await screen.findByText("First paragraph")).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(2000);
      });
      await act(async () => {
        app.unmount();
      });

      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      expect(patterns.recordSession.mock.calls[0][3]).toEqual({ motion: null, noise: null });
      expect(mic.startNoiseBuffers).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("a reader who said no is never recorded", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: "off" }));
    const app = await signedIn("/post/ex1");
    expect(await screen.findByText("First paragraph")).toBeOnTheScreen();
    await act(async () => {
      app.unmount();
    });
    expect(patterns.recordSession).not.toHaveBeenCalled();
  });

  test("an excerpt that is not recordable shows no question and records nothing", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ recordable: false, consent: null }));
    const app = await signedIn("/post/ex1");
    expect(await screen.findByText("First paragraph")).toBeOnTheScreen();
    expect(screen.queryByText("Share your reading patterns with authors?")).toBeNull();
    await act(async () => {
      app.unmount();
    });
    expect(patterns.recordSession).not.toHaveBeenCalled();
  });

  test("the author opens the patterns from the excerpt", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ recordable: false, canSeePatterns: true }));
    const app = await signedIn("/post/ex1");
    await fireEvent.press(await screen.findByRole("link", { name: "Reading patterns" }));
    await waitFor(() => expect(app.getPathname()).toBe("/patterns/ex1"));
  });
});

describe("S-57 reading patterns", () => {
  test("shows the text with labels, the reader count and coarse context, never readers", async () => {
    await signedIn("/patterns/ex1");

    expect(await screen.findByText("Based on 34 readers who chose to share reading patterns")).toBeOnTheScreen();
    expect(screen.getByText("Readers lingered")).toBeOnTheScreen();
    expect(screen.getByText("Read again")).toBeOnTheScreen();
    expect(screen.getByText("Stopped here")).toBeOnTheScreen();
    expect(screen.getByText("Phone still 72% · On the move 28%")).toBeOnTheScreen();
    expect(screen.getByText("Patterns, not a measure of quality.")).toBeOnTheScreen();
    expect(screen.getByText("less time")).toBeOnTheScreen();
  });

  test("below the threshold there is no shading, only a plain note", async () => {
    patterns.getPatterns.mockResolvedValue(aggregate({ belowThreshold: true, readers: 0, segments: [], context: { motion: null, noise: null } }));
    await signedIn("/patterns/ex1");

    expect(await screen.findByText("Patterns appear once enough readers have chosen to share them.")).toBeOnTheScreen();
    expect(screen.queryByText("Readers lingered")).toBeNull();
    expect(screen.queryByText("less time")).toBeNull();
  });

  test("the author stops and starts sharing with a publication", async () => {
    catalogue.listPublications.mockResolvedValue([
      { id: "pub1", name: "Editura Malul de Argint" },
      { id: "pub2", name: "Revista Vatra" },
    ]);
    await signedIn("/patterns/ex1");

    await fireEvent.press(await screen.findByRole("button", { name: "Stop sharing the patterns with Editura Malul de Argint" }));
    await waitFor(() => expect(patterns.sharePatterns).toHaveBeenCalledWith("ex1", "pub1", false));

    await fireEvent.press(screen.getByRole("button", { name: "Share with a publisher" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Revista Vatra" }));
    await waitFor(() => expect(patterns.sharePatterns).toHaveBeenCalledWith("ex1", "pub2", true));
  });

  test("a publication without a share sees that the patterns are unavailable", async () => {
    patterns.getPatterns.mockRejectedValue({ code: "42501" });
    await signedIn("/patterns/ex1");
    expect(await screen.findByText("This excerpt's reading patterns aren't available to you.")).toBeOnTheScreen();
  });
});

describe("settings", () => {
  test("a reader turns reading patterns off", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false });
    await signedIn("/reading-patterns");

    expect(await screen.findByRole("radio", { name: "Only together with at least 10 readers" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "Don't share" }));
    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("off", false));
  });

  test("a reader turns the noise level on; Android is asked for the microphone", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false });
    await signedIn("/reading-patterns");

    await fireEvent(await screen.findByRole("switch", { name: "Include the noise level around me" }), "valueChange", true);
    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("standard", true));
    expect(mic.requestMicrophone).toHaveBeenCalledTimes(1);
  });

  test("the settings screen links to the consent", async () => {
    const app = await signedIn("/settings");
    await fireEvent.press(await screen.findByRole("button", { name: "Share reading patterns with authors" }));
    await waitFor(() => expect(app.getPathname()).toBe("/reading-patterns"));
  });
});
