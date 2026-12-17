import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import Manuscripts from "@/app/(app)/(tabs)/manuscripts";
import * as api from "@/features/manuscripts/api";
import i18n from "@/i18n";
import { colors } from "@/ui/theme";
const mockPush = jest.fn();
let mockWide = false;
let mockParams: { work?: string } = {};
const mockSetParams = jest.fn();
jest.mock("@/ui/layout", () => ({ useWide: () => mockWide, wideBreakpoint: 960 }));
jest.mock("expo-router", () => ({ useCanGoBack: () => false, router: { push: mockPush, setParams: (p: object) => mockSetParams(p), back: jest.fn(), canGoBack: () => false }, useLocalSearchParams: () => mockParams, Redirect: () => null, useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]) }));
jest.mock("@/features/account/session", () => ({ useSession: () => ({ userId: "user", authorEnabled: true }) }));
jest.mock("@/features/account/profile-button", () => ({ ProfileButton: () => null }));
jest.mock("@/features/manuscripts/api");
const mockApi = jest.mocked(api);
const work = (id: string, starred: boolean, sent: boolean, main: string | null = null): api.Work => ({ id, title: id, is_starred: starred, main_version_id: main, versions: [{ id: `${id}-v`, label: null, page_count: 3, uploaded_at: id === "First" ? "2024-01-01" : "2025-01-01", sent }] });
beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => { mockWide = false; mockParams = {}; jest.clearAllMocks(); require("expo-router").router.push = mockPush; mockApi.listWorks.mockResolvedValue([work("Second", false, false), work("First", true, false, "First-v")]); mockApi.listMySubmissions.mockResolvedValue([]); mockApi.setStarred.mockResolvedValue(); mockApi.deleteWork.mockResolvedValue(); });
test("opens on manuscripts and upload opens its screen", async () => { await render(<Manuscripts />); expect((await screen.findByRole("tab", { name: "In progress (2)" })).props.accessibilityState.selected).toBe(true); await fireEvent.press(screen.getByRole("button", { name: "Upload a new manuscript" })); expect(mockPush).toHaveBeenCalledWith("/upload"); });
test("starred manuscript precedes newer work and its star can be removed", async () => { await render(<Manuscripts />); await screen.findByText("First"); const text = JSON.stringify(screen.toJSON()); expect(text.indexOf("First")).toBeLessThan(text.indexOf("Second")); await fireEvent.press(screen.getByRole("button", { name: "Remove from favorites" })); await waitFor(() => expect(mockApi.setStarred).toHaveBeenCalledWith("First", false)); });
test("send chooses the main version or asks for one", async () => { const card = require("@/features/manuscripts/manuscript-card"); expect(card.sendHref(work("First", true, false, "First-v"))).toBe("/submit/First-v"); expect(card.sendHref(work("Second", false, false))).toBe("/submit/choose?workId=Second"); });
test("submissions tab shows its empty state", async () => { await render(<Manuscripts />); await fireEvent.press(screen.getByRole("tab", { name: "Submissions" })); expect(await screen.findByText("No submissions yet.")).toBeOnTheScreen(); });
test("sent works cannot be deleted", async () => { mockApi.listWorks.mockResolvedValue([work("Sent", true, true)]); await render(<Manuscripts />); await screen.findByText("Sent"); await fireEvent.press(screen.getByRole("button", { name: "More options" })); expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled(); expect(screen.getByText(/Already sent/)).toBeOnTheScreen(); });
test("deleting an unsent work requires confirmation", async () => { mockApi.listWorks.mockResolvedValue([work("Draft", true, false)]); await render(<Manuscripts />); await screen.findByText("Draft"); await fireEvent.press(screen.getByRole("button", { name: "More options" })); await fireEvent.press(screen.getByRole("button", { name: "Delete" })); await fireEvent.press(screen.getByRole("button", { name: "Cancel" })); expect(mockApi.deleteWork).not.toHaveBeenCalled(); await fireEvent.press(screen.getByRole("button", { name: "More options" })); await fireEvent.press(screen.getByRole("button", { name: "Delete" })); await fireEvent.press(screen.getByRole("button", { name: "Delete" })); await waitFor(() => expect(mockApi.deleteWork).toHaveBeenCalledWith("Draft")); });
test("submissions show the publication and status", async () => { mockApi.listMySubmissions.mockResolvedValue([{ id: "s", status: "submitted", submitted_at: "2026-10-01", status_changed_at: "2026-10-01", work_title: "First", version_id: "First-v", version_label: null, call_title: "Autumn", publisher_name: "Press", publisher_kind: "publishing_house", opened: true }]); await render(<Manuscripts />); await fireEvent.press(screen.getByRole("tab", { name: "Submissions" })); expect(await screen.findByText("Autumn")).toBeOnTheScreen(); expect(screen.getByText("Sent")).toBeOnTheScreen(); expect(screen.getByText("Opened by the publisher")).toBeOnTheScreen(); await fireEvent.press(screen.getByText("Autumn")); expect(mockPush).toHaveBeenCalledWith("/submission/s"); });
test("starred and unstarred works use the same compact rows", async () => {
  await render(<Manuscripts />);
  await screen.findByText("First");
  expect(screen.queryByText("Version 1 · PDF")).toBeNull();
  expect(screen.queryByRole("button", { name: "Upload a new version" })).toBeNull();
  expect(screen.getAllByText(i18n.t("manuscripts.privacyBanner"))).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Send to publications" })).toBeNull();
});
test("manuscript rows open their detail pages", async () => {
  await render(<Manuscripts />);
  await fireEvent.press(await screen.findByRole("button", { name: "First" }));
  expect(mockPush).toHaveBeenCalledWith("/manuscript/First");
});
test("starring reorders the same compact rows without adding featured actions", async () => {
  mockApi.listWorks.mockResolvedValueOnce([work("Second", false, false), work("First", false, false)]).mockResolvedValueOnce([work("Second", false, false), work("First", true, false)]);
  await render(<Manuscripts />);
  await screen.findByText("First");
  expect(JSON.stringify(screen.toJSON()).indexOf("Second")).toBeLessThan(JSON.stringify(screen.toJSON()).indexOf("First"));
  await fireEvent.press(screen.getAllByRole("button", { name: "Add to favorites" })[1]);
  await waitFor(() => expect(mockApi.setStarred).toHaveBeenCalledWith("First", true));
  await waitFor(() => expect(JSON.stringify(screen.toJSON()).indexOf("First")).toBeLessThan(JSON.stringify(screen.toJSON()).indexOf("Second")));
  expect(screen.queryByRole("button", { name: "Upload a new version" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Send to publications" })).toBeNull();
});

test("published books sit in their own tab, apart from works in progress", async () => {
  mockApi.listWorks.mockResolvedValue([work("Draft", false, false), { ...work("Book", false, false), is_published: true }]);
  await render(<Manuscripts />);
  await screen.findByText("Draft");
  expect(screen.queryByText("Book")).toBeNull();
  expect(screen.getByRole("tab", { name: "Published (1)" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("tab", { name: "Published (1)" }));
  expect(await screen.findByText("Book")).toBeOnTheScreen();
  expect(screen.queryByText("Draft")).toBeNull();
  expect(screen.queryByRole("button", { name: "Upload a new manuscript" })).toBeNull();
  expect(screen.queryByText(i18n.t("manuscripts.privacyBanner"))).toBeNull();
  expect(screen.queryByText(/Not submitted yet/)).toBeNull();
});
test("the published tab has its own empty state", async () => {
  await render(<Manuscripts />);
  await screen.findByText("First");
  await fireEvent.press(screen.getByRole("tab", { name: "Published (0)" }));
  expect(await screen.findByText("Your published books will appear here.")).toBeOnTheScreen();
});
test("the upload button is a wide burgundy button with an upload icon", async () => {
  await render(<Manuscripts />);
  const button = await screen.findByRole("button", { name: "Upload a new manuscript" });
  expect(button).toHaveStyle({ backgroundColor: colors.burgundy });
  expect(button).not.toHaveStyle({ alignSelf: "flex-start" });
  expect(within(button).getByTestId("button-icon", { includeHiddenElements: true })).toBeOnTheScreen();
});
test("a wide screen opens the chosen work beside the list", async () => {
  mockWide = true;
  await render(<Manuscripts />);
  expect(await screen.findByText("Choose a manuscript from the list.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "First" }));
  expect(mockSetParams).toHaveBeenCalledWith({ work: "First" });
});
test("the chosen work in the address shows its versions", async () => {
  mockWide = true; mockParams = { work: "First" };
  await render(<Manuscripts />);
  expect(await screen.findByRole("button", { name: "Upload a new version" })).toBeOnTheScreen();
});
test("wide submissions are a table", async () => {
  mockWide = true;
  mockApi.listMySubmissions.mockResolvedValue([{ id: "s", status: "submitted", submitted_at: "2026-10-01", status_changed_at: "2026-10-01", work_title: "First", version_id: "First-v", version_label: null, call_title: "Autumn", publisher_name: "Press", publisher_kind: "publishing_house", opened: true }]);
  await render(<Manuscripts />);
  await fireEvent.press(screen.getByRole("tab", { name: "Submissions" }));
  expect(await screen.findByText("Publication")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Open: First, Press" }));
  expect(mockPush).toHaveBeenCalledWith("/submission/s");
});
