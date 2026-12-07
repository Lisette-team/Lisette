import { publisherRequests } from "@/features/admin/api";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({ supabase: { rpc: jest.fn() } }));

const rpc = supabase.rpc as jest.Mock;

describe("publisherRequests", () => {
  test("maps the pending requests the server returns", async () => {
    rpc.mockResolvedValueOnce({
      data: [
        {
          id: "p-1",
          name: "Editura Nouă",
          kind: "publishing_house",
          email: "office@editura.test",
          email_confirmed: true,
          website: null,
          created_at: "2026-12-01T10:00:00.000Z",
        },
      ],
      error: null,
    });

    expect(await publisherRequests()).toEqual([
      {
        id: "p-1",
        name: "Editura Nouă",
        kind: "publishing_house",
        email: "office@editura.test",
        emailConfirmed: true,
        website: null,
        createdAt: "2026-12-01T10:00:00.000Z",
      },
    ]);
  });

  test("is null for someone who is not an admin, and fails loudly otherwise", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(await publisherRequests()).toBeNull();

    rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST000" } });
    await expect(publisherRequests()).rejects.toEqual({ code: "PGRST000" });
  });
});
