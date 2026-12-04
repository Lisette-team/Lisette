import { act, render, screen, within } from "@testing-library/react-native";

import { ProfileButton } from "@/features/account/profile-button";
import * as api from "@/features/profiles/api";
import i18n from "@/i18n";

let mockSession: { userId: string; kind: "person" | "publisher" } | null = { userId: "ana", kind: "person" };
let mockFocused: () => void = () => {};

jest.mock("expo-router", () => ({
  useCanGoBack: () => false,
  router: { push: jest.fn() },
  // The screen runs it when it is shown, and again when it is shown after coming back from another one.
  useFocusEffect: (effect: () => void) => {
    mockFocused = effect;
    require("react").useEffect(effect, [effect]);
  },
}));
jest.mock("@/features/account/session", () => ({ useSession: () => mockSession }));
jest.mock("@/features/profiles/api", () => ({ accountAvatarPath: jest.fn() }));
// The picture itself is drawn by Avatar; here it only has to be given the right address.
jest.mock("@/ui/avatar", () => ({ Avatar: ({ uri }: { uri?: string | null }) => require("react").createElement(require("react-native").Text, null, uri ?? "default picture") }));
jest.mock("@/features/community/api", () => ({ imageUrl: (path: string) => `https://img.test/${path}` }));

const mockApi = jest.mocked(api);
beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  jest.clearAllMocks();
  mockSession = { userId: "ana", kind: "person" };
});

describe("the profile button in the headers", () => {
  test("shows the photo the person set", async () => {
    mockApi.accountAvatarPath.mockResolvedValue("ana/avatars/a.jpg");
    await render(<ProfileButton />);
    const button = await screen.findByRole("button", { name: "Profile" });
    expect(await within(button).findByText("https://img.test/ana/avatars/a.jpg")).toBeOnTheScreen();
    expect(mockApi.accountAvatarPath).toHaveBeenCalledWith("ana", "person");
  });

  test("shows a publication's logo", async () => {
    mockSession = { userId: "pagina", kind: "publisher" };
    mockApi.accountAvatarPath.mockResolvedValue("pagina/logos/l.jpg");
    await render(<ProfileButton />);
    const button = await screen.findByRole("button", { name: "Profile" });
    expect(await within(button).findByText("https://img.test/pagina/logos/l.jpg")).toBeOnTheScreen();
    expect(mockApi.accountAvatarPath).toHaveBeenCalledWith("pagina", "publisher");
  });

  test("shows the new photo when the screen is shown again after editing the profile", async () => {
    mockApi.accountAvatarPath.mockResolvedValue(null);
    await render(<ProfileButton />);
    const button = await screen.findByRole("button", { name: "Profile" });
    expect(await within(button).findByText("default picture")).toBeOnTheScreen();
    mockApi.accountAvatarPath.mockResolvedValue("ana/avatars/new.jpg");
    await act(async () => mockFocused());
    expect(await within(button).findByText("https://img.test/ana/avatars/new.jpg")).toBeOnTheScreen();
  });

  test("stays on the default picture when the photo cannot be read", async () => {
    mockApi.accountAvatarPath.mockRejectedValue(new Error("offline"));
    await render(<ProfileButton />);
    const button = await screen.findByRole("button", { name: "Profile" });
    expect(await within(button).findByText("default picture")).toBeOnTheScreen();
  });
});
