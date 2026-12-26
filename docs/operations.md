# WCR operations: what runs where

The one page to read first. Any Claude session (phone, web, scheduled) can run WCR work from
here. Updated Nov 28, 2026.

## How Ryan asks for things

Say it in any Claude chat, from any device. Claude commits the change or a request file, and
the cloud does the rest.

| Ryan says | What Claude does |
| --- | --- |
| "upload" plus a start date | Commits an `upload` request to uploadinator (Shorts from the WCR Shorts Drive folder, one a day), then sets each Related video in YouTube Studio and commits `mark-related` |
| "run comments" or "run a tick" | Commits a `tick` request to uploadinator |
| "status of the Shorts" | Commits a `status` request and reads the result |
| A site change | Edits wcr-site and pushes once (see the deploy budget in CLAUDE.md) |
| Approves a devotional draft | The Thursday draft session publishes it |
| Approves review items by number | The Monday review session makes those changes |

## Repos

| Repo | Visibility | Holds |
| --- | --- | --- |
| KingZonga007/wcr-site | Public | The website (Netlify), the email list code, the content workflow, review process docs, the expert agents |
| KingZonga007/uploadinator | Public | Shorts upload, Meta scheduling, Instagram, comment replies, Facebook devotional posts, transcripts, analytics pulls. State in `state/` |
| KingZonga007/wcr-private | Private | Weekly review data: snapshots, reports, metrics, log, agent notes |

Public repos never get secrets, subscriber data, spend, traffic or search data.

## Cloud jobs

| Job | Where | When |
| --- | --- | --- |
| Site deploy | Netlify, on push to wcr-site main | Each push (15 credits; about 2 a day max) |
| New releases and episodes (aired only, checked against uploadinator `state/aired.json`), ESV text | wcr-site GitHub Action `update-content` | Every 2 hours |
| Email sends (welcome, campaigns) | Netlify scheduled function `email-run` | Every 15 minutes |
| Email list backup to info@ | Netlify scheduled function `email-backup` | Mondays |
| Meta scheduling, Instagram at post time, devotional posts (hourly), comment replies (every 2 hours), move finished Shorts to Posted | uploadinator GitHub Action `tick` | Every 10 minutes |
| Facebook/Instagram comments: like positive Facebook comments, hide spam, flag questions/prayer requests/negatives, queue the rest to the private Drive file "WCR Meta comment queue.json" | uploadinator GitHub Action `tick` (meta_engage.py) | Every 2 hours |
| Personalized replies to queued Facebook/Instagram comments, flagged items sent to Ryan | Scheduled task "WCR Meta comment replies" (Claude, cloud) | Every 2 hours, 7am to 9pm AZ |
| Invite people who reacted to Page posts: checks Meta Business Suite, tells Ryan how many can be invited and the Automatic Invitations status, sends the bulk invite only on his yes | Scheduled task "WCR weekly Facebook invites" (built-in browser on Ryan's computer) | Mondays 10:41am AZ |
| Requests (upload, mark-related, mark-meta, status, check, tick, transcript, analytics, meta-collect, meta-reply, meta-insights, meta-token) | uploadinator GitHub Action `command` | When a `requests/*.json` file is pushed |

Request formats: uploadinator `requests/README.md`. Failures email Ryan through GitHub.

## Scheduled Claude tasks

| Task | When (Arizona) | Needs Ryan's Mac? |
| --- | --- | --- |
| Morning Devotional draft | Day after the Thursday 6am episode (pre-recorded) | No. Transcript from YouTube captions. Full text goes to Ryan for approval |
| Episode recap | Tue, Thu, Fri 1:47pm | No |
| Platform research (YouTube, Google Ads, Meta, APIs, paid resources; feeds the review) | Mon 5:37am | No. Web research only; reading paid sources after a subscription needs the built-in browser |
| Ad Grants eligibility watch (policy and eligibility after the chart email step) | Daily | No. Gmail and GA4 from the cloud |
| Weekly growth review (Ad Grants changes applied on its own; paid account recommend-only) | Mon 10:13am | Yes, for Google Ads in the built-in browser. GA4, Search Console, Meta and Gmail come from the cloud |
| Comment likes and hearts | Every 4 hours | Yes, Chrome (YouTube has no API for hearts) |
| H, J, K campaign check | Daily 12:23pm, until Dec 21 | Yes, Google Ads in the built-in browser |

## Where things live

| Thing | Place |
| --- | --- |
| New Shorts | Google Drive folder "WCR Shorts"; finished ones move to its "Posted" subfolder |
| Analytics pulls | Google Drive "WCR Reports" folder, file "WCR analytics (latest).json" |
| Upload log, comment state, timers | uploadinator `state/` |
| Review history | wcr-private `growth-review/` |
| Platform research, playbook, paid resources | wcr-private `research/` |
| Songs master list | Google Sheet "West Coast Revival (WCR) Master Song List" |
| Keys | GitHub secrets (uploadinator), Netlify environment variables (wcr-site), Google Cloud project "WCR Automation". No `YOUTUBE_API_KEY`: aired status comes from uploadinator `state/aired.json` |

## New-song promo band (Dec 21, 2026)

`SITE.promo` in `src/lib/site.js` drives a dated band on the home page, a pre-save button on the
song page and one on the links page. Pre-save shows from `from` to the day before `release`;
"Out now" shows from `release` to `to` (Arizona days). The browser switches them on time
(`window.wcrDated` in `Base.astro`), so no deploy is needed on those dates. For the next song,
change `SITE.promo` and add `public/img/<slug>-plate-1600.webp`, `-plate-800.webp` and
`-cover-320.webp`. Release listings (newest song, updates, listen links) still update on their
own through `update-content`.

## Listen pages

`/listen/<slug>/` is the one link to share for a new song: cover, pre-save until release, platform
links after (from `update-content`; "Listen now" until it finds them), free charts and the email
signup. Add the song to `SITE.listen` in `src/lib/site.js` and `public/img/<slug>-cover-640.webp`,
`-cover-640.jpg` and `-plate-1600.webp`. Unlisted: kept out of search and the sitemap, so the song
page stays the search page.

## Still on the Mac

Live stream (OBS), video editing (CapCut, also on the phone), lyric video renders, Reservinator,
and the browser-only steps above. Keep the Mac plugged in and the Claude app open so those
tasks can reach it.

## Timer for the uploadinator tick (Dec 5, 2026)

GitHub's own schedule for `tick.yml` was starting it only every 8 to 12 hours. Google Cloud Scheduler job
`wcr-uploadinator-tick` (project WCR Automation, us-central1, every 10 minutes UTC) now starts it through
GitHub's workflow_dispatch API, using the fine-grained key "WCR Cloud Scheduler tick" (uploadinator only,
Actions read and write, no expiry). GitHub's schedule stays as a backup; the workflow's concurrency group
keeps runs from overlapping. If ticks stop, check the job's "Status of last execution" in Cloud Scheduler.
