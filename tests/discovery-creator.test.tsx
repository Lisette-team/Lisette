import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import DiscoveryEditor from "@/app/(app)/discovery/edit";
import * as communityApi from "@/features/community/api";
import * as api from "@/features/discoveries/api";
import i18n from "@/i18n";

import { SafeArea } from "./helpers/safe-area";

let mockParams: Record<string, string> = {};
let mockSession: { userId: string; kind: "person" | "publisher"; authorEnabled: boolean } = { userId: "w1", kind: "person", authorEnabled: true };
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useCanGoBack: () => true,
}));
jest.mock("@/features/manuscripts/pdf-reader", () => ({ PdfReader: () => null }));
jest.mock("@/features/account/session", () => ({ useSession: () => mockSession }));
jest.mock("@/features/discoveries/api", () => ({
  ...jest.requireActual("@/features/discoveries/api"),
  saveDiscovery: jest.fn(), stopUnlocks: jest.fn(), removeDiscovery: jest.fn(), discoveryPreview: jest.fn(), discoveryContent: jest.fn(),
  discoveryImageUrls: jest.fn(), myPublicExcerpts: jest.fn(),
}));
jest.mock("@/features/community/api", () => ({ ...jest.requireActual("@/features/community/api"), cropImage: jest.fn(), uploadImage: jest.fn(), searchPublicWorks: jest.fn() }));
const mockPick = jest.fn();
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: (...a: unknown[]) => mockPick(...a) }));

const mockApi = jest.mocked(api);
const mockCommunity = jest.mocked(communityApi);
const PLACEHOLDER = "A poem, a message, a story about this place";

beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { lat: "44.4268", lng: "26.1025" };
  mockSession = { userId: "w1", kind: "person", authorEnabled: true };
  mockApi.saveDiscovery.mockResolvedValue("d9");
  mockApi.myPublicExcerpts.mockResolvedValue([{ textVersionId: "tv1", title: "My novel", body: "<p>An old excerpt</p>" }]);
  mockCommunity.searchPublicWorks.mockResolvedValue([]);
});

const render_ = () => render(<DiscoveryEditor />, { wrapper: SafeArea });
const fillBasics = async () => {
  await fireEvent.changeText(screen.getByLabelText("Title"), "Under the bridge");
  await fireEvent.changeText(screen.getByLabelText("Hint"), "Where the water changes voice");
};
const save = () => fireEvent.press(screen.getByRole("button", { name: "Place on the map" }));

test("the text field starts empty with the place placeholder", async () => {
  await render_();
  expect(screen.getByLabelText(PLACEHOLDER)).toHaveDisplayValue("");
});

test("saves typed text at the pin and opens the discovery", async () => {
  await render_();
  expect(screen.getByRole("header", { name: "What readers see" })).toBeOnTheScreen();
  expect(screen.getByRole("header", { name: "Discovery content" })).toBeOnTheScreen();
  expect(screen.getByRole("header", { name: "Link a book (optional)" })).toBeOnTheScreen();
  expect(screen.getAllByTestId("section-divider", { includeHiddenElements: true })).toHaveLength(3);
  await fillBasics();
  await fireEvent.changeText(screen.getByLabelText(PLACEHOLDER), "<p>A secret</p>");
  await save();
  await waitFor(() => expect(mockApi.saveDiscovery).toHaveBeenCalledWith({
    title: "Under the bridge", hint: "Where the water changes voice", lat: 44.4268, lng: 26.1025, workId: null,
    variants: [{ body: "<p>A secret</p>", textVersionId: null, imagePaths: [], active: true }],
  }));
  expect(router.replace).toHaveBeenCalledWith("/discovery/d9?reveal=1");
});

test("the chosen crop is uploaded to discovery-assets", async () => {
  const asset = { uri: "file:///a.jpg", width: 1600, height: 1200 };
  mockPick.mockResolvedValue({ canceled: false, assets: [asset] });
  mockCommunity.cropImage.mockResolvedValue({ uri: "file:///a-small.jpg" });
  mockCommunity.uploadImage.mockResolvedValue("w1/discoveries/a.jpg");
  await render_();
  await fillBasics();
  await fireEvent.press(screen.getByRole("button", { name: "Add an image" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Zoom in" }));
  await fireEvent.press(screen.getByRole("button", { name: "Use this photo" }));
  expect(mockCommunity.cropImage).toHaveBeenCalledWith(asset, { originX: 160, originY: 120, width: 1280, height: 960 }, 2048);
  await waitFor(() => expect(screen.getByRole("button", { name: "Remove image" })).toBeOnTheScreen());
  await save();
  await waitFor(() => expect(mockCommunity.uploadImage).toHaveBeenCalledWith("w1", { uri: "file:///a-small.jpg" }, "discovery-assets", "discoveries"));
  expect(mockApi.saveDiscovery).toHaveBeenCalledWith(expect.objectContaining({ variants: [{ body: null, textVersionId: null, imagePaths: ["w1/discoveries/a.jpg"], active: true }] }));
});

test("a picked excerpt is read-only and sent by its version id", async () => {
  await render_();
  await fillBasics();
  await fireEvent.press(screen.getByRole("button", { name: "Pick a published excerpt" }));
  await fireEvent.press(await screen.findByText("My novel"));
  expect(screen.getByText("An old excerpt")).toBeOnTheScreen();
  expect(screen.queryByLabelText(PLACEHOLDER)).toBeNull();
  await save();
  await waitFor(() => expect(mockApi.saveDiscovery).toHaveBeenCalledWith(expect.objectContaining({ variants: [{ body: null, textVersionId: "tv1", imagePaths: [], active: true }] })));
  await fireEvent.press(screen.getByRole("button", { name: "Remove the excerpt" }));
  expect(screen.getByLabelText(PLACEHOLDER)).toHaveDisplayValue("");
});

test("a variant with neither text nor image blocks saving", async () => {
  await render_();
  await fillBasics();
  await save();
  expect(await screen.findByText("Each variant needs text or an image.")).toBeOnTheScreen();
  expect(mockApi.saveDiscovery).not.toHaveBeenCalled();
});

test("a second variant can be added and removed", async () => {
  await render_();
  await fireEvent.press(screen.getByRole("button", { name: "Add a variant" }));
  expect(screen.getByText("Variant 2")).toBeOnTheScreen();
  await fireEvent.press(screen.getAllByRole("button", { name: "Remove this variant" })[0]);
  expect(screen.queryByText("Variant 2")).toBeNull();
});

test("has no event link, and a publication can create one too", async () => {
  mockSession = { userId: "b1", kind: "publisher", authorEnabled: false };
  await render_();
  expect(screen.queryByText(/event/i)).toBeNull();
  expect(screen.getByRole("button", { name: "Place on the map" })).toBeOnTheScreen();
});

test("the preview separates what is seen before and after unlocking", async () => {
  await render_();
  await fillBasics();
  await fireEvent.changeText(screen.getByLabelText(PLACEHOLDER), "<p>A secret</p>");
  await fireEvent.press(screen.getByRole("button", { name: "Preview as a reader" }));
  expect(await screen.findByText("Before unlocking")).toBeOnTheScreen();
  expect(screen.getByText("After unlocking")).toBeOnTheScreen();
  expect(screen.getByText("A secret")).toBeOnTheScreen();
});

test("the spoofing note is shown", async () => {
  await render_();
  expect(screen.getByText(/invitation, not a check/)).toBeOnTheScreen();
});

test("stop and remove only exist when editing, ask first, then act", async () => {
  await render_();
  expect(screen.queryByRole("button", { name: "Stop new unlocks" })).toBeNull();
});

describe("editing", () => {
  beforeEach(() => {
    mockParams = { id: "d1" };
    mockApi.discoveryPreview.mockResolvedValue({ id: "d1", title: "Old", hint: "h", lat: 44.4, lng: 26.1, creator: { id: "w1", name: "Ana" }, workId: null, stopped: false, removed: false, isCreator: true, unlocked: false, unlockAnywhere: false });
    mockApi.discoveryContent.mockResolvedValue({ unavailable: false, variants: [{ id: "v1", active: true, body: "<p>Old text</p>", imagePaths: ["w1/discoveries/o.jpg"], textVersionId: null }] });
    mockApi.discoveryImageUrls.mockResolvedValue(["https://x/o.jpg"]);
  });

  test("loads the discovery and keeps the variant id and saved image on save", async () => {
    await render_();
    expect(await screen.findByDisplayValue("Old")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Title"), "New title");
    await save();
    await waitFor(() => expect(mockApi.saveDiscovery).toHaveBeenCalledWith({
      id: "d1", title: "New title", hint: "h", lat: 44.4, lng: 26.1, workId: null,
      variants: [{ id: "v1", body: "<p>Old text</p>", textVersionId: null, imagePaths: ["w1/discoveries/o.jpg"], active: true }],
    }));
    expect(mockCommunity.uploadImage).not.toHaveBeenCalled();
  });

  test("stop asks first, then stops", async () => {
    await render_();
    await screen.findByDisplayValue("Old");
    await fireEvent.press(screen.getByRole("button", { name: "Stop new unlocks" }));
    expect(mockApi.stopUnlocks).not.toHaveBeenCalled();
    await fireEvent.press(screen.getAllByRole("button", { name: "Stop new unlocks" }).at(-1)!);
    await waitFor(() => expect(mockApi.stopUnlocks).toHaveBeenCalledWith("d1"));
  });

  test("remove asks first, then removes completely", async () => {
    await render_();
    await screen.findByDisplayValue("Old");
    await fireEvent.press(screen.getByRole("button", { name: "Remove completely" }));
    expect(mockApi.removeDiscovery).not.toHaveBeenCalled();
    await fireEvent.press(screen.getAllByRole("button", { name: "Remove completely" }).at(-1)!);
    await waitFor(() => expect(mockApi.removeDiscovery).toHaveBeenCalledWith("d1"));
    expect(router.replace).toHaveBeenCalledWith("/map");
  });
});
