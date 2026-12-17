import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";

import type { PostCard } from "@/features/community/api";
import type { ReadingContext, SharePatterns } from "@/features/patterns/api";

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
  setCameraConsent: jest.fn(),
  recordSession: jest.fn(),
  getPatterns: jest.fn(),
  sharePatterns: jest.fn(),
  ensureBetaText: jest.fn(),
  sharesWithReadings: jest.fn(async () => []),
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
// The platform decides whether reading is recorded: the phone app, never the web.
let mockPhoneApp = true;
jest.mock("@/features/patterns/platform", () => ({
  recordsReading: () => mockPhoneApp,
}));
// The camera pipeline (vision-camera, face models) is native only; the reader's gaze hook is replaced here
// and each test sets what it reports. `mockGazeSupported` stands for the Android phone app's development build.
let mockGazeSupported = false;
jest.mock("@/features/gaze/support", () => ({
  get gazeSupported() {
    return mockGazeSupported;
  },
}));
const mockGaze = {
  camera: null as null,
  checkView: null as unknown,
  face: jest.fn((): boolean | null => null),
  setBoxes: jest.fn(),
  takeDwell: jest.fn((): Record<number, number> => ({})),
  peekDwell: jest.fn((): Record<number, number> => ({})),
  gazeRun: jest.fn((): { segment: number; ms: number } | null => null),
  follow: jest.fn(),
  running: false,
  missingOrientation: false,
  checkFailed: false,
  recalibrate: jest.fn(),
  readWithoutCamera: jest.fn(),
  nudge: jest.fn(),
};
const mockCalibration = jest.fn();
jest.mock("@/features/gaze/calibration-open", () => ({ resolveCalibrationFor: (...args: unknown[]) => mockCalibration(...args) }));
// Views have no layout in tests: the Next button reports it sits near the bottom of the window.
jest.mock("@/features/gaze/part-boxes", () => ({
  ...jest.requireActual("@/features/gaze/part-boxes"),
  measureCentre: (view: unknown, _windowHeight: number, done: (y: number) => void) => view && done(0.93),
}));
jest.mock("react-native-vision-camera", () => ({ VisionCamera: { requestCameraPermission: async () => true } }), { virtual: true });
const mockGazeEnabled: boolean[] = [];
jest.mock("@/features/gaze/use-reading-gaze", () => ({
  useReadingGaze: (enabled: boolean) => {
    mockGazeEnabled.push(enabled);
    return mockGaze;
  },
}));
// The motion source (expo-sensors on the phone) is replaced here.
jest.mock("@/features/patterns/motion-source", () => ({ startMotionSamples: jest.fn() }));

const community = jest.requireMock("@/features/community/api") as Record<string, jest.Mock>;
const patterns = jest.requireMock("@/features/patterns/api") as Record<string, jest.Mock>;
const mic = jest.requireMock("@/features/patterns/noise-source") as Record<string, jest.Mock>;
const motionSource = jest.requireMock("@/features/patterns/motion-source") as Record<string, jest.Mock>;
const catalogue = jest.requireMock("@/features/submissions/catalogue-api") as Record<string, jest.Mock>;

const BODY = "<p>My note</p><blockquote><p>First paragraph</p><p>Second paragraph</p></blockquote>";
// Twelve long paragraphs: more than one page on any phone.
const LONG = `<blockquote>${Array.from({ length: 12 }, (_, i) => `<p>Paragraph ${i} ${"word ".repeat(70)}</p>`).join("")}</blockquote>`;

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
    cameraAllowed: null,
    canSeePatterns: false,
    hasText: true,
    body: BODY,
    ...overrides,
  };
}

function aggregate(overrides: Partial<SharePatterns> = {}): SharePatterns {
  return {
    title: "Primele pagini",
    pageRanges: [[3, 5]],
    body: BODY,
    belowThreshold: false,
    readers: 34,
    segments: [
      { segment: 0, linger: 0, reread: 0, stop: 0, uncertain: false },
      { segment: 1, linger: 4, reread: 3, stop: 0, uncertain: false },
      { segment: 2, linger: 2, reread: 0, stop: 4, uncertain: true },
    ],
    context: { motion: { still: 0.72, moving: 0.28 }, noise: null },
    filter: "all",
    filters: ["all", "quiet", "still"],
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
  mockPhoneApp = true;
  motionSource.startMotionSamples.mockReturnValue(null);
  patterns.setCameraConsent.mockResolvedValue(undefined);
  mockGazeSupported = false;
  mockGazeEnabled.length = 0;
  mockCalibration.mockReset();
  mockCalibration.mockResolvedValue(null);
  Object.assign(mockGaze, { running: false, missingOrientation: false, checkFailed: false, checkView: null });
  mockGaze.face.mockReturnValue(null);
  mockGaze.takeDwell.mockReturnValue({});
});

function signedIn(initialUrl: string) {
  const user = mockSupabase.addVerifiedUser("reader@example.test", "correct-horse-1", "en");
  mockSupabase.signInAs(user.email);
  return renderRouter("./src/app", { initialUrl });
}

// The first render loads the whole router; on a busy machine (Metro, Docker running) it can pass 5 s.
jest.setTimeout(20_000);

describe("S-59 beta text reader", () => {
  test("first open asks once; nothing is recorded before the reader says yes", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    await signedIn("/beta-read/s1/read");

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
    await signedIn("/beta-read/s1/read");

    await fireEvent.press(await screen.findByRole("checkbox", { name: "Include the noise level around me" }));
    await fireEvent.press(screen.getByRole("button", { name: "Yes, share" }));

    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("standard", false));
    expect(mic.requestMicrophone).toHaveBeenCalledTimes(1);
  });

  test("the noise switch is not offered where there is no microphone source", async () => {
    mockNoiseSupported = false;
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    await signedIn("/beta-read/s1/read");

    expect(await screen.findByText("Share your reading patterns with authors?")).toBeOnTheScreen();
    expect(screen.queryByRole("checkbox", { name: "Include the noise level around me" })).toBeNull();
  });

  test("no, thanks is saved as off so the question is not asked again", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    await signedIn("/beta-read/s1/read");

    await fireEvent.press(await screen.findByRole("button", { name: "No, thanks" }));
    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("off", false));
  });

  test("an opted-in reader on Android sends one paged session with hashes when leaving, with no noise", async () => {
    jest.useFakeTimers();
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(6000);
      });
      await act(async () => {
        app.unmount();
      });

      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      const [shareId, payload] = patterns.recordSession.mock.calls[0];
      expect(shareId).toBe("s1");
      expect(payload.pages[0].page).toBe(0);
      expect(payload.pages[0].noise).toBeNull();
      expect(payload.pages[0].segments[0]).toEqual(expect.objectContaining({ segment: 0, revisits: 0, hash: expect.stringMatching(/^[0-9a-f]{64}$/) }));
      const credited = payload.pages.flatMap((page: any) => page.segments).reduce((sum: number, part: any) => sum + part.ms, 0);
      expect(credited).toBeGreaterThanOrEqual(5000);
      expect(payload.stopSegment).toBeNull();
      expect(mic.startNoiseBuffers).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("on the web the same reader shows, with no question and no recording", async () => {
    mockPhoneApp = false;
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    jest.useFakeTimers();
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Next page" })).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(8000);
      });
      expect(screen.queryByText("Share your reading patterns with authors?")).toBeNull();
      await act(async () => {
        app.unmount();
      });
      expect(patterns.recordSession).not.toHaveBeenCalled();
      expect(patterns.setConsent).not.toHaveBeenCalled();
      expect(mic.startNoiseBuffers).not.toHaveBeenCalled();
      expect(motionSource.startMotionSamples).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("while the excerpt loads the reader shows only a loading sign, never the post in another layout", async () => {
    patterns.getReadingContext.mockReturnValue(new Promise(() => undefined));
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByLabelText("Loading")).toBeOnTheScreen();
    expect(screen.queryByText(/First paragraph/)).toBeNull();
  });

  test("the pages stay hidden until their lines are measured, so the text never jumps, and show within 1.5 s", async () => {
    jest.useFakeTimers();
    try {
      await signedIn("/beta-read/s1/read");
      const page = await screen.findByTestId("reader-page");
      const { StyleSheet } = jest.requireActual("react-native") as typeof import("react-native");
      const opacity = () => StyleSheet.flatten(page.parent?.props.style)?.opacity;
      expect(opacity()).toBe(0);
      await act(async () => void jest.advanceTimersByTime(1500));
      expect(opacity()).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  // The pages' text comes with the reading context, so a failed load offers to try again.
  test("pages whose reading context cannot load offer to try again", async () => {
    patterns.getReadingContext.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(context());
    await signedIn("/beta-read/s1/read");
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(patterns.recordSession).not.toHaveBeenCalled();
  });

  test("pages turn by the buttons and the last page has no next", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ recordable: false, body: LONG }));
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/Paragraph 0 /)).toBeOnTheScreen();
    expect(screen.queryByText(/Paragraph 11 /)).toBeNull();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByText(/^Page 1 of \d+$/)).toBeOnTheScreen();

    for (let i = 0; i < 20; i += 1) {
      const next = screen.getByRole("button", { name: "Next page" });
      if (next.props.accessibilityState?.disabled) break;
      await fireEvent.press(next);
    }
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(screen.getByText(/Paragraph 11 /)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeEnabled();
  });

  test("going back to a page is a reread in the session", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ body: LONG }));
    jest.useFakeTimers();
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/Paragraph 0 /)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      await fireEvent.press(screen.getByRole("button", { name: "Next page" }));
      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      await fireEvent.press(screen.getByRole("button", { name: "Previous page" }));
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      await act(async () => {
        app.unmount();
      });
      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      const payload = patterns.recordSession.mock.calls[0][1];
      expect(payload.pages.length).toBeGreaterThanOrEqual(2);
      expect(payload.pages[0].segments.some((part: any) => part.revisits === 1)).toBe(true);
      expect(payload.stopSegment).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test("a phone lying face down pauses the time: nothing is sent", async () => {
    motionSource.startMotionSamples.mockImplementation((onSample: (s: { x: number; y: number; z: number }) => void) => {
      for (let i = 0; i < 10; i += 1) onSample({ x: 0, y: 0, z: -1 });
      return jest.fn();
    });
    jest.useFakeTimers();
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(10000);
      });
      await act(async () => {
        app.unmount();
      });
      expect(patterns.recordSession).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("with the noise level allowed, each page carries the reduced level and the microphone is released", async () => {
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
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(6000);
      });
      await act(async () => {
        app.unmount();
      });

      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      expect(patterns.recordSession.mock.calls[0][1].pages[0].noise).toBe("loud");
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
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(6000);
      });
      await act(async () => {
        app.unmount();
      });

      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      expect(patterns.recordSession.mock.calls[0][1].pages[0].noise).toBeNull();
      expect(mic.startNoiseBuffers).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("a reader who said no is never recorded", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: "off" }));
    jest.useFakeTimers();
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(8000);
      });
      await act(async () => {
        app.unmount();
      });
      expect(patterns.recordSession).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("an excerpt that is not recordable shows no question and records nothing", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ recordable: false, consent: null }));
    jest.useFakeTimers();
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
      expect(screen.queryByText("Share your reading patterns with authors?")).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(8000);
      });
      await act(async () => {
        app.unmount();
      });
      expect(patterns.recordSession).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  // The thread is hidden from screen readers, so the queries include hidden elements.
  test("the reading thread shows only while recording", async () => {
    const app = await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    const parts = screen.getAllByTestId(/^segment-\d+$/).length;
    expect(parts).toBeGreaterThan(0);
    expect(screen.getAllByTestId("reader-thread", { includeHiddenElements: true })).toHaveLength(parts);
    await act(async () => {
      app.unmount();
    });

    mockPhoneApp = false;
    const web = await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(screen.queryAllByTestId("reader-thread", { includeHiddenElements: true })).toHaveLength(0);
    await act(async () => {
      web.unmount();
    });

    mockPhoneApp = true;
    patterns.getReadingContext.mockResolvedValue(context({ consent: "off" }));
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(screen.queryAllByTestId("reader-thread", { includeHiddenElements: true })).toHaveLength(0);
  });

  test("the thread note is in the consent sheet and settings", async () => {
    const note = "A thin gold line at the edge of the page shows the reading time being counted.";
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    const app = await signedIn("/beta-read/s1/read");
    expect(await screen.findByText("Share your reading patterns with authors?")).toBeOnTheScreen();
    expect(screen.getByText(note)).toBeOnTheScreen();
    await act(async () => {
      app.unmount();
    });

    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false });
    await signedIn("/reading-patterns");
    expect(await screen.findByText(note)).toBeOnTheScreen();
  });

  test("pages that are not prepared yet are extracted once, then read", async () => {
    patterns.getReadingContext.mockResolvedValueOnce(context({ hasText: null, body: null })).mockResolvedValue(context());
    patterns.ensureBetaText.mockResolvedValue(true);
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(patterns.ensureBetaText).toHaveBeenCalledWith("s1");
  });

  test("scanned pages have no text: the PDF tab opens", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ hasText: false, body: null }));
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByRole("tab", { name: "PDF" })).toBeSelected();
    expect(patterns.recordSession).not.toHaveBeenCalled();
  });
});

describe("S-59 beta text reader with the front camera", () => {
  const TWO = "<blockquote><p>Alpha beta gamma delta</p><p>Epsilon zeta eta theta</p></blockquote>";
  const cameraQuestion = "Read with the front camera";

  async function readFor(ms: number) {
    jest.useFakeTimers();
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/Alpha beta/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
      await act(async () => {
        app.unmount();
      });
      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
    } finally {
      jest.useRealTimers();
    }
    return patterns.recordSession.mock.calls[0];
  }
  const msOf = (payload: any, segment: number) =>
    payload.pages.flatMap((page: any) => page.segments).find((part: any) => part.segment === segment).ms;

  test("a recording reader with no camera answer is asked, on Android only", async () => {
    mockGazeSupported = true;
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(cameraQuestion)).toBeOnTheScreen();
  });

  test("the camera question is not asked again once answered, nor where the camera pipeline is missing", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: false }));
    const app = await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(screen.queryByText(cameraQuestion)).toBeNull();
    await act(async () => {
      app.unmount();
    });

    mockGazeSupported = false;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: null }));
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(screen.queryByText(cameraQuestion)).toBeNull();
  });

  test("the camera question is not asked before the reading consent says record", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ consent: "off" }));
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(screen.queryByText(cameraQuestion)).toBeNull();
  });

  test("no, thanks saves false", async () => {
    mockGazeSupported = true;
    await signedIn("/beta-read/s1/read");
    await fireEvent.press(await screen.findByRole("button", { name: "No, thanks" }));
    await waitFor(() => expect(patterns.setCameraConsent).toHaveBeenCalledWith(false));
  });

  test("the gaze hook is switched on only with a recording, support and a yes", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true }));
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(mockGazeEnabled).toContain(true);
  });

  test("the camera's dwell shapes the paragraph split, and the session says the camera was used", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { running: true });
    mockGaze.face.mockReturnValue(true);
    // The first take is the session start discarding anything older.
    mockGaze.takeDwell.mockReturnValueOnce({}).mockReturnValueOnce({ 0: 5400, 1: 600 });
    const [, payload, usedCamera] = await readFor(6000);

    expect(usedCamera).toBe(true);
    const first = msOf(payload, 0);
    const second = msOf(payload, 1);
    expect(first / (first + second)).toBeGreaterThan(0.85);
    expect(first / (first + second)).toBeLessThan(0.95);
  });

  test("with the camera running, the reading thread asks where the gaze rests, to jump ahead", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { running: true });
    mockGaze.face.mockReturnValue(true);
    await readFor(6000);
    expect(mockGaze.gazeRun).toHaveBeenCalled();
  });

  test("with the camera running, the thread tells the gaze which paragraph it is on, so a slow slide is followed", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { running: true });
    mockGaze.face.mockReturnValue(true);
    await readFor(6000);
    expect(mockGaze.follow).toHaveBeenCalledWith(0);
  });

  test("without the camera running, the reading thread keeps the reader's pace", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    mockGaze.gazeRun.mockClear();
    await readFor(6000);
    expect(mockGaze.gazeRun).not.toHaveBeenCalled();
  });

  test("no usable dwell: the page splits by words as before, and the camera still counts as used", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { running: true });
    mockGaze.face.mockReturnValue(true);
    const [, payload, usedCamera] = await readFor(6000);

    expect(usedCamera).toBe(true);
    expect(Math.abs(msOf(payload, 0) - msOf(payload, 1))).toBeLessThanOrEqual(1);
  });

  test("time stops counting while the face is missing", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { running: true });
    mockGaze.face.mockReturnValue(false);
    jest.useFakeTimers();
    let credited = 0;
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/Alpha beta/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      mockGaze.face.mockReturnValue(true);
      await act(async () => {
        jest.advanceTimersByTime(6000);
      });
      await act(async () => {
        app.unmount();
      });
      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      const payload = patterns.recordSession.mock.calls[0][1];
      credited = payload.pages.flatMap((page: any) => page.segments).reduce((sum: number, part: any) => sum + part.ms, 0);
    } finally {
      jest.useRealTimers();
    }
    // Ten seconds passed, four of them with no face.
    expect(credited).toBeGreaterThanOrEqual(5000);
    expect(credited).toBeLessThanOrEqual(7000);
  });

  test("a rotated device with no calibration reads by words, shows a quiet link and opens nothing by itself", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { running: false, missingOrientation: true });
    jest.useFakeTimers();
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByRole("link", { name: "Calibrate for this position" })).toBeOnTheScreen();
      expect(screen.queryByText(cameraQuestion)).toBeNull();
      expect(app.getPathname()).toBe("/beta-read/s1/read");
      await act(async () => {
        jest.advanceTimersByTime(6000);
      });
      await act(async () => {
        app.unmount();
      });
      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
    } finally {
      jest.useRealTimers();
    }
    const [, payload, usedCamera] = patterns.recordSession.mock.calls[0];
    expect(usedCamera).toBe(false);
    expect(Math.abs(msOf(payload, 0) - msOf(payload, 1))).toBeLessThanOrEqual(1);
  });

  test("consent withdrawn in settings while the excerpt stays open stops the camera and removes the link", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { running: false, missingOrientation: true });
    mockDeviceStorage.set("gaze.calibration.portrait", "{}");
    const app = await signedIn("/beta-read/s1/read");
    expect(await screen.findByRole("link", { name: "Calibrate for this position" })).toBeOnTheScreen();
    expect(mockGazeEnabled[mockGazeEnabled.length - 1]).toBe(true);

    // The reader withdraws elsewhere, then comes back to the open excerpt.
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: false, body: TWO }));
    await act(async () => router.push("/reading-patterns"));
    await waitFor(() => expect(app.getPathname()).toBe("/reading-patterns"));
    // While away the camera is off and stays off until consent is read again.
    expect(mockGazeEnabled[mockGazeEnabled.length - 1]).toBe(false);
    await act(async () => router.back());
    await waitFor(() => expect(app.getPathname()).toBe("/beta-read/s1/read"));
    await waitFor(() => expect(patterns.getReadingContext).toHaveBeenCalledTimes(2));
    expect(mockGazeEnabled[mockGazeEnabled.length - 1]).toBe(false);
    expect(screen.queryByRole("link", { name: "Calibrate for this position" })).toBeNull();
    expect(mockCalibration).not.toHaveBeenCalled();
    // Nothing stays on the phone for a reader who has not said yes.
    await waitFor(() => expect(mockDeviceStorage.has("gaze.calibration.portrait")).toBe(false));
  });

  test("the camera waits for consent to be read again when the excerpt comes back in front, and a failed read keeps it off", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    const app = await signedIn("/beta-read/s1/read");
    await waitFor(() => expect(mockGazeEnabled[mockGazeEnabled.length - 1]).toBe(true));
    patterns.getReadingContext.mockRejectedValue(new Error("offline"));
    await act(async () => router.push("/reading-patterns"));
    await act(async () => router.back());
    await waitFor(() => expect(patterns.getReadingContext).toHaveBeenCalledTimes(2));
    expect(mockGazeEnabled[mockGazeEnabled.length - 1]).toBe(false);
  });

  test("a calibration left on the phone is deleted when the reader has not said yes to the camera", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: false, body: TWO }));
    mockDeviceStorage.set("gaze.calibration.portrait", "{}");
    mockDeviceStorage.set("gaze.calibration.landscape", "{}");
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/Alpha beta/)).toBeOnTheScreen();
    await waitFor(() => expect(mockDeviceStorage.has("gaze.calibration.portrait")).toBe(false));
    expect(mockDeviceStorage.has("gaze.calibration.landscape")).toBe(false);
  });

  test("a calibration is kept while the camera is allowed", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    mockDeviceStorage.set("gaze.calibration.portrait", "{}");
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/Alpha beta/)).toBeOnTheScreen();
    expect(mockDeviceStorage.has("gaze.calibration.portrait")).toBe(true);
  });

  test("yes closes the sheet before the calibration opens, and a failed calibration keeps the saved yes", async () => {
    mockGazeSupported = true;
    let fail: (reason: Error) => void = () => undefined;
    mockCalibration.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    await signedIn("/beta-read/s1/read");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "I am at least 16" }));
    await fireEvent.press(screen.getByRole("button", { name: "Yes, use the camera" }));

    await waitFor(() => expect(mockCalibration).toHaveBeenCalledWith("full"));
    expect(patterns.setCameraConsent).toHaveBeenCalledWith(true);
    expect(screen.queryByText(cameraQuestion)).toBeNull();
    await act(async () => fail(new Error("camera failed")));
    // Still allowed: the hook is on, and the sheet does not come back.
    expect(mockGazeEnabled[mockGazeEnabled.length - 1]).toBe(true);
    expect(screen.queryByText(cameraQuestion)).toBeNull();
  });

  test("the session start throws away dwell kept from before", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { running: true });
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText(/Alpha beta/)).toBeOnTheScreen();
    expect(mockGaze.takeDwell).toHaveBeenCalled();
  });

  test("pressing Next with the camera running tells the camera where the button is; going back does not", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: LONG }));
    Object.assign(mockGaze, { running: true });
    await signedIn("/beta-read/s1/read");
    await fireEvent.press(await screen.findByRole("button", { name: "Next page" }));
    expect(mockGaze.nudge).toHaveBeenCalledTimes(1);
    expect(mockGaze.nudge).toHaveBeenCalledWith(0.93);
    await fireEvent.press(screen.getByRole("button", { name: "Previous page" }));
    expect(mockGaze.nudge).toHaveBeenCalledTimes(1);
  });

  test("the quick calibration shows over the reader, with no screen opened for it", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    const { Text } = jest.requireActual("react-native") as typeof import("react-native");
    Object.assign(mockGaze, { checkView: <Text>quick calibration</Text> });
    await signedIn("/beta-read/s1/read");
    expect(await screen.findByText("quick calibration")).toBeOnTheScreen();
    expect(mockCalibration).not.toHaveBeenCalled();
  });

  // Reported 2026-12-17: the thread opened with its first paragraphs full after the quick calibration.
  test("time stops counting while the quick calibration covers the page", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    const { Text } = jest.requireActual("react-native") as typeof import("react-native");
    Object.assign(mockGaze, { checkView: <Text>quick calibration</Text> });
    jest.useFakeTimers();
    let credited = 0;
    try {
      const app = await signedIn("/beta-read/s1/read");
      expect(await screen.findByText(/Alpha beta/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      Object.assign(mockGaze, { checkView: null, running: true });
      mockGaze.face.mockReturnValue(true);
      await act(async () => {
        jest.advanceTimersByTime(6000);
      });
      await act(async () => {
        app.unmount();
      });
      await waitFor(() => expect(patterns.recordSession).toHaveBeenCalledTimes(1));
      const payload = patterns.recordSession.mock.calls[0][1];
      credited = payload.pages.flatMap((page: any) => page.segments).reduce((sum: number, part: any) => sum + part.ms, 0);
    } finally {
      jest.useRealTimers();
    }
    expect(credited).toBeGreaterThanOrEqual(5000);
    expect(credited).toBeLessThanOrEqual(7000);
  });

  test("a failed check offers calibrating again or reading without the camera", async () => {
    mockGazeSupported = true;
    patterns.getReadingContext.mockResolvedValue(context({ cameraAllowed: true, body: TWO }));
    Object.assign(mockGaze, { checkFailed: true });
    await signedIn("/beta-read/s1/read");
    await fireEvent.press(await screen.findByRole("button", { name: "Calibrate again" }));
    expect(mockGaze.recalibrate).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Read without the camera" }));
    expect(mockGaze.readWithoutCamera).toHaveBeenCalledTimes(1);
  });
});

describe("S-57 reading patterns", () => {
  // The replay tests run on fake timers so the animation clock never outlives a test.
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test("shows the layers with a label per step, the reader count and coarse context, never readers", async () => {
    await signedIn("/patterns/s1");

    expect(await screen.findByText("Based on 34 readers who chose to share reading patterns")).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Lingering" })).toBeSelected();
    // Once beside the paragraph, once in the legend.
    expect(screen.getAllByText("Most time")).toHaveLength(2);
    expect(screen.getAllByText("Least time")).toHaveLength(2);
    expect(screen.getByText(/The usual time · few readers/)).toBeOnTheScreen();
    expect(screen.getByText("Phone still 72%")).toBeOnTheScreen();
    expect(screen.getByText("On the move 28%")).toBeOnTheScreen();
    expect(screen.getByText("Patterns, not a measure of quality.")).toBeOnTheScreen();
  });

  test("the screen names the excerpt and bounds its sections", async () => {
    await signedIn("/patterns/s1");
    expect(await screen.findByRole("header", { name: "Primele pagini" })).toBeOnTheScreen();
    expect(screen.getByText("Pages 3–5")).toBeOnTheScreen();
    for (const name of ["Legend", "Text", "Reading context", "Shared with publications"]) {
      expect(screen.getByRole("header", { name })).toBeOnTheScreen();
    }
    // Requested 2026-12-17: every section opens with the double gold line and the star.
    const sections = screen.getAllByTestId("page-section").length;
    expect(screen.getAllByTestId("section-divider", { includeHiddenElements: true })).toHaveLength(sections);
  });

  test("the reading patterns settings set their sections apart with the gold line and the star", async () => {
    await signedIn("/reading-patterns");
    await screen.findAllByTestId("page-section");
    const sections = screen.getAllByTestId("page-section").length;
    expect(screen.getAllByTestId("section-divider", { includeHiddenElements: true })).toHaveLength(sections);
  });

  test("each layer is explained in one line, with a legend of the five steps and a quiet note", async () => {
    await signedIn("/patterns/s1");
    expect(await screen.findByText("How long readers stayed on each paragraph.")).toBeOnTheScreen();
    expect(screen.getByText("Legend")).toBeOnTheScreen();
    expect(screen.getByText(/“Few readers” means only a few people/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("tab", { name: "Stopping" }));
    expect(screen.getByText("Where readers stopped reading.")).toBeOnTheScreen();
    expect(screen.getByText("Patterns, not a measure of quality.")).toBeOnTheScreen();
  });

  test("the layer switch changes the labels", async () => {
    await signedIn("/patterns/s1");
    await fireEvent.press(await screen.findByRole("tab", { name: "Rereading" }));
    expect(screen.getAllByText("Read again by many")).toHaveLength(2);
    expect(screen.queryAllByText("Most time")).toHaveLength(0);
    await fireEvent.press(screen.getByRole("tab", { name: "Stopping" }));
    expect(screen.getAllByText(/Most stopped here/)).toHaveLength(2);
  });

  test("the context filter offers only what the server allows and asks for the filtered aggregate", async () => {
    await signedIn("/patterns/s1");
    expect(await screen.findByRole("tab", { name: "Quiet" })).toBeOnTheScreen();
    expect(screen.queryByRole("tab", { name: "Loud" })).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "Phone still" }));
    await waitFor(() => expect(patterns.getPatterns).toHaveBeenLastCalledWith("s1", "still"));
  });

  test("with no filter on offer the filter is hidden", async () => {
    patterns.getPatterns.mockResolvedValue(aggregate({ filters: ["all"] }));
    await signedIn("/patterns/s1");
    expect(await screen.findByRole("tab", { name: "Lingering" })).toBeOnTheScreen();
    expect(screen.queryByRole("tab", { name: "Quiet" })).toBeNull();
  });

  test("below the threshold there is no shading, only a plain note", async () => {
    patterns.getPatterns.mockResolvedValue(aggregate({ belowThreshold: true, readers: 0, segments: [], filters: ["all"], context: { motion: null, noise: null } }));
    await signedIn("/patterns/s1");

    expect(await screen.findByText("Patterns appear once enough readers have chosen to share them.")).toBeOnTheScreen();
    expect(screen.queryByText("Most time")).toBeNull();
    expect(screen.getByText(/so that no one’s reading can be recognised/)).toBeOnTheScreen();
    // Nothing to switch between yet.
    expect(screen.queryByRole("tab", { name: "Lingering" })).toBeNull();
  });

  test("a failed load offers to try again", async () => {
    patterns.getPatterns.mockRejectedValueOnce({ code: "x" });
    await signedIn("/patterns/s1");
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Based on 34 readers/)).toBeOnTheScreen();
  });

  test("the author stops and starts sharing with a publication", async () => {
    catalogue.listPublications.mockResolvedValue([
      { id: "pub1", name: "Editura Malul de Argint" },
      { id: "pub2", name: "Revista Vatra" },
    ]);
    await signedIn("/patterns/s1");

    await fireEvent.press(await screen.findByRole("button", { name: "Stop sharing the patterns with Editura Malul de Argint" }));
    await waitFor(() => expect(patterns.sharePatterns).toHaveBeenCalledWith("s1", "pub1", false));

    await fireEvent.press(screen.getByRole("button", { name: "Share with a publisher" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Revista Vatra" }));
    await waitFor(() => expect(patterns.sharePatterns).toHaveBeenCalledWith("s1", "pub2", true));
  });

  test("replay plays and pauses", async () => {
    jest.useFakeTimers();
    await signedIn("/patterns/s1");
    await fireEvent.press(await screen.findByRole("button", { name: "Replay" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("button", { name: "Replay" })).toBeOnTheScreen();
    expect(
      screen.getByText("A replay of how readers moved through these pages, put together from everyone who shared. Not a real reader."),
    ).toBeOnTheScreen();
  });

  test("no replay below the threshold", async () => {
    patterns.getPatterns.mockResolvedValue(aggregate({ belowThreshold: true, readers: 0, segments: [], filters: ["all"], context: { motion: null, noise: null } }));
    await signedIn("/patterns/s1");
    expect(await screen.findByText("Patterns appear once enough readers have chosen to share them.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Replay" })).toBeNull();
    expect(screen.queryByTestId("replay-bookmark")).toBeNull();
  });

  test("no replay with reduced motion", async () => {
    // Reanimated's Jest mock (tests/helpers/reanimated-mock.js) answers "no reduced motion" by default.
    jest.spyOn(jest.requireMock<typeof import("react-native-reanimated")>("react-native-reanimated"), "useReducedMotion").mockReturnValue(true);
    await signedIn("/patterns/s1");
    expect(await screen.findByText("Based on 34 readers who chose to share reading patterns")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Replay" })).toBeNull();
    expect(screen.queryByTestId("replay-bookmark")).toBeNull();
    expect(screen.getAllByText("Most time")).toHaveLength(2);
  });

  test("tapping a paragraph moves the bookmark there", async () => {
    jest.useFakeTimers();
    await signedIn("/patterns/s1");
    await fireEvent.press(await screen.findByTestId("segment-2"));
    expect(screen.getByTestId("replay-bookmark")).toHaveProp("accessibilityValue", expect.objectContaining({ now: 2 }));
    // Step labels stay beside the paragraphs during the replay.
    expect(screen.getAllByText("Most time")).toHaveLength(2);
  });

  test("changing the filter restarts", async () => {
    jest.useFakeTimers();
    await signedIn("/patterns/s1");
    await fireEvent.press(await screen.findByRole("button", { name: "Replay" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("tab", { name: "Quiet" }));
    await waitFor(() => expect(patterns.getPatterns).toHaveBeenLastCalledWith("s1", "quiet"));
    expect(await screen.findByRole("button", { name: "Replay" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  });

  test("a publication without a share sees that the patterns are unavailable", async () => {
    patterns.getPatterns.mockRejectedValue({ code: "42501" });
    await signedIn("/patterns/s1");
    expect(await screen.findByText("The reading patterns of these pages aren't available to you.")).toBeOnTheScreen();
  });
});

describe("settings", () => {
  test("the consent screen groups its choices in a section", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false });
    await signedIn("/reading-patterns");
    expect(await screen.findByRole("header", { name: "Sharing your reading patterns" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Reading patterns" })).toBeOnTheScreen();
  });

  test("a reader turns reading patterns off", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false });
    await signedIn("/reading-patterns");

    expect(await screen.findByRole("radio", { name: "Only together with at least 10 readers" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "Don't share" }));
    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("off", false));
  });

  test("after turning it off the reader may also delete what they read before", async () => {
    patterns.getConsent.mockResolvedValue({ level: "off", noiseAllowed: false });
    await signedIn("/reading-patterns");
    await fireEvent.press(await screen.findByRole("button", { name: "Also delete what I read before" }));
    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("off", false, true));
    expect(await screen.findByText("What you read before has been deleted.")).toBeOnTheScreen();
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

describe("S-53 the excerpt on the post page", () => {
  test("the post shows the excerpt and a Read button; it asks nothing and records nothing there", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    const app = await signedIn("/post/ex1");
    expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
    expect(screen.queryByText("Share your reading patterns with authors?")).toBeNull();
    expect(screen.queryByRole("button", { name: "Next page" })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Read the excerpt" }));
    await waitFor(() => expect(app.getPathname()).toBe("/read/ex1"));
    expect(screen.queryByText("Share your reading patterns with authors?")).toBeNull();
  });

  // Decided 2026-12-17: excerpts are read plainly; reading patterns are for beta pages only.
  test("an excerpt is read with no question, no thread and no recording, even on Android", async () => {
    patterns.getReadingContext.mockResolvedValue(context({ consent: null }));
    jest.useFakeTimers();
    try {
      const app = await signedIn("/read/ex1");
      expect(await screen.findByText(/First paragraph/)).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(6000);
      });
      expect(screen.queryByText("Share your reading patterns with authors?")).toBeNull();
      expect(screen.queryAllByTestId("reader-thread", { includeHiddenElements: true })).toHaveLength(0);
      expect(screen.queryByRole("link", { name: "Reading patterns" })).toBeNull();
      await act(async () => {
        app.unmount();
      });
      expect(patterns.getReadingContext).not.toHaveBeenCalled();
      expect(patterns.recordSession).not.toHaveBeenCalled();
      expect(motionSource.startMotionSamples).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("the post shows the excerpt's frame like the feed, and the frame opens the reader too", async () => {
    const app = await signedIn("/post/ex1");
    await fireEvent.press(await screen.findByRole("button", { name: 'Read the whole excerpt from "Primele pagini"' }));
    await waitFor(() => expect(app.getPathname()).toBe("/read/ex1"));
  });

  test("the full-screen reader closes back to the post", async () => {
    const app = await signedIn("/post/ex1");
    await fireEvent.press(await screen.findByRole("button", { name: "Read the excerpt" }));
    await waitFor(() => expect(app.getPathname()).toBe("/read/ex1"));
    await fireEvent.press(await screen.findByRole("button", { name: "Close the excerpt" }));
    await waitFor(() => expect(app.getPathname()).toBe("/post/ex1"));
  });
});
