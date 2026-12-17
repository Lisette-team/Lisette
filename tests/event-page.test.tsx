import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import EventPage from "@/app/(app)/event/[id]";
import * as api from "@/features/map/api";
import type { EventDetail } from "@/features/map/api";
import i18n from "@/i18n";

const mockPush = jest.fn();
let mockSession: { userId: string; kind: "person" | "publisher"; authorEnabled: boolean } = { userId: "reader", kind: "person", authorEnabled: false };
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), canGoBack: () => true },
  useCanGoBack: () => true,
  useLocalSearchParams: () => ({ id: "e1" }),
  useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]),
}));
jest.mock("@/features/account/session", () => ({ useSession: () => mockSession }));
jest.mock("@/features/map/api", () => ({
  ...jest.requireActual("@/features/map/api"),
  eventDetail: jest.fn(),
  cancelEvent: jest.fn(),
  confirmParticipant: jest.fn(),
  setEventIntent: jest.fn(),
}));

const mockApi = jest.mocked(api);
const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const detail = (extra: Partial<EventDetail> = {}): EventDetail => ({
  id: "e1", title: "Book launch", description: "An evening with the author.", startsAt: "2030-12-10T16:00:00Z", endsAt: null, timezone: deviceZone,
  venue: "Bookshop, Main St 1", lat: 44.43, lng: 26.1, coverPath: null, cancelled: false, isCreator: false,
  creator: { id: "w1", name: "Ana" },
  participants: [{ id: "w1", name: "Ana", status: "confirmed" }, { id: "w2", name: "Dan", status: "confirmed" }],
  works: [{ id: "b1", title: "The River", coverPath: null, coverTitleColor: null }],
  myIntent: null, myInvitation: null, ...extra,
});

beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  jest.clearAllMocks();
  mockSession = { userId: "reader", kind: "person", authorEnabled: false };
  mockApi.eventDetail.mockResolvedValue(detail());
  mockApi.setEventIntent.mockResolvedValue();
  mockApi.cancelEvent.mockResolvedValue();
  mockApi.confirmParticipant.mockResolvedValue();
});

test("shows the cover photo when there is one", async () => {
  mockApi.eventDetail.mockResolvedValue(detail({ coverPath: "w1/events/c.jpg" }));
  await render(<EventPage />);
  expect(await screen.findByLabelText("Cover photo of Book launch")).toBeOnTheScreen();
});

test("shows date, venue, confirmed participants and books", async () => {
  await render(<EventPage />);
  expect(await screen.findByText("Book launch")).toBeOnTheScreen();
  expect(screen.getByText("Bookshop, Main St 1")).toBeOnTheScreen();
  expect(screen.getByText("Dan")).toBeOnTheScreen();
  expect(screen.getByText("The River")).toBeOnTheScreen();
  expect(screen.getByText(api.formatEventTime("2030-12-10T16:00:00Z", deviceZone, "en"))).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("The River"));
  expect(mockPush).toHaveBeenCalledWith("/book/b1");
  // The place is a button, and there is no external registration link.
  await fireEvent.press(screen.getByRole("button", { name: "See on the map" }));
  expect(mockPush).toHaveBeenCalledWith("/map?focus=e1");
  expect(screen.queryByText(/Registration/)).toBeNull();
});

test("the question has three answers: yes, maybe and no; pressing the chosen one again clears it", async () => {
  await render(<EventPage />);
  expect(await screen.findByText("Are you coming?")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Going" }));
  await waitFor(() => expect(mockApi.setEventIntent).toHaveBeenCalledWith("e1", "going"));
  await fireEvent.press(screen.getByRole("button", { name: "Maybe" }));
  await waitFor(() => expect(mockApi.setEventIntent).toHaveBeenLastCalledWith("e1", "interested"));
  await fireEvent.press(screen.getByRole("button", { name: "Not going" }));
  await waitFor(() => expect(mockApi.setEventIntent).toHaveBeenLastCalledWith("e1", "not_going"));
  await fireEvent.press(screen.getByRole("button", { name: "Not going" }));
  await waitFor(() => expect(mockApi.setEventIntent).toHaveBeenLastCalledWith("e1", null));
  expect(screen.getByText("This shows your interest. It isn't a ticket or a booking.")).toBeOnTheScreen();
});

test.each([
  ["the creator", () => mockApi.eventDetail.mockResolvedValue(detail({ isCreator: true }))],
  ["a publication", () => (mockSession = { userId: "house", kind: "publisher", authorEnabled: false })],
  ["a cancelled event", () => mockApi.eventDetail.mockResolvedValue(detail({ cancelled: true }))],
])("no intent controls for %s", async (_name, arrange) => {
  arrange();
  await render(<EventPage />);
  await screen.findByText("Book launch");
  expect(screen.queryByRole("button", { name: "Going" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Maybe" })).toBeNull();
  expect(screen.queryByText("Are you coming?")).toBeNull();
});

test("a cancelled event keeps its page with a banner", async () => {
  mockApi.eventDetail.mockResolvedValue(detail({ cancelled: true }));
  await render(<EventPage />);
  expect(await screen.findByText("This event was cancelled.")).toBeOnTheScreen();
  expect(screen.getByText("Book launch")).toBeOnTheScreen();
});

test("a pending invitee can confirm or decline", async () => {
  mockApi.eventDetail.mockResolvedValue(detail({ myInvitation: "pending" }));
  await render(<EventPage />);
  expect(await screen.findByText("Ana listed you as a participant.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(mockApi.confirmParticipant).toHaveBeenCalledWith("e1", true));
});

test("the creator cancels after confirming in a dialog", async () => {
  mockApi.eventDetail.mockResolvedValue(detail({ isCreator: true }));
  await render(<EventPage />);
  await fireEvent.press(await screen.findByRole("button", { name: "Edit" }));
  expect(mockPush).toHaveBeenCalledWith("/event/edit?id=e1");
  await fireEvent.press(screen.getByRole("button", { name: "Cancel event" }));
  expect(mockApi.cancelEvent).not.toHaveBeenCalled();
  expect(screen.getByText("Cancel this event?")).toBeOnTheScreen();
  await fireEvent.press(screen.getAllByRole("button", { name: "Cancel event" }).at(-1)!);
  await waitFor(() => expect(mockApi.cancelEvent).toHaveBeenCalledWith("e1"));
});

test("the zone is shown when it differs from the device's", async () => {
  const other = deviceZone === "Pacific/Auckland" ? "Europe/Lisbon" : "Pacific/Auckland";
  mockApi.eventDetail.mockResolvedValue(detail({ timezone: other }));
  await render(<EventPage />);
  expect(await screen.findByText(`Time zone: ${other}`)).toBeOnTheScreen();
});

test("the zone is not shown when it is the device's", async () => {
  await render(<EventPage />);
  await screen.findByText("Book launch");
  expect(screen.queryByText(/Time zone:/)).toBeNull();
});

test("a missing event says it isn't available", async () => {
  mockApi.eventDetail.mockResolvedValue(null);
  await render(<EventPage />);
  expect(await screen.findByText("This event isn't available.")).toBeOnTheScreen();
});
