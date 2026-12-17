// Uploads the demo images (supabase/seed-images) to the local Supabase storage, at the paths supabase/seed-demo.sql uses.
// Local only: it reads the local stack's service key from `supabase status` and never talks to a hosted project.
const { execSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const W = (n) => `d0000000-0000-4000-8000-0000000000${n}`;
const FILES = [
  // Book covers (2:3)
  ["public-media", `${W(31)}/covers/gara.jpg`, "covers/gara.jpg"],
  ["public-media", `${W(32)}/covers/lumina.jpg`, "covers/lumina.jpg"],
  ["public-media", `${W(33)}/covers/statia.jpg`, "covers/statia.jpg"],
  ["public-media", `${W(34)}/covers/carti.jpg`, "covers/carti.jpg"],
  // Call covers and publication banners (16:9)
  ["public-media", `${W(41)}/banners/kiss.jpg`, "banners/kiss.jpg"],
  ["public-media", `${W(42)}/banners/starry.jpg`, "banners/starry.jpg"],
  ["public-media", `${W(43)}/banners/carul.jpg`, "banners/carul.jpg"],
  ["public-media", `${W(44)}/banners/pearl.jpg`, "banners/pearl.jpg"],
  // Event covers
  ["public-media", `${W(41)}/events/wave.jpg`, "banners/wave.jpg"],
  ["public-media", `${W(42)}/events/starry.jpg`, "banners/starry.jpg"],
  ["public-media", `${W(31)}/events/house.jpg`, "banners/house.jpg"],
  ["public-media", `${W(43)}/events/carul.jpg`, "banners/carul.jpg"],
  // Discovery pictures (private bucket, under the creator's folder)
  ["discovery-assets", `${W(31)}/discoveries/peron.jpg`, "banners/house.jpg"],
  ["discovery-assets", `${W(32)}/discoveries/copou.jpg`, "banners/wanderer.jpg"],
  ["discovery-assets", `${W(33)}/discoveries/debarcader.jpg`, "banners/wave.jpg"],
  ["discovery-assets", `${W(34)}/discoveries/libraria.jpg`, "banners/carul.jpg"],
  ["discovery-assets", `${W(41)}/discoveries/sediu.jpg`, "banners/kiss.jpg"],
  ["discovery-assets", `${W(42)}/discoveries/redactie.jpg`, "banners/starry.jpg"],
  ["discovery-assets", `${W(43)}/discoveries/piata.jpg`, "banners/pearl.jpg"],
  ["discovery-assets", `${W(44)}/discoveries/cafenea.jpg`, "banners/wanderer.jpg"],
  ["discovery-assets", `${W(31)}/discoveries/demo.jpg`, "banners/starry.jpg"],
];

const status = Object.fromEntries(
  execSync("supabase status -o env", { encoding: "utf8" })
    .split("\n")
    .map((line) => line.match(/^(\w+)="?(.*?)"?$/))
    .filter(Boolean)
    .map(([, key, value]) => [key, value]),
);
if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(status.API_URL ?? "")) throw new Error("Refusing to upload: the API is not the local stack.");

(async () => {
  for (const [bucket, target, file] of FILES) {
    const body = readFileSync(path.join(__dirname, "../supabase/seed-images", file));
    const response = await fetch(`${status.API_URL}/storage/v1/object/${bucket}/${target}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${status.SERVICE_ROLE_KEY}`, "Content-Type": "image/jpeg", "x-upsert": "true" },
      body,
    });
    if (!response.ok) throw new Error(`${bucket}/${target}: ${response.status} ${await response.text()}`);
  }
  console.log(`Uploaded ${FILES.length} demo images.`);
})();
