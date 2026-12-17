# Test accounts (local only)

`supabase/seed.sql` creates these accounts. `supabase db reset` loads it, so they come back after every reset. They exist only in the local stack. Never load the seed into a hosted database (see `01-database-local-development.md`).

Password for every account: `parola_test`

| Role | Email | Name | What it can do |
|---|---|---|---|
| Normal user (reader) | `cititor@lisette.local` | Mihai Dobre | Person account, author profile off. Feed, library, reactions. |
| Writer | `scriitor@lisette.local` | Ana Popescu | Person account, author profile on, phone `+40712345678` already set, so it can create works, upload manuscripts and submit. |
| Publication | `editura@lisette.local` | Editura Pagina Albă | Approved publishing house with two open calls. |

The seed has two more approved publications for testing the other kinds: `revista@lisette.local` (literary magazine, one closed call and one draft) and `editor@lisette.local` (independent editor, one open call). Same password.

The writer starts with the works listed under Book page below and no manuscript files: upload those in the app.

The writer has two portfolio entries and one pending request from `editura@lisette.local` to list her among its authors; she answers it on her profile. Nobody follows anybody yet: follow from a profile or a post.

## Book page (04.2)

Ana owns the public books **Grădina dintre pagini** and **Orașul de hârtie**, the public unpublished project **Casa de la capătul verii**, and the private project **Caiet privat**. The catalogue book **Povești de seară** has a plain-text author. Editura Pagina Albă has confirmed links to the two books and the catalogue book. Ana has a public post linked to the first book. No manuscript files are seeded.

The reader has a review and rating on „Grădina dintre pagini”; the writer owns that book and cannot review it.

Four additional readers, `cititor2@lisette.local` through `cititor5@lisette.local` (password `parola_test`), provide ratings for the statistics fixture.

## Demo content (`supabase/seed-demo.sql`)

`supabase db reset` also loads `supabase/seed-demo.sql`, which shows the app with content in it. The password is `parola_test`. Books, calls, publications, events and discoveries have public-domain paintings as pictures: after a reset run `npm run seed:images` to upload them to the local storage (they are in `supabase/seed-images`). Avatars are not seeded.

| Account | Email | What it has |
|---|---|---|
| Irina Vasilescu (writer) | `irina@lisette.local` | Bio and links, the book „Gara de la miezul nopții”, two posts, a discovery in Cluj, a workshop event. |
| Matei Rusu (writer) | `matei@lisette.local` | Poet from Iași, the book „Lumina de după”, two posts, a discovery in Iași. |
| Sofia Dragomir (writer) | `sofia@lisette.local` | Science fiction, the book „Stația din Deltă”, two posts, a discovery in the Delta. |
| Cezar Lungu (writer) | `cezar@lisette.local` | Essayist, the book „Cărți citite târziu”, two posts, a discovery in Brașov. |
| Editura Meridian | `meridian@lisette.local` | Contest „Premiul Meridian pentru debut în proză” (three prizes), a discovery and a book launch event. |
| Revista Lanterna | `lanterna@lisette.local` | Poetry contest „Lanterna”, a discovery and a poetry evening event. |
| Editura Cartea de Nisip | `nisip@lisette.local` | Open call for non-fiction (paid per manuscript, no closing date), a discovery and a book fair event. |
| Mara Enache, editor independent | `mara@lisette.local` | Short prose contest „Prima pagină” (prizes in euro), a discovery in Timișoara. |

The eight demo posts have reactions (love, okay, dislike) and 12 comments, some with replies. The test readers `cititor@lisette.local` and `cititor2@lisette.local` follow Irina, Matei, Sofia and Editura Meridian, so Home shows their posts.

**Demo discovery:** "Descoperire demo" (by Irina Vasilescu, in central Bucharest) opens from anywhere, so any reader can show the unlock and the reveal without being at the place. Every other discovery still needs the phone to be within 100 m. Mihai Dobre has it in his collection, and every reader sees it locked each time it is opened, so the unlock and the reveal can be shown again and again.
