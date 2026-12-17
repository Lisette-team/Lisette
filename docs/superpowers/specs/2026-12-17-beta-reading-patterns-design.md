# Reading patterns move from public excerpts to beta pages — design

Date: 2026-12-17. Status: draft for the user's approval. Branch: the 03.5 gaze worktree
(`D:\Lisette-wt\03.5-gaze`), on top of the uncommitted camera thread.

## Intent

Reading patterns (the reading thread, the motion and noise context, the optional front camera and the
author's report) were built for public excerpts. The user decided on 2026-12-17 to move all of it to the
pages an author sends to beta readers:

- Public excerpts are read plainly: no consent question, no thread, no recording, no report.
- Beta pages get exactly the same signals, consents and report the excerpts had.

Why: a beta reader is a reader the author chose for feedback on unpublished pages, so knowing where they
lingered, reread or stopped is useful to the author. An author is expected to send pages to many beta
readers (20 to 30), so the existing 10-reader threshold still protects each reader.

## Goals

- S-59 (beta reader) gets two tabs: **Text** (first, opened by default) and **PDF**.
  - Text: the granted pages as paragraphs in the paged native reader. Everything the excerpt reader
    recorded is recorded here: the consent sheet on first open, the reading thread, motion, noise and the
    camera with its calibration.
  - PDF: the existing read-only PDF view. Nothing is recorded.
- S-57 (author's report) is per beta share, with the same layers, legend, context filter, replay,
  threshold and sharing with publications.
- S-53 (excerpt reader) loses the consent sheet, the thread, the camera, the recording and the link to
  the report.

## Non-goals

- No change to the signals, the tracker, the camera thread, the consent levels or the report's maths.
- No report across several beta shares or versions of a work.
- No tracking in the PDF tab, on the web or of the author's own reading.

## Anti-goals

- No reader names, lists or individual sessions, ever, even with 20 or 30 readers.
- No new way to get the manuscript out. The text tab shows only the granted pages, as the PDF already
  does, with no copy or download.

## Approaches considered

- **A. Extract the text on the server when the share is made (chosen by the user).** The gateway
  already builds the PDF of the granted pages; it also runs the existing paragraph extractor on it and
  stores the paragraphs. The reader and the author get the same text from the server, and the server
  checks every recorded paragraph's hash, as it does for excerpts.
- B. Extract on each phone. The server could not check what it receives, and a small difference between
  devices would make paragraphs fail to match in the report. Rejected.

## Design

### Text of a beta share

- New table `beta_share_texts (share_id, body, created_at)`. `body` is the share's text as `<p>`/`<h3>`
  HTML, `''` when the PDF has no text. Built as implemented: storing HTML lets the existing
  `text_paragraphs`, the hashes and the app's paragraph split work unchanged, instead of a separate
  paragraph table. Written once, by the gateway through `save_beta_text` (service role only). It has no
  client policies; the text reaches readers through `beta_reading_context`, only for those who may
  read the share.
- Extraction runs in the gateway (`_shared/beta-share.ts`) right after the derived PDF is stored. It uses
  `pdfjs-dist`, already used by `create-share.ts`, and the same `buildParagraphs` source as the reader's
  text mode (`BOOK_TEXT_JS`), so the phone's text mode and the server agree.
  - The source is shared by one file both sides import, or by a generated copy that a test keeps equal.
    The builder picks one.
- Shares made before this change have no paragraphs. The gateway extracts them on first request.
  - My call: on first request rather than a one-off backfill, because there are only a few, all local.
- A share whose extraction finds no text (a scanned PDF) offers only the PDF tab, with a plain line
  saying why.

### Recording

- `reading_sessions` drops `excerpt_id` and `text_version_id` and gets `share_id` (not null), with
  an index on it.
  - Existing excerpt sessions are deleted by the migration. My call: they are test data from the
    prototype, and they cannot be moved to a share.
- `record_reading_session(share_id, pages, stop_segment, used_camera)` accepts a session only if
  all of these hold:
  - the caller is an accepted, unrevoked reader of the share;
  - the share is activated;
  - the caller has consent.

  It keeps every other check: the shape of `pages`, the hashes, the 5 s minimum, the hour cap per part,
  `noise_allowed` and `camera_allowed`. The author's own reading is not stored.
- The consent stays one setting per reader (`reading_consents`, the same levels, noise and camera
  switches). Only the screens that ask for it and the places it applies change.
- As before, only the phone app records. A beta reader on the web gets both tabs and is never asked or
  tracked.
- A reader whose access is later revoked keeps their past sessions in the aggregate. My call: they read
  with consent, and removing them would let the author infer who they were.
- As built: `beta_reading_context(share_id)` returns, in one call, whether the share has text (null
  when not yet extracted, so the app asks the gateway's `beta_text` purpose once), whether the reading
  can be recorded, the reader's consents, whether the caller may open the patterns, and the text body
  for those who may read the share.

### The author's report

- `get_beta_patterns(share_id, context_filter)` replaces `get_excerpt_patterns`. It has the same
  output, the same 10-reader threshold (also for every filter) and the same handling of the "no
  threshold" consent level. Only the share's author, and publications the author shared it with, may
  call it.
- `pattern_shares` keys on `share_id` instead of `excerpt_id`.
- S-57 opens from the author's beta screen (S-58). Each share gets a "Reading patterns" link once it has
  at least one recorded session; otherwise it shows a quiet note. It is titled by the work and its pages
  ("pages 12–40").

### App

- S-59 Text tab: the excerpt reader's pager, thread, camera, consent sheet and sensors, fed with
  `beta_share_text`. The `ExcerptReader` is split into two parts:
  - a plain paged reader, which S-53 keeps;
  - the recording layer, which only S-59 uses.
- S-59 PDF tab: today's `BookReader` in pages mode, unchanged.
- S-53: the plain paged reader only. The consent sheet, thread and camera code leave it. The "reading
  patterns" entry on a post goes away.
- Settings (reading patterns screen): the copy says the feature applies to pages shared with you as a
  beta reader.
- Copy is in Romanian and English, in the existing voice. The legend and labels of S-57 are unchanged.

### Documentation updated with the code

- `docs/product/requirements.md`, section "Confirmed Reading Patterns for Authors". The scope becomes
  beta-reader pages, with the decision dated 2026-12-17.
- `docs/product/screens.md`: S-53, S-57, S-58 and S-59.
- The database design (section 7) and `lisette-schema.html`, for the changed cards and the changelog.

## Left to the builder

- How `BOOK_TEXT_JS` is shared with Deno.
- Pagination of very long shares in the reader and in `beta_share_text`, if needed.
- The exact place of the tabs in S-59, following the existing segmented control.

## Risks

- **Extraction quality.** Running headers, page numbers and footnotes may come out as paragraphs. The
  phone's text mode has the same limits today, and the author sees the same text in the report, so the
  report stays consistent with what the reader read.
- **Extraction time on very large shares.** It runs once per share in the gateway; a share of the whole
  manuscript may take several seconds when it is created.
