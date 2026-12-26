# Morning Devotional workflow (Thursdays)

Every Thursday episode (6am MST, pre-recorded, not live) becomes a devotional page. Claude drafts it, Ryan approves it, then it is published.
Friday Deep Dives and restreams are skipped.

## Skipped episodes
Episodes Ryan chose not to turn into devotionals. They count as done when finding the new episode.
- Christmas season 2026: Ryan said to skip the Christmas-themed episodes (about 8 after #156). These are Scripture readings and songs with no spoken exhortation or prayer. Get each new episode's transcript as usual. If it has no spoken exhortation, skip it and add its number here. Start drafting again with the first episode that returns to the old format (a spoken exhortation, usually with a closing prayer), then delete this bullet.
- Skipped: 157, 158, 159, 160 (video taken down, audio unusable), 161, 162, 163

## 1. Find the new episode
- The GitHub Action (`.github/workflows/update-content.yml`) adds new YouTube episodes to `src/data/episodes.json` every 2 hours. `git pull` first.
- The new episode is the highest `number` in `episodes.json` with no file in `src/data/devotionals/` and not on the skipped list above.
- If it is a Friday Deep Dive or a restream, stop.

## 2. Transcript (YouTube captions, no browser)
- The episode's `youtubeId` is in `episodes.json`.
- Get its captions through the uploadinator cloud runner, which holds WCR's YouTube key:
  1. Attach `KingZonga007/uploadinator` with add_repo (push access) and clone it.
  2. Commit `requests/<YYYYMMDD-HHMM>-transcript.json` containing `{"command": "transcript", "video": "<youtubeId>"}` and push to main.
  3. Within about 2 minutes the `command` workflow writes `requests/results/<same name>.json`. `git pull` until it appears (check every 30 seconds, up to 10 minutes).
  4. `result.text` is the transcript; `result.lines` has `{t, text}` with `t` in seconds. `[music]` and `[singing]` mark the songs.
- Auto captions appear a few hours after the video posts. If the result says there are no English captions, wait 60 minutes and try again (up to 3 times).
- Speaker: leave `speaker` null unless the transcript names who is speaking. Ryan picks it when he approves.

## 3. Write the draft
- Format the devotional:
  - `opening`: the first scripture read, as an ESV reference.
  - `exhortation`: light cleanup only. Remove filler and false starts, fix references, and keep the speaker's voice. Paraphrase quotes from TV, film or books instead of copying them. Remove the names of private people.
  - `prayer`: the closing prayer, also with light cleanup.
  - `closing`: the closing scripture.
  - `title`: from the message, not the song. Do not reuse an existing title.
  - `summary`: one or two sentences.
  - `speaker`: "Ryan Baird" or "Jonathan Baird".
- Save the batch JSON and run `python3 scripts/add-devotional.py batch.json`. The status defaults to `draft`.
- Run `npm run build && python3 scripts/adgrants-audit.py`, then commit and push.
- The draft preview is `https://westcoastrevival.org/devotionals/draft/<draftKey>/`. It is noindex and not in the sitemap.

## 4. Ask Ryan
- Send Ryan the full draft in the message, so he can review it on his phone: title, summary, opening reference, exhortation, prayer, closing reference, and the preview link.
- Ask him to approve, send edits, and say who spoke (Ryan or Jon) if `speaker` is null. Send a push notification: "Devotional #N draft ready: <title>."
- Make the edits he asks for, push, and send the changed text back for approval. Re-running the script keeps the same `draftKey`.

## 5. Publish (only after Ryan approves)
- Set `"status": "published"` in `src/data/devotionals/<n>.json`, delete the `episode` key if present, build, audit, commit and push.
- The page goes live at `/devotionals/<opening-reference>-<title>/`. The old `/worship-is-warfare/` URL redirects to it automatically (`scripts/redirects.mjs`).

## Rules
- ESV text is fetched live from `/api/esv` and is never stored in the repo.
- Copy rules: tight, no em dashes, minimal flourishes.
