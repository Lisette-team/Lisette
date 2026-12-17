# Lisette — product requirements

Status: approved functional baseline with subsequent decisions incorporated; detailed technical defaults remain subject to plan review. Records approved product decisions; not a final implementation plan or a commitment to deliver every feature in eight weeks.

## Purpose and constraints
- Delivery priority: the Android app is the primary deliverable; web is a secondary extension with the agreed reader, author and publisher scope. Prioritise complete Android flows before equal visual polish or feature parity on web.
- The two-person team expects substantial AI assistance and intermittent work during the eight-week calendar window, not daily full-time development. Treat available work sessions as a planning constraint; do not equate eight calendar weeks with eighty person-days or assume a particular AI productivity multiplier.
- Preserve the agreed product vision. Sequence delivery and identify dependencies before proposing scope reductions; feasibility remains to be assessed against actual availability and integration/testing work.
- Target native platform: Android phones and Android tablets. iOS is outside the current scope. Tablet layouts must be usable at larger widths rather than assuming phone-only screens.
- The web version serves readers, authors and publishers with the main application functions, plus a larger-screen workspace for author manuscript management and publisher submission review. It is not merely a presentation site or a publisher-only dashboard. Exact cross-platform feature coverage and scheduling still need planning; ISBN scanning and location unlocks are Android priorities, not promises of identical browser sensor support.
- Lisette is not a manuscript editor on any platform. Authors upload externally prepared files and manage manuscripts, versions and submissions; publishers read and evaluate submitted copies. Revising manuscript content happens outside Lisette, followed by uploading a new version where needed. Editing titles, descriptions or other metadata is distinct from editing manuscript content.
- Connect writers, readers and publishers through submissions, community, personal collections and literary discovery. All three groups are equally central.
- Two-person team, eight weeks. Assessment reported by the user: CRUD 5 points, sensors 2 points, complexity 3 points. Exact qualification rules still need confirmation.
- Romania first, with Romanian and English from launch. People choose their language explicitly and can change it later; preserve their choice. Interface language is separate from accepted manuscript languages.
- Brand identity, exact approved copy and visual rules remain in `../../brand/`.

## Confirmed Manuscript Versions and Submission Copies
- The first version accepts manuscript uploads in PDF format only. DOCX and other manuscript file formats are outside this initial scope. Validate actual supported file content as well as the filename before accepting an upload.
- Authors maintain their own manuscript collection with multiple versions. They may star manuscripts, with starred items first; the first starred manuscript is featured. Favorites are visible only to the owner (decided 2026-11-17).
- An author may select a main version on the manuscript detail screen. Sending starts with it by default; changing the version in a particular send does not change the main version. Uploading a version does not change it. Deleting the main version clears that choice (decided 2026-11-17).
- Only versions never used in a submission, and manuscripts with no submissions, can be deleted. The recipient keeps the version it received. Deletion requires confirmation, not device authentication (decided 2026-11-17).
- For each submission, the author selects the manuscript version to send. Different submissions may use different versions, or reuse the same one.
- Authors can preview the selected PDF inside Lisette before submitting, to confirm the correct file/version. The preview is read-only and does not provide manuscript-content editing.
- Each submission retains an immutable copy of its selected version. Metadata edits or newly uploaded manuscript versions do not change an already submitted copy; manuscript content is revised outside Lisette.
- The publisher reviews the version actually submitted to it. Replacing or resubmitting that version requires a separately defined flow; it is not automatic.

## Confirmed Submission Lifecycle and Publisher Contact
- Lisette supports discovery and manuscript selection, not the subsequent editorial or publishing process. After selection, the publisher contacts the author directly and manages editing, contracts and publication through its own processes outside Lisette.
- Submission statuses: Submitted, In review, Maybe, Selected by publisher, Rejected, Withdrawn. Submitted means the app has successfully recorded the submission; In review means the submission is in the publisher's evaluation period, set by the publisher. Selected means the publisher wants to discuss next steps, not that a publishing contract exists.
- Whether the publisher has opened the manuscript is a separate marker, not a status. The publisher sees Unopened / Opened in its inbox; the author sees whether the manuscript was opened, never when (decided 2026-11-18, reversing 2026-10-18). Whether In review is set per submission, in bulk or when a call's period closes is a design choice.
- Authors may withdraw an individual submission while it is Submitted, In review, Maybe (author-facing: On hold / În așteptare) or Selected by publisher. Change its status to Withdrawn and show that status to the recipient publisher. A withdrawn submission cannot be selected by the publisher. Withdrawing one submission does not automatically withdraw submissions to other publishers.
- After withdrawal, revoke the recipient publisher's access to that submission's manuscript and review materials in Lisette, including future authenticated file retrieval. Preserve the submission history and Withdrawn status. Withdrawal does not revoke access granted by a different active submission or affect the author's own manuscript collection.
- Withdrawal from Maybe has the same access-revocation and sharing-restriction effects as withdrawal from Submitted or In review.
- Withdrawing a submission and blocking a publisher are separate actions. Withdrawal alone does not block future collaboration. Publisher blocking is confirmed under Consolidated Cross-Module Decisions: it prevents new submissions but does not withdraw existing ones or independently revoke their access. Do not infer automatic withdrawal of other submissions or an automatic block.
- Explain that Lisette cannot revoke copies the publisher already downloaded outside the app. Do not claim that withdrawal erases those copies.

- In Submitted, In review and Selected by publisher, the authorised recipient publisher may both read the submitted PDF in Lisette and download it. Access remains submission-specific and is revoked or limited when the status changes according to the rules below.
- A publisher may place a submission in Maybe when it wants to keep considering it and possibly contact the author later. This is not a final rejection. While a submission is in Maybe, retain in-app reading access but disable file downloads. Enforce this distinction in backend authorization, not only by hiding the download button. This does not revoke previously downloaded copies or guarantee that readable content cannot be copied. Show the author the status "În așteptare" in Romanian and "On hold" in English, explaining that the publisher is still considering the submission; Maybe is not a hidden internal-only list.
- A final Rejected decision means the publisher no longer wants to consider that submission. Revoke its access to the manuscript and review files, including reading and downloading through Lisette; retain submission history. Access granted by a separate active submission is unaffected. Previously downloaded external copies cannot be revoked.
- From Maybe / On hold, the recipient publisher can move the submission back to In review, select it, or finally reject it. Apply the destination status access and sharing rules; selection still requires a short evaluation. Notify the author in-app and by email for each confirmed change. The author may withdraw while it remains On hold.
- Selected by publisher is not final (confirmed 2026-10-18). The author may still withdraw it, with the same access revocation as any withdrawal. The publisher may move it to Rejected if discussions do not continue, with an optional note and no required evaluation. No other transition leaves Selected. Publisher access stays as for Selected until withdrawal or rejection.
- The detailed post-selection permission-change flow still needs design; do not treat it as already approved.
- Selection by one publisher does not withdraw, close or change the status of submissions to other publishers. Those submissions remain active under their own access and sharing rules. The author decides separately whether to withdraw eligible submissions; selection does not imply exclusivity.
- Publishers communicate their review and selection decisions through the relevant submission status. Revision requests, contract management and editorial workflows are outside the current product scope.
- Before submitting, clearly disclose that the author's contact email and mandatory phone number will be shared with the selected recipient publishers and obtain their agreement. Do not expose those contact details publicly or to publishers that have not received a submission.
- The author enters the phone number once, in a private contact-details section (decided 2026-11-11). Until a dedicated screen exists, the send flow itself is where the email and phone are shown and changed (decided 2026-12-04): two rows with a mail and a phone icon, each with a pencil; a missing phone opens for typing, and nothing can be sent without one. The phone is kept in the international form (a Romanian 07xx number gets +40); verification by SMS is still not agreed.
- Use the submission contact email and mandatory phone number for the publisher to contact the author directly after selection. Consent to that disclosure does not imply consent to unrelated marketing. Both a contact email and a phone number are required before manuscript submission, so recipient publishers have multiple contact methods. Requiring a phone number does not imply SMS verification; that has not been agreed.
- The community can continue following an author and reading permitted public excerpts before and after selection. Publishers may discover existing reader interest through the author's public presence; no audience scoring or guaranteed readership is implied.

## Confirmed Manuscript Notifications
- Notify the author both in-app and by email when a submission status changes, a publisher adds an evaluation, or a publisher approves or refuses a request to share selected text.
- Use the person's selected Romanian or English interface language for these notifications and transactional emails.
- Notifications describe confirmed events. Avoid duplicate alerts for the same event; if one action changes status and adds an evaluation, they may be presented together.
- In-app notification records and email delivery are required channels. Mobile OS push notifications have not yet been agreed as an additional channel.
- Detailed message content, delivery retry behaviour and notification preferences remain to be designed.
- Followers are notified in-app when an author they follow publishes: a new excerpt visible to them, or a new publication added to the author's portfolio. Beta-readers are notified in-app when an author shares pages with them. Email and OS push for these community notices are not agreed (confirmed 2026-10-18).

## Confirmed Short Publisher Evaluation
- Provide a short qualitative evaluation with prompts for what stood out, what could be improved, and observations for the author. Do not introduce numerical scores or rankings.
- A meaningful short evaluation is required before a publisher can mark a submission Selected by publisher. Enforce this requirement in submission decision validation.
- Evaluation is optional when marking a submission Maybe / On hold or Rejected.
- Evaluation is private to the submitting author and recipient publisher, not public community content.
- At least one of the three fields must contain non-whitespace text; their combined limit is 2000 characters. The recipient publication can edit a sent evaluation until the submission is withdrawn, including after selection or rejection. Each confirmed edit notifies the author.

## Confirmed Multi-Publisher Submission Flow
- Each publisher configures whether resubmissions are allowed after withdrawal or final rejection. Apply that setting to direct submissions and its calls/competitions, alongside normal route availability and requirements. Show eligibility before sending. A permitted resubmission creates a new independent submission and preserves the previous history; it does not reopen or rewrite the previous record. Default setting and later policy changes remain design decisions.
- Prevent a new submission of the same work to the same publisher while an existing submission is Submitted, In review, Maybe / On hold or Selected by publisher. A different file version does not bypass this work-level duplicate check. Show a clear message linking to the existing submission. This rule also applies across direct and call/competition routes; resubmission after withdrawal or final rejection follows the publisher resubmission setting.
- Authors can select multiple publishers and submit from one flow, starting with a selected manuscript version.
- Collect and validate each recipient's required materials separately. Before confirmation, show the materials, applicable submission requirements and sharing restrictions for each recipient so the author can review and accept them.
- Create independent submissions for the recipients, each retaining its selected manuscript version and its own status, access permissions and accepted restrictions.
- A recipient must be approved and accepting the relevant submission route. Batch submission does not bypass eligibility, missing requirements or author agreement.
- Handle multi-recipient outcomes independently. Preserve successfully recorded submissions when another recipient fails, and show the result for each recipient. Allow retrying only the unsuccessful recipients without duplicating successful submissions. If a result is unknown rather than a confirmed failure, resolve the existing attempt before creating a replacement. Revalidate route availability and requirements when retrying.

## Confirmed Submission Requirements
- Each publisher or submission call can configure which submission materials are required: full manuscript, synopsis, excerpt or sample chapters, literary genre, and a short author introduction.
- Format (decided 2026-11-11): the synopsis and the sample chapters are uploaded as PDF files and checked like manuscripts; the short author introduction is a text field. Word documents are not accepted. Materials are given once per send and go only to the calls that ask for them.
- Show the applicable requirements before the author submits. Validate required materials before accepting the submission.
- Submission materials are private to the author and selected publisher. Providing a synopsis or sample for review does not publish it or bypass the separate reader-sharing approval policy.
- These fields cover the current agreed scope; arbitrary custom questionnaires are not required.

## Confirmed Sharing Policy
- Implementation default (03.1): publish explicitly after the required approvals; decisions are final for a request and identical retries are idempotent. A revised text gets a new request, while its previously published version remains visible. The server checks newly applicable active submissions before publication.
- Full manuscripts are private to the author and the publishers the author selects. The author may explicitly share selected pages with everyone, followers or invited beta-readers; readers receive only the selected pages, never the full manuscript through that share. Submitting a manuscript never automatically shares its text, synopsis or pages with readers (updated 2026-11-21).
- Authors control reader sharing by default and choose the exact synopsis, excerpt or manuscript page range to share. Applicable excerpt-approval restrictions also cover shared pages (2026-11-21).
- Each publisher configures its sharing policy in its account settings. The applicable publisher or competition restrictions must be shown before submission and explicitly accepted by the author.
- MVP publisher settings: author-controlled sharing; synopsis approval only; or synopsis and excerpt approval. These settings identify which text types require approval; they do not automatically publish any text.
- When approval is required, the publisher approves the exact text selected by the author before it becomes visible to readers. Approval of one selection does not approve different or edited text.
- If a manuscript has multiple active submissions, sharing requires approval from every publisher whose accepted restrictions apply to that text type. A publisher with author-controlled sharing does not need to approve it.
- Withdrawing a submission ends the sharing-approval restrictions associated with that submission. It no longer blocks reader sharing; restrictions from other active submissions continue to apply, including another active submission to the same publisher. Withdrawal does not automatically publish any synopsis or excerpt.
- Final rejection also ends the sharing-approval restrictions associated with that submission. Restrictions from other active submissions remain in force. Final rejection does not automatically publish previously private text.
- A Maybe / On hold submission remains active for sharing approvals. Preserve the restrictions explicitly accepted at submission; they end if that submission is withdrawn or finally rejected. Moving to Maybe does not introduce new restrictions.
- Selection by a publisher does not automatically change sharing permissions. The restrictions explicitly accepted for that submission remain applicable in Lisette after selection. Later changes require explicit agreement with the author; selection is not consent to new restrictions. Contract negotiations and editorial agreements remain outside Lisette. The detailed permission-change flow still needs design.



- Reader audiences (confirmed 2026-10-18). An author chooses who sees each shared synopsis, excerpt or page range: everyone signed in to Lisette (public), only the author's followers, or specific beta-readers. The same publisher-approval rules apply to every audience; a narrower audience does not bypass a required approval.
- Beta-readers (confirmed 2026-10-18). An author can invite specific readers as beta-readers for a work and decide how much they receive: selected chapters or a page range from a chosen manuscript version, up to the whole manuscript. Where accepted submission restrictions require approval, the applicable publishers approve that exact selection first, as for an excerpt. Beta-readers read only inside Lisette, with no download, and the author can revoke a beta-reader's access at any time; copies already seen cannot be recalled (confirmed 2026-10-18). Details (confirmed 2026-11-23): the author can invite only people they follow or who follow them, never publications, with no limit on the number of readers; invitations are sent only after every required approval, and an approving publisher may read the exact pages before deciding; accepting, declining and revoking are final, so a new invitation needs a new share; the reader closes when the app goes to the background; beta pages never appear in search, reshares or public pages. Since 2026-12-17 they are the only pages that record reading patterns (see Confirmed Reading Patterns for Authors).
- Publisher previews (confirmed 2026-10-21). A publisher can share quotes or selected fragments as previews and chooses the source in the app: a work confirmed as published by it, or a manuscript submitted to it. Quoting a received manuscript requires the author's approval of the exact text before it becomes visible. Publishers have no other use of submitted manuscript text.
- Publishers can see what is already shared before accepting a submission. New restrictions never silently hide existing shared text.
- Opening a manuscript for review does not introduce new restrictions. Any applicable restrictions must have been disclosed and accepted before submission.
- This is an agreed product policy for implementation, not a claim that approval workflows already exist.

## Confirmed Account Roles and Platform Boundaries
- People start with a reader account and verified email. Those interested in publishing activate an author profile in the same account and retain reader functions.
- Publisher accounts are separate accounts with their own login and email (confirmed 2026-10-21). A publication is never attached to a person's reader/author account, and one account cannot administer several publications. Publisher accounts do not have personal-library, rating, review, beta-reading or reading-pattern functions.
- The first version does not require identity-document verification to activate an author profile. An author profile is a functional role, not a verified identity or certification of authorship.
- Require the submission-rights declaration in the Manuscript Protection Policy before manuscript submission.
- Provide reporting for suspicious accounts or content. Reports may lead to platform moderation; Lisette does not adjudicate copyright ownership or legal disputes.
- Do not promise prevention of all impersonation or manuscript theft. Identity-document checks, plagiarism investigations and authorship certificates are not first-version requirements.

## Confirmed Public Publisher Profile
- Publisher profiles include an introduction, explicitly associated authors and books, open submission calls or competitions, literary events, ordinary posts and location-based literary discoveries.
- Public profile associations are explicit. Submitting a manuscript, moving to Maybe or being selected does not automatically label an author or work as published by that publisher.
- Public sections respect their underlying visibility and publication permissions. Private submissions, contact details and evaluations do not appear on the publisher profile.
- When a publisher adds an existing Lisette author to its published-author list, require confirmation from that author before displaying the association publicly. A pending or declined association must not appear as an established publishing relationship.
- Book-specific association rules, association removal and handling authors who are not on Lisette remain to be defined. Confirmation of an author association does not automatically confirm every claimed book relationship.

## Confirmed Publisher Kinds (2026-10-21)
- A publisher account has one kind: publishing house (editură), literary magazine or publication (revistă / publicație literară), or independent editor (editor independent, a person who receives manuscripts in their own name).
- All kinds use the same publisher profile, settings, calls, sharing policies, review, evaluation, posts, events and discoveries. The kind is shown on the profile and can filter the publisher catalogue; it introduces no separate permissions or workflow.
- Account approval stays manual. An independent editor usually lacks an official publisher email, so approval relies on direct confirmation.
- Approved taglines and the Romanian central promise keep their exact wording.

## Confirmed Publisher Discovery Catalogue
- Provide a searchable publisher catalogue so authors can discover recipients before submitting manuscripts.
- Two views on one screen (decided 2026-11-11): **Open calls**, the default, lists every open call on its own with its publication, deadline, genres, languages and required materials, soonest deadline first and always-open calls after; **Publications** lists all publication kinds with what they look for in general and whether they have open calls. Both views share the genre, manuscript language and publication kind filters. Authors select calls directly to send to several. Opening the catalogue to send a manuscript starts on Open calls. In Discover the catalogue is the Publications and Calls pills of a writer's search (see Confirmed Discover and Search); a reader gets no publication list or open calls there (decided 2026-12-04).
- Every signed-in account can read the catalogue in the database; only writers can send from it (decided 2026-11-11). In the app (decided 2026-12-04) readers do not see open calls and no publication list at the start; a reader finds a publication by searching its name. This is an interface rule only: the database still returns calls to any signed-in account (open decision, see Confirmed Discover and Search).
- Publisher profiles show an introduction, accepted literary genres and manuscript languages, whether ongoing submissions are open, and currently open calls or competitions.
- Support search and filtering by accepted genre, manuscript language and submission availability. Exact filter UI and search implementation remain design choices.
- Show applicable requirements before submission. Catalogue discovery must not bypass manual publisher approval: unapproved publisher accounts cannot receive manuscripts.
- Accepted manuscript languages are independent of the author's selected interface language.

## Confirmed Discover and Search
Decided 2026-12-04 after trying it in the app; first version.
- Discover is a tab for readers and writers. Publication accounts have no Discover; their tab is Authors (see Confirmed Personal Library and Book Discovery).
- Discover opens with a search field and, under it, one row of pills with icons, as wide as the page: Posts, Writers, Readers, Publications, Books and Calls. The chosen pill stretches over the rest of the row and shows its name; the others are small round icons. **Calls appears only for writers.**
- **Posts** is chosen by default and shows the posts and published excerpts of everyone, newest first, without ranking, with reactions and a "Show older posts" control (20 per page). It respects blocks, followers-only excerpts for non-followers and posts linked to private books; an excerpt shared from a private book is shown, because the person chose to share it. Home does not change: it keeps showing only the followed accounts and the person's own posts. A switch on Home between followed accounts and everyone was tried and rejected.
- **Typing.** A search needs 2 to 100 characters and starts after a 300 ms pause in typing. `%` and `_` are matched as the characters they are. On Posts it looks in the text of posts, in the text of published excerpts and in the title of the linked book. On any other pill it looks only in that category, at most 50 results, ordered by name: writers and readers by name or pen name; publications (approved ones only) by name; books (public ones only) by title, author or author's name; open calls by title or publication. A result opens its own page: the account, the book or the call.
- **No text typed.** For a writer, Publications and Calls show the publisher catalogue (S-24) with its filters; its own tabs and search field are hidden because Discover's pills and field take their place. The other pills, and Publications for a reader, show the magnifier mascot with "What are you looking for?" and a hint suited to the pill. A reader never sees a list of publishers at the start.
- Events cannot be searched yet; the events table arrives with 05.1.
- **Readers can be found, so they are protected from harassment** by three things: there is no private messaging, anyone can block (a block hides the two accounts from each other in search and feeds), and a person can choose "Don't show me in search" in Settings (S-06). The switch hides the person from the Writers and Readers results; their profile still opens from their posts and comments, and their public books and excerpts stay findable. Publication accounts have no such switch and stay findable once approved.
- A reader (an account without a writer profile and not a publication) composes posts only; the Fragment tab is hidden for them (S-51).
- **Not checked by the database (open decision).** Hiding open calls from readers exists only in the interface. `search_catalogue` accepts the category `call` for any signed-in account, and S-24 says every signed-in account sees the catalogue. Either the database refuses calls to readers, or the interface rule is dropped; until it is decided, a reader who calls the function directly still gets open calls.
- **Search cost (open decision).** Search uses `ilike` over the whole text with no index. That is fine at the current size and must be reviewed before launch.

## Confirmed Publisher Submissions and Events
- Anyone may request a publisher account. The team must manually approve its connection to the publisher before the account can receive manuscripts, including through calls or competitions.
- Check that connection through an official publisher email address or direct confirmation; identity documents are not required. This is platform account approval, not legal certification.
- Before approval, a publisher account can already post, comment, share quotes and create events and discoveries. Only receiving manuscripts, directly or through calls, waits for approval (confirmed 2026-10-21).
- Each publisher has an app setting to enable or disable ongoing direct manuscript submissions.
- Representation (decided 2026-10-21): every intake route is a call. Ongoing submissions are a call without an end date; a publisher may run several calls at once, each with its own requirements, accepted manuscript languages and genres. Whether a publisher accepts submissions is derived from its open calls. The announcement is either a literary contest or a literary call. Contests state prizes and calls state remuneration, including when none is offered. The genres on a publisher's profile are separate from the genres a call accepts.
- Publishers can separately create time-bound submission calls or competitions with their own requirements and submission periods.
- Disabling ongoing direct submissions does not itself disable a separately open call or competition. Each follows its own published availability.
- Publishers can also create literary events, such as launches and meetings, for the event map. Literary events are distinct from manuscript calls and competitions; creating an event does not automatically open manuscript submissions.
- Any accepted sharing restrictions follow the Confirmed Sharing Policy in this document.

## Confirmed Manuscript Protection Policy
- Before submitting, require an explicit declaration: "I confirm that I wrote this manuscript, or have permission from all rights holders to submit it and share the selected material."
- This records the submitter's declaration; it does not verify authorship or ownership. This is working product copy, not finalized legal terms. Final wording depends on the launch jurisdiction.
- Use the phone's system authentication to confirm uploads and unlock private manuscripts on the author's device: biometrics with a phone PIN/password fallback.
- Device authentication verifies an enrolled device credential, not the writer's identity or authorship. Lisette does not collect or store biometric templates.
- Account authorization and stored-file access controls separately restrict access to the author and selected publishers. The author's local app lock does not prevent authorized publisher access through their own accounts.
- A file hash and upload timestamp record the uploaded version and time; do not describe them as proof of authorship or copyright registration.
- Brand wording: "Protect access to your manuscript." Do not promise that only the author can open it.
- Manuscripts are not encrypted by Lisette in the first version (confirmed 2026-10-18). Protection relies on private storage, account authorization and access controls. Do not describe manuscripts as encrypted.
- These are agreed requirements for implementation, not claims that the protections already exist.

## Confirmed Public Author Profile and Portfolio
- In addition to the personal reader library, author profiles have targeted sections: Work in progress, Recently published, and Inspirations. These are public-profile sections, not replacements for the author's reader library.
- Work in progress presents, as a row of book cards, the projects the author explicitly chooses to show; it never exposes private manuscript files, submission history or unapproved text. Pressing a card opens the book page.
- The profile of an author shows their published books on a shelf, one spine per book, below the photo, name and role. Pressing a spine opens the book page. The author picks each spine's colour from the seven Library spine colours (or leaves it automatic); the two stripes on a spine take the colour that shows on it (gold on the dark spines, burgundy on the gold, mustard and pink ones; decided 2026-12-04) from "Edit shelf" on their own profile. A book whose page is private appears only on its author's own profile, marked with a lock (decided 2026-12-03).
- Recently published draws on the author's publication portfolio. Inspirations presents books the author explicitly chooses to share as influences; it does not reveal the rest of the private collection.
- Authors retain the ordinary reader-library features in the same account. Exact Romanian section labels, ordering and the definition of "recent" remain design choices.
- A profile photo (and a publication's logo) is positioned by the person before it is uploaded: the picked photo opens under a round outline, the same shape the profile shows, and they drag it to centre it where they want and zoom in or out; only the part inside the circle is kept (decided 2026-12-03). It is never centred automatically. The positioning is a page under the usual top bar, not a modal. On one's own profile, "Edit profile" and Settings are small icons in the top bar rather than large buttons, and choosing or removing the photo are small icons on the photo's bottom right corner (decided 2026-12-04). A person's role under the name is drawn (the word on a fountain pen for a writer, on a bookmark ribbon for a reader), not shown in a pill (a publication's kind is set on an imprint plate in the logo's frame), and one's own profile carries no note about what it never shows (the rule still holds; only the reminder is gone).
- Public author profiles include name or pen name, profile photo, short biography, public posts, excerpts permitted under the sharing policy, and associated literary events.
- Provide a portfolio/publications section for existing published work: books, contributions to newspapers or magazines, and appearances in anthologies or other collective publications.
- Authors can also present links to their blog, website and social media profiles.
- Manuscript files, submission recipients, submission statuses, private publisher evaluations and submission contact details are not exposed by the public author profile. Only the author and authorised recipient publisher can access their respective submission details.
- Portfolio entries describe published work and external references; adding an entry does not automatically upload or publish the full copyrighted text.
- Authors create and manage their own portfolio entries without team approval. Present these as author-provided information, not independently verified claims, and do not add an automatic verification badge.
- Publication entries can include the work title, publication name, year and an optional external link. Exact validation, optionality of remaining fields and catalogue matching remain to be designed.

## Confirmed Community Scope
- Chat and private direct messaging are outside the first-version scope. Public conversation uses comments and replies; publishers contact submitting authors through the agreed private email/phone disclosure.
- Readers, authors and publishers can publish posts, follow accounts, react to posts and reply.
- Ordinary posts may contain text, images, or both. Audio and video posts are outside the first-version scope. Exact image counts, file limits and text limits remain design decisions.
- Ordinary posts are public in the first version; a followers-only post audience is not required. Excerpts may be public or followers-only under the Confirmed Sharing Policy. This does not make manuscripts, submission details, contact data or personal-library contents public by default. Content browsing requires authentication; there are no signed-out public content pages.

- Support resharing public ordinary posts and public excerpts to the feed, either as a simple reshare or with the resharing person's own comment. Preserve attribution and a link to the original source.
- Resharing references the original public content rather than creating an independent copy that bypasses its permissions. Private manuscripts and unapproved excerpts cannot be reshared. Removal or loss of public visibility of the original must be respected by reshare views; exact unavailable-content presentation remains a design choice.

- Authors can separately share excerpts under the Confirmed Sharing Policy; a social post must not bypass required excerpt approvals.
- Readers can react and comment directly on public excerpts, separately from ordinary social posts. The first version supports discussion at excerpt level, not annotations on individual paragraphs. Private manuscript submissions do not become community discussion surfaces.
- Both ordinary posts and public excerpts support the same set of multiple reaction types rather than only a single like. The intended range includes enthusiasm ("love it"), a neutral response ("it was OK") and dislike. Reaction faces were drawn on 2026-11-11 (the bookmark mascot with heart eyes, neutral, and frowning; see `docs/product/screens.md`). Exact names and the final visual treatment are undecided and belong to design; do not treat these working labels as approved brand copy. The shared reaction set applies to both content types.
- Readers can save the parent book/work of a discovered excerpt to their personal collection. This decision does not imply a separate private excerpt-bookmark list.
- The person publishing an excerpt or post explicitly selects its associated book/work. Lisette does not infer or automatically assign that relationship from the text, title or file. Grouping and related-content pages use that explicitly selected relationship. This is separate from identifying a scanned published book by ISBN.
- Provide a book/work page that brings together its permitted public excerpts and explicitly linked public posts, letting readers explore related discussion from the saved work. Include unpublished works as well as published books; an ISBN is not required for an author's unpublished work.
- Related-content views must respect the original content's visibility and manuscript-sharing permissions. Saving a work does not grant access to private or unapproved material.
- Every account, whether reader, writer or publication, can choose one of a small set of drawn backdrops to appear behind its whole profile page, under the content, in light manuscript tints. The set is drawn in the app in the approved palette; accounts cannot upload their own artwork for it (decided 2026-12-03).
- A publication's profile is laid out like a masthead: a wide banner image across the top (when it has none, the page starts at the logo), its logo in the profile frame overlapping the banner, then its name and its kind (publishing house, literary magazine or publication, independent editor), left-aligned. A publication edits its logo, banner, introduction, website and backdrop itself; its name and kind stay as confirmed at approval (decided 2026-12-03).
- On the author profile, posts, excerpts, synopses and shared pages appear in one list, newest first, that readers can filter by kind. The list exposes only what the viewer may already read, never the private manuscript, submission history or unapproved text. It replaces the earlier grouping of excerpts by work; the portfolio, Inspirations and the other sections follow it (decided 2026-12-03).

- The first-version feed shows posts from followed accounts in chronological order. Algorithmic recommendations are outside this initial scope.
- Reporting suspicious accounts or content follows the platform moderation boundaries above.

## Confirmed Personal Library and Book Discovery
- Book page (2026-11-23): an author can edit the title, description and cover of their own projects and choose whether the book page is private or visible to everyone on Lisette. A followers-only page is deferred. The same cover applies to a manuscript and to a published book (decided 2026-12-04): the author frames the picked image under a cover-shaped outline (drag and zoom; only the part inside is kept) and can write the book's title over it in one of five set colours (paper, ink, gold, burgundy, night burgundy), or leave the image bare. The title appears over the image on the larger covers (about 72 px wide and up), never on the small thumbnails. The colour is chosen when the image is set; to change it, the author sets the cover again. For publisher accounts, an Autori tab replaces Discover and lists confirmed collaborations only.
- Reader-library shelves: To read ("De citit"), Currently reading ("Citesc acum") and Read ("Citite"). These remain available to author accounts alongside their dedicated author-profile sections.
- Personal libraries are private by default. People can explicitly make selected book/work entries public; adding or scanning a book does not publish it automatically. Public profile collections and related discovery views must honour these per-entry choices.
- The library is a personal book collection connected to the literary community, not a product centred on ratings or review rankings.
- Reviews and ratings (confirmed 2026-10-18 for the first version). Readers can rate a book/work and write a review of it. Each account has at most one rating and one review per book/work, and can edit or delete them. Reviews are public content: they can be reported and follow blocking rules. Ratings use a 1–5 scale, and only published books can be rated or reviewed for now (confirmed 2026-10-18).
- Reviews and ratings (2026-11-23): authors cannot review or rate their own book; a rating is visible to others only alongside that person’s review. From five ratings, show the average and percentage distribution by star (decided 2026-11-23); individual ratings without a review remain private.
- Support ISBN camera scanning and manual book entry. Scanning identifies a book; connect it to author and publisher profiles on Lisette when a reliable match exists.
- "Is this the book?" (confirmed 2026-10-21). Before creating a manually added book, show existing Lisette books with a similar title or author and let the person pick one or continue with a new entry. Lisette never merges books automatically.
- Catalogue books (2026-11-12). A book found by ISBN or added by hand is one shared Lisette book, public and marked as published, with no owner. Saving it to a shelf still creates a private entry; only the person's own choice makes the entry public. On manual add, "Is this the book?" appears after Save, and only when similar books exist; "No, it's a new book" creates a separate book.
- "What the authors you follow are reading" (2026-11-12). Built in 04.1: the library shows public entries of accounts the person follows, never private entries and never across a block. Open question: a followers-only visibility for library entries (the design's "Followers" badge) is not supported; entries are private or public only.
- Required product behaviour: from a scanned or saved book, show linked authors and publishers present on Lisette and relevant literary events associated with the book, its author or its publisher. This discovery connection is a priority implementation requirement, not an optional extra.
- Distinguish events directly associated with the book from other events involving its author or publisher. Do not imply that all publisher events concern that book.
- Where available, connected profiles also lead to permitted excerpts and shared reading collections. Do not invent a profile, event or relationship when there is no reliable match.
- Readers may discover what followed authors read when those authors choose to share their collection.
- Custom shelves and notes remain to be designed; the three standard reader shelves and private-by-default, per-entry public sharing are agreed; the previously proposed bundle was not approved wholesale.

## Confirmed Map and Location Discoveries
- The literary-event map and location-based literary surprises are important product features, not optional extras. The exact first-release scope still needs planning.
- The map supports discovery of all public literary events listed on Lisette, not only events from followed accounts. Highlight events associated with followed authors or publishers by default and provide a filter for those followed accounts. People can also discover events involving accounts they do not follow.
- Both authors and publishers can create literary events. Events can be associated with participating authors, publishers and relevant books, supporting discovery from a scanned or saved book as well as followed profiles.
- An event asks readers "Are you coming?" ("Participi?") with three answers: Going ("Particip", a tick), Maybe ("Poate", a question mark) and Not going ("Nu particip", a cross). Pressing the chosen one again clears it (changed 2026-12-17). These are expressions of interest or intent, not tickets, confirmed reservations or verified physical attendance.
- Events have no external registration link (removed 2026-12-17): people answer on the event page. Ticketing, payments and reservation management are outside the first-version scope.

- Participants linked by others must confirm before public listing; detailed association management remains to be designed; creating a link must not imply an unconfirmed endorsement.
- Location-based discoveries can exist independently of literary events, at places selected by their creator. Creating or unlocking one does not require an associated event, and a discovery is never linked to an event (decided 2026-12-10); the only shared link is an optional book. Exact publication duration and retention after removal remain to be defined.
- An author or publisher can create a location-based discovery with multiple content variants: text, images, or a combination. Creators can frame each photo before publishing. The displayed crop uses Lisette’s gold frame. A standalone image or special artwork is a valid discovery; text is not required. Examples include excerpts, poems, messages, stories about a place, and exclusive illustrations or artwork.
- The first-version discovery content scope is text and images. Audio and video are not first-version requirements. Submitted-manuscript excerpts still follow the agreed sharing-approval policy; do not automatically apply manuscript-specific approval rules to unrelated original artwork.
- Before unlocking, show discovery markers on the map with the discovery title, creator and a hint. Keep the actual text, images and variant contents hidden until the reader satisfies the unlock condition; previews must not expose the hidden assets.
- A reader unlocks a discovery when physically present at its location. Assign one random variant per reader per discovery and retain that assignment; revisiting does not reroll it or reveal another variant. A curtain animation reveals the content on first unlock and the creator’s private preview after publishing. Honour Reduce Motion and skip the animation on revisits.
- After unlocking, retain the assigned discovery variant in the reader's personal collection. The reader can revisit it from anywhere without another location check. Location is required for the initial unlock, not each later viewing.
- Offline downloads are not yet defined. Stopping new unlocks preserves existing collections; full creator or moderation removal revokes content access in those collections, with an unavailable-content explanation.
- Excerpts in discoveries follow the confirmed sharing policy, including approval of the exact text by all publishers whose accepted restrictions apply.
- Discoveries are optional literary experiences, without points, leaderboards, streaks or pressure to visit.
- Still to define: proximity threshold, lifecycle after expiry and storage retention after removal; full removal revokes access from previously unlocked collections. Unlock is explicit and foreground-only; variant updates affect future unlocks only.
- Map screen and provider (decided 2026-12-05): one full-screen map, the same for every account, outside the tabs; it opens from a map-pin button in the Home and Discover headers, so publication accounts reach it from Home. Writers and publications also get "Add here" on the map (discoveries only) and "Event" in the "+" tab; readers do not. The map uses MapLibre on OpenStreetMap data (OpenFreeMap vector tiles, a Lisette style), not Google Maps. Every marker and action also has a list alternative, and a toggle in the header switches between list and map. Changed 2026-12-05: the map opens only when the reader has turned on Settings > "Use my location on the map" (a device choice, off by default; turning it on asks the phone for permission). Until then the map screen shows the Semnul magnifier mascot with a message and an "Open Settings" button, and no map or list. When it is on, the map opens on the reader's position. Placing an event or a discovery works by searching a place by name (Lisette’s literary places and OpenStreetMap data via Photon, with suggestions while typing. Search starts in Romania and can be expanded worldwide. The map is hidden while searching, with the fan shown while waiting for results. The service receives the typed query and search settings, with no device location), by tapping the map, or by dragging it under the centre pin. Picking a search result or tapping the map centres the pin immediately. The position uses the high-accuracy GPS fix, read only while the map is open.
- Events and discoveries (decided 2026-12-10): they are two different things. An event is announced in advance (cover photo, description, date and time, place, participants, books, optional link). A discovery is a surprise tied to a place and unlocked there; before unlocking only its title, creator and hint are visible. Writers and publications can create both. "Add here" on the map places a discovery; events are made from "Event" in the "+" tab (changed 2026-12-10, replacing the shared type chooser). The discovery button reads "Place on the map" ("Pune pe hartă"), never wording that suggests hiding. Events and discoveries have different markers. On the map's "Discoveries" pill the header toggle shows the markers (map) or the list of what was discovered, newest first; a filter under the pill, on the right, "All" or "Favorites" (and "Created by me" for writers and publications), applies to both while browsing existing discoveries. Hide the filter while choosing a spot for a new discovery. A reader adds a discovery to the favourites with the heart on its page once it is open; only discoveries they unlocked can be favourites. An empty-map note disappears after two seconds.
- Discovery text (decided 2026-12-05): creators write text for the place, or add images or artwork, without approval. To place text from a submitted manuscript they pick one of their own excerpts already published to everyone; its approval covers that exact text, which is copied unchanged. Publication accounts do not unlock discoveries or mark Interested / Going (those belong to people's profiles). Full removal blocks access; it does not delete stored files while retention is undecided.
- The app must use at least three phone sensors/capabilities. See "Android sensors and web boundary" for the proposed set; the final qualifying set depends on competition rules and target devices.

## Confirmed Reading Patterns for Authors (heatmap)
- Confirmed for the competition version on 2026-10-18; previously a deferred experiment. Authors see an aggregated reading-pattern view (heatmap) for each set of pages they shared with beta-readers, showing where readers linger, reread or stop.
- Scope (changed 2026-12-17; was public excerpts only, confirmed 2026-10-18): only pages shared with beta-readers, read in the Text tab of the beta reader. An author is expected to share them with many readers (20 to 30), so the same consents, threshold and report apply. The beta reader has two tabs: Text (first, where reading is recorded with consent) and PDF (the original pages, never recorded). Pages with no text (a scanned PDF) open on the PDF. Public excerpts are read plainly, with no consent question and no recording. Private manuscripts, submitted copies and publisher review sessions are not tracked.
- By default only the author of the shared pages sees their reading patterns. The author may explicitly share the patterns of selected beta shares with chosen publishers, for example alongside a submission (confirmed 2026-10-18). Other readers, public profiles and search never see them.
- Readers explicitly opt in before any reading data is collected; the default is off. They can turn it off later in Settings, which stops future collection.
- Two consent levels, both off by default (confirmed 2026-10-18). Standard: the reader's patterns count only once an excerpt has at least 10 opted-in readers. No threshold: a separate, explicit choice to be included even when few people have read the excerpt; its consent text must say plainly that the author may then be able to tell how that reader read. Below 10 readers, show patterns only from readers who chose the second level, and none if there are none. Never show names, identities or a list of readers, including in patterns shared with publishers.
- Collect only while the reader has the excerpt open in Lisette; no background tracking.
- Signals (confirmed 2026-10-18): reading position and time on each part of the excerpt, rereads and stopping points, plus reading context from the phone's motion sensors (accelerometer/gyroscope) and the ambient noise level from the microphone.
- Microphone use is limited to an on-device noise level. Lisette never records, stores or transmits audio; only a coarse noise level enters the aggregate. The phone asks for microphone permission separately; refusing it does not prevent reading or sharing other reading patterns.
- Signals are reading patterns and reading context, not proof of attention, comprehension or writing quality. Sharing patterns with a publisher is not an audience score. No scores, rankings, comparisons between authors or quality labels.
- What the author sees (confirmed 2026-11-23). Three layers per paragraph, switched by the author: lingering (more time than that reader's usual pace), rereading (share of readers who came back) and stopping (where readers left before the end). One hue from Paper to Burgundy in five steps, with text labels and no numeric scores. Each paragraph is compared only with the rest of the same excerpt, never with other excerpts or authors.
- Paged reading (confirmed 2026-11-23). Excerpts open in a paged reader, not continuous scrolling. Without the camera, a page's time is split between its paragraphs by word count, normalised by that reader's own median pace; medians are used across readers, and each reader counts once per excerpt however many times they open it. A reread is a return to an already-read page or paragraph for at least one second; the stopping point is the last paragraph reached when the reader does not finish. Sessions under five seconds are ignored. Time stops counting when the app is in the background, the screen is off, the phone lies face down, or it lies flat face up with no touch for longer than the page normally takes.
- Front camera gaze (confirmed 2026-11-23, optional). With a separate, explicit, revocable consent, offered only to readers aged 16 or over, the front camera estimates which part of the visible page the reader looks at, refining attribution to a paragraph or a group of lines. Age is self-declared in the camera consent (decided 2026-12-03); the app stores no birth date. Frames and gaze coordinates stay on the device and are discarded; the reader's calibration stays only on the device and is deleted when the reader withdraws camera consent or after 30 days. Only the same per-paragraph totals are stored, with a marker that the session used the camera. No face detected pauses timing. Calibration is per orientation (decided 2026-12-03): on a phone, portrait only, and landscape reading uses word count; on a tablet (shortest side at least 600 dp), portrait and landscape, each stored and expiring separately. The prototype showed the estimate tells text zones apart on one tablet (2026-12-03), so it is being built; tests on more devices, light, glasses and people are still open, and a data protection impact assessment is required before public release.
- Reading context (confirmed 2026-11-23). Noise is measured on the device once per second and reduced to quiet, moderate or loud; motion to still or moving. Both are stored per page, not per session, so the author can see context where readers stopped. The author sees context proportions and can filter the heatmap by context; every filter obeys the 10-reader threshold.
- Retention and opt-out (confirmed 2026-11-23). Sessions are kept for 12 months, then deleted automatically. Opting out stops collection at once; the reader may also choose to delete their earlier sessions. When the excerpt text is edited, unchanged paragraphs keep their data and changed ones start again. Nobody, including the author and publishers, sees who read, a reader list or individual sessions.
- Platforms (confirmed 2026-11-23, clarified 2026-11-30). Reading sessions are recorded only in the phone app; readers on the web are never tracked and are not asked for consent there. The feature is tested on Android only; iPhone runs the same code, with no iPhone-specific handling. Authors can view their heatmaps on Android and on the web.

## Deferred / Maybe Features
- Reader genre preferences on the profile: wanted, but after the core functions work (2026-10-21). Not in the first version.
- Read-aloud with transcription and pace report: dropped (2026-10-18). The microphone is used only for the heatmap's ambient noise level.

## Product Notes (from the original concept, adjusted by confirmed decisions)
- **Pillars**: manuscript hub, community for writers, readers and publishers, personal library, literary map and discoveries.
- **Sensors/capabilities**: see "Android sensors and web boundary" under Consolidated Cross-Module Decisions. In-app manuscript dictation/editing is outside scope.
- **Candidate first-release scope (not a finalized delivery commitment)**: account and profile, manuscript upload with a submitter declaration and device authentication, submission to publishers with status tracker, basic social network, excerpts for public, followers and beta-reader audiences, reviews and ratings, personal library with ISBN scan, author reading-pattern heatmap (confirmed), adaptive reading, literary-event map and location-based discoveries (detailed first-release scope to define).
- **If time allows**: shelf-based recommendations and genre groups. Web submission review is now part of the requested product scope, not automatically an optional extra.
- **Tech** (decided 2026-10-21): React Native with Expo and React Native Web, TypeScript, Supabase (EU region), Open Library for ISBN lookups.
- **Simulated for the demo**: 3–4 fictional publishers with automated replies, test accounts and libraries.

## Confirmed Search Scope
- Provide search across authors, publishers, books/works and literary events, with results separated by category. Other readers are searchable too, and a person can opt out in Settings (decided 2026-12-04); details in Confirmed Discover and Search.
- Book/work results may include unpublished projects that their authors explicitly present publicly, not just published ISBN catalogue entries.
- Search must respect visibility and association rules: do not expose private collections, manuscripts, submission details, contact data, unapproved excerpts, followers-only excerpts to non-followers, beta-reader shares or pending author-publisher relationships.
- Exact ranking, advanced filters and search technology remain design choices; algorithmic recommendations are not implied.

## Confirmed Reporting and Moderation
- People can report accounts, posts, comments, public excerpts, literary events and location-based discoveries, selecting a reason and providing an explanation.
- Provide a restricted administration area for the team to review reports and hide content or suspend accounts when appropriate.
- A report alone does not automatically delete content. Moderation decisions are manual in the first version.
- Moderation is a platform operation, not a legal ruling on authorship, copyright or contractual disputes. Existing manuscript access and visibility rules still apply to moderation tooling; report review does not imply unrestricted administrator browsing of private manuscripts.
- Detailed report reasons, suspension effects, restoration and appeal flows remain design questions.

## Consolidated Cross-Module Decisions

### Blocking
- Blocking hides each account's posts from the other and prevents following, comments and reactions between them. This limits interactions inside Lisette, not information already seen or copied.
- Blocking a publisher prevents new submissions to it but does not automatically withdraw existing submissions. Manage withdrawal separately under the agreed eligibility rules.
- Blocking can be reversed. Restoration of previous follows/reactions is not implied and remains a detailed design choice.

### Event participation and cancellation
- Authors or publishers linked by someone else as event participants must confirm before they appear publicly as participants. The creator's own participation does not require a separate invitation.
- Event creators can modify or cancel events. Notify people marked Maybe or Going in-app when an event changes or is cancelled; delivery and grouping details remain implementation design.
- Cancelled events retain a clearly marked Cancelled page instead of silently disappearing.

### Discovery unlocks and updates
- Initial discovery unlock requires an explicit button action while sufficiently close to the location. No background location tracking is required. Define proximity thresholds and location-quality handling during detailed design.
- Creators can stop new unlocks while preserving previously assigned variants in readers' personal collections.
- Variant updates affect future unlocks, not previously assigned variants. Keep the assigned content version stable; this is distinct from a later decision to remove content completely.
- Provide a separate full-removal action for creators and authorised moderators. After explicit confirmation for creator removal, revoke access to the removed text/images in existing unlocked collections as well as blocking future unlocks. Show an unavailable-content explanation instead of the removed content. This is distinct from stopping new unlocks, which preserves existing collections. Previously captured or externally saved copies cannot be revoked.

### Community editing and access
- An account may have one reaction per post or excerpt, change it or remove it. Use the same reaction set on both content types.
- People can edit or delete their own ordinary posts and comments. Excerpt editing must still respect the exact-text approval policy; existing approvals do not automatically cover revised text. The pending-revision presentation remains to be designed.
- Application content requires authentication on Android and web. Public means visible to other eligible signed-in accounts under the relevant policies, not anonymous browsing. No signed-out public content pages are planned. Necessary sign-in/recovery screens are not public content browsing.
- Work links (2026-11-11): any account (reader, author or publisher) may link a post to any work that is publicly visible to it, for example a reader posting about a book they finished. A private work can never be linked, not even by its owner, so its title does not leak through a post. The link exists only when the poster picks it.
- Shared content base (2026-11-11, agreed by both streams): posts and excerpts share `contents`, created only through database functions, never by direct client inserts. One visibility rule, `can_view_content`, decides who sees any content; each subtype adds its own condition (posts are always public; excerpts add audience and approval in 03.1). A reshare follows the source's visibility for each viewer, so a followers-only excerpt never reaches a non-follower through a reshare. Deleting a post or comment is a soft delete: comments and reactions on it stay stored but are no longer shown.
- Blocking removes existing follows and reactions between the two accounts; unblocking does not restore them.

### Publisher administration and account lifecycle
- A publisher account has a single administering user in the first version: the account's own login. Multi-user publisher teams are deferred.
- Include password recovery, a request to delete the account and personal-data export. Retention rules for submission history and relationships require a separate design decision; these functions do not promise erasure of copies already downloaded outside Lisette.

### Android sensors and web boundary
- Proposed sensor set (updated 2026-10-18): camera ISBN scanning, location-based discovery unlocks, ambient-light reading adaptation, motion sensors (accelerometer/gyroscope) and microphone noise level for the reading-pattern heatmap, plus optional front-camera gaze estimation for the heatmap after a successful prototype (2026-11-23). At least three must qualify under the assessment rules and work on the test devices.
- Biometric protection is also included, with the agreed phone PIN/password fallback for manuscript upload confirmation and local private-manuscript unlock. It is additional to the sensor set above, not deferred.
- Web supports library management, map viewing and viewing already unlocked discoveries. ISBN camera scanning and initial discovery unlock are Android-only in the first version. Other agreed web functions, including manuscript management and review, remain in scope.

## Acceptance criteria
The delivery plan maps each criterion to a task.

| ID | Observable acceptance condition |
|---|---|
| AC-01 | Choosing Romanian or English persists and can be changed; manuscript-language eligibility is independent. |
| AC-02 | Reader activation of author features retains the same account/library; no identity document is requested. |
| AC-03 | An unapproved publisher cannot receive a direct or competition submission. |
| AC-04 | Authors can preview the selected PDF read-only before sending; uploading a revised manuscript cannot change an already submitted version. |
| AC-05 | A multi-recipient submission validates and displays each recipient's requirements, restrictions and contact disclosure. |
| AC-06 | Missing email, phone, required materials or accepted declaration prevents a submission from being accepted. |
| AC-07 | Selection without a short evaluation fails; selection of one submission does not close others. |
| AC-08 | On hold is visible to the author, permits reading, blocks downloads and remains eligible for author withdrawal. |
| AC-09 | Withdrawn/rejected submissions retain history but deny further manuscript/material access, including a previously obtained retrieval reference. |
| AC-10 | Ending one submission's restrictions does not waive another applicable submission's required approval. |
| AC-11 | An excerpt requiring approval stays private until all required approvals cover its exact text; edits do not inherit approval. |
| AC-12 | Private manuscript/contact/evaluation data never appears in public profiles, search, reshares or work pages. |
| AC-13 | Posts and excerpts support the agreed shared reaction set, comments and attributed public reshares. |
| AC-14 | Content appears on a work page through the posting person's explicit work association, not automatic inference. |
| AC-15 | Scanning/saving a book keeps its library entry private unless explicitly shared; connected events accurately identify the relationship. |
| AC-16 | A publisher-author relationship remains non-public until confirmed by that author. |
| AC-17 | Event discovery includes unfollowed accounts and supports the followed filter; Going does not create a booking. |
| AC-18 | A locked discovery preview does not expose variant content; repeat unlocks retain the same assigned variant. |
| AC-19 | After initial unlock, the collection presents the assigned variant without requiring the reader to remain at the location. |
| AC-20 | Confirmed manuscript events create in-app and email notifications without exposing private data in public views. |
| AC-21 | Reporting queues manual review and does not automatically remove content. |
| AC-22 | Android phone and tablet layouts support the core flows; no manuscript-content editor is presented on Android or web. |
| AC-23 | No reading data is collected from a reader who has not opted in; an author, and any publisher the author shares with, sees standard-consent patterns only once 10 readers opted in, sees below-threshold patterns only from readers who chose the no-threshold level, and never sees names; no audio is recorded; private manuscripts are never tracked. |
| AC-24 | A followers-only excerpt is invisible to non-followers, including in search and reshares; a beta-reader sees only the pages shared with them; a required publisher approval applies to every audience. |
| AC-25 | A reader has at most one rating and one review per book/work and can edit or delete them; reviews can be reported. |
| AC-26 | Following an author produces an in-app notice when that author publishes a new excerpt visible to the follower or adds a publication. |
| AC-27 | The author sees whether the publisher opened the manuscript, never when; the publisher’s inbox shows Unopened/Opened. Opening does not change the status. |

## Open product questions
- No outstanding approval remains for discovery removal: stopping unlocks preserves existing access; full removal revokes it. Detailed recovery/retention implementation still needs design.
- Detailed association management for books, profiles and events; post-selection sharing-policy changes; submission-history retention and account-deletion effects. Resolve these at the affected feature’s decision gate; they do not block the bilingual shell or PDF compatibility work.
- Final delivery sequence, technology selection and validation on actual Android phones/tablets. Sensor roles and web-only/Android-only boundaries are now agreed.
- Remaining implementation design: file and text limits, validation rules, error states, reaction labels/icons, location thresholds, notification delivery and deletion/editing presentation. These are not all separate product-approval questions.

## Planning boundary
The approved functional baseline supports implementation planning. Record new functional decisions here and keep technical contracts and sequenced tasks in the delivery plans. Resolve remaining questions at the affected feature’s decision gate; do not restart discovery for settled areas. Unanswered questions and technical proposals are not approved product decisions.

## Technical delivery proposal
See `../superpowers/plans/2026-10-17-lisette-delivery.md` and the module plans it links. React Native with Expo and React Native Web (TypeScript) and Supabase (Postgres, Auth, Storage, Edge Functions) are approved (2026-10-21); the plans are approved for implementation. Database layout: `../superpowers/specs/2026-10-21-lisette-database-design.md`.

### Text format and images (2026-11-22)
- Posts and excerpts use HTML with p, br, strong, em, u, s, blockquote, ul, ol, li, h3 and a; the app renders it natively. Limits are 3,000 and 10,000 visible characters, and raw HTML is capped at three times the applicable limit.
- A post, excerpt, synopsis or page share has at most one image (page shares decided 2026-11-22). Changing an excerpt image creates a new text version requiring fresh approval.

**Literary announcement entries (2026-12-16).** One final entry per writer and announcement can include several works, with a separate capacity and optional length bounds for each accepted creation type. Works cannot be added or replaced after sending. Present only the requested identity and contact fields from the account; missing required values must be completed before sending. A pen-name-only entry has no profile link. Requesting the name includes the writer’s profile link. The publication receives an organized entry and can contact the writer outside the app.
