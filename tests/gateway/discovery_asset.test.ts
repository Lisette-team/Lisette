import { createClient } from "@supabase/supabase-js";
import { adminClient, anonKey, createVerifiedUser, deleteAuthor, deleteUser, localSupabaseAvailable, url } from "../helpers/local-users";

// discovery-asset over HTTP: private images reach only the creator and the person who unlocked that variant.
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

(localSupabaseAvailable ? describe : describe.skip)("discovery assets", () => {
  const users: string[] = [];
  let creator: ReturnType<typeof adminClient>, reader: ReturnType<typeof adminClient>;
  let creatorToken: string, readerToken: string, strangerToken: string, discoveryId: string, path: string;
  const post = (token: string, body: unknown) => fetch(`${url}/functions/v1/discovery-asset`, { method: "POST", headers: { apikey: anonKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });

  beforeAll(async () => {
    const accounts = await Promise.all([createVerifiedUser(), createVerifiedUser(), createVerifiedUser()]);
    users.push(...accounts.map((u) => u.id));
    const sessions = await Promise.all(accounts.map(async (u) => {
      const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await client.auth.signInWithPassword(u); if (error) throw error;
      return { client, token: data.session!.access_token };
    }));
    [creator, reader] = sessions.map((s) => s.client);
    [creatorToken, readerToken, strangerToken] = sessions.map((s) => s.token);
    await creator.rpc("activate_author");
    path = `${users[0]}/discoveries/x.png`;
    const upload = await creator.storage.from("discovery-assets").upload(path, PNG, { contentType: "image/png" });
    if (upload.error) throw upload.error;
    const { data, error } = await creator.rpc("save_discovery", { input: { title: "Gateway", hint: "h", lat: 44.4268, lng: 26.1025, variants: [{ body: null, imagePaths: [path], active: true }] } });
    if (error) throw error;
    discoveryId = data as string;
    const unlock = await reader.rpc("unlock_discovery", { discovery_id: discoveryId, lat: 44.4268, lng: 26.1025, accuracy_m: 5, captured_at: new Date().toISOString() });
    if (unlock.error) throw unlock.error;
  });

  afterAll(async () => {
    const admin = adminClient();
    await admin.from("discoveries").delete().eq("id", discoveryId);
    await admin.storage.from("discovery-assets").remove([path]);
    if (users[0]) await deleteAuthor(users[0]);
    for (const id of users.slice(1)) await deleteUser(id);
  });

  test("a stranger who has not unlocked it gets 403", async () => {
    expect((await post(strangerToken, { discoveryId })).status).toBe(403);
  });

  test("a bad id gets 400 and no token gets 401", async () => {
    expect((await post(creatorToken, { discoveryId: "nope" })).status).toBe(400);
    expect((await fetch(`${url}/functions/v1/discovery-asset`, { method: "POST", headers: { apikey: anonKey, "Content-Type": "application/json" }, body: "{}" })).status).toBe(401);
  });

  test("the creator and the reader who unlocked it get a signed URL that downloads", async () => {
    for (const token of [creatorToken, readerToken]) {
      const response = await post(token, { discoveryId });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const { urls } = await response.json();
      expect(urls).toHaveLength(1);
      // The local stack signs with its internal host name; the path and token are what matter.
      expect((await fetch(urls[0].replace(/^https?:\/\/[^/]+/, url))).status).toBe(200);
    }
  });

  test("a direct storage download by the reader fails", async () => {
    const { error } = await reader.storage.from("discovery-assets").download(path);
    expect(error).not.toBeNull();
  });

  test("after removal the reader gets 410", async () => {
    expect((await creator.rpc("remove_discovery", { id: discoveryId })).error).toBeNull();
    expect((await post(readerToken, { discoveryId })).status).toBe(410);
  });
});
