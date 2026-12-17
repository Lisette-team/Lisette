import { fireEvent, render, screen } from "@testing-library/react-native";

import { BetaApprovals } from "@/features/beta/approvals";
import { BetaInvitation } from "@/features/beta/invitation";
import { BetaReading } from "@/features/beta/beta-reading";
import { BetaReaders } from "@/features/beta/author";
import i18n from "@/i18n";

import { SafeArea } from "./helpers/safe-area";

const mockRpc = jest.fn();
const mockInvoke = jest.fn();
const mockReader = jest.fn();
const mockTextReader = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useCanGoBack: () => false, router: { back: jest.fn(), canGoBack: () => false, push: (...args: unknown[]) => mockPush(...args) }, useFocusEffect: (fn: () => void) => require("react").useEffect(fn, [fn]) }));
jest.mock("@/lib/supabase", () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args), functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } } }));
jest.mock("@/features/manuscripts/book-reader", () => ({ BookReader: (props: unknown) => { mockReader(props); return null; } }));
jest.mock("@/features/patterns/excerpt-reader", () => ({ BetaTextReader: (props: unknown) => { mockTextReader(props); return null; } }));

const workspace = {
  versions: [{ id: "v2", label: "Final", pages: 120, uploadedAt: "2026-11-02" }, { id: "v1", label: null, pages: 100, uploadedAt: "2026-10-01" }],
  restrictions: [{ publisher: "Hearth Press", status: "in_review" }],
  candidates: [{ id: "r1", name: "Ioana" }, { id: "r2", name: "Mihai" }],
  shares: [{ id: "s1", versionId: "v2", versionLabel: "Final", pageRanges: [[1, 20], [40, 50]], createdAt: "2026-11-20", active: false,
    approvals: [{ publisher: "Hearth Press", decision: "pending", status: "in_review" }],
    readers: [{ id: "r1", name: "Ioana", status: "invited" }, { id: "r2", name: "Mihai", status: "accepted" }] }],
};

jest.setTimeout(20_000);
beforeAll(() => i18n.changeLanguage("en"));
beforeEach(() => {
  mockRpc.mockReset(); mockInvoke.mockReset(); mockReader.mockReset(); mockTextReader.mockReset(); mockPush.mockReset();
  mockRpc.mockImplementation(async (name: string) => ({ data: name === "beta_workspace" ? workspace : null, error: null }));
  mockInvoke.mockResolvedValue({ data: { id: "new" }, error: null });
});

describe("S-58 beta-readers (author)", () => {
  test("a share its readers have read links to its reading patterns; the others do not", async () => {
    const two = { ...workspace, shares: [workspace.shares[0], { ...workspace.shares[0], id: "s2", pageRanges: [[60, 70]] }] };
    mockRpc.mockImplementation(async (name: string) => ({ data: name === "beta_workspace" ? two : name === "beta_shares_with_readings" ? ["s2"] : null, error: null }));
    await render(<BetaReaders workId="w" />, { wrapper: SafeArea });
    const link = await screen.findByRole("button", { name: "Reading patterns: pages 60–70" });
    expect(screen.getAllByRole("button", { name: /^Reading patterns/ })).toHaveLength(1);
    expect(mockRpc).toHaveBeenCalledWith("beta_shares_with_readings", { work_id: "w" });
    await fireEvent.press(link);
    expect(mockPush).toHaveBeenCalledWith("/patterns/s2");
  });

  test("shows the approvals that apply and each share's state", async () => {
    await render(<BetaReaders workId="w" />, { wrapper: SafeArea });
    expect(await screen.findByText("Hearth Press")).toBeOnTheScreen();
    expect(screen.getByText("Pages 1–20, 40–50")).toBeOnTheScreen();
    expect(screen.getByText(/Waiting for approval/)).toBeOnTheScreen();
    expect(screen.getByText(/Hearth Press · Pending/)).toBeOnTheScreen();
    expect(screen.getByText(/Ioana · Invited/)).toBeOnTheScreen();
    expect(screen.getByText(/Mihai · Reading/)).toBeOnTheScreen();
  });

  test("says which section it is in, which manuscript, and numbers the steps", async () => {
    await render(<BetaReaders workId="w" title="The Quiet House" />, { wrapper: SafeArea });
    expect(await screen.findByText("1. Choose the version")).toBeOnTheScreen();
    expect(screen.getByText("Beta-readers")).toBeOnTheScreen();
    expect(screen.getByText("For “The Quiet House”")).toBeOnTheScreen();
    for (const [n, label] of [[1, "Choose the version"], [2, "Choose the pages"], [3, "Choose the readers"], [4, "Check the approvals"]]) {
      expect(screen.getByRole("header", { name: `${n}. ${label}` })).toBeOnTheScreen();
    }
    expect(screen.getByText("Choose the pages and at least one reader to share.")).toBeOnTheScreen();
  });

  test("removing access for everyone explains the consequence", async () => {
    await render(<BetaReaders workId="w" />, { wrapper: SafeArea });
    await fireEvent.press(await screen.findByRole("button", { name: "Remove access for everyone" }));
    expect(screen.getByText("Remove everyone's access?")).toBeOnTheScreen();
    expect(screen.getByText(/No reader will be able to open these pages/)).toBeOnTheScreen();
  });

  test("a failed load can be retried", async () => {
    mockRpc.mockRejectedValueOnce(new Error("offline"));
    await render(<BetaReaders workId="w" />, { wrapper: SafeArea });
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Hearth Press")).toBeOnTheScreen();
  });

  test("shares chosen pages of the chosen version with the chosen readers", async () => {
    await render(<BetaReaders workId="w" />, { wrapper: SafeArea });
    await fireEvent.press(await screen.findByRole("radio", { name: /Version 1/ }));
    await fireEvent.changeText(screen.getByLabelText("Pages to share"), "1-10, 30");
    await fireEvent.press(screen.getByRole("checkbox", { name: "Mihai" }));
    await fireEvent.press(screen.getByRole("button", { name: "Share with beta-readers" }));
    expect(mockInvoke).toHaveBeenCalledWith("manuscript-file", { body: { purpose: "create_beta_share", workId: "w", versionId: "v1", pageRanges: [[1, 10], [30, 30]], readerIds: ["r2"] } });
  });

  test("pages outside the version cannot be shared", async () => {
    await render(<BetaReaders workId="w" />, { wrapper: SafeArea });
    await fireEvent.changeText(await screen.findByLabelText("Pages to share"), "110-130");
    await fireEvent.press(screen.getByRole("checkbox", { name: "Ioana" }));
    expect(screen.getByText("Use page numbers from 1 to 120, like 1–20, 40–50.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Share with beta-readers" })).toBeDisabled();
  });

  test("revoking one reader asks first, then removes access", async () => {
    await render(<BetaReaders workId="w" />, { wrapper: SafeArea });
    await fireEvent.press(await screen.findByRole("button", { name: "Remove access: Mihai" }));
    expect(screen.getByText("Remove Mihai's access?")).toBeOnTheScreen();
    expect(screen.getByText(/Mihai won't be able to open these pages.*can't be recalled/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Remove access" }));
    expect(mockRpc).toHaveBeenCalledWith("revoke_beta_share", { share_id: "s1", reader_id: "r2" });
  });
});

describe("S-59 beta-read (reader)", () => {
  const invitation = { shareId: "s1", title: "The Quiet House", authorId: "a", author: "Ana", pageRanges: [[1, 20]], status: "invited", invitedAt: "2026-11-21" };

  test("an invitation says who shared which pages, and reading starts after accepting", async () => {
    let status = "invited";
    mockRpc.mockImplementation(async (name: string) => {
      if (name === "respond_beta_invite") status = "accepted";
      return { data: name === "beta_invitations" ? [{ ...invitation, status }] : null, error: null };
    });
    await render(<BetaInvitation shareId="s1" />, { wrapper: SafeArea });
    expect(await screen.findByText("Shared with you by Ana")).toBeOnTheScreen();
    expect(screen.getByText("The pages")).toBeOnTheScreen();
    expect(screen.getByText("Pages 1–20")).toBeOnTheScreen();
    expect(screen.getByText(/Downloading isn't available/)).toBeOnTheScreen();
    expect(mockReader).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Accept and read" }));
    expect(mockRpc).toHaveBeenCalledWith("respond_beta_invite", { share_id: "s1", accept: true });
    await fireEvent.press(await screen.findByRole("button", { name: "Read the pages" }));
    expect(mockPush).toHaveBeenCalledWith("/beta-read/s1/read");
    expect(screen.queryByRole("button", { name: /download/i })).toBeNull();
  });

  test("a revoked reader sees that access ended and cannot read", async () => {
    mockRpc.mockImplementation(async (name: string) => ({ data: name === "beta_invitations" ? [{ ...invitation, status: "revoked" }] : null, error: null }));
    await render(<BetaInvitation shareId="s1" />, { wrapper: SafeArea });
    expect(await screen.findByText("The writer removed your access to these pages.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Read the pages" })).toBeNull();
  });
});

describe("S-59 reading the pages", () => {
  const invitation = { shareId: "s1", title: "The Quiet House", authorId: "a", author: "Ana", pageRanges: [[1, 20]], status: "accepted", invitedAt: "2026-11-21" };
  beforeEach(() => mockRpc.mockImplementation(async (name: string) => ({ data: name === "beta_invitations" ? [invitation] : null, error: null })));

  test("the pages open on the text, where reading is recorded, and the PDF is the second tab", async () => {
    await render(<BetaReading shareId="s1" onClose={jest.fn()} />, { wrapper: SafeArea });
    expect(await screen.findByText("The Quiet House")).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Text" })).toBeSelected();
    expect(mockTextReader).toHaveBeenCalledWith(expect.objectContaining({ shareId: "s1" }));
    expect(mockReader).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("tab", { name: "PDF" }));
    expect(mockReader).toHaveBeenLastCalledWith(expect.objectContaining({ betaShareId: "s1", defaultMode: "pages", bare: true, pagesOnly: true }));
  });

  test("pages with no text open on the PDF", async () => {
    mockTextReader.mockImplementation((props: { onNoText?: () => void }) => require("react").useEffect(() => props.onNoText?.(), []));
    await render(<BetaReading shareId="s1" onClose={jest.fn()} />, { wrapper: SafeArea });
    expect(await screen.findByRole("tab", { name: "PDF" })).toBeSelected();
    expect(mockReader).toHaveBeenCalledWith(expect.objectContaining({ betaShareId: "s1" }));
  });
});

describe("publication approval of beta pages", () => {
  test.each([["Approve", true], ["Refuse", false]])("a publication can %s the exact pages", async (label, approved) => {
    mockRpc.mockImplementation(async (name: string) => ({ data: name === "beta_approval_requests" ? [{ requestId: "q", shareId: "s1", submissionId: "sub", workId: "w", title: "The Quiet House", author: "Ana", versionLabel: null, pageRanges: [[3, 9]], decision: "pending", status: "in_review", ready: true }] : null, error: null }));
    await render(<BetaApprovals submissionId="sub" />, { wrapper: SafeArea });
    expect(await screen.findByText(/Ana wants to share pages 3–9/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: label }));
    expect(mockRpc).toHaveBeenCalledWith("decide_sharing", { request_id: "q", submission_id: "sub", approved });
  });
});
