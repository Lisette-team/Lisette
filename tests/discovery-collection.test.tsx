import { fireEvent, render, screen } from "@testing-library/react-native";

import * as api from "@/features/discoveries/api";
import { Collection } from "@/features/discoveries/collection";
import i18n from "@/i18n";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock("@/features/discoveries/api", () => ({ ...jest.requireActual("@/features/discoveries/api"), myDiscoveries: jest.fn(), myCreatedDiscoveries: jest.fn() }));
const mockApi = jest.mocked(api);

beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => jest.clearAllMocks());

test("lists unlocked discoveries newest first, with no totals, and opening a row goes to it", async () => {
  mockApi.myDiscoveries.mockResolvedValue([
    { id: "d2", title: "Newer", creatorName: "Ana", unlockedAt: "2030-02-01T10:00:00Z", removed: false, favorite: false },
    { id: "d1", title: "Older", creatorName: "Ana", unlockedAt: "2030-01-01T10:00:00Z", removed: true, favorite: false },
  ]);
  await render(<Collection userId="me" />);
  const rows = await screen.findAllByRole("button");
  expect(rows[0]).toHaveTextContent(/Newer/);
  expect(rows[1]).toHaveTextContent(/Older/);
  expect(screen.queryByText(/^\d+$/)).toBeNull();
  expect(screen.queryByText(/\d+ discoveries/)).toBeNull();
  await fireEvent.press(rows[0]);
  expect(mockPush).toHaveBeenCalledWith("/discovery/d2");
});

test("an empty collection explains what appears there", async () => {
  mockApi.myDiscoveries.mockResolvedValue([]);
  await render(<Collection userId="me" />);
  expect(await screen.findByText("Discoveries you unlock appear here, to reread from anywhere.")).toBeOnTheScreen();
});

test("created by me lists what the account placed, newest first, with no author line", async () => {
  mockApi.myCreatedDiscoveries.mockResolvedValue([
    { id: "d3", title: "Placed last", creatorName: "", unlockedAt: "2030-03-01T10:00:00Z", removed: false, favorite: false },
    { id: "d1", title: "Placed first", creatorName: "", unlockedAt: "2030-01-01T10:00:00Z", removed: false, favorite: false },
  ]);
  await render(<Collection userId="me" shelf="created" />);
  const rows = await screen.findAllByRole("button");
  expect(rows[0]).toHaveTextContent(/Placed last/);
  expect(screen.queryByText(/^by /)).toBeNull();
  expect(mockApi.myCreatedDiscoveries).toHaveBeenCalledWith("me");
  expect(mockApi.myDiscoveries).not.toHaveBeenCalled();
});

test("favorites keeps only the ones marked, still newest first", async () => {
  mockApi.myDiscoveries.mockResolvedValue([
    { id: "d3", title: "Loved newer", creatorName: "Ana", unlockedAt: "2030-03-01T10:00:00Z", removed: false, favorite: true },
    { id: "d2", title: "Plain", creatorName: "Ana", unlockedAt: "2030-02-01T10:00:00Z", removed: false, favorite: false },
    { id: "d1", title: "Loved older", creatorName: "Ana", unlockedAt: "2030-01-01T10:00:00Z", removed: false, favorite: true },
  ]);
  await render(<Collection userId="me" shelf="favorites" />);
  const rows = await screen.findAllByRole("button");
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent(/Loved newer/);
  expect(rows[1]).toHaveTextContent(/Loved older/);
});
