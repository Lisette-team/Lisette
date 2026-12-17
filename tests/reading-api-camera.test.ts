import { getConsent, recordSession, setCameraConsent } from "@/features/patterns/api";

// The shared fake Supabase has no table queries, so this stub records rpc calls and serves one consent row.
const mockRpc = jest.fn();
let mockRow: Record<string, unknown> | null = null;
const mockSelect = jest.fn();

jest.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: () => ({
      select: (columns: string) => {
        mockSelect(columns);
        return { maybeSingle: async () => ({ data: mockRow, error: null }) };
      },
    }),
  },
}));

const payload = { pages: [], stopSegment: null } as unknown as Parameters<typeof recordSession>[1];

describe("reading api camera", () => {
  beforeEach(() => {
    mockRpc.mockReset().mockResolvedValue({ data: true, error: null });
    mockSelect.mockReset();
    mockRow = null;
  });

  it("sets camera consent through its own rpc", async () => {
    await setCameraConsent(true);
    expect(mockRpc).toHaveBeenCalledWith("set_reading_camera_consent", { allowed: true });
  });

  it("sends used_camera true when the camera was used, false otherwise", async () => {
    await recordSession("s", payload, true);
    expect(mockRpc).toHaveBeenCalledWith("record_reading_session", expect.objectContaining({ share_id: "s", used_camera: true }));
    await recordSession("s", payload);
    expect(mockRpc.mock.calls[1][1]).toMatchObject({ used_camera: false });
  });

  it("maps a never-asked camera answer to null and selects the column", async () => {
    mockRow = { level: "standard", noise_allowed: true, camera_allowed: null };
    await expect(getConsent()).resolves.toEqual({ level: "standard", noiseAllowed: true, cameraAllowed: null });
    expect(mockSelect).toHaveBeenCalledWith(expect.stringContaining("camera_allowed"));
  });

  it("maps explicit camera answers", async () => {
    mockRow = { level: "standard", noise_allowed: false, camera_allowed: true };
    expect((await getConsent())?.cameraAllowed).toBe(true);
    mockRow = { level: "standard", noise_allowed: false, camera_allowed: false };
    expect((await getConsent())?.cameraAllowed).toBe(false);
  });
});
