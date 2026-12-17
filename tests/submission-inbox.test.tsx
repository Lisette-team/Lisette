import { fireEvent, render, screen } from "@testing-library/react-native";
import { LiteraryInboxRow } from "@/features/submissions/literary-inbox";
import Inbox from "@/app/(app)/(tabs)/submissions";
import i18n from "@/i18n";
jest.mock("@/features/manuscripts/book-reader", () => ({ BookReader: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useCanGoBack: () => false, router: { push: mockPush, canGoBack: () => false }, Redirect: () => null, useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]) }));
jest.mock("@/features/account/session", () => ({ useSession: () => ({ kind: "publisher", userId: "p" }) }));
jest.mock("@/features/account/profile-button", () => ({ ProfileButton: () => null }));
jest.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [{ id: "a" }, { id: "b" }], error: null }) }) }) }), rpc: async (name: string, args: { submission_id: string }) => name==="literary_entries" ? {data:[],error:null} : ({ data: { id: args.submission_id, status: "submitted", work_title: args.submission_id, author_name: "Ana", opened: args.submission_id === "a" }, error: null }) } }));
beforeAll(() => i18n.changeLanguage("en"));
test("inbox filters opened and unopened submissions", async () => { await render(<Inbox />); expect(await screen.findByText("a")).toBeOnTheScreen(); await fireEvent.press(screen.getByRole("tab", { name: "Unopened" })); expect(screen.queryByText("a")).toBeNull(); expect(screen.getByText("b")).toBeOnTheScreen(); });

test("a pen-name entry opens as one dossier with two works and no profile link", async () => {
  await render(<LiteraryInboxRow entry={{id:"e",title:"Autumn",identity:{penName:"Luna"},answers:{},opened:false,
    works:["First poem","Second poem"].map(title=>({title,creation:"Poetry",status:"submitted",files:[]}))}} />);
  await fireEvent.press(await screen.findByText("Luna"));
  expect(screen.getByText("First poem · Poetry")).toBeOnTheScreen();
  expect(screen.getByText("Second poem · Poetry")).toBeOnTheScreen();
  expect(screen.queryByRole("button",{name:"Profile"})).toBeNull();
});
