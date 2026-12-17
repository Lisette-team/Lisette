import { fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";

import type { CallInput } from "@/features/calls/api";

import { createFakeSupabase, type FakeSupabase } from "./helpers/fake-supabase";

const mockDeviceStorage = new Map<string, string>();
let mockSupabase: FakeSupabase;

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
jest.mock("@/features/calls/api", () => ({
  ...jest.requireActual("@/features/calls/api"),
  listMyCalls: jest.fn(async () => []),
  getCall: jest.fn(),
  saveCall: jest.fn(async () => "call-1"),
  publishCall: jest.fn(async () => undefined),
  cancelCall: jest.fn(async () => undefined),
  listGenres: jest.fn(async () => [{ id: "g-poetry", code: "poetry", name_ro: "Poezie", name_en: "Poetry" }]),
}));

const api = jest.requireMock("@/features/calls/api");

beforeEach(() => {
  jest.clearAllMocks();
  mockDeviceStorage.clear();
  mockDeviceStorage.set("lisette.locale", "en");
  mockSupabase = createFakeSupabase();
  const user = mockSupabase.addVerifiedUser("editura@example.test", "correct-horse-1", "en");
  user.kind = "publisher";
  mockSupabase.signInAs(user.email);
});

// A day button of the calendar, which opens on the current month.
const day = (date: number) => {
  const now = new Date();
  return screen.getByRole("button", { name: new Date(now.getFullYear(), now.getMonth(), date).toLocaleDateString("en", { dateStyle: "long" }) });
};

const next = async () => fireEvent.press(await screen.findByRole("button", { name: "Continue" }));

const finishForPublication = async () => {
  await next();
  await next();
  await next();
  await next();
};

const lastInput = (): CallInput => api.saveCall.mock.calls.at(-1)[1];

const storedCall = (overrides: object) => ({
  id: "call-9",
  title: "Vechi",
  description: null,
  opens_at: "2026-10-01T00:00:00.000Z",
  closes_at: null,
  accepted_languages: ["ro"],
  req_full_manuscript: true,
  req_synopsis: false,
  req_sample: false,
  req_genre: false,
  req_author_intro: false,
  published_at: "2026-10-01T00:00:00.000Z",
  cancelled_at: null,
  genre_ids: [],
  ...overrides,
});

describe("calls_list", () => {
  test("each call shows its status badge", async () => {
    api.listMyCalls.mockResolvedValueOnce([
      storedCall({ id: "c-1", title: "Debut 2027", closes_at: "2099-11-30T21:59:59.999Z" }),
      storedCall({ id: "c-2", title: "Ciornă de toamnă", published_at: null }),
      storedCall({ id: "c-3", title: "Proză scurtă", cancelled_at: "2026-10-05T00:00:00.000Z" }),
    ]);
    await renderRouter("./src/app", { initialUrl: "/calls" });

    const row = async (title: string) => within(await screen.findByRole("button", { name: new RegExp(title) }));
    expect((await row("Debut 2027")).getByLabelText("Status: Open")).toBeOnTheScreen();
    expect((await row("Ciornă de toamnă")).getByLabelText("Status: Draft")).toBeOnTheScreen();
    expect((await row("Ciornă de toamnă")).getByText("Always open")).toBeOnTheScreen();
    expect((await row("Proză scurtă")).getByLabelText("Status: Cancelled")).toBeOnTheScreen();
  });
});

describe("call_editor", () => {
  test("saving a new call sends what was typed and ticked", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });

    await fireEvent.changeText(await screen.findByLabelText("Title"), "Concurs de poezie");
    await fireEvent.changeText(screen.getByLabelText("Description"), "Trimite trei poezii.");
    await next();
    await next();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Poetry" }));
    await next();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Synopsis" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(api.saveCall).toHaveBeenCalledTimes(1));
    expect(api.saveCall.mock.calls[0][0]).toBeNull();
    expect(lastInput()).toMatchObject({
      title: "Concurs de poezie",
      description: "Trimite trei poezii.",
      opensAt: null,
      closesAt: null,
      acceptedLanguages: ["ro"],
      requirements: { fullManuscript: true, synopsis: true, sample: false, genre: false, authorIntro: false },
      genreIds: ["g-poetry"],
    });
  });

  test("a contest keeps the prize, the requested identity, conditions and limits in the draft", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });
    await fireEvent.changeText(await screen.findByLabelText("Title"), "Versuri");
    await fireEvent.press(screen.getByRole("tab", {name: "Literary contest"}));
    await fireEvent(screen.getByRole("switch", {name: "Prizes awarded"}), "valueChange", true);
    // Three prizes come named; a name is edited in place after the pencil, a description after its own icon.
    expect(screen.getByText("Prize I")).toBeOnTheScreen();
    expect(screen.getByText("Prize III")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", {name: "Add a prize"}));
    expect(screen.getByText("Prize IV")).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole("button", {name: "Rename prize"})[1]);
    await fireEvent.changeText(screen.getByLabelText("Prize name"), "Special mention");
    expect(screen.queryByLabelText("Prize description")).toBeNull();
    await fireEvent.press(screen.getAllByRole("button", {name: "Describe prize"})[0]);
    await fireEvent.changeText(screen.getByLabelText("Prize description"), "Publicare");
    await fireEvent.press(screen.getAllByRole("button", {name: "Prize money"})[0]);
    await fireEvent.changeText(screen.getByLabelText("Amount"), "1000");
    await fireEvent.press(screen.getByRole("tab", {name: "Euro"}));
    await next();
    // Step 2 is one list of what the author must give, with no separate "what authors send" part and no debut option.
    expect(screen.queryByRole("checkbox", {name: "Debut eligibility"})).toBeNull();
    await fireEvent.press(screen.getByRole("checkbox", {name: "Name"}));
    await fireEvent.press(screen.getByRole("checkbox", {name: "Pen name"}));
    await fireEvent.press(screen.getByRole("checkbox", {name: "Short author introduction"}));
    await fireEvent.press(screen.getByRole("checkbox", {name: "Letter of intent"}));
    await fireEvent.press(screen.getByRole("checkbox", {name: "Age criteria"}));
    await fireEvent.changeText(screen.getByLabelText("Minimum age"), "18");
    await fireEvent.changeText(screen.getByLabelText("Maximum age"), "35");
    await fireEvent.press(screen.getByRole("checkbox", {name: "Location criteria"}));
    await fireEvent.press(screen.getByRole("tab", {name: "City"}));
    await fireEvent.changeText(screen.getByLabelText("City name"), "Cluj");
    await fireEvent.press(screen.getByRole("button", {name: "Add"}));
    await fireEvent.changeText(screen.getByLabelText("City name"), "Iași");
    await fireEvent.press(screen.getByRole("button", {name: "Add"}));
    await next();
    // Step 3: no types of work; a theme, copyright and the use of AI, each with its own switch or choices.
    expect(screen.queryByRole("button", {name: "Add a type of work"})).toBeNull();
    expect(screen.getByText("No set theme.")).toBeOnTheScreen();
    expect(screen.getByText("AI use is not allowed.")).toBeOnTheScreen();
    await fireEvent(screen.getByRole("switch", {name: "Set theme"}), "valueChange", true);
    await fireEvent.changeText(screen.getByLabelText("Theme"), "Dragoste");
    // Copyright: whether the work was published before, and which rights the publisher asks for.
    expect(screen.getByRole("tab", {name: "Unpublished"}).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole("tab", {name: "Published before"}));
    await fireEvent.press(screen.getByRole("radio", {name: "Exclusive licence"}));
    await fireEvent.changeText(screen.getByLabelText("Months"), "12");
    // Whether the author may send the same work to other calls at the same time.
    expect(screen.getByText("The same work may also be sent to other calls and contests.")).toBeOnTheScreen();
    await fireEvent(screen.getByRole("switch", {name: "Simultaneous submission allowed"}), "valueChange", false);
    expect(screen.getByText("The work may be sent only to this announcement.")).toBeOnTheScreen();
    await fireEvent(screen.getByRole("switch", {name: "AI use allowed"}), "valueChange", true);
    await fireEvent.press(screen.getByRole("button", {name: "What AI may be used for"}));
    await fireEvent.press(screen.getByRole("checkbox", {name: "Translation"}));
    await next();
    // Step 4: extra materials first, what authors send below it with a limit per choice, and no genre option.
    expect(screen.queryByRole("checkbox", {name: "Genre"})).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Maximum pages"), "120");
    await fireEvent.press(screen.getByRole("checkbox", {name: "Synopsis"}));
    await fireEvent.changeText(screen.getByLabelText("Minimum words"), "100");
    await fireEvent.changeText(screen.getByLabelText("Maximum words"), "300");
    await fireEvent.press(screen.getByRole("checkbox", {name: "Sample chapters"}));
    await fireEvent.changeText(screen.getByLabelText("Number of chapters"), "2");
    await next();
    // The last step is only the preview: no entry conditions to fill in.
    expect(screen.queryByLabelText("Required declarations")).toBeNull();
    expect(screen.getByText("Prize I")).toBeOnTheScreen();
    expect(screen.getByText("1000 Euro")).toBeOnTheScreen();
    expect(screen.getByText("Publicare")).toBeOnTheScreen();
    expect(screen.getByText("100–300 words")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", {name:"Save draft"}));
    await waitFor(() => expect(lastInput().announcement).toMatchObject({
      kind:"contest",
      reward:[{name:"Prize I",prize:"Publicare",cash:{amount:"1000",currency:"EUR"}},{name:"Special mention",prize:""},{name:"Prize III",prize:""},{name:"Prize IV",prize:""}], author:["email","penName"],
      letter:true, age:{min:"18",max:"35"}, places:{kind:"city",names:["Cluj","Iași"]},
      theme:"Dragoste", rights:{work:"published",terms:"exclusive",months:"12"}, simultaneous:false, ai:["translation"],
      limits:{pages:"120",synopsisMin:"100",synopsisMax:"300",chapters:"2"},
      // What the entry form and the server read is written as text, and one default type of work stands in for the removed list.
      works:[{creation:"Work",maximum:"10"}],
      conditions:{age:"18–35 years", location:"City: Cluj, Iași", letter:"A short letter on why you are entering.",
        theme:"Theme: Dragoste", simultaneous:"The work may be sent only to this announcement.",
        priorPublication:"Copyright: previously published work accepted if the author holds the rights · exclusive licence for 12 months", ai:"AI use allowed: Translation", manuscriptLimit:"Manuscript: up to 120 pages",
        synopsisLimit:"Synopsis: 100–300 words", sampleLimit:"Sample chapters: 2"},
    }));
    expect(lastInput().announcement?.conditions).not.toHaveProperty("debut");
    expect(lastInput().requirements).toMatchObject({authorIntro:true, genre:false, synopsis:true, sample:true});
  });

  test("a call with payment keeps the range as typed", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });
    await fireEvent.changeText(await screen.findByLabelText("Title"), "Cu plată");
    await fireEvent(screen.getByRole("switch", { name: "Payment offered" }), "valueChange", true);
    await fireEvent.changeText(screen.getByLabelText("From"), "100");
    await fireEvent.changeText(screen.getByLabelText("To"), "500");
    await fireEvent.press(screen.getByRole("tab", { name: "Euro" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(lastInput().announcement).toMatchObject({ kind: "call", reward: { min: "100", max: "500", currency: "EUR" } }));
    // The preview shows the payment as an amount, not a line of text.
    await finishForPublication();
    expect(screen.getByText("100 – 500")).toBeOnTheScreen();
    expect(screen.getByText("Euro")).toBeOnTheScreen();
  });

  test("the period is picked on a calendar and closes the call at the end of the last day", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });

    await fireEvent.changeText(await screen.findByLabelText("Title"), "Cu termen");
    await fireEvent(screen.getByRole("switch", { name: "Limited period" }), "valueChange", true);
    await fireEvent.press(day(10));
    await fireEvent.press(day(20));
    await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(api.saveCall).toHaveBeenCalled());
    const now = new Date();
    expect(lastInput().opensAt).toBe(new Date(now.getFullYear(), now.getMonth(), 10).toISOString());
    expect(lastInput().closesAt).toBe(new Date(now.getFullYear(), now.getMonth(), 20, 23, 59, 59, 999).toISOString());
  });

  test("a day before the start moves the start instead of ending the period", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });

    await fireEvent.changeText(await screen.findByLabelText("Title"), "Greșit");
    await fireEvent(screen.getByRole("switch", { name: "Limited period" }), "valueChange", true);
    await fireEvent.press(day(20));
    await fireEvent.press(day(10));
    await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Pick the closing date on the calendar.")).toBeOnTheScreen();
    expect(api.saveCall).not.toHaveBeenCalled();
  });

  test("the cover is a picture or one of the default backdrops", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });
    await fireEvent.changeText(await screen.findByLabelText("Title"), "Cu copertă");
    expect(screen.getByRole("button", { name: "Choose cover" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("radio", { name: "Stars" }));
    // A backdrop replaces the camera in the banner; the camera stays one of the options below it.
    expect(screen.queryByRole("button", { name: "Choose cover" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Choose cover" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(lastInput().announcement).toMatchObject({ backdrop: "stars", cover: null }));
  });

  test("always open hides the calendar", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });
    await screen.findByLabelText("Title");
    expect(screen.getByRole("switch", { name: "Limited period" }).props.value).toBe(false);
    expect(screen.queryByRole("button", { name: "Next month" })).toBeNull();
    expect(screen.getByText("Open for an indefinite period.")).toBeOnTheScreen();
    await fireEvent(screen.getByRole("switch", { name: "Limited period" }), "valueChange", true);
    expect(screen.getByRole("button", { name: "Next month" })).toBeOnTheScreen();
    expect(screen.queryByText("Open for an indefinite period.")).toBeNull();
  });

  test("a new call shows no draft badge", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });
    await screen.findByLabelText("Title");
    expect(screen.queryByLabelText("Status: Draft")).toBeNull();
  });

  test("Publish is offered only after the first save", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });

    await fireEvent.changeText(await screen.findByLabelText("Title"), "Apel");
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));
    await finishForPublication();
    await fireEvent.press(await screen.findByRole("button", { name: "Publish" }));

    await waitFor(() => expect(api.publishCall).toHaveBeenCalledWith("call-1"));
  });

  test("a cancelled call is read-only", async () => {
    api.getCall.mockResolvedValue(storedCall({ cancelled_at: "2026-10-05T00:00:00.000Z" }));
    await renderRouter("./src/app", { initialUrl: "/call/call-9" });

    expect(await screen.findByText("Cancelled. This call can no longer be changed.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel this call" })).toBeNull();
    expect(screen.getByLabelText("Title").props.editable).toBe(false);
  });

  test("cancelling asks twice, then leaves the call read-only", async () => {
    api.getCall.mockResolvedValue(storedCall({}));
    await renderRouter("./src/app", { initialUrl: "/call/call-9" });

    expect(await screen.findByLabelText("Status: Open")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel this call" }));
    expect(screen.getByText(/Press again to cancel/)).toBeOnTheScreen();
    expect(api.cancelCall).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "Cancel this call" }));
    expect(await screen.findByText("Cancelled. This call can no longer be changed.")).toBeOnTheScreen();
    expect(api.cancelCall).toHaveBeenCalledWith("call-9");
    expect(screen.queryByRole("button", { name: "Cancel this call" })).toBeNull();
  });

  test("Publish saves the latest edits first", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });

    await fireEvent.changeText(await screen.findByLabelText("Title"), "Prima variantă");
    await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));
    await fireEvent.changeText(screen.getByLabelText("Title"), "Varianta corectată");
    await finishForPublication();
    await fireEvent.press(await screen.findByRole("button", { name: "Publish" }));

    await waitFor(() => expect(api.publishCall).toHaveBeenCalledWith("call-1"));
    expect(api.saveCall).toHaveBeenLastCalledWith("call-1", expect.objectContaining({ title: "Varianta corectată" }));
    expect(api.saveCall.mock.invocationCallOrder.at(-1)).toBeLessThan(api.publishCall.mock.invocationCallOrder[0]);
  });

  test("a call that fails to load shows no form to save over it", async () => {
    api.getCall.mockRejectedValue(new Error("offline"));
    await renderRouter("./src/app", { initialUrl: "/call/call-9" });

    expect(await screen.findByText("You seem to be offline. Check your connection and try again.")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Title")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });

  test("an empty title or no language is not saved", async () => {
    await renderRouter("./src/app", { initialUrl: "/call/new" });

    await fireEvent.press(await screen.findByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Fill in all the fields.")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Title"), "Fără limbă");
    await next();
    await next();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Română" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));
    expect(api.saveCall).not.toHaveBeenCalled();
  });
});
