// Signs the private images of a discovery for the creator or for the person who unlocked it, after checking on every request.
// Request: POST {discoveryId} -> {urls: string[]} (300-second signed URLs, in image order).
import { admin, caller, cors, json, UUID } from "../_shared/caller.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const who = await caller(req);
  if (!who) return json(401, { error: "unauthorized" });

  const { discoveryId } = (await req.json().catch(() => null)) ?? {};
  if (typeof discoveryId !== "string" || !UUID.test(discoveryId)) return json(400, { error: "bad_request" });

  // The database decides who may see it: null for a stranger, unavailable once removed.
  const { data: content } = await who.db.rpc("discovery_content", { id: discoveryId });
  if (!content) return json(403, { error: "forbidden" });
  if (content.unavailable) return json(410, { error: "unavailable" });

  let paths: string[] = [];
  if (Array.isArray(content.variants)) {
    paths = content.variants.filter((v: { active: boolean }) => v.active).flatMap((v: { imagePaths: string[] }) => v.imagePaths);
  } else {
    // A reader's own variant only; the paths never travel through the RPC.
    const { data } = await admin.from("discovery_unlocks").select("discovery_variant_versions(image_paths)")
      .eq("discovery_id", discoveryId).eq("user_id", who.user.id).maybeSingle();
    paths = (data?.discovery_variant_versions as { image_paths: string[] } | null)?.image_paths ?? [];
  }

  const urls: string[] = [];
  for (const path of paths) {
    const { data, error } = await admin.storage.from("discovery-assets").createSignedUrl(path, 300);
    if (error || !data) return json(404, { error: "not_found" });
    urls.push(data.signedUrl);
  }
  return json(200, { urls });
});
