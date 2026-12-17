import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import Inbox from "@/app/(app)/(tabs)/submissions";
import i18n from "@/i18n";

const mockPush = jest.fn();
const mockMove = jest.fn();
let mockWide = false;
jest.mock("@/ui/layout", () => ({ useWide: () => mockWide, wideBreakpoint: 960 }));
jest.mock("expo-router", () => ({ useCanGoBack: () => false, router: { push: mockPush, canGoBack: () => false }, Redirect: () => null, useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]) }));
jest.mock("@/features/account/session", () => ({ useSession: () => ({ kind: "publisher", userId: "p" }) }));
jest.mock("@/features/account/profile-button", () => ({ ProfileButton: () => null }));
jest.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [{ id: "a" }, { id: "b" }], error: null }) }) }) }),
    rpc: async (name: string, args: { submission_id: string }) => {
      if (name === "transition_submission") {
        mockMove(args);
        return { data: null, error: null };
      }
      const id = args.submission_id;
      return { data: { id, status: id === "a" ? "in_review" : "submitted", work_title: id, author_name: "Ana", opened: id === "a", call_title: "Debut", submitted_at: "2026-10-15T10:00:00Z" }, error: null };
    },
  },
}));

beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  mockWide = false;
  mockMove.mockClear();
});

test("inbox filters opened and unopened submissions", async () => {
  await render(<Inbox />);
  expect(await screen.findByText("a")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("tab", { name: "Unopened" }));
  expect(screen.queryByText("a")).toBeNull();
  expect(screen.getByText("b")).toBeOnTheScreen();
});

test("a wide inbox is a table that filters by status", async () => {
  mockWide = true;
  await render(<Inbox />);
  expect(await screen.findByText("Received")).toBeOnTheScreen();
  expect(screen.getAllByText("Debut")).toHaveLength(2);
  await fireEvent.press(screen.getByRole("tab", { name: "In review" }));
  expect(screen.getByText("a")).toBeOnTheScreen();
  expect(screen.queryByText("b")).toBeNull();
});

test("the bulk move touches only selected rows that are on screen", async () => {
  mockWide = true;
  await render(<Inbox />);
  await fireEvent.press(await screen.findByRole("checkbox", { name: "Select: b, Ana" }));
  await fireEvent.press(screen.getByRole("tab", { name: "In review" }));
  expect(screen.queryByRole("button", { name: "Move to in review (1)" })).toBeNull();
  await fireEvent.press(screen.getByRole("tab", { name: "All" }));
  await fireEvent.press(screen.getByRole("button", { name: "Move to in review (1)" }));
  await waitFor(() => expect(mockMove).toHaveBeenCalledWith({ submission_id: "b", target: "in_review", evaluation: null }));
  expect(mockMove).toHaveBeenCalledTimes(1);
});

test("a wide inbox searches by work or author and counts each view", async () => {
  mockWide = true;
  await render(<Inbox />);
  expect(await screen.findByText("a")).toBeOnTheScreen();
  expect(screen.getByTestId("count-all")).toHaveTextContent("2");
  expect(screen.getByTestId("count-unopened")).toHaveTextContent("1");
  await fireEvent.changeText(screen.getByLabelText("Search by work or author"), "B");
  expect(screen.queryByText("a")).toBeNull();
  expect(screen.getByText("b")).toBeOnTheScreen();
});
