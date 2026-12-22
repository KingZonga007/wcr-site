# West Coast Revival website

Operations overview (what runs where, how to ask for things): [docs/operations.md](docs/operations.md).

Static Astro site. Content lives in files:

- `content/songs.csv`: master song list (source). Run `python3 scripts/build_songs.py content/songs.csv src/data/songs.json` after editing.
- `src/data/songs.json`: one entry per song (charts, lyrics, story, links).
- `src/data/episodes.json`: Worship Is Warfare episodes (to be generated from the podcast feed and YouTube).
- `public/img/`: optimized photos. `public/charts/`: chart PDFs (to come).

Deploys on Netlify from the main branch. Design spec: see the WCR Website Design Spec doc.

## Chord chart rules (from Ryan)

- Every song gets two core charts: recording key and congregational key.
- A PDF marked both "Congregation" and "Recording" goes on both buttons. A PDF marked neither also goes on both buttons.
- A PDF with "Capo" in its file name or title goes in `charts.extras` as a guitar chart, labeled "Guitar chart (KEY, capo N)".
- Anything from SongSelect: remove the SongSelect logo and the CCLI song number, CCLI license number and "For use solely with SongSelect" lines. Keep the copyright line. Use `scripts/transpose_chart.py IN OUT KEY KEY --clean`.
- New keys: `scripts/transpose_chart.py IN OUT FROM TO --clean` keeps the original layout. No approval needed: publish transposed charts directly.
- Files live in `public/charts/` as `<slug>-<KEY>.pdf` (guitar: `<slug>-<KEY>-capo-<N>.pdf`).
- Chart-only arrangements (no recording planned, e.g. the Christmas hymns): add `"chartOnly": true` with `"unreleased": true`. Pages say "Simple arrangement" and skip the recordings row. Christmas hymn order lives in `src/lib/christmas.js`.
- Unreleased songs: set `"unreleased": true` and `"source": "manual"` in songs.json. Charts are downloadable; listen buttons show "coming soon" until the release script finds the song.
- Featured order (Songs page default view and the home page's first six) is `src/data/featured.json`.
- When the recording and congregational charts are the same file, the page shows only the congregational card. Ryan says when a recording key differs.
- Alternate arrangements go in `charts.extras` with a `description`; they show as cards under "Alternate arrangements". A chart that changes key gets `"modulatesTo": "D"`.
- WCR copyright (every upload): songs with Publisher = WCR on the WCR Master Song List get `"wcrCopyrightYear"` (year of first release; unreleased songs use the current year). SGM songs and covers (e.g. Solid Rock) do not. After adding or replacing charts, run `python3 scripts/stamp-charts.py`. It adds "© YEAR West Coast Revival Music (ASCAP). Administered worldwide by Songtrust. All rights reserved." to any WCR chart missing it, replacing a short "© YEAR West Coast Revival Music" line in place. `--check` reports without changing anything. Song pages show the same line automatically.

## Worship Is Warfare devotionals

Each episode becomes a devotional page: opening scripture, exhortation, prayer, closing scripture, then the video.

- Data: `src/data/devotionals/<number>.json` with `status` (`draft` or `published`), `draftKey`, `title` (from the message, not the song), `speaker`, `opening`, `closing`, `summary`, `exhortation` (paragraphs), `prayer` (paragraphs).
- Drafts render at `/devotionals/draft/<draftKey>/` (noindex, not in the sitemap). Published devotionals replace the episode page at `/devotionals/<reference>-<title>/` (old `/worship-is-warfare/<slug>/` URLs 301 there via `scripts/redirects.mjs`). The H1 shows the opening reference above the title.
- Scripture text loads live from the ESV API through `netlify/functions/esv.mjs` (`/api/esv`, key in Netlify env `ESV_API_KEY`). Nothing is stored, so the site-wide 500-verse cap does not apply to devotionals.
- Editing rules (from Ryan): light cleanup only. Keep the speaker's words and voice; fix transcription errors, drop filler and repeats, add paragraphs. Byline is whoever gave the exhortation (Ryan Baird or Jonathan Baird). Skip Friday Deep Dives and restreams.
- New episodes: draft, send Ryan the draft link, publish on his approval. The backfill of past episodes was approved after a 5-episode spot-check.
- An episode is added to `src/data/episodes.json` only when its devotional is ready, so no thin episode pages go live.

## Email list

Build spec: `docs/emailer-v1-spec.md`. Status and history: `docs/emailer-handoff.md`. Code: `netlify/functions/` (endpoints and schedules), `email/lib/` (shared logic), `scripts/email/` (detection steps and local tools). Content: `emails/`.

How it runs (all on Netlify, no GitHub Actions):

- `/api/subscribe`, `/api/confirm`, `/api/unsubscribe`, `/api/email-webhook`: Netlify Functions.
- `email-run`: scheduled every 15 minutes. Sends, in priority order, confirmations that waited for budget, welcome steps, release emails, episode and video emails, the Saturday digest, then regular campaigns (`email/lib/runner.mjs`).
- `email-backup`: Mondays 6:07am Arizona, emails a CSV of the list to info@.
- Database: Supabase project `wcr-email` (free plan, East US), signed in with GitHub (KingZonga007). Schema: `db/schema.sql` (run in the Supabase SQL editor).
- Sending: Resend, domain `mail.westcoastrevival.org`.
- Email files are bundled into the functions, so **editing anything in `emails/` needs a deploy** (batch edits into one push).

Daily limit (Resend free plan, 100 a day): every send counts against `DAILY_SEND_LIMIT` (90) over 24 hours (`email/lib/budget.mjs`). Lower-priority email stops while 10 sends are left, so signups always get their confirmation and welcome emails. Campaigns that hit the limit stay `sending` and continue on later runs. When the active list passes about 240, a campaign takes more than 3 days: upgrade to Resend Pro ($20/month) and raise `DAILY_SEND_LIMIT`. Each run logs a summary to the `events` table (`type = 'run'`).

Netlify environment variables: `EMAIL_DATABASE_URL` (Supabase transaction pooler string, port 6543, no password), `DB_PASSWORD`, `EMAIL_API_KEY` (Resend, sending access), `WEBHOOK_SECRET` (Resend webhook `whsec_...`), `TOKEN_SECRET` (signs confirm and unsubscribe links; never change it), `TEST_RECIPIENTS`, `SITE_URL`. Optional: `DAILY_SEND_LIMIT`, `BACKUP_TO`. `DATABASE_URL` (from Nov 10) is unused.

Tests: `npm run test:email` (real Postgres in-process, Resend and YouTube faked). Run before any push that touches the emailer.

Admin: use the Supabase dashboard's SQL editor (no one needs the database password locally).

```sql
select status, count(*) from subscribers group by status;
select unnest(tags) tag, count(*) from subscribers where status = 'active' group by tag;
select count(*) sent_last_24h from events where type = 'sent' and created_at > now() - interval '24 hours';
select id, kind, status, sent_count, send_at from campaigns order by send_at desc limit 10;
select created_at, data->>'summary' from events where type = 'run' order by created_at desc limit 10;
update campaigns set status = 'canceled' where id = '<campaign file name>';   -- cancel
delete from sends where subscriber_id = (select id from subscribers where email = lower('x@y.com'));
delete from events where subscriber_id = (select id from subscribers where email = lower('x@y.com'));
delete from subscribers where email = lower('x@y.com');                        -- delete on request
```

The scripts in `scripts/email/` (`stats`, `send-test`, `preview`, `new-release`, ...) still work locally with the variables above set.

### Writing an email

Plain Markdown plus a few extras. `emails/examples/formatting-example.md` shows every option.

```markdown
---
subject: "New single: Solid Rock"
preheader: "Free chord charts in two keys"
eyebrow: "New music"                 # small label above the body
hero: /img/email/band.jpg            # full-width photo at the top (optional)
hero_alt: "West Coast Revival live"
hero_link: https://westcoastrevival.org/songs
segment: test                        # all | musician | wiw_reminders | wiw_digest | chart_waitlist | test
send_at: 2026-12-01T09:00:00-07:00
---
Paragraphs, **bold**, *italics*, [links](https://westcoastrevival.org), ## headings, lists, ---

[![Alt text](/img/email/wiw-live.jpg)](https://westcoastrevival.org/devotionals)
![Portrait](/img/email/brothers.jpg "medium")     # or "small"; default is full width

[Get the charts](https://westcoastrevival.org/songs){button}   # one line: centered button
[Watch live](https://...){button}                               # 2+ lines in a row: button grid
[Listen](https://...){button}

::: note
A dark panel: headings, text, links and buttons all work inside.
:::

::: verse
Scripture, centered in italics.
:::
```

Photos for email must be JPGs in `public/img/email/` (Outlook can't show .webp): `python3 scripts/email/prep_image.py public/img/band-best-1600.webp band`. Preview before sending: `node scripts/email/preview.mjs <file.md> --screenshot` (writes HTML, text and PNGs to a temp folder and prints the paths).

### Automatic emails

The scheduled `email-run` function detects and sends these on its own (`scripts/email/send-triggered.mjs`). Wording lives in `emails/templates/`.

Only aired videos go out. The YouTube channel feed lists scheduled livestreams early, so `update-content` adds an episode to `episodes.json` only once the YouTube Data API says the stream has ended (dated the day it aired), and `email-run` checks the same API before any episode or video email. Both read aired status from uploadinator's public `state/aired.json` (the channel's 50 newest uploads, refreshed hourly by its tick with WCR's own YouTube login), or from the YouTube Data API instead if `YOUTUBE_API_KEY` is set (none is set as of Dec 22, 2026). If the file is unreachable or more than 6 hours old, or the API fails, nothing new is added or sent, and the `update-content` run fails so GitHub emails Ryan. Code: `src/lib/youtube-status.mjs`, tests: `npm run test:episodes`.

- **Morning Devotional episode** (`wiw-episode.md`): once a new episode in `src/data/episodes.json` has its replay up on YouTube, to "Remind me" subscribers (`wiw_reminders`). Waits while a stream is upcoming or live.
- **Weekly digest** (`wiw-digest.md`): Saturdays after 7:30am Arizona time, the week's episodes, to everyone else.
- **New video** (`new-video.md`): music and lyric videos (title says "Official Video", "Lyric Video", "Lyrics", "Music Video" or "Visualizer"), to everyone. Shorts are skipped.

Only episodes and videos from the last few days are considered, so nothing old is ever emailed. Each is recorded in the `campaigns` table, so it's sent once. `--dry-run` prints what it would do.

### Release campaigns

5 emails at R-10, R-6, R-2, release day and R+5 (Arizona time), all subscribers:

```bash
python3 scripts/email/prep_image.py path/to/cover-art.jpg solid-rock
node scripts/email/new-release.mjs --slug solid-rock --title "Solid Rock" --date 2026-12-05 --cover /img/email/solid-rock.jpg --presave https://...
```

This drafts 5 files in `emails/campaigns/` from `emails/templates/release/`. Fill every `[WRITE: ...]` slot (nothing with a slot left will send), preview, send a `segment: test` copy, then push once. From R-10 through R+5 everything else is quiet: episode emails and the digest are skipped, video alerts are held until R+6 (the released song's own video is skipped). Release emails ignore the one-per-3-days limit but count toward it, so avoid scheduling other campaigns that week.

Old Netlify Forms signups: there was only one (Ryan's own test, Nov 12), so no import was run. `scripts/email/import-netlify-forms.mjs` remains for reference.
