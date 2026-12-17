# Lisette database design

Status: proposal for review (2026-10-21). Backend approved: Supabase (Postgres, Auth, Storage, Edge Functions). Product rules come from `../../product/requirements.md`; this document only decides how they are stored. Task order and ownership are in the delivery plan (`../plans/2026-10-17-lisette-delivery.md`); plans name tables and never redefine them.

## 1. Intent

One relational schema that covers every confirmed first-version function for writers, readers and publishers, with privacy enforced in the database (row-level security plus a few transactional functions) rather than in the app. Brainstorm user stories (2026-10-21) map onto it as follows:

| User story | Where it lives |
|---|---|
| Writer sends manuscripts to publications | `manuscript_versions`, `submissions`, `submission_materials`, `calls` |
| Writer profile with books and magazine appearances | `profiles`, `works`, `work_authors`, `portfolio_entries` |
| Writer shares fragments, with publisher approval where needed | `contents` + `excerpts` + `text_versions`, `sharing_requests`, `sharing_decisions` |
| Writer leaves location "easter eggs" / reader unlocks special fragments | `discoveries`, `discovery_variants`, `discovery_variant_versions`, `discovery_unlocks` |
| Writer uses beta-readers | `beta_shares`, `beta_share_readers` |
| Everyone posts; event posts | `contents` + `posts`, `events` |
| Publication registers as publishing house, magazine or independent editor | `publishers.kind` |
| Publication receives material and announces calls | `submissions`, `calls` |
| Reader follows writers and publications | `accounts`, `follows` |
| Publication shares quotes or fragments as a preview | `excerpts.source`, `sharing_requests.author_decision` |
| Reader library and book scan | `works` (ISBN), `library_entries` |
| Reader reads public fragments, gives opinions | `excerpts`, `reactions`, `comments`, `reviews`, `ratings` |
| Reader finds nearby events | `events` (PostGIS location) |
| Reader contributes to the reading report | `reading_consents`, `reading_sessions`, `pattern_shares` |
| Reader genre preferences | Deferred (section 10) |

## 2. Goals, non-goals, anti-goals

- **Goals:** every confirmed rule has an obvious home; private data cannot leak through a forgotten query; history (submissions, statuses, unlocks) is never rewritten.
- **Non-goals:** genre preferences, multi-user publisher teams, chat, payments, ticketing, OS push, retention/deletion schedules (still undecided).
- **Anti-goals:** a publisher, admin or other reader reaching a manuscript, contact detail, evaluation, opened marker or per-reader reading data they are not entitled to; any table that stores audio; any score or average.

## 3. Conventions

- Primary keys `uuid default gen_random_uuid()`; `created_at timestamptz default now()`; `updated_at` where rows are edited.
- Small fixed value sets are Postgres enums (listed in section 5). Language codes are ISO 639-1 `text`.
- Every table exposed to clients has RLS enabled. Clients read through RLS-filtered tables or views; any write that checks several rules (submit, transition, approve, unlock, publish) goes through a `security definer` function that derives the caller from `auth.uid()`.
- Moderation uses `hidden_at` columns; owner deletion of public content uses `deleted_at` (soft) where other rows reference it (reshares, comments, reports). Immutable rows (versions, history, unlocks) have no update/delete policy at all.
- Locations use PostGIS `geography(Point, 4326)` (enable the `postgis` extension).
- Files live in Storage; tables hold the object path, never a public URL for private files.

## 4. Who acts: accounts, profiles, publishers

Every login is one Supabase user and one `accounts` row of a single kind (confirmed 2026-10-21): a **person** (reader, plus author once activated) or a **publisher** (publishing house, literary magazine or independent editor). A publication has its own login and email; it is never attached to a person's account, and one account is at most one publication. Publisher accounts have no personal library, ratings, reviews, beta-reading or reading-pattern consent. Anything that can be followed, blocked, credited or invited (posts, comments, events, discoveries, follows, blocks) points to `accounts`, so a reader follows an author and a magazine through the same table.

```mermaid
erDiagram
  auth_users ||--|| accounts : "is"
  accounts ||--o| profiles : "person details"
  accounts ||--o| publishers : "publisher details"
  profiles ||--|| private_contacts : "has"
  publishers ||--o{ publisher_genres : "profile genres"
  genres ||--o{ publisher_genres : ""
  accounts ||--o{ follows : "follower / followed"
  accounts ||--o{ blocks : "blocker / blocked"
  publishers ||--o{ author_publisher_associations : proposes
  profiles ||--o{ author_publisher_associations : confirms
```

| Table | Key columns | Notes |
|---|---|---|
| `accounts` | `id` (= `auth.users.id`), `kind` (`account_kind`), `locale` (`ro`/`en`), `suspended_at`, `created_at` | Kind is fixed at sign-up. Exactly one of `profiles` / `publishers` exists for it, matching `kind`. |
| `profiles` | `id` → `accounts`, `display_name`, `pen_name`, `avatar_path`, `bio`, `location` null (an optional city, 1–120 characters, name only; the owner writes it, 2026-12-17), `links jsonb` (blog/site/social), `hidden_from_search` boolean not null default false (the person asked not to appear as a writer or reader result in search; `authenticated` may update this column), `backdrop` null (one of `stars`, `books`, `leaves`, `waves`, `pages`, `endpaper`: the drawing behind the whole profile page), `author_enabled`, `author_activated_at` | Person accounts only. |
| `private_contacts` | `user_id` PK → `profiles`, `contact_email`, `phone` | Owner-only. Copied into a submission at send time. |
| `admins` | `user_id` PK → `profiles` | Team members use person accounts. Inserted only by a trusted setup operation. |
| `publishers` | `id` → `accounts`, `kind` (`publisher_kind`), `name`, `intro`, `location` null (an optional city, same rules as `profiles.location`), `logo_path`, `banner_path` null (an image in the publication's own public-media folder: the wide banner of its profile; a check refuses another folder), `backdrop` null (same keys as `profiles.backdrop`), `website`, `approval_status`, `verification_method` (`official_email`/`direct_confirmation`), `reviewed_by` → `admins`, `reviewed_at`, `resubmission_allowed` default false, `sharing_policy` | Publisher accounts only; the login is the single administrator. A pending request is a `pending` row. Before approval the account can post, comment, share quotes and create events and discoveries; only receiving manuscripts needs `approved` (`can_receive_submissions()`), and its calls are not shown as open until then. Intake criteria live on `calls`; "accepts submissions now" is computed from having at least one open call. |
| `genres` | `id`, `code` unique, `name_ro`, `name_en` | Seeded list; reused later for reader preferences. |
| `publisher_genres` | `publisher_id`, `genre_id` (PK both) | Genres the publication works with, shown on its profile and used by the catalogue genre filter. Independent of the genres a given call accepts (`call_genres`). |
| `follows` | `follower_id`, `followed_id` (PK both, → `accounts`), `created_at` | Check: not self. Rejected if a block exists either way. |
| `blocks` | `blocker_id`, `blocked_id` (PK both, → `accounts`) | Blocking a publisher stops new submissions to it only. |
| `author_publisher_associations` | `id`, `publisher_id`, `author_id`, `status` (`pending`/`confirmed`/`declined`), `responded_at`; unique (`publisher_id`, `author_id`) | Public only when `confirmed`. |

**Profiles (03.2, 2026-11-23).** `portfolio_entries` and `author_publisher_associations` are written only through functions: `save_portfolio_entry` and `delete_portfolio_entry` (the author's own entries; the year is between 1800 and the current year; only a public work can be linked; a new entry emits `author_published` to followers), `propose_association(author_id)` (a publication, for an author, not across a block; asking again returns the same request, so a declined author is not asked repeatedly) and `confirm_association(id, accept)` (the author answers once). `set_work_visibility(work_id, visibility)` lets an author show or hide one of their own projects in Work in progress; catalogue books keep no owner and stay public. `get_profile(account_id)` and `profile_posts(...)` read with the caller's own row policies; across a block either side gets only the name and the block state.

**Requirement flags** (on `calls` only; decided 2026-10-21): `req_full_manuscript`, `req_synopsis`, `req_sample`, `req_genre`, `req_author_intro` (all `boolean`). Five columns are simpler than a separate requirements table and cover the agreed fields; custom questionnaires are out of scope.

## 5. Enums

Column-level types, nullability, defaults and proposed limits for every table are in the visual companion `lisette-schema.html` (same folder); keep the two in sync. Limits marked "proposal" there are starting values, not decisions.

| Enum | Values |
|---|---|
| `app_locale` | `ro`, `en` |
| `publisher_kind` | `publishing_house`, `literary_magazine`, `independent_editor` |
| `approval_status` | `pending`, `approved`, `rejected`, `suspended` |
| `verification_method` | `official_email`, `direct_confirmation` |
| `sharing_policy` | `author_controlled`, `synopsis_approval`, `synopsis_and_excerpt_approval` |
| `account_kind` | `person`, `publisher` |
| `excerpt_source` | `own_work`, `own_book`, `received_manuscript` |
| `link_status` | `pending`, `confirmed`, `declined` (participants, associations, work links) |
| `work_visibility` | `private`, `public` |
| `work_source` | `author`, `isbn_lookup`, `manual` |
| `portfolio_kind` | `book`, `newspaper`, `magazine`, `anthology` |
| `submission_status` | `submitted`, `in_review`, `on_hold`, `selected`, `rejected`, `withdrawn` |
| `material_kind` | `synopsis`, `sample`, `author_intro` |
| `content_kind` | `post`, `excerpt` |
| `share_kind` | `synopsis`, `excerpt`, `beta_pages` |
| `audience` | `public`, `followers` (beta access is a separate grant) |
| `decision` | `pending`, `approved`, `refused` |
| `reaction_kind` | `love`, `okay`, `dislike` (working IDs; labels belong to design) |
| `beta_invite_status` | `invited`, `accepted`, `declined`, `revoked` |
| `consent_level` | `off`, `standard`, `no_threshold` |
| `motion_context` | `still`, `moving` |
| `noise_level` | `quiet`, `moderate`, `loud` |
| `shelf` | `to_read`, `reading`, `read` |
| `event_intent` | `interested` (shown as Maybe), `going`, `not_going` (2026-12-17) |
| `literary_place_kind` | `bookshop`, `library`, `cafe` |
| `notification_channel` | `in_app`, `email` |
| `delivery_status` | `pending`, `sent`, `failed` |
| `report_target` | `profile`, `publisher`, `post`, `excerpt`, `comment`, `review`, `event`, `discovery` |
| `report_status` | `open`, `dismissed`, `actioned` |
| `moderation_action` | `dismiss`, `hide`, `suspend`, `remove` |
| `deletion_status` | `requested`, `in_review`, `completed` |

## 6. Works, manuscripts and submissions

A **work** is the public identity of a book or project: a published book found by ISBN, or an author's unpublished project. A manuscript is simply the private PDF versions of a work owned by its author. There is no separate `manuscripts` table.

```mermaid
erDiagram
  works ||--o{ work_authors : ""
  works ||--o{ work_publishers : ""
  works ||--o{ manuscript_versions : "private PDFs"
  manuscript_versions ||--o{ submissions : "fixed version"
  publishers ||--o{ calls : opens
  publishers ||--o{ submissions : receives
  calls ||--o{ submissions : "route"
  submissions ||--o{ submission_materials : ""
  submissions ||--o{ submission_status_history : ""
  submissions ||--o| submission_inbox : "publisher-only marker"
  submissions ||--o{ evaluations : ""
```

| Table | Key columns | Notes |
|---|---|---|
| `works` | `id`, `title`, `description`, `owner_id` null → `profiles` (author-owned projects), `is_published`, `isbn` unique null (ISBN-13 starting 978/979, check digit validated), `author_names text[]` (from metadata, for authors not on Lisette), `publisher_name` text null, `language`, `genre_id` null, `cover_path`, `cover_title_color` smallint null (0–4: the colour the title is written in over the cover image, from the set paper, ink, gold, burgundy, night burgundy; null = no title over the image; only with a `cover_path`), `spine_color` smallint null (0–6: the colour of its spine on the author's profile shelf, one of the seven Library spine colours; null = automatic, from the title), `visibility` (`private`/`public`), `source` (`author`/`isbn_lookup`/`manual`), `external_id` | Central book table: one row per book, shared by all users. ISBN lookups are cached here. Manual adds first search similar titles/authors (`pg_trgm` index on `title` and `author_names`) for "Is this the book?"; never auto-merged. Catalogue books (`source` `isbn_lookup` or `manual`, `owner_id` null) are created `visibility = public` and `is_published = true` (decided 2026-11-12); the person's `library_entries` row stays private. A manual book gets its ISBN only from the server (the isbn-lookup Edge Function, after Open Library has no record of it); clients cannot set `isbn` (decided 2026-11-13). Unpublished works are private until the author makes them public (Work in progress). Ratings/reviews only when `is_published`. The book page shows a publisher from a confirmed `work_publishers` link (with its profile); otherwise `publisher_name` as plain text (decided 2026-10-23). |
| `work_authors` | `work_id`, `author_id` (PK both), `status` (`link_status`) | Explicit link to a Lisette author; never guessed. Owner's own work is created `confirmed`. |
| `work_publishers` | `work_id`, `publisher_id` (PK both), `status` | Book-association rules still open; only `confirmed` is public. |
| `portfolio_entries` | `id`, `author_id`, `kind` (`portfolio_kind`), `title`, `outlet`, `year`, `url`, `work_id` null | Self-reported, no verification badge. |
| `work_preferences` | `work_id` → `works` (PK, on delete cascade), `is_starred boolean not null default false`, `main_version_id` null → `manuscript_versions` (on delete set null), `updated_at` | Private to the owner. Favorite and default version for submission; only unsent versions and works may be deleted. |
| `manuscript_versions` | `id`, `work_id`, `storage_path`, `sha256`, `byte_size`, `page_count`, `label`, `uploaded_at` | Immutable. Owner-only through the file gateway. Upload requires the work's `owner_id = auth.uid()`. |
| `literary_entries` | UUID id, author_id, call_id, request_key, identity and answers JSONB, created_at | Unique author/call. Private account snapshot and optional requested answers. Recipient reads a projection through the literary_entries RPC. |
| `entry_files` | UUID id, submission_id, kind, storage_path | Private PDF references. The authenticated file gateway resolves an opaque ID for the receiving publication while the underlying submission is active. |
| `calls` | `id`, `publisher_id`, `title`, `description`, `opens_at`, `closes_at` null, `accepted_languages text[]`, requirement flags, `published_at` null, `cancelled_at` null, `created_at`, `updated_at` | Every way into a publication is a call (decided 2026-10-21). `closes_at` null = always open (the former ongoing direct submissions). A publication may have several open calls with different criteria. Open = published, not cancelled, `opens_at` passed and `closes_at` null or in the future. New announcements store their form in nullable `announcement jsonb`: kind (call/contest), cover path, reward, author fields, per-creation limits and conditions. Earlier calls retain NULL. |
| `call_genres` | `call_id`, `genre_id` (PK both) | Genres this call accepts; none = any genre. |
| `submissions` | `id`, `author_id`, `work_id`, `version_id`, `publisher_id` (copied from the call, for the duplicate rule), `call_id`, `genre_id` null, `status`, `contact_email`, `contact_phone`, `rights_declared_at`, `contact_consent_at`, `accepted_policy jsonb` (requirements + `sharing_policy` at send time), `idempotency_key` unique, `submitted_at`, `status_changed_at` | Readable only by the author and the recipient publisher's owner. Partial unique index on (`work_id`, `publisher_id`) where status in (`submitted`, `in_review`, `on_hold`, `selected`) enforces one active submission per work and publisher. Status changes only through `transition_submission` / `withdraw_submission`. |
| `submission_materials` | `id`, `submission_id`, `kind` (`material_kind`), `body` text null, `storage_path` null; unique (`submission_id`, `kind`) | The full manuscript is `version_id`; genre is a column. Immutable after send. Synopsis and sample are PDFs in `storage_path` (bucket `manuscripts`, `<author>/materials/`); the author introduction is text in `body` (decided 2026-11-11). |
| `submission_status_history` | `id`, `submission_id`, `from_status`, `to_status`, `changed_by`, `note`, `changed_at` | Append-only. |
| `submission_inbox` | `submission_id` PK, `opened_at` | Publisher-only timestamp; set by the gateway on the first successful manuscript opening. `author_submission_opened()` returns only the opened boolean for the caller’s own submissions (2026-11-18). |
| `evaluations` | `id`, `submission_id` unique, `history_id` unique null, `stood_out`, `could_improve`, `observations`, `created_at` | Private to author and recipient. At least one non-empty field, at most 2000 characters total. Editable by the recipient until withdrawal, including after rejection and selection. |

- `get_work_connections(work_id)` returns the visible book page, an empty events array and up to 40 newest posts and published shares permitted to the caller, including followers-only shares for followers.
- `update_work_page(work_id, description)` edits an owner's description.
- `set_work_visibility(work_id, visibility)` changes an owner's work visibility without deleting entries.
- `set_work_cover(work_id, path, title_color default null)` sets an owner's existing public-media cover (already framed by the app) and the colour the title is written in over it (0–4, else `22023`; a colour without a path is refused), or clears both. `get_work_connections`, `profile_works` and `publisher_authors` return it as `coverTitleColor` (2026-12-04, `20261204120000_cover_title.sql`; test `cover_title.test.sql`).
- `set_work_spine_color(work_id, color)` sets (0–6) or clears (null) the spine colour of an owner's work; only the owner.
- `profile_works(account_id)` returns an author's own works for the profile (`id`, `title`, `coverPath`, `isPublished`, `visibility`, `spineColor`), newest first: published ones go on the shelf, the rest are Work in progress. Visitors get public pages only; the owner also gets private ones. Empty for non-authors and across a block.
- `profile_shares(account_id, kind, before_at, before_id, page_size)` returns an account's posts and published shares (excerpt, synopsis, beta pages) as post cards, newest first, filtered by `kind` (`post`, `excerpt`, `synopsis`, `beta_pages`; null = all; any other value is refused). What the caller may read follows `can_view_content`. `get_profile` and `profile_posts` are unchanged.
- `publisher_authors()` lists the approved caller's confirmed authors and public shared works.

`submission_detail(submission_id)` returns submission details only to its author or recipient, including an opened boolean but never the timestamp. Material storage paths are not returned.

**Access to the PDF** is computed, not stored: the owner always; the recipient publisher for `submitted`/`in_review`/`selected` (read and download) and `on_hold` (read only); nobody else. Withdrawal or rejection removes access because the status changed; no grant rows to clean up.

## 7. Community, sharing and reading patterns

Posts and excerpts share one `contents` table, so reactions, comments, reshares and reports point to a single ID.

```mermaid
erDiagram
  accounts ||--o{ contents : creates
  works |o--o{ contents : "explicit link"
  contents ||--o| posts : ""
  contents ||--o| excerpts : ""
  posts }o--o| contents : "reshare of"
  excerpts ||--o{ text_versions : ""
  text_versions ||--o{ sharing_requests : ""
  sharing_requests ||--o{ sharing_decisions : "one per applicable submission"
  contents ||--o{ reactions : ""
  contents ||--o{ comments : ""
  works ||--o{ beta_shares : ""
  beta_shares ||--o{ beta_share_readers : ""
  beta_shares ||--o| beta_share_texts : ""
  beta_shares ||--o{ reading_sessions : ""
  beta_shares ||--o{ pattern_shares : "shared with publisher"
```

| Table | Key columns | Notes |
|---|---|---|
| `contents` | `id`, `kind`, `account_id`, `work_id` null, `created_at`, `updated_at`, `deleted_at`, `hidden_at` | Visible if not deleted/hidden, no block between viewer and creator, and the subtype rule allows it. |
| `posts` | `content_id` PK, `body` null, `reshare_of` null → `contents` | Always public. Needs text or an image or a reshare target. A reshare shows nothing once its source is not visible to the viewer. |
| `post_images` | `id`, `content_id`, `storage_path`, `position` | Public media bucket; at most one image per post. |
| `excerpts` | `content_id` PK, `share_kind` (`synopsis`/`excerpt`/`beta_pages`), `source` (`excerpt_source`), `submission_id` null, `audience`, `published_version_id` null → `text_versions` | `beta_pages` represents a selected page range shared with public or followers as well as the reserved beta use; the exact range is a text version with a server-generated PDF; it cannot span the entire manuscript. `source`: `own_work` (author's own work), `own_book` (publisher quoting a work confirmed in `work_publishers`, no approval needed), `received_manuscript` (publisher quoting a manuscript submitted to it; `submission_id` set; needs an approved sharing request including the author's approval). Readers see only `published_version_id`. Followers-only requires a `follows` row. |
| `text_versions` | `id`, `excerpt_id`, `body`, `sha256`, `created_at`, `manuscript_version_id` null, `page_start` null, `page_end` null, `provenance_score` null, `image_path` null | Private `excerpt-images` path for one image, tied to this version, including page shares. Immutable; editing creates a new version, which needs fresh approval. |
| `share_private` | `text_version_id` PK → `text_versions`, `source_text` null, `pages_path` null | Server-only extracted source and private subset path; no client access. `can_read_shared_pages` checks the audience or an active approving submission. |
| `sharing_requests` | `id`, `requested_by` → `accounts`, `work_id`, `kind` (`share_kind`), `text_version_id` unique null, `beta_share_id` null, `author_decision` null (`decision`), `author_decided_at`, `created_at` | Check: exactly one target. One request per text version, including page-range shares, and one per beta share (`beta_share_id` unique, foreign key to `beta_shares`, 03.4); a beta request has kind `beta_pages` and the same decisions as an excerpt. When a publisher requests a quote from a received manuscript, the author must approve the exact text (`author_decision = approved`); other publishers whose accepted restrictions apply still decide in `sharing_decisions`, excluding the requester. |
| `sharing_decisions` | `request_id`, `submission_id` (PK both), `publisher_id`, `decision`, `decided_at` | Created by `request_sharing` for every active submission of the work whose accepted policy covers the kind. Publishing is allowed when every applicable still-active submission has an `approved` row. Only the author sees other publications’ decisions; a publication sees its own. |
| `reactions` | `account_id`, `content_id` (PK both), `kind` | One per account per content. |
| `comments` | `id`, `content_id`, `parent_id` null, `account_id`, `body`, `created_at`, `updated_at`, `deleted_at`, `hidden_at` | Replies via `parent_id`. |
| `beta_shares` | `id`, `work_id`, `version_id`, `page_ranges int4multirange`, `derived_path` null, `created_at`, `activated_at` null | Pages from 1 to the version's `page_count`, up to the whole manuscript. Derived PDF with only the granted pages, made by the gateway (`attach_beta_pages`, service role only); read in-app only (gateway purpose `beta_read`, never a download). `activated_at` is set once the PDF exists and every active submission whose accepted policy is `synopsis_and_excerpt_approval` has approved its request; only then are invitations sent (`beta_shared`, in-app, one per reader). Later submissions do not hide an active share. No client access to `derived_path`. Never a `contents` row, so never in search, reshares or work pages. |
| `beta_share_readers` | `share_id`, `reader_id` → `profiles` (PK both), `status` (`beta_invite_status`, default `invited`), `responded_at`, `revoked_at`, `created_at` | Person accounts only, not the author, not blocked. Readers see their row only once the share is active. Access needs `accepted` on an active share; the author revokes one reader or all (`revoked`, final); accepting or declining is final. |
| `reading_consents` | `user_id` PK, `level` (`consent_level`), `noise_allowed`, `camera_allowed`, `updated_at` | Default `off` (row absent = off, never asked; a row with `off` = asked and declined). `noise_allowed` is always false when `level = off`. `camera_allowed` (boolean, null = never asked, false = declined, true = agreed) is the separate optional consent for front camera gaze; it is never true when `level = off` (check `level <> 'off' or camera_allowed is not true`), and `set_reading_pattern_consent('off', ...)` sets it to false when it was true (null stays null). Written by `set_reading_pattern_consent` and `set_reading_camera_consent(allowed)`, which needs the caller's consent row and, to allow, `level <> 'off'` (otherwise `not_allowed`, 42501); the reader reads their own row. |
| `beta_share_texts` | `share_id` PK → `beta_shares` (on delete cascade), `body`, `created_at` | Added 2026-12-17. The share's pages as `<p>`/`<h3>` HTML, extracted once by the gateway from the derived PDF with the reader's text-mode extractor; `''` when the PDF has no text. No client policies: written only by `save_beta_text(share_id, body)` (service role, insert once), read through `beta_reading_context(share_id)`, which returns `{hasText, recordable, consent, noiseAllowed, cameraAllowed, canSeePatterns, body}` and the body only to callers who may read the share. |
| `reading_sessions` | `id`, `reader_id`, `share_id` → `beta_shares` (since 2026-12-17; was `excerpt_id`, `text_version_id`), `consent_level` (snapshot), `pages jsonb`, `stop_segment`, `used_camera`, `created_at` | No client select policy at all. `pages` is `[{page, noise, motion, segments: [{segment, ms, words, revisits, hash}]}]`, one item per page of the paged reader the reader spent time on: `page` is the page number in that reader's layout, `noise` (`noise_level`) and `motion` (`motion_context`) are that page's dominant values or null, `segment` is the paragraph index of the exact text version (a `<p>` or `<h3>` block, counted from 0; a split paragraph has a part on each page), `ms` the active time credited to the part, `words` its words, `revisits` its rereads and `hash` the SHA-256 (hex) of the paragraph's normalised text (plain text, tags removed, `<br>` as a space, entities decoded, whitespace collapsed to single spaces, trimmed), computed the same way on the phone and in `text_paragraphs` over the share's `beta_share_texts.body`. Context is per page, so there are no session-level `segments`, `motion` or `noise` columns. `stop_segment` is the last paragraph reached, null when the reader reached the last page. `used_camera` (boolean, default false) marks a session read with the front camera on; no image or gaze point is stored by the database. `record_reading_session(share_id, pages, stop_segment, used_camera default false)` stores `used_camera and coalesce(camera_allowed, false)`, validates `pages` whole (shapes, distinct pages and parts, non-negative integers, `ms` at most one hour per part, known context values, each `hash` equal to the server's) or fails with `invalid_pages`; it accepts only an active share with text (`beta_records_patterns`), from an accepted, unrevoked, unblocked reader who is not the author (`is_beta_reader`), with consent; the author's own reading and sessions under 5 s of active time are not stored; `noise` is kept only when `noise_allowed`. Only `get_beta_patterns(share_id, context_filter)` reads it (the share's text never changes); it also returns the work's `title`, the share's `pageRanges` and `body`. Sessions of a reader whose access is later revoked still count. It merges each reader's sessions first, normalises time by that reader's median pace, applies the 10-reader threshold also to every context filter, and returns steps 0 to 4 per layer (linger, reread, stop) relative to the same share, never raw numbers or reader ids. `purge_old_reading_sessions()` (security definer, scheduled daily with pg_cron) deletes sessions older than 12 months; `set_reading_pattern_consent(level, noise, delete_history)` with `delete_history` true also deletes that reader's sessions. No audio is ever stored. |
| `pattern_shares` | `share_id` → `beta_shares`, `publisher_id` (PK both), `created_at` | Since 2026-12-17 keyed on the beta share (was `excerpt_id`). Set by `share_beta_patterns(share_id, publisher_id, shared)`, author only. Lets that approved publisher call the same aggregate function (`can_see_beta_patterns`). `beta_shares_with_readings(work_id)` gives the author the shares of a work with at least one reading. The author and that publisher can read the row. |

Feed and search functions (06.3, 2026-12-04; migrations `20261204090000_search.sql`, `20261204100000_feed_everyone.sql`, `20261204110000_discover_feed_search.sql`):

- `feed_page(before_at, before_id, page_size default 20, scope default 'following', query default null)` returns post cards (posts and published excerpts), newest first, keyset-paged by `(created_at, id)`; `page_size` is clamped to 1–50. `scope` is `'following'` (the caller's own content and that of followed accounts; Home uses it) or `'everyone'` (every account's; Discover uses it); anything else raises `22023`. `query`, when given, must be 2–100 characters (else `22023`) and keeps only content whose post text, published excerpt text or linked book title contains it, with `%` and `_` matched literally. It never returns empty cards: it skips what `post_card` would hide, using `can_view_content` (blocks, followers-only excerpts) and excluding posts tied to a private book unless the caller owns it. Excerpts are not excluded for that: an excerpt is shared from a manuscript whose book is private, and `post_card` names that book on purpose, without a link to its page.
- `search_catalogue(query, categories default null, page_size default 5, page_offset default 0)` returns `category`, `id`, `title`, `subtitle`, `body`; `security definer`, executable by `authenticated` only. `42501` when not signed in; `22023` for a query outside 2–100 characters (an empty query is allowed when the categories are only `author`, `reader`, `publisher` and/or `work`: it lists those accounts and public books alphabetically, never the caller), an unknown category (`author`, `reader`, `publisher`, `work`, `excerpt`, `call`; null = all) or a page size outside 1–50 / negative offset. Per category, results are ordered by lower-cased title and paged by `page_size` and `page_offset`. Authors and readers (told apart by `author_enabled`) match display name or pen name and skip rows with `hidden_from_search` and blocked accounts; publishers are approved ones only; works are `visibility = 'public'` and match title, owner's pen or display name, or `author_names`; excerpts follow `can_view_content` and a public work, match the published text or the book title, and carry the first 300 characters of plain text in `body`; calls are rows of `open_calls` (so approved publishers only) matching title or publication name, minus blocked publishers. Events join when the events table exists (05.1). Discover's Posts pill uses `feed_page`, not the `excerpt` category.
- `post_card` also returns `coverPath` and `coverTitleColor` for an excerpt or share (2026-12-04, `20261204130000_post_card_cover.sql`; test `post_card_cover.test.sql`). They are read from the book when the card is built, never copied into the post, so changing a cover changes it in the older posts too; same visibility rule as `workTitle` (a public book, or the owner's own).
- Everything matches with `ilike` over the whole text, no index. Review before launch (open decision).
- The function does not limit `call` to writers; the app does (open decision: either the database refuses the category to readers or the app rule goes).
- Tests: `search_is_categorized_and_private.test.sql` and `feed_everyone.test.sql`.

## 8. Library, reviews, events, discoveries and operations

```mermaid
erDiagram
  profiles ||--o{ library_entries : ""
  works ||--o{ library_entries : ""
  works ||--o{ ratings : ""
  works ||--o{ reviews : ""
  accounts ||--o{ events : creates
  events ||--o{ event_participants : ""
  events ||--o{ event_works : ""
  events ||--o{ event_intents : ""
  accounts ||--o{ discoveries : creates
  discoveries ||--o{ discovery_variants : ""
  discovery_variants ||--o{ discovery_variant_versions : ""
  discoveries ||--o{ discovery_unlocks : ""
  discovery_variant_versions ||--o{ discovery_unlocks : "assigned, stable"
```

| Table | Key columns | Notes |
|---|---|---|
| `library_entries` | `user_id`, `work_id` (PK both), `shelf`, `is_public` default false, `is_inspiration` default false, `added_at`, `updated_at` | Private by default; public per entry, only for a public work. Others see an entry only when it is public and no block exists either way. Inspirations are entries the author marks. Removing an entry never deletes the work. Public entries of followed accounts feed "What the authors you follow are reading" (04.1). No followers-only visibility (open question). |
| `ratings` | `user_id`, `work_id` (PK both), `value smallint` check 1–5 | Individual ratings are visible to others only beside a review; authors cannot rate their own book. From five ratings, show the average and per-star percentages. |
| `reviews` | `id`, `user_id`, `work_id`, `body`, `created_at`, `updated_at`, `hidden_at`; unique (`user_id`, `work_id`) | Public, reportable, follows blocks; authors cannot review their own book. |
| `events` | `id`, `creator_id` → `accounts`, `title`, `description`, `starts_at`, `ends_at`, `timezone`, `venue`, `location geography`, `cover_path` null (an image in the creator's own public-media folder; a check refuses another folder), `cancelled_at`, `hidden_at` | Cancelled events keep their page. |
| `event_participants` | `event_id`, `account_id` (PK both), `status` (`link_status`) | Creator row is `confirmed`; others are public only once `confirmed`. |
| `event_works` | `event_id`, `work_id` (PK both) | Drives "events about this book". |
| `event_intents` | `event_id`, `user_id` (PK both), `intent` (`interested`/`going`/`not_going`) | Not a ticket. |
| `literary_places` | `id`, `source` (`overture`/`osm`), `source_id` (unique with `source`), `name`, `kind` (`literary_place_kind`), `location geography`, `address` null, `city` null, `confidence` null, `source_version`, `license`, `hidden_at` null, `created_at` | Bookshops, libraries and cafés shown on the map (05.3). Filled by `scripts/literary-places.py` (Overture Maps, CDLA-Permissive-2.0, plus OpenStreetMap places Overture lacks, ODbL-1.0); never written by clients and not readable directly (no policy, no grant). `hidden_at` takes a wrong place off the map. |
| `discoveries` | `id`, `creator_id` → `accounts`, `title`, `hint`, `location geography`, `work_id` null, `stopped_at`, `removed_at`, `hidden_at`, `unlock_anywhere` default false (2026-12-17) | `unlock_anywhere` marks a demo discovery: `unlock_discovery` skips the accuracy, age and distance checks for it so it can be shown away from the place. Only seed data sets it; `save_discovery` never does and clients cannot write the table. Map preview reads only title, creator, hint, location. The creator’s list reads summary metadata under `discoveries_select`. The policy excludes removed and hidden discoveries and checks blocks with `is_blocked_with(creator_id)`. |
| `discovery_variants` | `id`, `discovery_id`, `current_version_id`, `active` | |
| `discovery_variant_versions` | `id`, `variant_id`, `body` null, `image_paths text[]`, `sharing_request_id` null, `created_at` | Immutable; private bucket. Manuscript excerpts need an approved sharing request before activation. |
| `discovery_unlocks` | `discovery_id`, `user_id` (PK both), `variant_version_id`, `unlocked_at` | Created only by `unlock_discovery`, which checks distance and picks a random active variant once. Removal of the discovery makes content unavailable while the row stays. |
| `discovery_favorites` | `discovery_id`, `user_id` (PK both), `created_at` | A reader's favourite discoveries (2026-12-11). Written only by `set_discovery_favorite(discovery_id, favorite)`, which accepts a discovery the caller has unlocked and that is not removed or hidden; removing a favourite is always allowed. No client policy: `my_discoveries()` reports it as `favorite`. |
| `domain_events` | `id`, `event_key` unique, `kind`, `subject_id`, `recipient_ids uuid[]`, `channels notification_channel[]`, `created_at` | Written inside mutation functions only, through `enqueue_event` (created in task 01.3). |
| `notifications` | `id`, `event_id`, `recipient_id`, `channel` (`in_app`/`email`), `locale`, `status`, `attempts`, `sent_at`, `read_at`; unique (`event_id`, `recipient_id`, `channel`) | In-app inbox and email outbox in one table. |
| `reports` | `id`, `reporter_id`, `target_type` (`profile`, `publisher`, `post`, `excerpt`, `comment`, `review`, `event`, `discovery`), `target_id`, `reason`, `details`, `status`, `created_at` | Polymorphic target; resolved by admins only. |
| `moderation_actions` | `id`, `report_id` null, `admin_id`, `action` (`dismiss`/`hide`/`suspend`/`remove`), `target_type`, `target_id`, `note`, `created_at` | Audit trail. Admin rights never include the manuscript gateway. |
| `account_deletion_requests` | `account_id` PK, `requested_at`, `status` | Queue only; retention rules are undecided. |

Functions (05.1): `create_event(input)`, `update_event(id, input)`, `cancel_event(id)`, `confirm_event_participant(event_id, accept)`, `set_event_intent(event_id, intent)` write events; `event_detail(id)`, `map_items()` and `my_event_invitations()` read them. `events.venue` is at most 300 characters (proposal). Participants listed by someone else stay `pending` until they confirm and get one `event_invited` domain event; a real edit or a cancellation notifies Interested/Going people once.

Functions (05.2, 2026-12-10): `save_discovery(input)` creates or edits a discovery with its variants (an edit adds a version; variants left out become inactive, never deleted; images must sit in the creator's own `discovery-assets` folder; a picked excerpt must be the creator's own, published to everyone, and is copied unchanged with its approval link), `stop_unlocks(id)` and `remove_discovery(id)` (creator only) write; `discovery_preview(id)` (no text, no image path), `discovery_content(id)` (the creator's variants, or the one variant a person unlocked; `{unavailable: true}` once removed), `unlock_discovery(discovery_id, lat, lng, accuracy_m, captured_at)`, `my_discoveries()` (now with `favorite`, still newest unlock first), `set_discovery_favorite(discovery_id, favorite)` and `my_public_excerpts()` read or write; `map_items()` now also returns open, unstopped discoveries (title, creator, hint). Unlock thresholds: 100 m, accuracy at most 50 m, fix at most 30 s old; refusals are `22023` with `too_far`, `inaccurate`, `stale`, `stopped`, `removed` or `no_variant`; publication accounts cannot unlock (`42501`). `discovery_variant_versions.text_version_id` records the published excerpt a text came from. Writers and publications can both create discoveries; a discovery has no event link. Event covers: `create_event`/`update_event` accept `coverPath` and `event_detail` returns it. The `discovery-assets` bucket is private: creators upload into their own folder, nobody reads directly, and the `discovery-asset` Edge Function signs 300-second URLs.

Functions (05.3): `literary_places()` returns `id`, `name`, `kind`, `lat`, `lng`, `address` of the places that are not hidden, to signed-in people only.

Functions (04.3): `can_review_work(work_id)` checks eligibility; `set_rating(work_id, value)` saves or clears a rating; `upsert_review(work_id, body)` saves a review; `delete_review(work_id)` deletes the caller’s review; `work_reviews(work_id)` returns visible reviews and the caller’s own state.

## 9. Storage buckets

| Bucket | Access |
|---|---|
| `manuscripts` (versions, sample files, beta derived PDFs) | No client access; served only by the authenticated `manuscript-file` Edge Function. |
| `discovery-assets` | No client access; served after an unlock check. |
| `public-media` (avatars, logos, covers, post images) | Readable by signed-in users. |

## 10. Deferred, already shaped

- **Reader genre preferences:** later a `profile_genres (profile_id, genre_id)` join on the existing `genres` table. No other change.
- **Multi-user publishers:** later a `publisher_members` table; today the publisher account's own login is the single admin.

## 11. Left to the builder

Indexes beyond the uniqueness rules above, view names and the exact SQL of each policy. Views built so far (02.2, `security_invoker`, so table policies apply): `open_calls` (open calls with publication name, kind, sharing policy and genre ids) and `catalogue_publishers` (approved publications with profile genres, open-call count and the languages of their open calls). Each module plan task lists the tables it creates; limits marked "propunere" in `lisette-schema.html` are the starting values.

## 12. Calls made in this design (confirmed by the team 2026-10-23)

1. Manuscripts are versions of a `works` row, not a separate table (matches plan 02).
2. Publisher requests are `publishers` rows with `approval_status`, not a separate table.
3. Submission requirements are five boolean columns on `calls`.
4. Posts and excerpts share `contents` for reactions, comments, reshares and reports.
5. The publisher's "opened" marker is its own table so authors can never read it.
6. PostGIS for event and discovery locations.
7. A publisher's quote from a received manuscript needs the author's approval plus the usual approvals from other publishers whose accepted restrictions apply.
8. An unapproved publisher's calls stay hidden as open calls until approval.
9. `sharing_policy` and `resubmission_allowed` stay on `publishers` and apply to all its calls, as the requirements state; they can move to `calls` later.
10. A call with no `call_genres` rows accepts any genre.

11. For 03.1, decisions on a request are final and an identical retry is idempotent; a revision creates a new immutable version and request. Publication is explicit, and newly applicable active submissions are checked at publication. The `sharing_workspace()` function returns only sources and requests available to the caller.
12. For 03.4, a beta share activates automatically when its last required approval arrives or the last restricting submission ends (triggers on `sharing_decisions` and `submissions`, no shared function redefined). The author invites people they follow or who follow them (`beta_workspace(work_id)`); readers list invitations with `beta_invitations()`, publications their beta requests with `beta_approval_requests()` and decide them with `decide_sharing`. A version with beta shares cannot be deleted while they exist.

Rich-text decisions (2026-11-22): post and excerpt bodies are HTML with p, br, strong, em, u, s, blockquote, ul, ol, li, h3 and a. Limits are 3,000 and 10,000 visible characters respectively, with raw HTML capped at three times those limits. `excerpt-images` is private, limited to 5 MiB JPEG, PNG or WebP; authenticated users upload only under their own folder. Version image access follows text visibility through a 300-second signed URL. Page shares may include one optional image.

Grouped works reuse submissions with nullable entry_id and creation_type. Contact columns are nullable for fields the announcement did not request. Legacy rows keep their original history and access rules. Only the writer can read grouped child rows directly. The publisher receives titles, requested identity fields, conditions and opaque document handles.
