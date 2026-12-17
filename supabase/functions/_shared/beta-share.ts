import { PDFDocument } from "npm:pdf-lib@1.17.1";
import { admin, cors, json, UUID } from "./caller.ts";
import type { SupabaseClient, User } from "npm:@supabase/supabase-js@2";

const INVALID = new Set(["invalid_pages", "invalid_version", "invalid_readers"]);

// Request: {workId, versionId, pageRanges: [[start, end], ...] (inclusive, 1-based), readerIds}.
// The database checks ownership, pages, readers and approvals as the caller; the server then writes a PDF
// with only the granted pages and attaches it, which activates the share when nothing is pending.
export async function createBetaShare(who: { user: User; db: SupabaseClient }, input: Record<string, unknown> | null) {
  const { workId, versionId, pageRanges, readerIds } = input ?? {};
  if (typeof workId !== "string" || !UUID.test(workId) || typeof versionId !== "string" || !UUID.test(versionId) ||
      !Array.isArray(pageRanges) || pageRanges.length === 0 || pageRanges.length > 200 ||
      !pageRanges.every((r) => Array.isArray(r) && r.length === 2 && Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[0] >= 1 && r[1] >= r[0]) ||
      !Array.isArray(readerIds) || readerIds.length === 0 || !readerIds.every((id) => typeof id === "string" && UUID.test(id))) {
    return json(400, { error: "bad_request" });
  }
  const ranges = pageRanges as [number, number][];
  const multirange = `{${ranges.map(([start, end]) => `[${start},${end}]`).join(",")}}`;
  const { data: shareId, error } = await who.db.rpc("create_beta_share", { work_id: workId, version_id: versionId, page_ranges: multirange, reader_ids: readerIds });
  if (error) {
    const code = INVALID.has(error.message) ? error.message : null;
    return code ? json(400, { error: code }) : json(403, { error: "forbidden" });
  }

  const path = `${who.user.id}/beta/${shareId}.pdf`;
  try {
    const { data: version } = await admin.from("manuscript_versions").select("storage_path").eq("id", versionId).single();
    const { data: file, error: downloadError } = await admin.storage.from("manuscripts").download(version!.storage_path);
    if (downloadError || !file) throw downloadError ?? new Error("missing");
    const original = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()));
    const pages = [...new Set(ranges.flatMap(([start, end]) => Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i)))].sort((a, b) => a - b);
    const subset = await PDFDocument.create();
    (await subset.copyPages(original, pages)).forEach((page) => subset.addPage(page));
    const saved = await subset.save({ useObjectStreams: false });
    const upload = await admin.storage.from("manuscripts").upload(path, saved, { contentType: "application/pdf" });
    if (upload.error) throw upload.error;
    const attached = await admin.rpc("attach_beta_pages", { share_id: shareId, derived_path: path });
    if (attached.error) throw attached.error;
    // The pages as text, for the reader's text tab and reading patterns. A failure here is retried when
    // the text is first asked for, so the share stays usable as a PDF.
    try {
      const { ensureBetaText } = await import("./beta-text.ts");
      await ensureBetaText(shareId, saved);
    } catch {
      // Left for the first beta_text request.
    }
  } catch {
    // Without its pages the share cannot be read; remove it so it never appears as an invitation.
    await admin.storage.from("manuscripts").remove([path]);
    const { data: request } = await admin.from("sharing_requests").select("id").eq("beta_share_id", shareId).maybeSingle();
    if (request) {
      await admin.from("sharing_decisions").delete().eq("request_id", request.id);
      await admin.from("sharing_requests").delete().eq("id", request.id);
    }
    await admin.from("beta_shares").delete().eq("id", shareId);
    return json(422, { error: "invalid_pdf" });
  }
  return json(201, { id: shareId });
}

// purpose beta_text: makes sure the share's pages exist as text (extracting them once if they were made
// before text extraction) for someone can_read_beta_share allows. The text itself comes from
// public.beta_reading_context; this only answers whether there is any.
export async function readBetaText(who: { user: User; db: SupabaseClient }, betaShareId: unknown) {
  if (typeof betaShareId !== "string" || !UUID.test(betaShareId)) return json(400, { error: "bad_request" });
  const { data: permitted, error } = await who.db.rpc("can_read_beta_share", { share_id: betaShareId });
  if (error || !permitted) return json(403, { error: "forbidden" });
  try {
    const { ensureBetaText } = await import("./beta-text.ts");
    return json(200, { hasText: await ensureBetaText(betaShareId) });
  } catch {
    return json(422, { error: "invalid_pdf" });
  }
}

// purpose beta_read: only the derived PDF, only to someone can_read_beta_share allows, never as a download.
export async function readBetaShare(who: { user: User; db: SupabaseClient }, betaShareId: unknown) {
  if (typeof betaShareId !== "string" || !UUID.test(betaShareId)) return json(400, { error: "bad_request" });
  const { data: permitted, error } = await who.db.rpc("can_read_beta_share", { share_id: betaShareId });
  if (error || !permitted) return json(403, { error: "forbidden" });
  const { data: share } = await admin.from("beta_shares").select("derived_path").eq("id", betaShareId).maybeSingle();
  if (!share?.derived_path) return json(404, { error: "not_found" });
  const { data: subset } = await admin.storage.from("manuscripts").download(share.derived_path);
  if (!subset) return json(404, { error: "not_found" });
  return new Response(subset, { headers: { ...cors, "Content-Type": "application/pdf", "Cache-Control": "no-store", "Content-Disposition": "inline" } });
}
