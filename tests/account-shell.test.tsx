import { fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";

import { createFakeSupabase, type FakeSupabase } from "./helpers/fake-supabase";

// Device storage survives an app restart, so it lives outside each render.
const mockDeviceStorage = new Map<string, string>();
let mockSupabase: FakeSupabase;

jest.mock("@/features/manuscripts/pdf-reader", () => ({ PdfReader: () => null }));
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
// The launch clip has its own tests; here the app starts without it.
jest.mock("@/ui/launch-video", () => ({ LaunchVideo: () => null }));

let mockWide = false;
jest.mock("@/ui/layout", () => ({ ...jest.requireActual("@/ui/layout"), useWide: () => mockWide }));

beforeEach(() => {
  mockWide = false;
  mockDeviceStorage.clear();
  mockSupabase = createFakeSupabase();
});

function startApp(initialUrl = "/") {
  return renderRouter("./src/app", { initialUrl });
}

describe("language_persists_and_private_routes_redirect", () => {
  test("first launch offers both languages with no preselected default", async () => {
    await startApp();

    expect(await screen.findByRole("button", { name: "Română" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "English" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Creează contul" })).toBeNull();
  });

  test("Romanian choice survives a restart", async () => {
    const first = await startApp();
    await fireEvent.press(await screen.findByRole("button", { name: "Română" }));
    expect(await screen.findByRole("button", { name: "Creează contul" })).toBeOnTheScreen();
    expect(screen.getByText("Unde editurile își găsesc autorii, iar cărțile, cititorii.")).toBeOnTheScreen();
    await first.unmount();

    await startApp();

    expect(await screen.findByRole("button", { name: "Creează contul" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "English" })).toBeNull();
  });

  test("English choice shows the approved English tagline", async () => {
    await startApp();
    await fireEvent.press(await screen.findByRole("button", { name: "English" }));

    expect(await screen.findByRole("button", { name: "Create account" })).toBeOnTheScreen();
    expect(screen.getByText("Writers find their way. Readers find their writers.")).toBeOnTheScreen();
  });

  test("signed-out /manuscripts redirects to the start screen", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    const app = await startApp("/manuscripts");

    expect(await screen.findByRole("button", { name: "Creează contul" })).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
  });

  test("the books on the sign-in shelf grow into the room left above the buttons, and no more", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    await startApp("/sign-in");
    const tallest = () => Math.max(...screen.getAllByTestId("spine", { includeHiddenElements: true }).map((spine) => Object.assign({}, ...[spine.props.style].flat(3).filter(Boolean)).height as number));
    const room = (height: number) => fireEvent(screen.getByTestId("shelf-area", { includeHiddenElements: true }), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 320, height } } });

    await room(120);
    const short = tallest();
    await room(330);
    const long = tallest();
    expect(long).toBeGreaterThan(short);
    // The shelf (its top padding, the tallest book and the board) fits the room it was given, so the page does not scroll.
    expect(24 + long + 14).toBeLessThanOrEqual(330);
    expect(24 + short + 14).toBeLessThanOrEqual(120);
  });

  test("pressing 'I already have an account' opens sign-in with its back arrow already there", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    await startApp("/");

    await fireEvent.press(await screen.findByRole("button", { name: "Am deja un cont" }));
    expect(await screen.findByLabelText("Email")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Înapoi" })).toBeOnTheScreen();
  });

  test("the sign-in page ends with a shelf of books under the form", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    await startApp("/sign-in");

    expect(await screen.findByTestId("shelf-drawing", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByText("Aripi", { includeHiddenElements: true })).toBeNull();
  });

  test("signing in loads the account's saved language", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    mockSupabase.addVerifiedUser("reader@example.test", "correct-horse-1", "en");
    const app = await startApp("/sign-in");

    await fireEvent.changeText(await screen.findByLabelText("Email"), "reader@example.test");
    await fireEvent.changeText(screen.getByLabelText("Parolă"), "correct-horse-1");
    await fireEvent.press(screen.getByRole("button", { name: "Intră în cont" }));

    expect(await screen.findByRole("tab", { name: "Home" })).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/home");
  });

  test("wrong password shows an error and stays signed out", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    mockSupabase.addVerifiedUser("reader@example.test", "correct-horse-1");
    const app = await startApp("/sign-in");

    await fireEvent.changeText(await screen.findByLabelText("Email"), "reader@example.test");
    await fireEvent.changeText(screen.getByLabelText("Parolă"), "wrong-password");
    await fireEvent.press(screen.getByRole("button", { name: "Intră în cont" }));

    expect(await screen.findByRole("alert")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/sign-in");
  });

  test("creating an account leads to the email check screen", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    const app = await startApp("/create-account");

    await fireEvent.changeText(await screen.findByLabelText("Nume"), "Ioana Mareș");
    await fireEvent.changeText(screen.getByLabelText("Email"), "ioana@example.test");
    await fireEvent.changeText(screen.getByLabelText("Parolă"), "o-parola-lunga");
    await fireEvent.press(screen.getByRole("button", { name: "Creează contul" }));

    expect(await screen.findByText(/ioana@example\.test/)).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/verify-email");
    expect(mockSupabase.users.get("ioana@example.test")?.verified).toBe(false);
    // The sign-up trigger reads display_name and locale from the user metadata.
    expect(mockSupabase.users.get("ioana@example.test")?.metadata).toEqual({
      display_name: "Ioana Mareș",
      locale: "ro",
    });
  });

  test("confirming the email signs in from the email check screen, without typing the password again", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    const app = await startApp("/create-account");

    await fireEvent.changeText(await screen.findByLabelText("Nume"), "Ioana Mareș");
    await fireEvent.changeText(screen.getByLabelText("Email"), "ioana@example.test");
    await fireEvent.changeText(screen.getByLabelText("Parolă"), "o-parola-lunga");
    await fireEvent.press(screen.getByRole("button", { name: "Creează contul" }));
    expect(await screen.findByText(/ioana@example\.test/)).toBeOnTheScreen();

    // The person clicks the link in the email, on this device or another one.
    mockSupabase.users.get("ioana@example.test")!.verified = true;

    await waitFor(() => expect(app.getPathname()).toBe("/home"), { timeout: 5000 });
  });

  test("a password shorter than 10 characters is rejected before sending", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    const app = await startApp("/create-account");

    await fireEvent.changeText(await screen.findByLabelText("Nume"), "Ioana");
    await fireEvent.changeText(screen.getByLabelText("Email"), "ioana@example.test");
    await fireEvent.changeText(screen.getByLabelText("Parolă"), "scurta");
    await fireEvent.press(screen.getByRole("button", { name: "Creează contul" }));

    expect(await screen.findByRole("alert")).toBeOnTheScreen();
    expect(mockSupabase.users.has("ioana@example.test")).toBe(false);
    expect(app.getPathname()).toBe("/create-account");
  });

  test("changing language after sign-in is saved to the account", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    const user = mockSupabase.addVerifiedUser("reader@example.test", "correct-horse-1", "ro");
    mockSupabase.signInAs(user.email);
    await startApp("/settings");

    await fireEvent.press(await screen.findByRole("button", { name: "English" }));

    await waitFor(() => expect(user.locale).toBe("en"));
    expect(await screen.findByText("Settings")).toBeOnTheScreen();
  });

  test("signing out returns to the start screen", async () => {
    mockDeviceStorage.set("lisette.locale", "ro");
    const user = mockSupabase.addVerifiedUser("reader@example.test", "correct-horse-1", "ro");
    mockSupabase.signInAs(user.email);
    const app = await startApp("/settings");

    const signOut = await screen.findByRole("button", { name: "Ieși din cont" });
    await fireEvent.press(signOut);

    expect(await screen.findByRole("button", { name: "Creează contul" })).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
  });
});

test("a wide screen puts the brand beside the sign-in form", async () => {
  mockWide = true;
  mockDeviceStorage.set("lisette.locale", "ro");
  await startApp("/sign-in");
  expect(await screen.findByTestId("brand-panel")).toBeOnTheScreen();
  expect(screen.getByText("Unde editurile își găsesc autorii, iar cărțile, cititorii.")).toBeOnTheScreen();
});
