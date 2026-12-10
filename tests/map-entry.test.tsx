import { fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";

import { createFakeSupabase, type FakeSupabase } from "./helpers/fake-supabase";

const mockDeviceStorage = new Map<string, string>();
let mockSupabase: FakeSupabase;

jest.mock("@/features/manuscripts/pdf-reader", () => ({ PdfReader: () => null }));
jest.mock("@/features/map/map-canvas", () => ({ __esModule: true, default: () => null }));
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
jest.mock("@/ui/launch-video", () => ({ LaunchVideo: () => null }));
jest.mock("@/features/community/api", () => ({
  ...jest.requireActual("@/features/community/api"),
  feedPage: jest.fn(async () => []),
}));
jest.mock("@/features/library/api", () => ({
  ...jest.requireActual("@/features/library/api"),
  followedLibrary: jest.fn(async () => []),
}));

async function openAs(kind: "person" | "publisher", initialUrl: string) {
  const user = mockSupabase.addVerifiedUser(`${kind}@example.test`, "correct-horse-1", "en");
  user.kind = kind;
  mockSupabase.signInAs(user.email);
  return renderRouter("./src/app", { initialUrl });
}

beforeEach(() => {
  mockDeviceStorage.clear();
  mockDeviceStorage.set("lisette.locale", "en");
  mockSupabase = createFakeSupabase();
});

test.each([
  ["a reader on Home", "person", "/home"],
  ["a publication on Home", "publisher", "/home"],
  ["a reader on Discover", "person", "/discover"],
] as const)("%s has the map pin in the header", async (_name, kind, url) => {
  await openAs(kind, url);
  expect(await screen.findByRole("button", { name: "Open the map" })).toBeOnTheScreen();
});

// Last in the file: the router keeps its place between renders, so only one case navigates.
test("the pin opens the full-screen map", async () => {
  const app = await openAs("person", "/home");
  fireEvent.press(await screen.findByRole("button", { name: "Open the map" }));
  await waitFor(() => expect(app.getPathname()).toBe("/map"));
});
