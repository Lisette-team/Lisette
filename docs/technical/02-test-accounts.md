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
