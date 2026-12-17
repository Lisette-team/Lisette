import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import Account from "@/app/(app)/account/[id]";
import PortfolioEditor from "@/app/(app)/portfolio/[id]";
import * as community from "@/features/community/api";
import { ReactionPickerProvider } from "@/features/community/reaction-picker";
import type { PostCard } from "@/features/community/api";
import * as api from "@/features/profiles/api";
import type { PersonProfile, PublisherProfile } from "@/features/profiles/api";
import { ProfileView } from "@/features/profiles/profile-view";
import i18n from "@/i18n";
import { Text } from "react-native";

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = { id: "ana" };
let mockSession: { userId: string; kind: "person" | "publisher"; authorEnabled: boolean } = {
  userId: "radu",
  kind: "person",
  authorEnabled: true,
};

jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]),
}));
jest.mock("@/features/account/session", () => ({ useSession: () => mockSession }));
jest.mock("@/features/sharing/share-reader", () => ({ PageShareCover: () => null, ShareReader: () => null }));
jest.mock("@/features/profiles/api", () => ({
  ...jest.requireActual("@/features/profiles/api"),
  getProfile: jest.fn(),
  profilePosts: jest.fn(),
  setBlock: jest.fn(),
  pendingAssociations: jest.fn(),
  answerAssociation: jest.fn(),
  associationWith: jest.fn(),
  proposeAssociation: jest.fn(),
  savePortfolioEntry: jest.fn(),
  deletePortfolioEntry: jest.fn(),
}));
jest.mock("@/features/community/api", () => ({
  ...jest.requireActual("@/features/community/api"),
  setFollow: jest.fn(),
  setReaction: jest.fn(),
}));

// The app layout provides the reaction picker the post cards use.
// The app root provides the safe-area insets the excerpt reading window pads with.
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const AccountProfile = () => (
  <ReactionPickerProvider>
    <Account />
  </ReactionPickerProvider>
);

let mockWide = false;
jest.mock("@/ui/layout", () => ({ useWide: () => mockWide, wideBreakpoint: 960 }));

const mockApi = jest.mocked(api);
const mockCommunity = jest.mocked(community);

const excerpt: PostCard = {
  id: "excerpt1",
  accountId: "ana",
  authorName: "A. Pop",
  authorKind: null,
  createdAt: "2026-11-20T10:00:00Z",
  updatedAt: "2026-11-20T10:00:00Z",
  body: "<p>Fragment public</p>",
  shareKind: "excerpt",
  workId: "w1",
  workTitle: "Proiect public",
  images: [],
  reactions: {},
  myReaction: null,
  commentCount: 0,
  reshareOf: null,
};

const ana: PersonProfile = {
  id: "ana",
  kind: "person",
  name: "A. Pop",
  isMe: false,
  avatarPath: null,
  blocked: false,
  unavailable: false,
  following: false,
  displayName: "Ana Popescu",
  penName: "A. Pop",
  bio: "Scriu proză scurtă.",
  links: [{ kind: "blog", url: "https://ana.example" }],
  isAuthor: true,
  workInProgress: [{ workId: "w1", title: "Proiect public", description: null, excerpts: [excerpt] }],
  excerptGroups: [],
  portfolio: [{ id: "p1", kind: "magazine", title: "Povestire", outlet: "Revista Ateneu", year: 2024, url: null, workId: null }],
  inspirations: [{ id: "b1", title: "Maitreyi", authorNames: ["Mircea Eliade"], publisherName: null }],
  library: [],
  publications: [{ id: "pagina", name: "Pagina Albă" }],
};

const pagina: PublisherProfile = {
  id: "pagina",
  kind: "publisher",
  name: "Pagina Albă",
  isMe: false,
  avatarPath: null,
  blocked: false,
  unavailable: false,
  following: false,
  publisher: { kind: "publishing_house", intro: "Publicăm proză.", website: null, approved: true, genreIds: [] },
  openCalls: [{ id: "call1", title: "Debut 2027", closesAt: null }],
  authors: [{ id: "ana", name: "A. Pop" }],
  books: [],
};

beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  jest.clearAllMocks();
  mockWide = false;
  mockParams = { id: "ana" };
  mockSession = { userId: "radu", kind: "person", authorEnabled: true };
  mockApi.getProfile.mockResolvedValue(ana);
  mockApi.profilePosts.mockResolvedValue([]);
  mockApi.setBlock.mockResolvedValue();
  mockApi.pendingAssociations.mockResolvedValue([]);
  mockApi.answerAssociation.mockResolvedValue();
  mockApi.associationWith.mockResolvedValue("none");
  mockApi.proposeAssociation.mockResolvedValue();
  mockApi.savePortfolioEntry.mockResolvedValue("p2");
  mockCommunity.setFollow.mockResolvedValue();
});

test("an author profile shows its sections and only what the author chose", async () => {
  await render(<AccountProfile />);
  expect(await screen.findByText("Scriu proză scurtă.")).toBeOnTheScreen();
  expect(screen.getByText("Work in progress")).toBeOnTheScreen();
  expect(screen.getAllByText("Proiect public").length).toBeGreaterThan(0);
  expect(screen.getByText("Recently published")).toBeOnTheScreen();
  expect(screen.getByText("Povestire")).toBeOnTheScreen();
  expect(screen.getByText("Added by the author")).toBeOnTheScreen();
  expect(screen.getByText("Inspirations")).toBeOnTheScreen();
  expect(screen.getByText("Maitreyi")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Pagina Albă" }));
  expect(mockPush).toHaveBeenCalledWith("/account/pagina");
});

test("one's own extras (Settings) stay reachable when the profile cannot load", async () => {
  mockApi.getProfile.mockRejectedValue(new Error("offline"));
  await render(<ProfileView accountId="radu" extra={<Text>Settings link</Text>} />);
  expect(await screen.findByText("Settings link")).toBeOnTheScreen();
  expect(screen.getByText(i18n.t("errors.network"))).toBeOnTheScreen();
});

test("following from the profile", async () => {
  // The screen reloads the profile from the server after following.
  mockApi.getProfile.mockResolvedValueOnce(ana).mockResolvedValue({ ...ana, following: true });
  await render(<AccountProfile />);
  await fireEvent.press(await screen.findByRole("button", { name: "Follow" }));
  await waitFor(() => expect(mockCommunity.setFollow).toHaveBeenCalledWith("ana", true));
  // Following reads as a state: a tick on the button.
  expect(await screen.findByRole("button", { name: "✓ Following" })).toBeOnTheScreen();
});

test("on a profile an excerpt sits short in its frame and opens whole in a reading window", async () => {
  await render(<AccountProfile />);
  await fireEvent.press(await screen.findByRole("button", { name: 'Read the whole excerpt from "Proiect public"' }));
  expect(await screen.findByRole("button", { name: "Close" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Open the excerpt page (reactions and comments)" }));
  expect(mockPush).toHaveBeenCalledWith("/post/excerpt1");
});

test("blocking asks first and explains what changes", async () => {
  await render(<AccountProfile />);
  await fireEvent.press(await screen.findByRole("button", { name: "Block" }));
  expect(screen.getByText("Block A. Pop?")).toBeOnTheScreen();
  expect(mockApi.setBlock).not.toHaveBeenCalled();
  await fireEvent.press(screen.getAllByRole("button", { name: "Block" }).at(-1)!);
  await waitFor(() => expect(mockApi.setBlock).toHaveBeenCalledWith("ana", true));
});

test("a blocked profile shows nothing but the way to unblock", async () => {
  mockApi.getProfile.mockResolvedValue({ id: "ana", kind: "person", name: "A. Pop", isMe: false, avatarPath: null, blocked: true, unavailable: true });
  await render(<AccountProfile />);
  expect(await screen.findByText("You blocked this account.")).toBeOnTheScreen();
  expect(screen.queryByText("Work in progress")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Unblock" }));
  await waitFor(() => expect(mockApi.setBlock).toHaveBeenCalledWith("ana", false));
});

test("a profile hidden by the other side's block says only that it is unavailable", async () => {
  mockApi.getProfile.mockResolvedValue({ id: "ana", kind: "person", name: "A. Pop", isMe: false, avatarPath: null, blocked: false, unavailable: true });
  await render(<AccountProfile />);
  expect(await screen.findByText("This profile isn't available.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Unblock" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
});

test("a writer submits to a publication from its profile", async () => {
  mockParams = { id: "pagina" };
  mockApi.getProfile.mockResolvedValue(pagina);
  await render(<AccountProfile />);
  expect(await screen.findByText("Publicăm proză.")).toBeOnTheScreen();
  expect(screen.getByText("Debut 2027")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Submit a manuscript" }));
  expect(mockPush).toHaveBeenCalledWith("/open-call/call1");
});

test("submitting is disabled with a reason when the publication has no open call", async () => {
  mockParams = { id: "pagina" };
  mockApi.getProfile.mockResolvedValue({ ...pagina, openCalls: [] });
  await render(<AccountProfile />);
  expect(await screen.findByText("Not taking manuscripts right now.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Submit a manuscript" })).toBeDisabled();
});

test("a reader without the writer role is told why they cannot submit", async () => {
  mockSession = { userId: "radu", kind: "person", authorEnabled: false };
  mockParams = { id: "pagina" };
  mockApi.getProfile.mockResolvedValue(pagina);
  await render(<AccountProfile />);
  expect(await screen.findByText("Only writers can send manuscripts.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Submit a manuscript" })).toBeDisabled();
});

test("a publication asks to list an author, who must accept first", async () => {
  mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
  mockApi.associationWith.mockResolvedValueOnce("none").mockResolvedValue("pending");
  await render(<AccountProfile />);
  await fireEvent.press(await screen.findByRole("button", { name: "Add to our authors" }));
  await waitFor(() => expect(mockApi.proposeAssociation).toHaveBeenCalledWith("ana"));
  expect(await screen.findByText("Request sent. The author needs to accept it.")).toBeOnTheScreen();
});

test("on their own profile an author edits, manages the portfolio and answers requests", async () => {
  mockSession = { userId: "ana", kind: "person", authorEnabled: true };
  mockApi.getProfile.mockResolvedValue({ ...ana, isMe: true });
  mockApi.pendingAssociations.mockResolvedValue([
    { id: "req1", publisherId: "pagina", publisherName: "Pagina Albă", publisherKind: "publishing_house", createdAt: "2026-11-22" },
  ]);
  await render(<AccountProfile />);
  expect(await screen.findByText("Pagina Albă wants to list you among its authors. It shows on your profile only if you accept.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Accept" }));
  await waitFor(() => expect(mockApi.answerAssociation).toHaveBeenCalledWith("req1", true));
  await fireEvent.press(screen.getByRole("button", { name: "Edit profile" }));
  expect(mockPush).toHaveBeenCalledWith("/profile-edit");
  await fireEvent.press(screen.getByRole("button", { name: "Add an entry" }));
  expect(mockPush).toHaveBeenCalledWith("/portfolio/new");
  await fireEvent.press(screen.getByRole("button", { name: /Povestire/ }));
  expect(mockPush).toHaveBeenCalledWith("/portfolio/p1");
});

test("the portfolio editor checks the year before saving", async () => {
  mockSession = { userId: "ana", kind: "person", authorEnabled: true };
  mockParams = { id: "new" };
  await render(<PortfolioEditor />);
  await fireEvent.changeText(screen.getByLabelText("Title"), "Povestire nouă");
  await fireEvent.changeText(screen.getByLabelText("Where it appeared"), "Revista Ateneu");
  await fireEvent.changeText(screen.getByLabelText("Year"), "3000");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByText(`The year must be between 1800 and ${new Date().getFullYear()}.`)).toBeOnTheScreen();
  expect(mockApi.savePortfolioEntry).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Year"), "2024");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(mockApi.savePortfolioEntry).toHaveBeenCalledWith(null, {
      kind: "book",
      title: "Povestire nouă",
      outlet: "Revista Ateneu",
      year: "2024",
      url: "",
    }),
  );
  expect(mockBack).toHaveBeenCalled();
});

test("draft checks and link clean-up", () => {
  const draft = { kind: "book" as const, title: "Carte", outlet: "", year: "", url: "" };
  expect(api.portfolioProblem(draft)).toBeNull();
  expect(api.portfolioProblem({ ...draft, title: " " })).toBe("title");
  expect(api.portfolioProblem({ ...draft, year: "1799" })).toBe("year");
  expect(api.portfolioProblem({ ...draft, url: "nu e link" })).toBe("url");
  expect(api.normaliseUrl("ana.example/blog")).toBe("https://ana.example/blog");
  expect(api.normaliseUrl("http://ana.example")).toBe("https://ana.example");
});

test("one's own profile is titled as yours", async () => {
  mockSession = { userId: "ana", kind: "person", authorEnabled: true };
  mockApi.getProfile.mockResolvedValue({ ...ana, isMe: true });
  await render(
    <ReactionPickerProvider>
      <ProfileView accountId="ana" own />
    </ReactionPickerProvider>,
  );
  await screen.findByText("Scriu proză scurtă.");
  expect(screen.getByRole("header", { name: "Your profile" })).toBeOnTheScreen();
});

test("a profile that cannot load offers to try again", async () => {
  mockApi.getProfile.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(ana);
  await render(<AccountProfile />);
  await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Scriu proză scurtă.")).toBeOnTheScreen();
});

test("on a publication's profile, submitting is the one primary action", async () => {
  mockApi.getProfile.mockResolvedValue(pagina);
  await render(<AccountProfile />);
  await screen.findByRole("button", { name: "Submit a manuscript" });
  expect(screen.getByRole("button", { name: "Follow" }).props.style).not.toEqual(
    screen.getByRole("button", { name: "Submit a manuscript" }).props.style,
  );
});

test("the portfolio editor cannot save an entry before it has loaded", async () => {
  mockSession = { userId: "ana", kind: "person", authorEnabled: true };
  mockParams = { id: "p1" };
  let release: (value: PersonProfile) => void = () => undefined;
  mockApi.getProfile.mockReturnValue(new Promise((resolve) => (release = resolve as typeof release)));
  await render(<PortfolioEditor />);
  expect(screen.getByRole("header", { name: "Edit entry" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  release({ ...ana, isMe: true });
  await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  expect(screen.getByLabelText("Title").props.value).toBe("Povestire");
});

test("on a wide screen the publication's actions sit in the page header, once", async () => {
  mockWide = true;
  mockParams = { id: "pagina" };
  mockApi.getProfile.mockResolvedValue(pagina);
  await render(<AccountProfile />);
  await screen.findByText("Publicăm proză.");
  const header = within(screen.getByTestId("screen-header"));
  expect(header.getByRole("button", { name: "Follow" })).toBeOnTheScreen();
  await fireEvent.press(header.getByRole("button", { name: "Submit a manuscript" }));
  expect(mockPush).toHaveBeenCalledWith("/open-call/call1");
  expect(screen.getAllByRole("button", { name: "Submit a manuscript" })).toHaveLength(1);
});
