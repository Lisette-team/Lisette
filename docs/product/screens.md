# Lisette — screen specifications

Status: **proposal for review.** Derives screens and their appearance from `requirements.md` and applies `../../brand/identity.md` and `voice.md`. Nothing here is an approved navigation layout, final component design or committed delivery scope. Functional decisions stay in `requirements.md`; brand decisions stay in `brand/`. Where a screen depends on an unresolved question, it is marked **Open**.

## 1. Global rules (apply to every screen)

**Visual**
- Light mode: Paper `#F6EFE3` surfaces, Ink `#2E1F1A` text, Burgundy `#7A2233` primary buttons with Paper labels. Dark mode: Night burgundy `#3A121C` surfaces, Paper text, Gold `#C99A4E` primary buttons with Ink labels.
- Gold is a small accent only; never Gold text or Gold-only icons/borders on Paper. Never Burgundy text or Burgundy-only controls on Night burgundy.
- Type: Newsreader for headings, Literata for anything people read (excerpts, manuscripts, bios), Inter for controls, labels, navigation and data. Sentence case, no all-caps.
- Rounded line icons, about 1.5–2 px at 24 px. Empty states use the approved mascot or a flat illustration in the palette (mascot approved 2026-11-11, `brand/identity.md` §06).
- No gradients, glows, drop shadows, pure white or pure black.
- Status, privacy and error states always pair colour with text and an icon.

**Behaviour and copy**
- Every string exists in Romanian and English; language is chosen explicitly and changed in Settings. Manuscript language is separate from interface language.
- No streaks, points, rankings, countdowns, inactivity guilt or "don't miss out" copy. Milestones are one quiet confirmation after a completed action.
- No humour on error, rejection or privacy screens. At most one exclamation mark per screen.
- Never say or imply paying authors, getting published, or that manuscripts are safe from copying. State only confirmed save/upload/send status; if unknown, say so and point to My manuscripts or submission status.
- Say "writers, readers, publishers", not "users" or "creators". The app is "Lisette".
- Privacy cues (who can see this) appear wherever content is shared: a lock icon plus a plain sentence.
- Reactions (2026-11-11): a React button opens a panel right above it with the three reaction faces of the bookmark mascot (`docs/design/assets/illustrations/reactie-imi-place.svg`, `reactie-ok.svg`, `reactie-nu-imi-place.svg`). Tap a face, or press React and slide the finger over the faces and lift on one, as on Facebook. Picking your current reaction again takes it back. A summary line shows the faces received and their total. The names in the app ("Îmi place mult", "A fost ok", "Nu mi-a plăcut") are working names chosen for testing; final names are still **Open**.

**Layout**
- Android phone first; tablets get list/detail (two-pane) layouts; web gets a wider workspace for manuscript management and publisher review (section 5).
- Minimum 48 dp touch targets, Literata 16–18 sp with ~1.6 line height for reading.
- Content requires sign-in everywhere; there are no signed-out content pages.

## 2. Navigation

**Reader and writer menu (decided 2026-10-28).** A bottom bar on Android phones and tablets, laid out as in the v6 screens: four entries around a central round "+" button.

| Reader | Writer (after adding the writer profile) |
|---|---|
| Home | Home |
| Discover | Discover |
| + | + |
| Library | Library |
| Profile | Manuscripts; Profile opens from a button at the top right of each tab screen |

- The writer profile is added from Profile (S-05). Until then Manuscripts is not in the menu.
- Screens not built yet show a "Coming soon" placeholder. The "+" opens one too until its actions are defined.
- The bar has a rounded top and the soft v6 `Umbră/plutitor` shadow; the selected entry is Burgundy with small Gold sparkles.
- The Notifications bell in the top bar comes with notifications (06.1).

**Publication menu (02.3, 2026-11-18).** Home, Discover, +, Calls, Submissions. Discover shows the catalogue (S-24); Calls lists the publication’s calls (S-43); Submissions opens the inbox (S-40). Profile is reached from the top-right avatar.

**Still proposed.** The final publisher menu with Calls and events. Administration is a separate restricted web area, not part of the app navigation.

## 3. Screen catalogue

Each entry: purpose · key elements · states and rules · platform. "A" = Android phone/tablet, "W" = web.

### 3.1 Access and settings

| ID | Screen | Content and appearance | Platform |
|---|---|---|---|
| S-01 | Language selection | First screen. Two equal buttons labelled "Română" and "English". No default from phone locale. Lisette mark + approved tagline in the chosen language afterwards. | A, W |
| S-02 | Register / sign in | Email + password, "Forgot password". Burgundy primary button. Short promise line, no hype. | A, W |
| S-03 | Verify email | Confirmed-state wording only ("We sent a link to …"), resend, change email. | A, W |
| S-04 | Password recovery | Request and set-new-password steps. | A, W |
| S-05 | Role choice / activation | Starts as reader. Card "Become a writer" explains: author profile is a role, no identity documents, not a certification of authorship. Publisher: "Request a publisher account" explains manual approval via official email. | A, W |
| S-06 | Settings | Language, appearance (light/dark/auto), reading theme, manuscript app lock (biometrics with phone PIN fallback), share reading patterns with authors (opt-in, off by default, two levels: standard, counted only with 10+ readers, or also when few people read; separate switch for the microphone noise level, which never records audio), blocked accounts, data export, account deletion request, notification preferences (**Open**). | A, W |
| S-07 | Blocked accounts | List with unblock. Note that unblocking does not restore earlier follows or reactions. | A, W |

### 3.2 Profiles

| ID | Screen | Content and appearance | Platform |
|---|---|---|---|
| S-10 | Reader profile | Name, photo, bio, follow button, public posts, selected public library entries only. | A, W |
| S-11 | Author profile | Name/pen name, photo, bio, links (blog, site, social). Sections: Work in progress, Recently published, Inspirations (labels/order **Open**), excerpts grouped by work, portfolio, posts, events. Portfolio items carry "Added by the author" and no verification badge. Never shows manuscripts, recipients, statuses, contacts or evaluations. | A, W |
| S-12 | Portfolio editor | Add/edit entries: title, publication name, year, optional external link; kinds: book, newspaper/magazine, anthology. | A, W |
| S-13 | Publisher profile | Introduction, accepted genres and manuscript languages, "Open to submissions" indicator, open calls, confirmed associated authors/books, events, posts, discoveries. Pending associations are not shown. Primary action "Submit a manuscript" (disabled with reason if unavailable or blocked). | A, W |
| S-14 | Publisher settings | Ongoing submissions on/off, genres, languages, resubmission policy, sharing policy (author-controlled / synopsis approval / synopsis and excerpt approval), required materials, author associations. Policy default is **Open**. | W (A read-only view **Open**) |
| S-15 | Association request | Author sees a publisher's request to list them as a published author; confirm or decline. Explains it is public only after confirming. | A, W |

### 3.3 Manuscripts (author)

| ID | Screen | Content and appearance | Platform |
|---|---|---|---|
| S-20 | My manuscripts | Two tabs: My manuscripts and Submissions. A new-manuscript upload button opens S-22; starred works come first, using the same compact row as other manuscripts. A single privacy note sits above the list; rows open the manuscript and offer a menu for uploading a version, renaming and deleting an unsent work. Submissions show their publication, call and status. | A, W |
| S-21 | Manuscript detail | A shared book cover and title head a branching version tree, newest first, with the main-version badge; each version menu selects or clears the main version, opens the reader or deletes an unsent version after confirmation. On the author’s manuscript page (2026-11-23), tap the large cover to change it; after the version tree show upload, send for unpublished works, then edit book page. No content editor. | A, W |
| S-22 | Upload version | Separate screen for a new manuscript or a version of an existing one. PDF picker, title for a new work, optional note, hash note and device authentication to confirm. Server validation distinguishes invalid PDF and unconfirmed upload; the rights declaration remains in the send flow. | A, W |
| S-23 | PDF preview | Read-only PDF viewer (Literata-neutral, PDF as-is), version label, "This is the version you are sending". Reading (2026-11-22) is one page at a time with a page-turn effect, a back arrow and the work's title in the top bar, and a bottom bar with **Pages \| Text**, text size (A− / A+, Text only) and a progress slider ("Page 12 of 218"; in Text "34% · p. 12 in the manuscript"); a tap in the middle hides the bottom bar, a tap on an edge turns the page. **Pages** shows the PDF as-is; **Text** re-flows the PDF's text in Literata for the phone and keeps the page's shape: deliberate line breaks (a line ends early when the next word would have fitted), each indent at its depth, blank lines, centred lines and tabs; wrapped lines flow together. Approximate: no italics or bold, no columns; not offered for scanned PDFs. The owner's reader and shared pages open on the reader's last choice (Text the first time); a publication reading a submission and the preview of what is sent open on Pages. The phone remembers mode and size. Selecting text or pages in the composer keeps the scrolling viewer. | A, W |
| S-24 | Publisher catalogue | Two tabs (decided 2026-11-11), as a segmented control: **Open calls** and **Publications**; Discover opens on Publications, the send flow on Open calls. Below it a search field with a search icon and one row of compact filter pills (genre, manuscript language, publication kind), wrapping to a second line when they don't fit; each pill drops a menu of choices just below it, over the page, and shows the current choice (layout decided 2026-11-11, replacing full-width chip rows; menu instead of a bottom sheet 2026-11-22). Calls and publications are cards with a fine border and no shadow (2026-11-22): the publication's letter on a warm tint, a serif title, the description in the reading font, and the facts as small chips. **Open calls**: one card per open call: title, "publication · kind", the call's description (two lines), then chips for the deadline or "always open" (gold), languages and genres ("any genre" when none); soonest deadline first. Tapping a call opens its page (S-24a). **Publications**: name, kind, introduction (two lines), genres, languages and the number of open calls (burgundy chip) or "not open right now"; publications not taking manuscripts are greyed out. Tapping one opens the publication profile (S-13; until S-13 exists it shows that publication's open calls, with a small "Calls from … · Show all calls" note). Unapproved publishers and their calls never listed. Every signed-in account sees the catalogue. In the send flow each call row has a checkbox at the right; tapping the card ticks it and a ticked card gets a burgundy outline, so writers pick several calls at once. Starts on Open calls from the send flow, on Publications from Discover. | A, W |
| S-24a | Open call | Read-only page for one open call (decided 2026-11-11), in the style of S-13: large call title, "publication · kind", a gold-soft note "Open until …" or "Always open", the call's description in the reading font, then sections "What to send" (the materials the call asks for) and "Genres and languages", followed by the publication's sharing rule. Writers get the primary action "Send a manuscript", which starts the send flow with this call chosen; readers and publications see the page without it. A call that has closed shows "This call isn't open anymore." with a way back to Discover. Every signed-in account can open it from the catalogue. | A, W |
| S-25 | Submission composer | Steps: 1 pick version → 2 pick calls (recipients) → 3 per-recipient materials (full manuscript, synopsis, sample, genre, author intro, as each requires) → 4 review. Eligibility shown before sending (closed, blocked, duplicate active submission with link, resubmission not allowed). Version choice uses a branching tree under each work cover and title, with a radio selection and Continue: preselect the main version, or the newest if there is none. When only one version is available, skip the version step and omit Change; otherwise Change returns to the work’s version tree. This choice applies only to the current send. Other starts: from a manuscript version (that version is used; steps: calls, materials, review, results) or from a call (`/submit/choose?callId=…`: when a choice is needed, the first step groups the writer's versions under their work title, with version number, pages, date and label; the call is pre-selected and more calls can be added, one per publication; a call no longer open is named in a calm note and other calls can still be chosen; a writer with no manuscript is sent to Manuscripts). Each step has a Newsreader title and a segmented "Step N of M" bar; the arrow and Android back step back inside the flow. Materials are given once and go only to the calls that ask; the step is skipped when no call asks for anything extra; genre is a one-of list per call. | A, W |
| S-26 | Submission review and consent | Per recipient (hairline-separated): call, publication, what it receives, its sharing rule. Preview link to the version. Sharing-rules acceptance, contact disclosure (email and mandatory phone go to the recipients) with its agreement, rights declaration checkbox (working copy from requirements). Until everything is complete the footer names the missing item over a greyed, inert Send. Biometric confirmation. | A, W |
| S-27 | Submission result | Per-recipient outcome list with a status chip (text + icon): Sent / Didn't send with the reason / Couldn't confirm. Retry only where a frozen resend can succeed (unknown, call no longer open, missing phone), with the same key, so an unknown outcome is never sent twice. When every recipient is sent, a quiet one-sentence confirmation ("on its way to N publications", "That took courage."); a first-submission variant and its small illustration wait for a way to know it is the first. | A, W |
| S-28 | Submissions tracker | All submissions with status chip per recipient. | A, W |
| S-29 | Submission detail (author) | Status timeline and whether the publisher opened the manuscript (never the time), submitted version and materials (immutable), publisher evaluation when present (private), accepted restrictions, "Withdraw" while Submitted / In review / On hold with confirmation that explains downloaded copies cannot be recalled. Selected shows contact-outside-Lisette note. Withdraw is also available from Selected. “Distribuie un fragment” opens S-51 with this work selected; show this work’s shares and each publication’s approval state. | A, W |
| S-30 | Sharing request | Integrated into S-51 and the submission screens: select the exact text or page range and audience, show applicable approvals and per-publication states. Editing text requires fresh approval. Specific beta-reader sharing remains in its separate planned flow. | A, W |

Status chips (text + icon + colour, never colour alone; labels follow the spec): Submitted, In review, On hold / În așteptare (with "The publisher is still considering it"), Selected by publisher (not "Accepted"; no contract wording), Rejected, Withdrawn.

### 3.4 Publisher workspace

| ID | Screen | Content and appearance | Platform |
|---|---|---|---|
| S-40 | Submissions inbox | Filter by status, call, genre. Each row shows an Unopened/Opened marker to the publisher; the author sees only whether it was opened, never the time; bulk "Move to in review". Dense list, efficient tone. | W primary, A |
| S-41 | Submission reader | Two-pane on tablet/web: PDF reader + materials/author details panel. Download button visible in Submitted, In review, Selected; absent in On hold with note "Download is turned off while on hold". Access removed screen for Rejected/Withdrawn explains why. | W primary, A |
| S-42 | Decision and evaluation | Actions: In review, On hold, Select, Reject. Short qualitative form: what stood out, what could be improved, notes for the author; no scores. Select requires meaningful content; On hold and Reject optional. | W, A |
| S-43 | Calls | Create, edit, publish and cancel a call: title, description, start date, deadline or always open, manuscript languages, genres (none = any), the five requirement flags. Cancelling asks twice and cannot be undone; a cancelled call is read-only. Dates are typed as YYYY-MM-DD until a date picker is added. The list shows each call with a status badge (draft, not open yet, open, closed, cancelled) and its deadline; the editor groups the form into About the call, Dates, Manuscript languages, What authors send and Genres, with Save, Publish and the quiet cancel link at the bottom. | A, W |
| S-44 | Sharing requests (publisher) | On the submission screen, show approval requests with the exact text or pages, the provenance label or highlighted differences, and approve/refuse actions. “Citează din manuscris” opens S-51 for the received PDF; the author must approve the exact quote. | W, A |
| — | Publisher authors (2026-11-23) | Autori replaces Discover for publishers. List confirmed collaborations; an author detail shows the public books shared with the publisher and links to their book pages. | A, W |

### 3.5 Community

| ID | Screen | Content and appearance | Platform |
|---|---|---|---|
| S-50 | Home feed | Chronological posts of followed accounts, no recommendations. Paper background, generous spacing. Empty state suggests finding authors and publishers. A share from a manuscript or book names itself next to the author, Facebook-style ("… shared a few pages from „Title”", "… an excerpt from …", "… the synopsis of …"), with no separate linked-book line; a page share shows the manuscript cover with the title and page range, and tapping it opens those pages in a reader with the back arrow at the top left (2026-11-22). | A, W |
| S-51 | Composer | Post / Fragment switch. Post retains text, images and an optional related-work picker. Fragment offers eligible manuscript or published-book sources, fragment / synopsis / pages, and everyone / followers. Text selected from a manuscript PDF remains editable; typed text is available for books and scanned PDFs. Pages use a selected version and range. The pinned action publishes immediately or requests the applicable approvals, naming the publications. In Fragment the writing box comes first, then the fragment / synopsis / pages choice; a page share can carry the author's own text too (2026-11-22). The writing box is always the author's comment; a synopsis is written in its own card under the choice, like the excerpt card but titled "Synopsis of „Title”" and without quote marks, and the feed shows it the same way (older synopses show whole in the card). Both tabs end with the same row (2026-11-22): the fragment audience on the left, a preview eye and the publish button on the right; the preview opens as its own page. With no eligible source, Fragment shows the writing mascot and "Upload a manuscript". | A, W |
| S-52 | Post detail | Post, comments and replies, one reaction per person (set **Open**), reshare (plain or with comment), report, edit/delete own. | A, W |
| S-53 | Excerpt reader | Literata, reading theme follows ambient light on Android, parent work, author, reactions and comments at excerpt level, "Save book to my library". First open shows a one-time choice to share reading patterns with the author (off unless the reader says yes, changeable in Settings). Pending-revision state **Open**. | A, W |
| S-54 | Work page | Pagina cărții shares one route with S-63 (2026-11-23): framed header, owner visibility pill with private and everyone choices, library pill for eligible viewers, and collapsible Posts and Events. Never exposes private manuscript. Events come in 05.1b; reading adaptation is deferred to 05.3. | A, W |
| S-55 | Reshare view | Attribution + link to source; "No longer available" placeholder when source visibility is lost (wording **Open**). | A, W |
| S-58 | Beta-readers (author) | Per work: invite readers, choose version and chapters or page range, see invite state, revoke access. Shows required publisher approvals as in S-30. | A, W |
| S-59 | Beta-read reader | Read-only pages granted to this reader, in Literata-neutral PDF view; no download; "Shared with you by …" and which pages. | A, W |
| S-57 | Reading patterns (author) | Per public excerpt: the excerpt text with a single-hue Paper-to-Burgundy shading where readers lingered, reread or stopped, with text labels and legend. Line "Based on N readers who chose to share reading patterns". Below the threshold: no shading, a plain note that patterns appear once enough readers share them. Reading context (still/moving, quiet/loud) as coarse proportions. Action "Share with a publisher" with a list of current shares. No individual readers, scores or comparisons; "Patterns, not a measure of quality." Below 10 readers, only readers who chose the no-threshold level are included. | A, W |
| S-56 | Report sheet | Target, reason, explanation, confirmation that it will be reviewed manually; no promise of removal. | A, W |

### 3.6 Library

| ID | Screen | Content and appearance | Platform |
|---|---|---|---|
| S-60 | Library | Shelves: To read, Currently reading, Read. Private by default with a lock indicator; per-entry public toggle. Totals are shown as records, not scores. Empty shelf illustration. | A, W |
| S-61 | ISBN scanner | Camera viewfinder, manual entry link. Failure: "We couldn't scan that barcode. Try again, or add the book by hand." | A only |
| S-62 | Manual add | Title, author, optional ISBN, shelf. Before saving, "Is this the book?": list existing books with a similar title/author to pick from, or "No, add a new book". | A, W |
| S-64 | Review and rating | Rating control (1–5) and review text; edit/delete own. From five ratings, show the average and per-star percentage distribution (2026-11-23). Published books only. 2026-11-23: on the book page between Posts and Events; authors do not review their own book, and ratings appear only alongside a review. | A, W |
| S-63 | Book detail | Pagina cărții shares one route with S-54 (2026-11-23): framed header, owner visibility pill with private and everyone choices, library pill for eligible viewers, and collapsible Posts and Events. Owners can edit their own work. Events come in 05.1b; reading adaptation is deferred to 05.3. | A, W |

### 3.7 Discover, map and discoveries

| ID | Screen | Content and appearance | Platform |
|---|---|---|---|
| S-70 | Search | Results separated by category: authors, publishers, books/works, events. Respects visibility. | A, W |
| S-71 | Events map | Map with all public events; followed accounts highlighted, "Followed" filter, list toggle. Discovery markers show title, creator, hint only. Cancelled events marked. | A, W (view) |
| S-72 | Event detail | Date, place, creator, confirmed participants, linked books, external registration link, Interested / Going (intent, not tickets), Cancelled banner when applicable. | A, W |
| S-73 | Event editor | Details, place, linked participants (they must confirm), books, optional link, cancel with notification note. | A, W |
| S-74 | Discovery preview | Hint, creator, place; hidden content stays hidden. "Unlock here" button active only near the place, foreground only; outside range explains why without pressure. | A (unlock), W (view only) |
| S-75 | Discovery creator | Place, title, hint, text/image variants (art without text allowed), stop new unlocks, full removal with explicit confirmation. Excerpts from submitted manuscripts route through sharing approval. | A, W |
| S-76 | Discovery collection and detail | The reader's unlocked discoveries; fixed assigned variant, viewable from anywhere. Removed content shows an unavailable explanation. No points or completion counts. | A, W |

### 3.8 Notifications and administration

| ID | Screen | Content and appearance | Platform |
|---|---|---|---|
| S-80 | Notifications | In-app inbox of confirmed events: status changes, evaluations, sharing decisions, event changes. Each links to context; one item per decision. Emails mirror manuscript notices. In-app only: followed author published, beta-reader invitation. | A, W |
| S-90 | Admin: publisher requests | Verification via official email/direct confirmation; approve or decline. | W (restricted) |
| S-91 | Admin: reports | Queue and detail; hide content or suspend account manually; no private manuscript browsing. | W (restricted) |

## 5. Platform adaptation

- **Android phone:** single column, bottom navigation, sheets for confirmation and reporting.
- **Android tablet:** the same bottom bar as phones (decided 2026-10-28). List/detail for inbox, manuscripts and notifications is still proposed; nothing tablet-specific is built yet.
- **Web:** a sidebar at widths of 960px and more (built with 04.1). Proposed: wide workspace for manuscript management and publisher review (S-20 to S-30, S-40 to S-44); map viewing and unlocked discoveries only; no ISBN scan or initial unlock.

## 6. Open items affecting screens

Reaction set and icons; reading-pattern retention and opt-out deletion (S-57); post/image/text limits; notification preferences; proximity threshold and out-of-range wording; Selected-submission withdrawal and post-selection policy changes (S-29); author/publisher section label wording and ordering; publisher settings on Android (S-14); unavailable-content wording; reviewed Romanian interface copy; logo production files; English central promise.
