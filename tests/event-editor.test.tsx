import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import Create from "@/app/(app)/(tabs)/create";
import EventEditor from "@/app/(app)/event/edit";
import * as communityApi from "@/features/community/api";
import * as api from "@/features/map/api";
import type { EventDetail } from "@/features/map/api";
import * as searchApi from "@/features/search/api";
import i18n from "@/i18n";

import { SafeArea } from "./helpers/safe-area";

let mockParams: Record<string, string> = {};
let mockSession: { userId: string; kind: "person" | "publisher"; authorEnabled: boolean } = { userId: "w1", kind: "person", authorEnabled: true };
jest.mock("expo-router", () => ({
  useCanGoBack: () => true,
  router: { canGoBack: () => true, push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]),
}));
jest.mock("@/features/manuscripts/pdf-reader", () => ({ PdfReader: () => null }));
jest.mock("@/features/account/session", () => ({ useSession: () => mockSession }));
jest.mock("@/features/map/api", () => ({ ...jest.requireActual("@/features/map/api"), createEvent: jest.fn(), updateEvent: jest.fn(), eventDetail: jest.fn(), literaryPlaces: jest.fn().mockResolvedValue([]) }));
jest.mock("@/features/search/api", () => ({ ...jest.requireActual("@/features/search/api"), search: jest.fn() }));
jest.mock("@/features/community/api", () => ({ ...jest.requireActual("@/features/community/api"), searchPublicWorks: jest.fn(), prepareImage: jest.fn(), uploadImage: jest.fn(), imageUrl: (p: string) => `https://example.test/${p}` }));
const mockPickImage = jest.fn();
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: (...a: unknown[]) => mockPickImage(...a) }));
jest.mock("@/features/map/map-canvas", () => {
  const { Pressable } = require("react-native");
  return {
    __esModule: true,
    default: (props: { onCenter(c: { lat: number; lng: number }): void }) => <Pressable testID="move-map" onPress={() => props.onCenter({ lat: 45, lng: 25 })} />,
  };
});

const mockApi = jest.mocked(api);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

async function fill(fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) await fireEvent.changeText(screen.getByLabelText(label), value);
}
const save = () => fireEvent.press(screen.getByRole("button", { name: "Publish the event" }));

beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { lat: "44.4", lng: "26.1" };
  mockSession = { userId: "w1", kind: "person", authorEnabled: true };
  mockApi.createEvent.mockResolvedValue("new1");
  mockApi.updateEvent.mockResolvedValue();
});

test("creates an event at the pin with the device zone", async () => {
  await render(<EventEditor />, { wrapper: SafeArea });
  await fill({ Title: "Book launch", "Date (YYYY-MM-DD)": "2030-12-10", "Starts at (HH:MM)": "18:00" });
  await save();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/event/new1"));
  expect(mockApi.createEvent).toHaveBeenCalledWith(expect.objectContaining({
    title: "Book launch", lat: 44.4, lng: 26.1, timezone: zone, startsAt: api.eventStartIso("2030-12-10", "18:00"), endsAt: null, registrationUrl: null, participantIds: [], workIds: [],
  }));
});

test("a picked cover photo is uploaded to the events folder and sent as coverPath", async () => {
  mockPickImage.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///c.jpg", width: 10, height: 10 }] });
  jest.mocked(communityApi.prepareImage).mockResolvedValue({ uri: "file:///c-small.jpg" });
  jest.mocked(communityApi.uploadImage).mockResolvedValue("w1/events/c.jpg");
  await render(<EventEditor />, { wrapper: SafeArea });
  await fill({ Title: "Book launch", "Date (YYYY-MM-DD)": "2030-12-10", "Starts at (HH:MM)": "18:00" });
  await fireEvent.press(screen.getByRole("button", { name: "Add a cover photo" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Remove the cover photo" })).toBeOnTheScreen());
  await save();
  await waitFor(() => expect(communityApi.uploadImage).toHaveBeenCalledWith("w1", { uri: "file:///c-small.jpg" }, "public-media", "events"));
  expect(mockApi.createEvent).toHaveBeenCalledWith(expect.objectContaining({ coverPath: "w1/events/c.jpg" }));
});

test("no cover photo sends coverPath null", async () => {
  await render(<EventEditor />, { wrapper: SafeArea });
  await fill({ Title: "Book launch", "Date (YYYY-MM-DD)": "2030-12-10", "Starts at (HH:MM)": "18:00" });
  await save();
  await waitFor(() => expect(mockApi.createEvent).toHaveBeenCalledWith(expect.objectContaining({ coverPath: null })));
});

test("moving the mini map moves the pin", async () => {
  await render(<EventEditor />, { wrapper: SafeArea });
  await fill({ Title: "Book launch", "Date (YYYY-MM-DD)": "2030-12-10", "Starts at (HH:MM)": "18:00" });
  await fireEvent.press(screen.getByTestId("move-map"));
  await save();
  await waitFor(() => expect(mockApi.createEvent).toHaveBeenCalledWith(expect.objectContaining({ lat: 45, lng: 25 })));
});

test.each([
  [{ "Starts at (HH:MM)": "25:00" }, "Check the date and time."],
  [{ "Ends at (HH:MM, optional)": "17:00" }, "The end must come after the start."],
  [{ "Registration link (https, optional)": "http://tickets.example" }, "The link must start with https://."],
])("refuses %p", async (wrong, message) => {
  await render(<EventEditor />, { wrapper: SafeArea });
  await fill({ Title: "Book launch", "Date (YYYY-MM-DD)": "2030-12-10", "Starts at (HH:MM)": "18:00", ...wrong });
  await save();
  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(mockApi.createEvent).not.toHaveBeenCalled();
});

test("adds participants and books from search", async () => {
  jest.mocked(searchApi.search).mockResolvedValue([{ category: "author", id: "w2", title: "Dan", subtitle: null, body: null }]);
  jest.mocked(communityApi.searchPublicWorks).mockResolvedValue([{ id: "b1", title: "The River" }]);
  await render(<EventEditor />, { wrapper: SafeArea });
  await fill({ Title: "Book launch", "Date (YYYY-MM-DD)": "2030-12-10", "Starts at (HH:MM)": "18:00" });
  await fill({ "Add a writer or publication": "Da" });
  await fireEvent.press(await screen.findByText("Dan"));
  expect(searchApi.search).toHaveBeenCalledWith("Da", ["author", "publisher"], 10, 0);
  expect(screen.getByText("They appear on the event only after they confirm.")).toBeOnTheScreen();
  await fill({ "Add a book": "Ri" });
  await fireEvent.press(await screen.findByText("The River"));
  await save();
  await waitFor(() => expect(mockApi.createEvent).toHaveBeenCalledWith(expect.objectContaining({ participantIds: ["w2"], workIds: ["b1"] })));
});

test("edit mode loads the event and calls updateEvent", async () => {
  mockParams = { id: "e1" };
  const startsAt = api.eventStartIso("2030-12-10", "18:00")!;
  const detail: EventDetail = {
    id: "e1", title: "Book launch", description: null, startsAt, endsAt: null, timezone: "Europe/Bucharest", venue: "Bookshop", lat: 44.43, lng: 26.1,
    registrationUrl: null, coverPath: null, cancelled: false, isCreator: true, creator: { id: "w1", name: "Ana" },
    participants: [{ id: "w1", name: "Ana", status: "confirmed" }, { id: "w2", name: "Dan", status: "pending" }],
    works: [{ id: "b1", title: "The River", coverPath: null, coverTitleColor: null }], myIntent: null, myInvitation: null,
  };
  mockApi.eventDetail.mockResolvedValue(detail);
  await render(<EventEditor />, { wrapper: SafeArea });
  expect(await screen.findByDisplayValue("Book launch")).toBeOnTheScreen();
  expect(screen.getByDisplayValue("18:00")).toBeOnTheScreen();
  await fill({ Title: "Book launch, new hour" });
  await save();
  await waitFor(() => expect(mockApi.updateEvent).toHaveBeenCalledWith("e1", expect.objectContaining({
    title: "Book launch, new hour", startsAt, timezone: "Europe/Bucharest", lat: 44.43, lng: 26.1, participantIds: ["w2"], workIds: ["b1"],
  })));
  expect(router.back).toHaveBeenCalled();
});

test("a server refusal says the event wasn't saved", async () => {
  mockApi.createEvent.mockRejectedValue(new Error("not allowed"));
  await render(<EventEditor />, { wrapper: SafeArea });
  await fill({ Title: "Book launch", "Date (YYYY-MM-DD)": "2030-12-10", "Starts at (HH:MM)": "18:00" });
  await save();
  expect(await screen.findByText("We couldn't save the event. Try again.")).toBeOnTheScreen();
});

test('the "+" tab sends writers to the event editor', async () => {
  mockParams = {};
  await render(<Create />, { wrapper: SafeArea });
  await fireEvent.press(screen.getByRole("tab", { name: "Event" }));
  expect(router.push).toHaveBeenCalledWith("/event/edit");
  expect(screen.getByRole("tab", { name: "Post", selected: true })).toBeOnTheScreen();
});

test('readers get no "Event" in the "+" tab', async () => {
  mockParams = {};
  mockSession = { userId: "r1", kind: "person", authorEnabled: false };
  await render(<Create />, { wrapper: SafeArea });
  expect(screen.queryByRole("tab", { name: "Event" })).toBeNull();
});
