import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Platform } from "react-native";

import DiscoveryPage from "@/app/(app)/discovery/[id]";
import * as api from "@/features/discoveries/api";
import i18n from "@/i18n";

import { SafeArea } from "./helpers/safe-area";

const mockPush = jest.fn();
const mockSetParams = jest.fn();
let mockReveal: string | undefined;
let mockSession: { userId: string; kind: "person" | "publisher"; authorEnabled: boolean } = { userId: "r1", kind: "person", authorEnabled: false };
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), setParams: (params: unknown) => mockSetParams(params) },
  useLocalSearchParams: () => ({ id: "d1", reveal: mockReveal }),
  useCanGoBack: () => true,
  useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]),
}));
jest.mock("@/features/account/session", () => ({ useSession: () => mockSession }));
jest.mock("@/features/discoveries/api", () => {
  const actual = jest.requireActual("@/features/discoveries/api");
  return { ...actual, discoveryPreview: jest.fn(), discoveryContent: jest.fn(), unlockDiscovery: jest.fn(), discoveryImageUrls: jest.fn(), myDiscoveries: jest.fn(), setDiscoveryFavorite: jest.fn() };
});
const mockPermission = jest.fn();
const mockPosition = jest.fn();
jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: () => mockPermission(),
  getCurrentPositionAsync: (...a: unknown[]) => mockPosition(...a),
  Accuracy: { High: 4 },
}));

const mockApi = jest.mocked(api);
const preview = { id: "d1", title: "Under the bridge", hint: "Where the water changes voice", lat: 44.4268, lng: 26.1025, creator: { id: "w1", name: "Ana" }, workId: null, stopped: false, removed: false, isCreator: false, unlocked: false, unlockAnywhere: false };
const fixAt = (dLat: number, accuracy = 10) => ({ coords: { latitude: 44.4268 + dLat, longitude: 26.1025, accuracy }, timestamp: Date.parse("2030-01-01T10:00:00Z") });

beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  jest.clearAllMocks();
  mockReveal = undefined;
  mockSession = { userId: "r1", kind: "person", authorEnabled: false };
  Platform.OS = "android";
  mockApi.discoveryPreview.mockResolvedValue(preview);
  mockApi.discoveryContent.mockResolvedValue(null);
  mockApi.discoveryImageUrls.mockResolvedValue([]);
  mockApi.myDiscoveries.mockResolvedValue([]);
  mockApi.setDiscoveryFavorite.mockResolvedValue();
  mockPermission.mockResolvedValue({ status: "granted" });
  mockPosition.mockResolvedValue(fixAt(0.0002));
});

const open = async () => {
  await render(<DiscoveryPage />, { wrapper: SafeArea });
  await screen.findByText("Under the bridge");
};

test("the locked preview shows title, creator and hint, never content", async () => {
  await open();
  expect(screen.getByText("by Ana")).toBeOnTheScreen();
  expect(screen.getByText("Where the water changes voice")).toBeOnTheScreen();
  expect(mockApi.discoveryContent).not.toHaveBeenCalled();
});

test("location is asked once, on tap", async () => {
  await open();
  expect(mockPermission).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Use my location" }));
  await waitFor(() => expect(mockPermission).toHaveBeenCalledTimes(1));
});

test("refused location explains and offers settings", async () => {
  mockPermission.mockResolvedValue({ status: "denied" });
  await open();
  await fireEvent.press(screen.getByRole("button", { name: "Use my location" }));
  expect(await screen.findByText(/Location is off for Lisette/)).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Open settings" })).toBeOnTheScreen();
});

test("too far shows the distance and no unlock button", async () => {
  mockPosition.mockResolvedValue(fixAt(0.0027));
  await open();
  await fireEvent.press(screen.getByRole("button", { name: "Use my location" }));
  expect(await screen.findByText("About 300 m from here.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Unlock here" })).toBeNull();
});

test("a coarse fix explains itself", async () => {
  mockPosition.mockResolvedValue(fixAt(0.0002, 80));
  await open();
  await fireEvent.press(screen.getByRole("button", { name: "Use my location" }));
  expect(await screen.findByText(/isn't precise enough yet/)).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Unlock here" })).toBeNull();
});

test("close enough: Unlock here reads a fresh fix, unlocks once and shows the text", async () => {
  const motion = jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  let release: (v: { variantVersionId: string }) => void = () => {};
  mockApi.unlockDiscovery.mockReturnValue(new Promise((resolve) => { release = resolve; }));
  await open();
  await fireEvent.press(screen.getByRole("button", { name: "Use my location" }));
  const unlock = await screen.findByRole("button", { name: "Unlock here" });
  mockPosition.mockClear();
  await fireEvent.press(unlock);
  await fireEvent.press(unlock);
  expect(mockPosition).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(mockApi.unlockDiscovery).toHaveBeenCalledTimes(1));
  expect(mockApi.unlockDiscovery).toHaveBeenCalledWith("d1", { lat: 44.4270, lng: 26.1025, accuracy: 10, capturedAt: "2030-01-01T10:00:00.000Z" });
  mockApi.discoveryPreview.mockResolvedValue({ ...preview, unlocked: true });
  mockApi.discoveryContent.mockResolvedValue({ unavailable: false, body: "<p>First secret</p>", imageCount: 0, unlockedAt: "2030-01-01T10:00:00Z" });
  release({ variantVersionId: "v1" });
  expect(await screen.findByText("First secret")).toBeOnTheScreen();
  expect(screen.getByTestId("discovery-curtain", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByText(/Unlocked\. It's in your discoveries now/)).toBeOnTheScreen();
  motion.mockRestore();
});

test("the server's refusal is shown in words", async () => {
  mockApi.unlockDiscovery.mockRejectedValue(new api.UnlockRefused("too_far"));
  await open();
  await fireEvent.press(screen.getByRole("button", { name: "Use my location" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Unlock here" }));
  expect(await screen.findByText("You need to be at this place to unlock it.")).toBeOnTheScreen();
});

test("a demo discovery unlocks from anywhere, without asking for the location", async () => {
  const motion = jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  mockApi.discoveryPreview.mockResolvedValue({ ...preview, unlockAnywhere: true });
  mockApi.unlockDiscovery.mockResolvedValue({ variantVersionId: "v1" });
  await open();
  expect(screen.queryByRole("button", { name: "Use my location" })).toBeNull();
  mockPosition.mockClear();
  await fireEvent.press(await screen.findByRole("button", { name: "Unlock here" }));
  await waitFor(() => expect(mockApi.unlockDiscovery).toHaveBeenCalledTimes(1));
  expect(mockPosition).not.toHaveBeenCalled();
  expect(mockApi.unlockDiscovery).toHaveBeenCalledWith("d1", expect.objectContaining({ lat: 44.4268, lng: 26.1025 }));
  motion.mockRestore();
});

test("a demo discovery that is already in the collection shows the unlock again every time it is opened", async () => {
  mockApi.discoveryPreview.mockResolvedValue({ ...preview, unlockAnywhere: true, unlocked: true });
  await open();
  expect(await screen.findByRole("button", { name: "Unlock here" })).toBeOnTheScreen();
  expect(mockApi.discoveryContent).not.toHaveBeenCalled();
});

test("web has no unlock control", async () => {
  Platform.OS = "web";
  await open();
  expect(screen.queryByRole("button", { name: "Use my location" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Unlock here" })).toBeNull();
  expect(screen.getByText(/Android/)).toBeOnTheScreen();
});

test("publications see the preview without unlock controls", async () => {
  mockSession = { userId: "b1", kind: "publisher", authorEnabled: false };
  await open();
  expect(screen.queryByRole("button", { name: "Use my location" })).toBeNull();
});

test("a stopped discovery says so", async () => {
  mockApi.discoveryPreview.mockResolvedValue({ ...preview, stopped: true });
  await open();
  expect(screen.getByText("New unlocks are closed for this discovery.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Use my location" })).toBeNull();
});

test("the creator gets an Edit button", async () => {
  mockSession = { userId: "w1", kind: "person", authorEnabled: true };
  mockApi.discoveryPreview.mockResolvedValue({ ...preview, isCreator: true });
  await open();
  await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
  expect(mockPush).toHaveBeenCalledWith("/discovery/edit?id=d1");
});

test("an unlocked discovery shows its variant and its images", async () => {
  mockApi.discoveryPreview.mockResolvedValue({ ...preview, unlocked: true });
  mockApi.discoveryContent.mockResolvedValue({ unavailable: false, body: "<p>First secret</p>", imageCount: 1, unlockedAt: "2030-01-01T10:00:00Z" });
  mockApi.discoveryImageUrls.mockResolvedValue(["https://x/1.png"]);
  await render(<DiscoveryPage />, { wrapper: SafeArea });
  expect(await screen.findByText("First secret")).toBeOnTheScreen();
  expect(await screen.findByTestId("discovery-image-frame")).toBeOnTheScreen();
  expect(screen.queryByTestId("discovery-curtain", { includeHiddenElements: true })).toBeNull();
  expect(mockApi.discoveryImageUrls).toHaveBeenCalledWith("d1");
});

test("the creator sees the framed preview after publishing with Reduce Motion on", async () => {
  const motion = jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  try {
    mockReveal = "1";
    mockApi.discoveryPreview.mockResolvedValue({ ...preview, isCreator: true });
    mockApi.discoveryContent.mockResolvedValue({ unavailable: false, variants: [
      { id: "v1", active: true, body: null, imagePaths: ["w1/discoveries/first.jpg"], textVersionId: null },
      { id: "v2", active: true, body: null, imagePaths: ["w1/discoveries/second.jpg"], textVersionId: null },
    ] });
    mockApi.discoveryImageUrls.mockResolvedValue(["https://x/first.jpg", "https://x/second.jpg"]);
    await render(<DiscoveryPage />, { wrapper: SafeArea });
    expect(await screen.findByText("Only you can see this preview before unlocking.")).toBeOnTheScreen();
    expect(screen.getAllByTestId("discovery-image-frame")).toHaveLength(1);
    await waitFor(() => expect(mockSetParams).toHaveBeenCalledWith({ reveal: "" }));
    expect(screen.queryByTestId("discovery-curtain", { includeHiddenElements: true })).toBeNull();
  } finally {
    motion.mockRestore();
  }
});

test("a removed discovery shows the unavailable text and keeps title and creator", async () => {
  mockApi.discoveryPreview.mockResolvedValue({ ...preview, removed: true, unlocked: true });
  mockApi.discoveryContent.mockResolvedValue({ unavailable: true });
  await open();
  expect(screen.getByText("This discovery is no longer available.")).toBeOnTheScreen();
  expect(screen.getByText("by Ana")).toBeOnTheScreen();
  expect(mockApi.discoveryImageUrls).not.toHaveBeenCalled();
});

test("an opened discovery has a heart that adds it to the favourites and takes it out again", async () => {
  mockApi.discoveryPreview.mockResolvedValue({ ...preview, unlocked: true });
  mockApi.discoveryContent.mockResolvedValue({ unavailable: false, body: "<p>First secret</p>", imageCount: 0, unlockedAt: "2030-01-01T10:00:00Z" });
  await render(<DiscoveryPage />, { wrapper: SafeArea });
  await fireEvent.press(await screen.findByRole("button", { name: "Add to favorites" }));
  expect(mockApi.setDiscoveryFavorite).toHaveBeenLastCalledWith("d1", true);
  await fireEvent.press(await screen.findByRole("button", { name: "Remove from favorites" }));
  expect(mockApi.setDiscoveryFavorite).toHaveBeenLastCalledWith("d1", false);
});

test("a locked discovery has no heart", async () => {
  await open();
  expect(screen.queryByRole("button", { name: "Add to favorites" })).toBeNull();
});
