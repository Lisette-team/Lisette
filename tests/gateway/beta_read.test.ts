import { createClient } from "@supabase/supabase-js";
import { adminClient, anonKey, createApprovedPublisher, createVerifiedUser, deleteAuthor, deletePublisher, deleteUser, localSupabaseAvailable, url } from "../helpers/local-users";
import { twoPagePdf } from "../helpers/pdf";

// beta_respects_access over HTTP: the gateway serves only the granted pages, to accepted readers, read-only.
(localSupabaseAvailable ? describe : describe.skip)("beta read", () => {
  const users: string[] = [];
  let author: ReturnType<typeof adminClient>, reader: ReturnType<typeof adminClient>;
  let authorToken: string, readerToken: string, outsiderToken: string, workId: string, versionId: string;
  let publisher: Awaited<ReturnType<typeof createApprovedPublisher>> | undefined;
  const post = (token: string, body: unknown) => fetch(`${url}/functions/v1/manuscript-file`, { method: "POST", headers: { apikey: anonKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });

  beforeAll(async () => {
    const accounts = await Promise.all([createVerifiedUser(), createVerifiedUser(), createVerifiedUser()]);
    users.push(...accounts.map((u) => u.id));
    const sessions = await Promise.all(accounts.map(async (u) => {
      const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await client.auth.signInWithPassword(u); if (error) throw error;
      return { client, token: data.session!.access_token };
    }));
    [author, reader] = sessions.map((s) => s.client);
    [authorToken, readerToken, outsiderToken] = sessions.map((s) => s.token);
    await author.rpc("activate_author");
    const { data, error } = await author.rpc("create_work", { title: "Beta fixture" }); if (error) throw error; workId = data;
    const upload = await fetch(`${url}/functions/v1/manuscript-upload?workId=${workId}`, { method: "POST", headers: { apikey: anonKey, Authorization: `Bearer ${authorToken}`, "Content-Type": "application/pdf" }, body: twoPagePdf() });
    if (upload.status !== 201) throw new Error(await upload.text());
    versionId = (await upload.json()).id;
  });

  afterAll(async () => {
    const admin = adminClient();
    const { data: shares } = await admin.from("beta_shares").select("id,derived_path").eq("work_id", workId);
    const ids = (shares ?? []).map((s) => s.id);
    const paths = (shares ?? []).map((s) => s.derived_path).filter(Boolean) as string[];
    if (paths.length) await admin.storage.from("manuscripts").remove(paths);
    const { data: requests } = await admin.from("sharing_requests").select("id").in("beta_share_id", ids);
    await admin.from("sharing_decisions").delete().in("request_id", (requests ?? []).map((r) => r.id));
    await admin.from("sharing_requests").delete().in("beta_share_id", ids);
    await admin.from("domain_events").delete().in("subject_id", ids);
    await admin.from("beta_share_texts").delete().in("share_id", ids);
    await admin.from("beta_shares").delete().in("id", ids);
    if (publisher) await deletePublisher(publisher.id);
    if (users[0]) await deleteAuthor(users[0]);
    for (const id of users.slice(1)) await deleteUser(id);
  });

  test("an accepted reader gets only the granted pages; others, downloads and revoked references are refused", async () => {
    const created = await post(authorToken, { purpose: "create_beta_share", workId, versionId, pageRanges: [[2, 2]], readerIds: [users[1]] });
    expect(created.status).toBe(201);
    const shareId = (await created.json()).id as string;

    // Invited but not accepted yet.
    expect((await post(readerToken, { purpose: "beta_read", betaShareId: shareId })).status).toBe(403);
    expect((await reader.rpc("respond_beta_invite", { share_id: shareId, accept: true })).error).toBeNull();

    const allowed = await post(readerToken, { purpose: "beta_read", betaShareId: shareId });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("cache-control")).toBe("no-store");
    expect(allowed.headers.get("content-disposition")).toBe("inline");
    const subset = new TextDecoder().decode(await allowed.arrayBuffer());
    expect(subset).toContain("The second page is a different secret");
    expect(subset).not.toContain("The first page contains");

    expect((await post(readerToken, { purpose: "download", betaShareId: shareId })).status).toBe(403);
    expect((await post(readerToken, { versionId, purpose: "read" })).status).toBe(403);
    expect((await post(outsiderToken, { purpose: "beta_read", betaShareId: shareId })).status).toBe(403);

    expect((await author.rpc("revoke_beta_share", { share_id: shareId, reader_id: users[1] })).error).toBeNull();
    expect((await post(readerToken, { purpose: "beta_read", betaShareId: shareId })).status).toBe(403);
  });

  // Reading patterns moved to beta pages (2026-12-17): the pages are also read as text, extracted once.
  test("the share's pages become text when it is made; only its readers get it", async () => {
    const created = await post(authorToken, { purpose: "create_beta_share", workId, versionId, pageRanges: [[2, 2]], readerIds: [users[1]] });
    expect(created.status).toBe(201);
    const shareId = (await created.json()).id as string;
    const { data: saved } = await adminClient().from("beta_share_texts").select("body").eq("share_id", shareId).single();
    expect(saved?.body).toBe("<p>The second page is a different secret.</p>");

    expect((await post(readerToken, { purpose: "beta_text", betaShareId: shareId })).status).toBe(403);
    expect((await reader.rpc("respond_beta_invite", { share_id: shareId, accept: true })).error).toBeNull();
    const text = await post(readerToken, { purpose: "beta_text", betaShareId: shareId });
    expect(text.status).toBe(200);
    expect(await text.json()).toEqual({ hasText: true });
    const { data: context } = await reader.rpc("beta_reading_context", { share_id: shareId });
    expect(context.body).toBe("<p>The second page is a different secret.</p>");
    expect(context.body).not.toContain("first page");
    expect((await post(outsiderToken, { purpose: "beta_text", betaShareId: shareId })).status).toBe(403);
  });

  test("a share made before text extraction gets its text on first request", async () => {
    const created = await post(authorToken, { purpose: "create_beta_share", workId, versionId, pageRanges: [[1, 2]], readerIds: [users[1]] });
    const shareId = (await created.json()).id as string;
    await adminClient().from("beta_share_texts").delete().eq("share_id", shareId);
    expect((await reader.rpc("respond_beta_invite", { share_id: shareId, accept: true })).error).toBeNull();
    expect(await (await post(readerToken, { purpose: "beta_text", betaShareId: shareId })).json()).toEqual({ hasText: true });
    const { data: context } = await reader.rpc("beta_reading_context", { share_id: shareId });
    expect(context.body).toContain("The first page contains a clear and quiet little story.");
    expect(context.body).toContain("The second page is a different secret.");
  });

  test("a pending approval blocks the reader until the publication approves", async () => {
    publisher = await createApprovedPublisher();
    const admin = adminClient();
    const call = await admin.from("calls").insert({ publisher_id: publisher.id, title: "Beta approval", opens_at: new Date().toISOString(), accepted_languages: ["ro"] }).select("id").single();
    if (call.error) throw call.error;
    const submission = await admin.from("submissions").insert({ author_id: users[0], work_id: workId, version_id: versionId, publisher_id: publisher.id, call_id: call.data.id, contact_email: "fixture@example.test", contact_phone: "123", rights_declared_at: new Date().toISOString(), contact_consent_at: new Date().toISOString(), accepted_policy: { sharing_policy: "synopsis_and_excerpt_approval" }, idempotency_key: crypto.randomUUID() }).select("id").single();
    if (submission.error) throw submission.error;

    const created = await post(authorToken, { purpose: "create_beta_share", workId, versionId, pageRanges: [[1, 2]], readerIds: [users[1]] });
    expect(created.status).toBe(201);
    const shareId = (await created.json()).id as string;
    expect((await reader.rpc("respond_beta_invite", { share_id: shareId, accept: true })).error).not.toBeNull();
    expect((await post(readerToken, { purpose: "beta_read", betaShareId: shareId })).status).toBe(403);

    const pubClient = createClient(url, anonKey, { auth: { persistSession: false } });
    const session = await pubClient.auth.signInWithPassword(publisher);
    expect((await post(session.data.session!.access_token, { purpose: "beta_read", betaShareId: shareId })).status).toBe(200);
    const { data: request } = await admin.from("sharing_requests").select("id").eq("beta_share_id", shareId).single();
    expect((await pubClient.rpc("decide_sharing", { request_id: request!.id, submission_id: submission.data.id, approved: true })).error).toBeNull();

    expect((await reader.rpc("respond_beta_invite", { share_id: shareId, accept: true })).error).toBeNull();
    expect((await post(readerToken, { purpose: "beta_read", betaShareId: shareId })).status).toBe(200);
  });

  test("bad selections are refused before any file is made", async () => {
    expect((await post(authorToken, { purpose: "create_beta_share", workId, versionId, pageRanges: [[2, 3]], readerIds: [users[1]] })).status).toBe(400);
    expect((await post(outsiderToken, { purpose: "create_beta_share", workId, versionId, pageRanges: [[1, 1]], readerIds: [users[1]] })).status).toBe(403);
  });
});
