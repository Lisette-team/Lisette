import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { Platform } from "react-native";

import { createFakeSupabase, type FakeSupabase } from "./helpers/fake-supabase";

const mockDeviceStorage = new Map<string, string>();
let mockSupabase: FakeSupabase;
let mockWide = false;
jest.mock("@/ui/layout", () => ({ useWide: () => mockWide, wideBreakpoint: 960 }));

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
jest.mock("@/features/manuscripts/pdf-reader", () => ({ PdfReader: () => null }));
jest.mock("@/features/calls/api", () => ({
  ...jest.requireActual("@/features/calls/api"),
  listMyCalls: jest.fn(async () => []),
  cancelCall: jest.fn(async () => undefined),
  listGenres: jest.fn(async () => [
    { id: "g-poetry", code: "poetry", name_ro: "Poezie", name_en: "Poetry" },
    { id: "g-novel", code: "novel", name_ro: "Roman", name_en: "Novel" },
  ]),
}));
jest.mock("@/features/publisher/api", () => ({
  getPublisherSettings: jest.fn(),
  updatePublisher: jest.fn(async () => undefined),
  setPublisherGenre: jest.fn(async () => undefined),
  listAssociations: jest.fn(async () => []),
}));
jest.mock("@/features/admin/api", () => ({
  publisherRequests: jest.fn(async () => null),
  approvePublisher: jest.fn(async () => undefined),
  rejectPublisher: jest.fn(async () => undefined),
}));

const calls = jest.requireMock("@/features/calls/api");
const publisher = jest.requireMock("@/features/publisher/api");
const admin = jest.requireMock("@/features/admin/api");

// The first render of the whole app is slow on a cold cache.
jest.setTimeout(30000);

beforeEach(() => {
  jest.clearAllMocks();
  // Answers set by one test must not leak into the next.
  calls.listMyCalls.mockReset().mockResolvedValue([]);
  publisher.listAssociations.mockReset().mockResolvedValue([]);
  publisher.updatePublisher.mockReset().mockResolvedValue(undefined);
  admin.publisherRequests.mockReset().mockResolvedValue(null);
  mockWide = false;
  mockDeviceStorage.clear();
  mockDeviceStorage.set("lisette.locale", "en");
  mockSupabase = createFakeSupabase();
  publisher.getPublisherSettings.mockResolvedValue({
    resubmissionAllowed: false,
    sharingPolicy: "author_controlled",
    genreIds: ["g-poetry"],
  });
});
afterEach(() => jest.restoreAllMocks());

const onWeb = () => jest.replaceProperty(Platform, "OS", "web");
const start = (initialUrl: string) => renderRouter("./src/app", { initialUrl });

function signInPublisher(approvalStatus: "pending" | "approved" | "rejected" | "suspended") {
  const user = mockSupabase.addVerifiedUser("editura@example.test", "correct-horse-1", "en");
  user.kind = "publisher";
  user.approvalStatus = approvalStatus;
  mockSupabase.signInAs(user.email);
  return user;
}

function signInPerson() {
  const user = mockSupabase.addVerifiedUser("echipa@example.test", "correct-horse-1", "en");
  mockSupabase.signInAs(user.email);
  return user;
}

const call = (overrides: object) => ({
  id: "c-1",
  title: "Open door",
  description: null,
  opens_at: "2026-10-01T00:00:00.000Z",
  closes_at: null,
  accepted_languages: ["ro", "en"],
  req_full_manuscript: true,
  req_synopsis: true,
  req_sample: false,
  req_genre: false,
  req_author_intro: false,
  published_at: "2026-10-01T00:00:00.000Z",
  cancelled_at: null,
  genre_ids: [],
  ...overrides,
});

describe("publisher_account_request", () => {
  async function openRequest() {
    const app = await start("/create-account");
    await fireEvent.press(await screen.findByRole("button", { name: "Request a publisher account" }));
    return app;
  }

  test("explains the manual approval and sends the name and kind with the sign-up", async () => {
    const app = await openRequest();

    expect(screen.getByText(/approves each request by hand/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Name of the publication"), "Editura Test");
    await fireEvent.press(screen.getByRole("radio", { name: "Literary magazine" }));
    await fireEvent.changeText(screen.getByLabelText("Email"), "redactie@example.test");
    await fireEvent.changeText(screen.getByLabelText("Password"), "o-parola-lunga");
    await fireEvent.press(screen.getByRole("button", { name: "Send request" }));

    await waitFor(() => expect(app.getPathname()).toBe("/verify-email"));
    expect(mockSupabase.users.get("redactie@example.test")?.metadata).toEqual({
      display_name: "Editura Test",
      locale: "en",
      account_kind: "publisher",
      publisher_kind: "literary_magazine",
    });
  });

  test("a request without a kind is not sent", async () => {
    await openRequest();

    await fireEvent.changeText(screen.getByLabelText("Name of the publication"), "Editura Test");
    await fireEvent.changeText(screen.getByLabelText("Email"), "redactie@example.test");
    await fireEvent.changeText(screen.getByLabelText("Password"), "o-parola-lunga");
    await fireEvent.press(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("Choose the type of publication.")).toBeOnTheScreen();
    expect(mockSupabase.users.has("redactie@example.test")).toBe(false);
  });

  test("the role screen says a publisher account is separate and approved by hand", async () => {
    signInPerson();
    await start("/role");

    expect(await screen.findByText("Request a publisher account")).toBeOnTheScreen();
    expect(screen.getByText(/separate from your reader account/)).toBeOnTheScreen();
    expect(screen.getByText(/approves each request by hand/)).toBeOnTheScreen();
  });
});

describe("publisher_approval_notice", () => {
  test.each([
    ["pending", "Waiting for approval"],
    ["rejected", "Request not approved"],
    ["suspended", "Account suspended"],
  ] as const)("a %s publication is told so", async (status, title) => {
    signInPublisher(status);
    await start("/calls");

    expect(await screen.findByText(title)).toBeOnTheScreen();
  });

  test("an approved publication sees no notice", async () => {
    signInPublisher("approved");
    await start("/calls");

    expect(await screen.findByText("No calls yet. Create one to start receiving manuscripts.")).toBeOnTheScreen();
    expect(screen.queryByText("Waiting for approval")).toBeNull();
  });

  test("checking again after approval removes the notice", async () => {
    const user = signInPublisher("pending");
    await start("/calls");
    await screen.findByText("Waiting for approval");

    user.approvalStatus = "approved";
    await fireEvent.press(screen.getByRole("button", { name: "Check again" }));

    await waitFor(() => expect(screen.queryByText("Waiting for approval")).toBeNull());
  });

  test("settings, with language and sign-out, stay reachable while waiting", async () => {
    signInPublisher("pending");
    await start("/settings");

    expect(await screen.findByRole("button", { name: "Sign out" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Română" })).toBeOnTheScreen();
  });
});

describe("publisher_settings", () => {
  test("on web, the sharing policy, resubmission and genres are saved as they change", async () => {
    onWeb();
    const user = signInPublisher("approved");
    await start("/publisher-settings");

    await fireEvent.press(await screen.findByRole("radio", { name: "You approve the synopsis" }));
    await waitFor(() =>
      expect(publisher.updatePublisher).toHaveBeenCalledWith(user.id, { sharingPolicy: "synopsis_approval" }),
    );
    await fireEvent.press(screen.getByRole("checkbox", { name: /send the same work again/ }));
    await waitFor(() =>
      expect(publisher.updatePublisher).toHaveBeenCalledWith(user.id, { resubmissionAllowed: true }),
    );
    expect(screen.getByRole("checkbox", { name: "Poetry" })).toBeChecked();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Novel" }));
    await waitFor(() => expect(publisher.setPublisherGenre).toHaveBeenCalledWith(user.id, "g-novel", true));
  });

  test("a change the server refuses is taken back and reported", async () => {
    onWeb();
    signInPublisher("approved");
    publisher.updatePublisher.mockRejectedValueOnce(new Error("refused"));
    await start("/publisher-settings");

    await fireEvent.press(await screen.findByRole("radio", { name: "You approve the synopsis" }));

    expect(await screen.findByText("Something went wrong. Try again.")).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Author-controlled sharing" })).toBeChecked();
  });

  test("current calls show their languages and required materials", async () => {
    signInPublisher("approved");
    calls.listMyCalls.mockResolvedValue([
      call({}),
      call({ id: "c-2", title: "Old", closes_at: "2020-01-01T00:00:00.000Z" }),
      call({ id: "c-3", title: "Draft", published_at: null }),
    ]);
    await start("/publisher-settings");

    expect(await screen.findByText("Open door")).toBeOnTheScreen();
    expect(screen.getByText("Manuscript languages: Romanian, English")).toBeOnTheScreen();
    expect(screen.getByText("Asks for: Full manuscript, Synopsis")).toBeOnTheScreen();
    expect(screen.queryByText("Old")).toBeNull();
    expect(screen.queryByText("Draft")).toBeNull();
  });

  test("turning ongoing submissions off cancels only the calls without a deadline, after asking", async () => {
    onWeb();
    signInPublisher("approved");
    calls.listMyCalls.mockResolvedValue([
      call({}),
      call({ id: "c-2", title: "With deadline", closes_at: "2099-01-01T00:00:00.000Z" }),
    ]);
    await start("/publisher-settings");

    expect(await screen.findByText("Ongoing submissions are on.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Turn off ongoing submissions" }));
    expect(calls.cancelCall).not.toHaveBeenCalled();
    calls.listMyCalls.mockResolvedValue([call({ cancelled_at: "2026-12-01T00:00:00.000Z" })]);
    await fireEvent.press(screen.getByRole("button", { name: "Turn off" }));

    expect(await screen.findByText("Ongoing submissions are off.")).toBeOnTheScreen();
    expect(calls.cancelCall.mock.calls).toEqual([["c-1"]]);
  });

  test("turning ongoing submissions on opens a new call without a deadline", async () => {
    onWeb();
    signInPublisher("approved");
    const app = await start("/publisher-settings");

    await fireEvent.press(await screen.findByRole("button", { name: "Open ongoing submissions" }));

    await waitFor(() => expect(app.getPathname()).toBe("/call/new"));
  });

  test("away from the web the same information is read-only", async () => {
    signInPublisher("approved");
    calls.listMyCalls.mockResolvedValue([call({})]);
    publisher.listAssociations.mockResolvedValue([{ id: "a-1", authorName: "Ioana Mareș", status: "pending" }]);
    await start("/publisher-settings");

    expect(await screen.findByText("You can change these settings on the web.")).toBeOnTheScreen();
    expect(screen.getByText("Poetry")).toBeOnTheScreen();
    expect(screen.getByText("Author-controlled sharing")).toBeOnTheScreen();
    expect(screen.getByText("Ioana Mareș")).toBeOnTheScreen();
    expect(screen.getByText("Waiting for the writer")).toBeOnTheScreen();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Turn off ongoing submissions" })).toBeNull();
  });

  test("a person account has no publisher settings", async () => {
    signInPerson();
    const app = await start("/publisher-settings");

    await waitFor(() => expect(app.getPathname()).toBe("/home"));
  });
});

describe("admin_publisher_requests", () => {
  const request = {
    id: "p-1",
    name: "Editura Nouă",
    kind: "publishing_house",
    email: "office@editura.test",
    emailConfirmed: true,
    website: null,
    createdAt: "2026-12-01T10:00:00.000Z",
  };

  test("an admin approves with the verification method", async () => {
    onWeb();
    signInPerson();
    admin.publisherRequests.mockResolvedValueOnce([request]).mockResolvedValue([]);
    await start("/admin/publisher-requests");

    expect(await screen.findByText("office@editura.test")).toBeOnTheScreen();
    const approve = screen.getByRole("button", { name: "Approve" });
    expect(approve).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: "Official email address" }));
    await fireEvent.press(approve);

    await waitFor(() => expect(admin.approvePublisher).toHaveBeenCalledWith("p-1", "official_email"));
    expect(await screen.findByText("No requests waiting.")).toBeOnTheScreen();
  });

  test("declining asks first", async () => {
    onWeb();
    signInPerson();
    admin.publisherRequests.mockResolvedValue([request]);
    await start("/admin/publisher-requests");

    await fireEvent.press(await screen.findByRole("button", { name: "Decline" }));
    expect(admin.rejectPublisher).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Decline request" }));

    await waitFor(() => expect(admin.rejectPublisher).toHaveBeenCalledWith("p-1"));
  });

  test("a wide screen shows the chosen request beside the queue", async () => {
    mockWide = true;
    onWeb();
    signInPerson();
    admin.publisherRequests.mockResolvedValue([request]);
    const app = await start("/admin/publisher-requests");

    expect(await screen.findByText("Choose a request from the list.")).toBeOnTheScreen();
    expect(screen.queryByText("office@editura.test")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(request.name) }));

    expect(await screen.findByText("office@editura.test")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Approve" })).toBeOnTheScreen();
    expect(app.getSearchParams()).toMatchObject({ id: "p-1" });
  });

  test("an id that names no request leaves the detail empty", async () => {
    mockWide = true;
    onWeb();
    signInPerson();
    admin.publisherRequests.mockResolvedValue([request]);
    await start("/admin/publisher-requests?id=gone");

    expect(await screen.findByText("Choose a request from the list.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: new RegExp(request.name) })).toBeOnTheScreen();
  });

  test("someone who is not an admin is sent home", async () => {
    onWeb();
    signInPerson();
    const app = await start("/admin/publisher-requests");

    await waitFor(() => expect(app.getPathname()).toBe("/home"));
  });

  test("the page is web only", async () => {
    signInPerson();
    admin.publisherRequests.mockResolvedValue([request]);
    const app = await start("/admin/publisher-requests");

    await waitFor(() => expect(app.getPathname()).toBe("/home"));
    expect(admin.publisherRequests).not.toHaveBeenCalled();
  });

  test("settings link to the requests for admins on web only", async () => {
    onWeb();
    signInPerson();
    admin.publisherRequests.mockResolvedValue([request]);
    const app = await start("/settings");

    await fireEvent.press(await screen.findByRole("button", { name: "Publisher requests" }));
    await waitFor(() => expect(app.getPathname()).toBe("/admin/publisher-requests"));
  });

  test("settings show no admin link to others", async () => {
    onWeb();
    signInPerson();
    await start("/settings");

    await screen.findByRole("button", { name: "Sign out" });
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "Publisher requests" })).toBeNull();
  });
});
