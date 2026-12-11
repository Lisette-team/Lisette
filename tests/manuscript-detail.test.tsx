import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import Detail from "@/app/(app)/manuscript/[workId]";
import * as api from "@/features/manuscripts/api";
import i18n from "@/i18n";
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useCanGoBack: () => false, router: { push: mockPush, back: jest.fn(), canGoBack: () => false }, useLocalSearchParams: () => ({ workId: "work" }), useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]) }));
jest.mock("@/features/account/session", () => ({ useSession: () => ({ userId: "user", authorEnabled: true }) }));
jest.mock("@/features/manuscripts/api");
const mockPicker = jest.fn();
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: (...args: unknown[]) => mockPicker(...args) }));
const mockCrop = jest.fn();
const mockUpload = jest.fn();
jest.mock("@/features/community/api", () => ({ ...jest.requireActual("@/features/community/api"), imageUrl: (path: string) => `https://example.test/${path}`, cropImage: (...args: unknown[]) => mockCrop(...args), uploadImage: (...args: unknown[]) => mockUpload(...args) }));
const mockSetCover = jest.fn();
jest.mock("@/features/library/api", () => ({ ...jest.requireActual("@/features/library/api"), setWorkCover: (...args: unknown[]) => mockSetCover(...args) }));
const mockApi = jest.mocked(api);
beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => { jest.clearAllMocks(); require("expo-router").router.push = mockPush; mockApi.listWorks.mockResolvedValue([{ id: "work", title: "Roman", is_starred: false, main_version_id: "v1", versions: [{ id: "v2", label: "draft", page_count: 4, uploaded_at: "2026-10-14", sent: false }, { id: "v1", label: null, page_count: 3, uploaded_at: "2026-10-01", sent: true }] }]); mockPicker.mockResolvedValue({ canceled: false, assets: [{ uri: "file://picked.jpg", width: 600, height: 800 }] }); mockCrop.mockResolvedValue({ uri: "file://framed.jpg" }); mockUpload.mockResolvedValue("user/covers/x.jpg"); mockSetCover.mockResolvedValue(undefined); mockApi.setMainVersion.mockResolvedValue(); mockApi.deleteVersion.mockResolvedValue(); });
test("main badge and choosing another main", async () => { await render(<Detail />); expect(await screen.findByText("Main")).toBeOnTheScreen(); await fireEvent.press(screen.getAllByRole("button", { name: "More options" })[0]); await fireEvent.press(screen.getByRole("button", { name: "Use for submissions" })); await waitFor(() => expect(mockApi.setMainVersion).toHaveBeenCalledWith("work", "v2")); });
test("sent version cannot be deleted; unsent one requires confirmation", async () => { await render(<Detail />); await screen.findByText("Main"); await fireEvent.press(screen.getAllByRole("button", { name: "More options" })[1]); expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled(); await fireEvent.press(screen.getByLabelText("Cancel")); await fireEvent.press(screen.getAllByRole("button", { name: "More options" })[0]); await fireEvent.press(screen.getByRole("button", { name: "Delete" })); await fireEvent.press(screen.getByRole("button", { name: "Delete" })); await waitFor(() => expect(mockApi.deleteVersion).toHaveBeenCalledWith("v2")); });
test("upload new version opens upload screen", async () => { await render(<Detail />); await fireEvent.press(await screen.findByRole("button", { name: "Upload a new version" })); expect(mockPush).toHaveBeenCalledWith("/upload?workId=work"); });
test("the version tree shows the work once and opens the chosen branch", async () => {
  await render(<Detail />);
  expect(await screen.findByText("Roman")).toBeOnTheScreen();
  expect(screen.getAllByText("Roman")).toHaveLength(1);
  await fireEvent.press(screen.getByRole("button", { name: /Version 2 · 4 p/ }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/reader/[versionId]", params: { versionId: "v2", title: "Roman" } });
});
test("the manuscript has a tappable large cover and an edit book page action", async () => {
  await render(<Detail />);
  expect(await screen.findByRole("button", { name: "Change cover" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Edit book page" }));
  expect(mockPush).toHaveBeenCalledWith("/book/work");
});
test("unpublished manuscript shows four equal icon actions with short visible labels", async () => {
  await render(<Detail />);
  expect(await screen.findByText("New version")).toBeOnTheScreen();
  expect(screen.getByText("Send")).toBeOnTheScreen();
  expect(screen.getByText("Book page")).toBeOnTheScreen();
  expect(screen.getByText("Beta-readers")).toBeOnTheScreen();
  expect(screen.getAllByTestId("manuscript-action")).toHaveLength(4);
});
test("the beta-readers action opens the work's beta screen", async () => {
  await render(<Detail />);
  await fireEvent.press(await screen.findByRole("button", { name: "Beta-readers" }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/beta/[workId]", params: { workId: "work", title: "Roman" } });
});
test("published manuscript omits the send action", async () => {
  mockApi.listWorks.mockResolvedValueOnce([{ id: "work", title: "Roman", is_published: true, is_starred: false, main_version_id: null, versions: [] }]);
  await render(<Detail />);
  expect(await screen.findByText("New version")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Send to publications" })).toBeNull();
  expect(screen.getAllByTestId("manuscript-action")).toHaveLength(3);
});

test("tapping the cover frames the picked image first, and the title colour goes up with it", async () => {
  await render(<Detail />);
  await fireEvent.press(await screen.findByRole("button", { name: "Change cover" }));
  expect(await screen.findByTestId("crop-cover-outline")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Title colour 2" }));
  await fireEvent.press(screen.getByRole("button", { name: "Use this cover" }));
  await waitFor(() => expect(mockSetCover).toHaveBeenCalledWith("work", "user/covers/x.jpg", 1));
  expect(mockCrop).toHaveBeenCalledWith({ uri: "file://picked.jpg", width: 600, height: 800 }, { originX: 6, originY: 0, width: 588, height: 800 });
});
test("a cover with a title colour shows the title over the image", async () => {
  mockApi.listWorks.mockResolvedValueOnce([{ id: "work", title: "Roman", cover_path: "user/covers/x.jpg", cover_title_color: 1, is_starred: false, main_version_id: null, versions: [] }]);
  await render(<Detail />);
  expect((await screen.findAllByText("Roman")).length).toBeGreaterThan(1);
});
