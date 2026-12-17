import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import Account from "@/app/(app)/account/[id]";
import ProfileEdit from "@/app/(app)/profile-edit";
import PublisherEdit from "@/app/(app)/publisher-edit";
import PortfolioEditor from "@/app/(app)/portfolio/[id]";
import * as community from "@/features/community/api";
import { ReactionPickerProvider } from "@/features/community/reaction-picker";
import type { PostCard } from "@/features/community/api";
import * as api from "@/features/profiles/api";
import * as mapApi from "@/features/map/api";
import type { PersonProfile, PublisherProfile } from "@/features/profiles/api";
import { ProfileView } from "@/features/profiles/profile-view";
import { SPINES } from "@/features/library/parts";
import i18n from "@/i18n";
import * as ImagePicker from "expo-image-picker";
import { Modal, StyleSheet, Text } from "react-native";
import Profile from "@/app/(app)/(tabs)/profile";
import { colors, fonts, space } from "@/ui/theme";

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = { id: "ana" };
let mockSession: { userId: string; kind: "person" | "publisher"; authorEnabled: boolean } = {
  userId: "radu",
  kind: "person",
  authorEnabled: true,
};

jest.mock("expo-router", () => ({
  useCanGoBack: () => true,
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]),
}));
jest.mock("@/features/account/session", () => ({ useSession: () => mockSession }));
jest.mock("@/features/sharing/share-reader", () => ({ PageShareCover: () => null, ShareReader: () => null }));
jest.mock("@/features/profiles/api", () => ({
  ...jest.requireActual("@/features/profiles/api"),
  getProfile: jest.fn(),
  profileWorks: jest.fn(),
  profileShares: jest.fn(),
  setWorkSpineColor: jest.fn(),
  setBlock: jest.fn(),
  pendingAssociations: jest.fn(),
  answerAssociation: jest.fn(),
  associationWith: jest.fn(),
  proposeAssociation: jest.fn(),
  savePortfolioEntry: jest.fn(),
  profileLook: jest.fn(),
  saveProfile: jest.fn(),
  savePublisherProfile: jest.fn(),
  deletePortfolioEntry: jest.fn(),
}));
jest.mock("@/features/map/api", () => ({ ...jest.requireActual("@/features/map/api"), searchPlaces: jest.fn() }));
jest.mock("@/features/community/api", () => ({
  ...jest.requireActual("@/features/community/api"),
  setFollow: jest.fn(),
  setReaction: jest.fn(),
  cropImage: jest.fn(),
  uploadImage: jest.fn(),
}));
// The photo the person picks from their library: a 4000 x 3000 landscape.
const mockPicked = { uri: "file:///photo.jpg", width: 4000, height: 3000 };
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));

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
  mockParams = { id: "ana" };
  mockSession = { userId: "radu", kind: "person", authorEnabled: true };
  mockApi.getProfile.mockResolvedValue(ana);
  mockApi.profileWorks.mockResolvedValue([]);
  mockApi.profileLook.mockResolvedValue({ backdrop: null, bannerPath: null });
  mockApi.profileShares.mockResolvedValue([]);
  mockApi.setWorkSpineColor.mockResolvedValue();
  mockApi.setBlock.mockResolvedValue();
  mockApi.pendingAssociations.mockResolvedValue([]);
  mockApi.answerAssociation.mockResolvedValue();
  mockApi.associationWith.mockResolvedValue("none");
  mockApi.proposeAssociation.mockResolvedValue();
  mockApi.savePortfolioEntry.mockResolvedValue("p2");
  mockCommunity.setFollow.mockResolvedValue();
  mockCommunity.cropImage.mockResolvedValue({ uri: "file:///cropped.jpg" });
  mockCommunity.uploadImage.mockResolvedValue("radu/avatars/new.jpg");
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [mockPicked] } as never);
});

test("an author profile shows its sections and only what the author chose", async () => {
  await render(<AccountProfile />);
  expect(await screen.findByText("Scriu proză scurtă.")).toBeOnTheScreen();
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
  expect(await screen.findByTestId("profile-actions")).toHaveStyle({ justifyContent: "center" });
  await fireEvent.press(await screen.findByRole("button", { name: "Follow" }));
  await waitFor(() => expect(mockCommunity.setFollow).toHaveBeenCalledWith("ana", true));
  // Following reads as a state: a tick on the button.
  expect(await screen.findByRole("button", { name: "✓ Following" })).toBeOnTheScreen();
});

test("on a profile an excerpt sits short in its frame and opens straight in the full-screen reader", async () => {
  mockApi.profileShares.mockResolvedValue([excerpt]);
  await render(<AccountProfile />);
  await fireEvent.press(await screen.findByRole("button", { name: 'Read the whole excerpt from "Proiect public"' }));
  expect(mockPush).toHaveBeenCalledWith("/read/excerpt1");
  // No reading window of its own in between, where reading would not count.
  expect(screen.queryByRole("button", { name: "Open the excerpt page (reactions and comments)" })).toBeNull();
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

const works: api.ProfileWork[] = [
  { id: "w1", title: "Carte apărută", coverPath: null, isPublished: true, visibility: "public", spineColor: null },
  { id: "w2", title: "Roman în lucru", coverPath: null, isPublished: false, visibility: "public", spineColor: null },
  { id: "w3", title: "Caiet secret", coverPath: null, isPublished: true, visibility: "private", spineColor: 4 },
];
const mine = { ...ana, id: "radu", isMe: true };

test("the header centres a large framed photo, then the name and what they are", async () => {
  await render(<AccountProfile />);
  expect(await screen.findByTestId("profile-avatar", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getAllByRole("header", { name: "A. Pop" }).at(-1)).toHaveStyle({ textAlign: "center" });
  expect(screen.getByText("Writer")).toBeOnTheScreen();
});

test("a writer's role is the word on a drawn fountain pen, a reader's on a bookmark ribbon, not a pill", async () => {
  await render(<AccountProfile />);
  expect(within(await screen.findByTestId("role-pen")).getByText("Writer")).toBeOnTheScreen();
  expect(screen.queryByTestId("role-bookmark")).toBeNull();
});

test("the bio is set apart as a quotation: a card with a quote mark, in italic serif, centred", async () => {
  await render(<AccountProfile />);
  const bio = within(await screen.findByTestId("profile-bio"));
  expect(bio.getByTestId("bio-quote", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(bio.getByText("Scriu proză scurtă.")).toHaveStyle({ fontFamily: fonts.headingItalic, textAlign: "center" });
  expect(screen.getByTestId("profile-bio")).toHaveStyle({ backgroundColor: colors.surface });
});

test("a publication's introduction is set apart the same way, left-aligned", async () => {
  mockApi.getProfile.mockResolvedValue(pagina);
  mockParams = { id: "pagina" };
  await render(<AccountProfile />);
  const bio = within(await screen.findByTestId("profile-bio"));
  expect(bio.getByText("Publicăm proză.")).toHaveStyle({ fontFamily: fonts.headingItalic, textAlign: "left" });
});

test("without a bio there is no empty card", async () => {
  mockApi.getProfile.mockResolvedValue({ ...ana, bio: null });
  await render(<AccountProfile />);
  await screen.findByTestId("role-pen");
  expect(screen.queryByTestId("profile-bio")).toBeNull();
});

test("the word on the pen is letter-spaced", async () => {
  await render(<AccountProfile />);
  const word = within(await screen.findByTestId("role-pen")).getByText("Writer");
  expect(StyleSheet.flatten(word.props.style).letterSpacing).toBeGreaterThan(0);
});

test("a publication's kind is set on an imprint plate with the logo's stars, not in a pill", async () => {
  mockApi.getProfile.mockResolvedValue(pagina);
  mockParams = { id: "pagina" };
  await render(<AccountProfile />);
  const plate = within(await screen.findByTestId("imprint-plate"));
  const word = plate.getByText("Publishing house");
  expect(StyleSheet.flatten(word.props.style)).toMatchObject({ textTransform: "uppercase" });
  expect(StyleSheet.flatten(word.props.style).letterSpacing).toBeGreaterThan(0);
  expect(plate.getAllByTestId("plate-star", { includeHiddenElements: true })).toHaveLength(2);
});

test("a reader's role is on a bookmark ribbon", async () => {
  mockApi.getProfile.mockResolvedValue({ ...ana, isAuthor: false });
  await render(<AccountProfile />);
  expect(within(await screen.findByTestId("role-bookmark")).getByText("Reader")).toBeOnTheScreen();
  expect(screen.queryByTestId("role-pen")).toBeNull();
});

test("one's own profile carries no note about what it never shows", async () => {
  mockSession = { userId: "ana", kind: "person", authorEnabled: true };
  mockApi.getProfile.mockResolvedValue({ ...ana, isMe: true });
  await render(<Profile />);
  await screen.findByRole("button", { name: "Edit profile" });
  expect(screen.queryByText(/never shows your manuscripts/)).toBeNull();
});

test("published works stand on a shelf and pressing a spine opens the book page", async () => {
  mockApi.profileWorks.mockResolvedValue(works.slice(0, 2));
  await render(<AccountProfile />);
  await fireEvent.press(await screen.findByRole("button", { name: "Carte apărută" }));
  expect(mockPush).toHaveBeenCalledWith("/book/w1");
});

test("work in progress is a row of cards that open the book page, apart from the shelf", async () => {
  mockApi.profileWorks.mockResolvedValue(works.slice(0, 2));
  await render(<AccountProfile />);
  expect(await screen.findByText("Work in progress")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Roman în lucru" }));
  expect(mockPush).toHaveBeenCalledWith("/book/w2");
});

test("a chosen spine colour replaces the automatic one", async () => {
  mockApi.getProfile.mockResolvedValue(mine);
  mockApi.profileWorks.mockResolvedValue(works);
  await render(<ProfileView accountId="radu" own />);
  expect(await screen.findByRole("button", { name: "Caiet secret, Only me" })).toHaveStyle({ backgroundColor: SPINES[4].fill });
});

test("a visitor has no shelf controls and an author without a shelf shows none", async () => {
  mockApi.profileWorks.mockResolvedValue(works.slice(0, 2));
  await render(<AccountProfile />);
  await screen.findByRole("button", { name: "Carte apărută" });
  expect(screen.queryByRole("button", { name: "Edit shelf" })).toBeNull();
});

test("on their own profile the writer picks a spine and colours it, and a private book wears a lock", async () => {
  mockApi.getProfile.mockResolvedValue(mine);
  mockApi.profileWorks.mockResolvedValue(works);
  await render(<ProfileView accountId="radu" own />);
  expect(await screen.findAllByTestId("spine-lock", { includeHiddenElements: true })).toHaveLength(1);
  await fireEvent.press(screen.getByRole("button", { name: "Edit shelf" }));
  // While editing, a spine is picked instead of opening the book.
  await fireEvent.press(screen.getByRole("button", { name: "Carte apărută" }));
  expect(mockPush).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Spine colour 3" }));
  await waitFor(() => expect(mockApi.setWorkSpineColor).toHaveBeenCalledWith("w1", 2));
  await fireEvent.press(screen.getByRole("button", { name: "Automatic colour" }));
  await waitFor(() => expect(mockApi.setWorkSpineColor).toHaveBeenLastCalledWith("w1", null));
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));
  await fireEvent.press(screen.getByRole("button", { name: "Carte apărută" }));
  expect(mockPush).toHaveBeenCalledWith("/book/w1");
});

test("what the author shared is one list, filtered by kind from the server", async () => {
  mockApi.profileShares.mockResolvedValue([excerpt]);
  await render(<AccountProfile />);
  await screen.findByRole("button", { name: "Show" });
  expect(mockApi.profileShares).toHaveBeenCalledWith("ana", null);
  await fireEvent.press(screen.getByRole("button", { name: "Show" }));
  await fireEvent.press(screen.getByRole("radio", { name: "Synopses" }));
  await waitFor(() => expect(mockApi.profileShares).toHaveBeenLastCalledWith("ana", "synopsis"));
  expect(await screen.findByRole("button", { name: "Show: Synopses" })).toBeOnTheScreen();
});

test("the portfolio and the rest of the profile sit under the posts", async () => {
  await render(<AccountProfile />);
  const posts = await screen.findByText("Posts");
  const portfolio = screen.getByText("Recently published");
  const all = screen.toJSON() as unknown;
  const flat = JSON.stringify(all);
  expect(flat.indexOf("Posts")).toBeLessThan(flat.indexOf("Recently published"));
  expect(posts).toBeOnTheScreen();
  expect(portfolio).toBeOnTheScreen();
});

test("the photo is large", async () => {
  await render(<AccountProfile />);
  const frame = await screen.findByTestId("profile-avatar", { includeHiddenElements: true });
  expect(StyleSheet.flatten(frame.props.style).width).toBeGreaterThanOrEqual(180);
});

test("every section opens with the frame's double gold line and star", async () => {
  await render(<AccountProfile />);
  await screen.findByText("Posts");
  // Posts, Recently published, Inspirations and the publications of this author.
  expect(screen.getAllByTestId("section-divider", { includeHiddenElements: true })).toHaveLength(4);
});

test("the header and the sections sit close together", async () => {
  await render(<AccountProfile />);
  const frame = await screen.findByTestId("profile-avatar", { includeHiddenElements: true });
  expect(StyleSheet.flatten(frame.parent!.props.style).paddingTop).toBeLessThanOrEqual(8);
  const [divider] = screen.getAllByTestId("section-divider", { includeHiddenElements: true });
  const section = StyleSheet.flatten(divider.parent!.props.style);
  expect(section.marginTop).toBeLessThanOrEqual(24);
  expect(section.gap).toBeLessThanOrEqual(8);
});

test("a chosen backdrop covers the whole page, not just the header", async () => {
  mockApi.profileLook.mockResolvedValue({ backdrop: "stars", bannerPath: null });
  await render(<AccountProfile />);
  const backdrop = await screen.findByTestId("profile-backdrop", { includeHiddenElements: true });
  expect(backdrop).toBeOnTheScreen();
  // It is a layer of the screen behind everything, not something inside the header card.
  const header = screen.getByTestId("profile-avatar", { includeHiddenElements: true }).parent!;
  expect(within(header).queryByTestId("profile-backdrop", { includeHiddenElements: true })).toBeNull();
});

test("without a chosen backdrop the header stays plain", async () => {
  await render(<AccountProfile />);
  await screen.findByTestId("profile-avatar", { includeHiddenElements: true });
  expect(screen.queryByTestId("profile-backdrop", { includeHiddenElements: true })).toBeNull();
});

test("a person picks a backdrop when editing their profile", async () => {
  mockSession = { userId: "radu", kind: "person", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false });
  mockApi.profileLook.mockResolvedValue({ backdrop: "stars", bannerPath: null });
  mockApi.saveProfile.mockResolvedValue();
  await render(<ProfileEdit />);
  expect(await screen.findByRole("radio", { name: "Stars" })).toHaveProp("accessibilityState", expect.objectContaining({ checked: true }));
  await fireEvent.press(screen.getByRole("radio", { name: "Leaves" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockApi.saveProfile).toHaveBeenCalledWith("radu", expect.objectContaining({ backdrop: "leaves" })));
});

test("a person takes the backdrop off", async () => {
  mockSession = { userId: "radu", kind: "person", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false });
  mockApi.profileLook.mockResolvedValue({ backdrop: "stars", bannerPath: null });
  mockApi.saveProfile.mockResolvedValue();
  await render(<ProfileEdit />);
  await fireEvent.press(await screen.findByRole("radio", { name: "None" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockApi.saveProfile).toHaveBeenCalledWith("radu", expect.objectContaining({ backdrop: null })));
});

test("a publication opens its profile editor from its own profile", async () => {
  mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...pagina, isMe: true });
  await render(<ProfileView accountId="pagina" own />);
  await fireEvent.press(await screen.findByRole("button", { name: "Edit profile" }));
  expect(mockPush).toHaveBeenCalledWith("/publisher-edit");
});

test("a publication edits its introduction and website and picks a backdrop", async () => {
  mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...pagina, isMe: true, publisher: { ...pagina.publisher!, website: "https://pagina.example" } });
  mockApi.profileLook.mockResolvedValue({ backdrop: null, bannerPath: null });
  mockApi.savePublisherProfile.mockResolvedValue();
  await render(<PublisherEdit />);
  await fireEvent.changeText(await screen.findByDisplayValue("Publicăm proză."), "Publicăm proză și poezie.");
  await fireEvent.press(screen.getByRole("radio", { name: "Endpaper" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(mockApi.savePublisherProfile).toHaveBeenCalledWith("pagina", { intro: "Publicăm proză și poezie.", website: "https://pagina.example", backdrop: "endpaper", logoPath: null, bannerPath: null, location: "" }),
  );
});

test("a publication's website must be a link, and nothing is saved until it is", async () => {
  mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...pagina, isMe: true });
  await render(<PublisherEdit />);
  await fireEvent.changeText(await screen.findByLabelText("Website"), "nu e link");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText(i18n.t("profile.invalidUrl"))).toBeOnTheScreen();
  expect(mockApi.savePublisherProfile).not.toHaveBeenCalled();
});

test("a visitor sees the publication name and kind above the banner and framed logo", async () => {
  mockApi.getProfile.mockResolvedValue({ ...pagina, avatarPath: "pagina/avatars/logo.jpg" });
  mockApi.profileLook.mockResolvedValue({ backdrop: "waves", bannerPath: "pagina/banners/b.jpg" });
  mockParams = { id: "pagina" };
  await render(<AccountProfile />);
  const banner = await screen.findByTestId("publisher-banner", { includeHiddenElements: true });
  expect(within(banner).getByTestId("banner-image", { includeHiddenElements: true })).toBeOnTheScreen();
  // The backdrop is behind the whole page, so it is not inside the banner.
  expect(within(banner).queryByTestId("profile-backdrop", { includeHiddenElements: true })).toBeNull();
  expect(screen.getByTestId("profile-backdrop", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByTestId("profile-avatar", { includeHiddenElements: true })).toBeOnTheScreen();
  const header = screen.getByTestId("publisher-masthead");
  const name = within(header).getByRole("header", { name: "Pagina Albă" });
  expect(screen.getAllByRole("header", { name: "Pagina Albă" })).toHaveLength(1);
  expect(within(screen.getByTestId("screen-header")).getByRole("button", { name: "Back" })).toBeOnTheScreen();
  expect(header).toHaveStyle({ alignItems: "center", gap: space.md });
  expect(name).toHaveStyle({ textAlign: "center" });
  const media = within(header).getByTestId("publisher-media");
  expect(header.children.slice(0, 3)).toEqual([name, within(header).getByTestId("imprint-plate"), media]);
  expect(within(media).getByTestId("publisher-banner", { includeHiddenElements: true })).toBe(banner);
  const actions = screen.getByTestId("profile-actions");
  expect(actions).toHaveStyle({ justifyContent: "center" });
  expect(within(actions).getByRole("button", { name: "Follow" })).toBeOnTheScreen();
  expect(within(actions).getByRole("button", { name: "Block" })).toBeOnTheScreen();
});

test("without a banner image there is no banner block, and the backdrop still covers the page", async () => {
  mockApi.getProfile.mockResolvedValue(pagina);
  mockApi.profileLook.mockResolvedValue({ backdrop: "waves", bannerPath: null });
  mockParams = { id: "pagina" };
  await render(<AccountProfile />);
  expect(await screen.findByTestId("profile-backdrop", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByTestId("profile-avatar", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.queryByTestId("publisher-banner", { includeHiddenElements: true })).toBeNull();
});

test("a person's header is not a banner", async () => {
  await render(<AccountProfile />);
  await screen.findByTestId("profile-avatar", { includeHiddenElements: true });
  expect(screen.queryByTestId("publisher-banner", { includeHiddenElements: true })).toBeNull();
});

test("a publication can choose or remove its logo and banner", async () => {
  mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...pagina, isMe: true, avatarPath: "pagina/avatars/logo.jpg" });
  mockApi.profileLook.mockResolvedValue({ backdrop: null, bannerPath: "pagina/banners/b.jpg" });
  mockApi.savePublisherProfile.mockResolvedValue();
  await render(<PublisherEdit />);
  expect(await screen.findByRole("button", { name: "Choose a banner" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Choose a logo" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Remove banner" }));
  await fireEvent.press(screen.getByRole("button", { name: "Remove logo" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockApi.savePublisherProfile).toHaveBeenCalledWith("pagina", expect.objectContaining({ bannerPath: null, logoPath: null })));
});

describe("choosing a profile photo", () => {
  beforeEach(() => {
    mockSession = { userId: "radu", kind: "person", authorEnabled: false };
    mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false });
    mockApi.saveProfile.mockResolvedValue();
  });

  async function choose() {
    await render(<ProfileEdit />);
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a photo" }));
    return screen.findByText("Position your photo");
  }

  test("the photo opens under a round outline to position, and nothing is uploaded yet", async () => {
    await choose();
    expect(screen.getByTestId("crop-circle")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Use this photo" })).toBeOnTheScreen();
    expect(mockCommunity.uploadImage).not.toHaveBeenCalled();
    expect(mockCommunity.cropImage).not.toHaveBeenCalled();
  });

  // A modal covers the phone's status bar and cannot be told where it ends, so the screen is a page under the
  // same top bar as the others.
  test("the positioning screen is a page under the usual top bar, not a modal over the status bar", async () => {
    await choose();
    expect(within(screen.getByTestId("screen-header")).getByText("Position your photo")).toBeOnTheScreen();
    const inside: unknown[] = [];
    for (let node = screen.getByTestId("crop-screen").parent; node; node = node.parent) inside.push(node.type);
    expect(inside).not.toContain(Modal);
  });

  test("what was typed is still there after cancelling the positioning", async () => {
    await render(<ProfileEdit />);
    await fireEvent.changeText(await screen.findByLabelText("Name"), "Nume nou");
    await fireEvent.press(screen.getByRole("button", { name: "Choose a photo" }));
    await screen.findByText("Position your photo");
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByLabelText("Name")).toHaveDisplayValue("Nume nou");
  });

  test("using the photo crops the area inside the circle and uploads that", async () => {
    await choose();
    await fireEvent.press(screen.getByRole("button", { name: "Use this photo" }));
    // Not moved or zoomed: the largest centred square of the 4000 x 3000 photo.
    await waitFor(() => expect(mockCommunity.cropImage).toHaveBeenCalledWith(mockPicked, { originX: 500, originY: 0, width: 3000, height: 3000 }));
    await waitFor(() => expect(mockCommunity.uploadImage).toHaveBeenCalledWith("radu", { uri: "file:///cropped.jpg" }, "public-media", "avatars"));
    await waitFor(() => expect(screen.queryByText("Position your photo")).toBeNull());
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockApi.saveProfile).toHaveBeenCalledWith("radu", expect.objectContaining({ avatarPath: "radu/avatars/new.jpg" })));
  });

  test("zooming in takes a smaller area around the middle", async () => {
    await choose();
    await fireEvent.press(screen.getByRole("button", { name: "Zoom in" }));
    await fireEvent.press(screen.getByRole("button", { name: "Use this photo" }));
    await waitFor(() => expect(mockCommunity.cropImage).toHaveBeenCalled());
    const region = mockCommunity.cropImage.mock.calls[0][1];
    expect(region.width).toBeLessThan(3000);
    expect(region.width).toBe(region.height);
    expect(region.originX + region.width / 2).toBe(2000);
    expect(region.originY + region.height / 2).toBe(1500);
  });

  test("cancelling leaves the photo as it was and uploads nothing", async () => {
    await choose();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText("Position your photo")).toBeNull());
    expect(mockCommunity.cropImage).not.toHaveBeenCalled();
    expect(mockCommunity.uploadImage).not.toHaveBeenCalled();
  });

  test("closing the library without picking does not open the positioning screen", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null } as never);
    await render(<ProfileEdit />);
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a photo" }));
    await waitFor(() => expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled());
    expect(screen.queryByText("Position your photo")).toBeNull();
  });

  test("a publication positions its logo the same way", async () => {
    mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
    mockApi.getProfile.mockResolvedValue({ ...pagina, isMe: true });
    mockApi.profileLook.mockResolvedValue({ backdrop: null, bannerPath: null });
    mockApi.savePublisherProfile.mockResolvedValue();
    mockCommunity.uploadImage.mockResolvedValue("pagina/logos/new.jpg");
    await render(<PublisherEdit />);
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a logo" }));
    expect(await screen.findByText("Position your photo")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Use this photo" }));
    await waitFor(() => expect(mockCommunity.uploadImage).toHaveBeenCalledWith("pagina", { uri: "file:///cropped.jpg" }, "public-media", "logos"));
  });
});

describe("the profile photo's icons", () => {
  beforeEach(() => {
    mockSession = { userId: "radu", kind: "person", authorEnabled: false };
    mockApi.saveProfile.mockResolvedValue();
  });

  test("choosing and removing the photo are small icons on it, not text buttons", async () => {
    mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false, avatarPath: "radu/avatars/old.jpg" });
    await render(<ProfileEdit />);
    expect(await screen.findByRole("button", { name: "Choose a photo" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Remove photo" })).toBeOnTheScreen();
    expect(screen.queryByText("Choose a photo")).toBeNull();
    expect(screen.queryByText("Remove photo")).toBeNull();
  });

  test("removing the photo goes into the save", async () => {
    mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false, avatarPath: "radu/avatars/old.jpg" });
    await render(<ProfileEdit />);
    await fireEvent.press(await screen.findByRole("button", { name: "Remove photo" }));
    expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockApi.saveProfile).toHaveBeenCalledWith("radu", expect.objectContaining({ avatarPath: null })));
  });

  test("with no photo there is nothing to remove", async () => {
    mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false, avatarPath: null });
    await render(<ProfileEdit />);
    expect(await screen.findByRole("button", { name: "Choose a photo" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();
  });

  test("a publication's logo has the same icons", async () => {
    mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
    mockApi.getProfile.mockResolvedValue({ ...pagina, isMe: true, avatarPath: "pagina/logos/old.jpg" });
    mockApi.profileLook.mockResolvedValue({ backdrop: null, bannerPath: null });
    await render(<PublisherEdit />);
    expect(await screen.findByRole("button", { name: "Choose a logo" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Remove logo" })).toBeOnTheScreen();
    expect(screen.queryByText("Choose a logo")).toBeNull();
    expect(screen.queryByText("Remove logo")).toBeNull();
  });
});

describe("the edit screens", () => {
  test("keep their sections close together", async () => {
    mockSession = { userId: "radu", kind: "person", authorEnabled: false };
    mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false });
    await render(<ProfileEdit />);
    await screen.findByRole("button", { name: "Choose a photo" });
    for (const section of screen.getAllByTestId("page-section")) expect(section).toHaveStyle({ marginTop: 16 });
  });
});

test("on their own profile, editing and Settings are small icons in the top bar, not big buttons", async () => {
  mockSession = { userId: "ana", kind: "person", authorEnabled: true };
  mockApi.getProfile.mockResolvedValue({ ...ana, isMe: true });
  await render(<Profile />);
  const bar = within(await screen.findByTestId("screen-header"));
  await fireEvent.press(await bar.findByRole("button", { name: "Edit profile" }));
  expect(mockPush).toHaveBeenCalledWith("/profile-edit");
  await fireEvent.press(bar.getByRole("button", { name: "Settings" }));
  expect(mockPush).toHaveBeenCalledWith("/settings");
  expect(screen.queryByText("Edit profile")).toBeNull();
  expect(screen.queryByText("Settings")).toBeNull();
});

test("a publication's own profile has the editing icon too", async () => {
  mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...pagina, isMe: true });
  await render(<Profile />);
  await fireEvent.press(await within(await screen.findByTestId("screen-header")).findByRole("button", { name: "Edit profile" }));
  expect(mockPush).toHaveBeenCalledWith("/publisher-edit");
});

describe("adding a writer profile", () => {
  beforeEach(() => {
    mockSession = { userId: "radu", kind: "person", authorEnabled: false };
    mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false });
  });

  test("lives in the profile editor, with its explanation behind an info icon", async () => {
    await render(<ProfileEdit />);
    const add = await screen.findByRole("button", { name: "Add a writer profile" });
    expect(screen.queryByText(i18n.t("roles.writerBody"))).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "What is a writer profile?" }));
    expect(await screen.findByText(i18n.t("roles.writerBody"))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Close", hidden: true }));
    await fireEvent.press(add);
    expect(mockPush).toHaveBeenCalledWith("/role");
  });

  test("has no section of its own: the button sits just above Save, with the info icon on it", async () => {
    await render(<ProfileEdit />);
    const footer = within(await screen.findByTestId("screen-footer"));
    expect(footer.getByRole("button", { name: "Add a writer profile" })).toBeOnTheScreen();
    expect(footer.getByRole("button", { name: "What is a writer profile?" })).toBeOnTheScreen();
    expect(footer.getByRole("button", { name: "Save" })).toBeOnTheScreen();
    expect(screen.queryByText("Your role")).toBeNull();
  });

  test("is not offered to someone who already has one", async () => {
    mockSession = { userId: "radu", kind: "person", authorEnabled: true };
    await render(<ProfileEdit />);
    await screen.findByRole("button", { name: "Choose a photo" });
    expect(screen.queryByRole("button", { name: "Add a writer profile" })).toBeNull();
    expect(screen.queryByRole("button", { name: "What is a writer profile?" })).toBeNull();
  });

  test("is gone from the profile page, with its explanation", async () => {
    await render(<Profile />);
    await screen.findByRole("button", { name: "Edit profile" });
    expect(screen.queryByRole("button", { name: "Add a writer profile" })).toBeNull();
    expect(screen.queryByText(i18n.t("roles.writerBody"))).toBeNull();
  });
});

// The optional place on a profile: a city, searched like places on the map, and shown under the name.
test("a profile shows the city its owner chose", async () => {
  mockApi.getProfile.mockResolvedValue({ ...ana, location: "Timișoara, România" });
  await render(<Account />);
  expect(await screen.findByText("Timișoara, România")).toBeOnTheScreen();
});

test("a publication's profile shows its city", async () => {
  mockParams = { id: "pagina" };
  mockApi.getProfile.mockResolvedValue({ ...pagina, publisher: { ...pagina.publisher!, location: "Cluj-Napoca, România" } });
  await render(<Account />);
  expect(await screen.findByText("Cluj-Napoca, România")).toBeOnTheScreen();
});

test("a person searches a city for their profile, and only cities are asked for", async () => {
  mockSession = { userId: "radu", kind: "person", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false });
  mockApi.profileLook.mockResolvedValue({ backdrop: null, bannerPath: null });
  mockApi.saveProfile.mockResolvedValue();
  jest.mocked(mapApi.searchPlaces).mockResolvedValue([{ name: "Timișoara, România", lat: 45.75, lng: 21.23 }]);
  await render(<ProfileEdit />);
  await fireEvent.changeText(await screen.findByLabelText("Search a place"), "timisoara");
  await fireEvent.press(await screen.findByText("Timișoara, România"));
  expect(mapApi.searchPlaces).toHaveBeenCalledWith("timisoara", "en", expect.objectContaining({ cities: true }));
  expect(screen.getByText("Timișoara, România")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockApi.saveProfile).toHaveBeenCalledWith("radu", expect.objectContaining({ location: "Timișoara, România" })));
});

test("the city can be taken off again", async () => {
  mockSession = { userId: "radu", kind: "person", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...ana, id: "radu", isMe: true, isAuthor: false, location: "Iași, România" });
  mockApi.profileLook.mockResolvedValue({ backdrop: null, bannerPath: null });
  mockApi.saveProfile.mockResolvedValue();
  await render(<ProfileEdit />);
  expect(await screen.findByText("Iași, România")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Remove the location" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockApi.saveProfile).toHaveBeenCalledWith("radu", expect.objectContaining({ location: "" })));
});

test("a publication picks its city", async () => {
  mockSession = { userId: "pagina", kind: "publisher", authorEnabled: false };
  mockApi.getProfile.mockResolvedValue({ ...pagina, isMe: true });
  mockApi.profileLook.mockResolvedValue({ backdrop: null, bannerPath: null });
  mockApi.savePublisherProfile.mockResolvedValue();
  jest.mocked(mapApi.searchPlaces).mockResolvedValue([{ name: "Sibiu, România", lat: 45.8, lng: 24.15 }]);
  await render(<PublisherEdit />);
  await fireEvent.changeText(await screen.findByLabelText("Search a place"), "sibiu");
  await fireEvent.press(await screen.findByText("Sibiu, România"));
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockApi.savePublisherProfile).toHaveBeenCalledWith("pagina", expect.objectContaining({ location: "Sibiu, România" })));
});
