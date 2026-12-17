import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";

import MapScreen from "@/app/(app)/map";
import * as discoveriesApi from "@/features/discoveries/api";
import * as api from "@/features/map/api";
import { locationAccess } from "@/features/map/location-access";
import type { MapItem } from "@/features/map/types";
import { meAvatar } from "@/features/map/me-avatar";
import i18n from "@/i18n";

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
let mockSession: { userId: string; kind: "person" | "publisher"; authorEnabled: boolean } = { userId: "me", kind: "person", authorEnabled: false };
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]),
}));
jest.mock("@/features/discoveries/api", () => ({ ...jest.requireActual("@/features/discoveries/api"), myDiscoveries: jest.fn().mockResolvedValue([]) }));
jest.mock("@/features/map/location-access", () => ({ locationAccess: jest.fn() }));
jest.mock("@/features/account/session", () => ({ useSession: () => mockSession }));
jest.mock("@/features/map/api", () => {
  const actual = jest.requireActual("@/features/map/api");
  return { ...actual, mapItems: jest.fn(), myEventInvitations: jest.fn(), literaryPlaces: jest.fn(), searchPlaces: jest.fn() };
});
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@/features/discoveries/api", () => ({ ...jest.requireActual("@/features/discoveries/api"), myDiscoveries: jest.fn(), myCreatedDiscoveries: jest.fn() }));
jest.mock("@/features/map/me-avatar", () => ({ meAvatar: jest.fn() }));
const mockFocus = jest.fn();
const mockAvatar = jest.fn();
const mockPlaces = jest.fn();
const mockDom = jest.fn();
const mockFound = jest.fn();
let mockSelect: (id: string | null) => Promise<void> = async () => {};
const mockPermission = jest.fn();
const mockPosition = jest.fn();
jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: () => mockPermission(),
  watchPositionAsync: (...a: unknown[]) => mockPosition(...a),
  Accuracy: { High: 4 },
}));
jest.mock("@/features/map/map-canvas", () => {
  const { Pressable, Text, View } = require("react-native");
  return {
    __esModule: true,
    default: (props: { found?: unknown; items: MapItem[]; picking: boolean; avatar?: unknown; places?: unknown; dom?: unknown; focus: { lat: number; lng: number } | null; onSelect(id: string): void; onCenter(c: { lat: number; lng: number }): void }) => {
      mockFocus(props.focus);
      mockAvatar(props.avatar);
      mockPlaces(props.places);
      mockDom(props.dom);
      mockFound(props.found);
      mockSelect = props.onSelect as typeof mockSelect;
      return (
      <View>
        {props.items.map((item) => (
          <Pressable key={item.id} testID={`marker-${item.id}`} onPress={() => props.onSelect(item.id)}>
            <Text>{item.id}</Text>
          </Pressable>
        ))}
        {props.picking ? <Pressable testID="move-map" onPress={() => props.onCenter({ lat: 44.4, lng: 26.1 })} /> : null}
      </View>
      );
    },
  };
});

const mockApi = jest.mocked(api);
const mockDiscoveries = jest.mocked(discoveriesApi);
const mockAccountAvatar = jest.mocked(meAvatar);
const event = (id: string, extra: Partial<MapItem> = {}): MapItem => ({ kind: "event", id, title: `Event ${id}`, lat: 44.43, lng: 26.1, startsAt: "2030-12-10T16:00:00Z", timezone: "Europe/Bucharest", venue: "Bookshop", cancelled: false, creatorId: "a", creatorName: "Ana", hint: null, followed: false, unlocked: false, ...extra });
const items: MapItem[] = [
  event("e1", { followed: true }),
  event("e2", { cancelled: true, title: "Gone" }),
  { ...event("d1"), kind: "discovery", title: "Under the bridge", startsAt: null, timezone: null, venue: null, hint: "Where the water changes voice" },
];

beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockSession = { userId: "me", kind: "person", authorEnabled: false };
  mockApi.mapItems.mockResolvedValue(items);
  mockApi.myEventInvitations.mockResolvedValue([]);
  mockApi.literaryPlaces.mockResolvedValue([]);
  jest.mocked(locationAccess).mockResolvedValue(true);
  mockAccountAvatar.mockResolvedValue({ uri: null, tint: "#E9CFD3", generated: false });
  mockPermission.mockResolvedValue({ status: "granted" });
  mockPosition.mockResolvedValue({ remove: jest.fn() });
});

test("gives the map the reader's photo or generated avatar for the drop over their position", async () => {
  const generated = { uri: "data:image/svg+xml;utf8,x", tint: "#EFD9AE", generated: true };
  mockAccountAvatar.mockResolvedValue(generated);
  await render(<MapScreen />);
  await waitFor(() => expect(mockAvatar).toHaveBeenLastCalledWith(generated));
});

test("uses the fallback WebView for the map on iOS", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "ios");
  try {
    await render(<MapScreen />);
    expect(await screen.findByTestId("marker-e1")).toBeOnTheScreen();
    expect(mockDom).toHaveBeenLastCalledWith(expect.objectContaining({ useExpoDOMWebView: false }));
  } finally {
    platform.restore();
  }
});

test("gives the map the bookshops, libraries and cafés, and still opens when they cannot be read", async () => {
  const cafe = { id: "p1", name: "Mapamond Café", kind: "cafe", lat: 45.7329, lng: 21.2312, address: "Strada Salcâmilor 37" };
  mockApi.literaryPlaces.mockResolvedValue([cafe] as never);
  await render(<MapScreen />);
  await waitFor(() => expect(mockPlaces).toHaveBeenLastCalledWith([cafe]));
});

test("a failure reading the places leaves the map and its events", async () => {
  mockApi.literaryPlaces.mockRejectedValue(new Error("offline"));
  await render(<MapScreen />);
  expect(await screen.findByTestId("marker-e1")).toBeOnTheScreen();
  expect(screen.queryByText("We couldn't load the map items. Try again.")).toBeNull();
});

test("shows markers and a framed sheet for the selected item", async () => {
  await render(<MapScreen />);
  await fireEvent.press(await screen.findByTestId("marker-e1"));
  expect(screen.getByText("Event e1")).toBeOnTheScreen();
  expect(screen.getByText(/Ana/)).toBeOnTheScreen();
  expect(screen.getAllByTestId("frame-star", { includeHiddenElements: true })).toHaveLength(2);
  await fireEvent.press(screen.getByRole("button", { name: "Open" }));
  expect(mockPush).toHaveBeenCalledWith("/event/e1");
});

test("Followed keeps only followed items", async () => {
  await render(<MapScreen />);
  await screen.findByTestId("marker-e2");
  await fireEvent.press(screen.getByLabelText("Followed"));
  expect(screen.getByTestId("marker-e1")).toBeOnTheScreen();
  expect(screen.queryByTestId("marker-e2")).toBeNull();
  expect(screen.queryByTestId("marker-d1")).toBeNull();
});

test("Discoveries shows discoveries on the map, and the list toggle shows what was discovered, newest first", async () => {
  mockDiscoveries.myDiscoveries.mockResolvedValue([{ id: "d1", title: "Under the bridge", creatorName: "Ana", unlockedAt: "2030-01-01T10:00:00Z", removed: false, favorite: false }]);
  await render(<MapScreen />);
  await screen.findByTestId("marker-e2");
  await fireEvent.press(screen.getByLabelText("Discoveries"));
  expect(screen.getByTestId("marker-d1")).toBeOnTheScreen();
  expect(screen.queryByTestId("marker-e1")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "List" }));
  expect(await screen.findByText("Under the bridge")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Map" })).toBeOnTheScreen();
});

test("a writer filters Discoveries to those they created, on the map and in the list", async () => {
  mockSession = { userId: "me", kind: "person", authorEnabled: true };
  mockDiscoveries.myDiscoveries.mockResolvedValue([]);
  mockDiscoveries.myCreatedDiscoveries.mockResolvedValue([{ id: "d9", title: "My own place", creatorName: "", unlockedAt: "2030-01-01T10:00:00Z", removed: false, favorite: false }]);
  await render(<MapScreen />);
  await fireEvent.press(await screen.findByLabelText("Discoveries"));
  await fireEvent.press(await screen.findByRole("button", { name: "Show" }));
  await fireEvent.press(screen.getByText("Created by me"));
  expect(screen.queryByTestId("marker-d1")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "List" }));
  expect(await screen.findByText("My own place")).toBeOnTheScreen();
  expect(mockDiscoveries.myCreatedDiscoveries).toHaveBeenCalledWith("me");
});

test("Favorites keeps only the favourite discoveries, on the map and in the list", async () => {
  mockDiscoveries.myDiscoveries.mockResolvedValue([
    { id: "d1", title: "Under the bridge", creatorName: "Ana", unlockedAt: "2030-02-01T10:00:00Z", removed: false, favorite: true },
    { id: "d7", title: "Not a favourite", creatorName: "Ana", unlockedAt: "2030-01-01T10:00:00Z", removed: false, favorite: false },
  ]);
  await render(<MapScreen />);
  await fireEvent.press(await screen.findByLabelText("Discoveries"));
  await fireEvent.press(await screen.findByRole("button", { name: "Show" }));
  await fireEvent.press(screen.getByText("Favorites"));
  expect(await screen.findByTestId("marker-d1")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "List" }));
  expect(await screen.findByText("Under the bridge")).toBeOnTheScreen();
  expect(screen.queryByText("Not a favourite")).toBeNull();
});

test("readers can filter to Favorites but not to Created by me", async () => {
  await render(<MapScreen />);
  await fireEvent.press(await screen.findByLabelText("Discoveries"));
  await fireEvent.press(await screen.findByRole("button", { name: "Show" }));
  expect(screen.getByText("Favorites")).toBeOnTheScreen();
  expect(screen.queryByText("Created by me")).toBeNull();
});

test("the note about an empty map goes after two seconds", async () => {
  jest.useFakeTimers();
  mockApi.mapItems.mockResolvedValue([]);
  await render(<MapScreen />);
  expect(await screen.findByText("No events or discoveries here yet.")).toBeOnTheScreen();
  await act(async () => { jest.advanceTimersByTime(2100); });
  expect(screen.queryByText("No events or discoveries here yet.")).toBeNull();
  jest.useRealTimers();
});

test("an empty list shows the mascot with a line for the pill", async () => {
  mockApi.mapItems.mockResolvedValue([]);
  await render(<MapScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "List" }));
  expect(await screen.findByText("No events or discoveries here yet.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText("Followed"));
  expect(screen.getByText("No events from the accounts you follow yet.")).toBeOnTheScreen();
});

test("List shows every event as a row and Cancelled in words, and no discoveries", async () => {
  await render(<MapScreen />);
  await screen.findByTestId("marker-e2");
  await fireEvent.press(screen.getByRole("button", { name: "List" }));
  expect(screen.getByText("Event e1")).toBeOnTheScreen();
  expect(screen.queryByText("Under the bridge")).toBeNull();
  expect(screen.getByText(/^Cancelled · /)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("Event e1"));
  expect(mockPush).toHaveBeenCalledWith("/event/e1");
});

test("the list under Followed holds only followed events", async () => {
  await render(<MapScreen />);
  await screen.findByTestId("marker-e2");
  await fireEvent.press(screen.getByRole("button", { name: "List" }));
  await fireEvent.press(screen.getByRole("button", { name: "Followed" }));
  expect(screen.getByText("Event e1")).toBeOnTheScreen();
  expect(screen.queryByText("Gone")).toBeNull();
  expect(screen.queryByText("Under the bridge")).toBeNull();
});

test("readers never see Add here", async () => {
  await render(<MapScreen />);
  await screen.findByTestId("marker-e1");
  expect(screen.queryByRole("button", { name: "Add here" })).toBeNull();
});

test.each([
  ["writer", { userId: "me", kind: "person" as const, authorEnabled: true }],
  ["publication", { userId: "me", kind: "publisher" as const, authorEnabled: false }],
])("a %s sees Add here under Discoveries only, on the map and in the list", async (_name, session) => {
  mockSession = session;
  await render(<MapScreen />);
  await screen.findByTestId("marker-e1");
  expect(screen.queryByRole("button", { name: "Add here" })).toBeNull();
  await fireEvent.press(screen.getByLabelText("Followed"));
  expect(screen.queryByRole("button", { name: "Add here" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "List" }));
  await fireEvent.press(screen.getByLabelText("All events"));
  expect(screen.queryByRole("button", { name: "Add here" })).toBeNull();
  await fireEvent.press(screen.getByLabelText("Discoveries"));
  expect(screen.getByRole("button", { name: "Add here" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Map" }));
  expect(screen.getByRole("button", { name: "Add here" })).toBeOnTheScreen();
});

test("a reader opens a place search from the lupa at the bottom left, near where they are, and the map goes to the pick", async () => {
  mockPosition.mockImplementation(async (_options: unknown, listener: (fix: unknown) => void) => {
    listener({ coords: { latitude: 45.7537, longitude: 21.2257, accuracy: 10 } });
    return { remove: jest.fn() };
  });
  mockApi.searchPlaces.mockResolvedValue([{ name: "Muzeul de Artă, Timișoara", lat: 45.7585, lng: 21.2288 }]);
  await render(<MapScreen />);
  expect(screen.queryByLabelText("Search a place")).toBeNull();
  await fireEvent.press(await screen.findByRole("button", { name: "Search the map" }));
  await fireEvent.changeText(screen.getByLabelText("Search a place"), "muzeu");
  await fireEvent.press(await screen.findByText("Muzeul de Artă, Timișoara"));
  expect(mockApi.searchPlaces).toHaveBeenCalledWith("muzeu", "en", expect.objectContaining({ near: { lat: 45.7537, lng: 21.2257 } }));
  await waitFor(() => expect(mockFocus).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 45.7585, lng: 21.2288 })));
  expect(screen.queryByLabelText("Search a place")).toBeNull();
  // The map marks the place that was searched, with its name, so it can be told apart from the rest.
  expect(mockFound).toHaveBeenLastCalledWith({ lat: 45.7585, lng: 21.2288, name: "Muzeul de Artă, Timișoara" });
  // Tapping an empty spot of the map takes the mark away.
  await act(async () => { await mockSelect(null); });
  expect(mockFound).toHaveBeenLastCalledWith(null);
});

test("place search hides the map and finds Cărturești even if the geocoder fails", async () => {
  mockSession = { userId: "me", kind: "person", authorEnabled: true };
  const bookshop = { id: "mercy", name: "Cărturești", kind: "bookshop" as const, address: "Str. Florimund Mercy, nr. 7", lat: 45.757053, lng: 21.228811 };
  mockApi.literaryPlaces.mockResolvedValue([bookshop]);
  mockApi.searchPlaces.mockRejectedValue(new Error("geocoder unavailable"));
  await render(<MapScreen />);
  await fireEvent.press(await screen.findByLabelText("Discoveries"));
  expect(screen.getByRole("button", { name: "Show" })).toBeOnTheScreen();
  await fireEvent.press(await screen.findByRole("button", { name: "Add here" }));
  await fireEvent.changeText(screen.getByLabelText("Search a place"), "carturesti");
  expect(screen.getByLabelText("Searching for places")).toBeOnTheScreen();
  expect(screen.queryByTestId("move-map")).toBeNull();
  await waitFor(() => expect(screen.queryByLabelText("Searching for places")).toBeNull());
  await fireEvent.press(screen.getByText(/^Cărturești, Str\. Florimund Mercy/));
  expect(mockFocus).toHaveBeenLastCalledWith({ lat: bookshop.lat, lng: bookshop.lng, animate: false, requestId: 1 });
  expect(screen.queryByRole("button", { name: "Show" })).toBeNull();
  await fireEvent.press(screen.getByTestId("move-map"));
  await fireEvent.press(screen.getByRole("button", { name: "Put it here" }));
  expect(mockPush).toHaveBeenCalledWith("/discovery/edit?lat=44.4&lng=26.1");
  await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("button", { name: "Show" })).toBeOnTheScreen();
});

test("a publication places a discovery the same way", async () => {
  mockSession = { userId: "me", kind: "publisher", authorEnabled: false };
  await render(<MapScreen />);
  await fireEvent.press(await screen.findByLabelText("Discoveries"));
  await fireEvent.press(await screen.findByRole("button", { name: "Add here" }));
  await fireEvent.press(screen.getByTestId("move-map"));
  await fireEvent.press(screen.getByRole("button", { name: "Put it here" }));
  expect(mockPush).toHaveBeenCalledWith("/discovery/edit?lat=44.4&lng=26.1");
});

test("opening a discovery goes to its page", async () => {
  await render(<MapScreen />);
  await fireEvent.press(await screen.findByTestId("marker-d1"));
  await fireEvent.press(await screen.findByRole("button", { name: "Open" }));
  expect(mockPush).toHaveBeenCalledWith("/discovery/d1");
});
