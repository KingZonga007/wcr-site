# Weekly growth review

Three expert agents review the website and both Google Ads accounts every week. Since
Dec 11, 2026 the review runs in two modes (Ryan's rules, in his words: "Immediately implement
whatever you find and alert me if there's anything concerning"):

| Area | Mode | Who decides |
|---|---|---|
| Ad Grants account 138-524-5456 | **Autonomous.** Implement every change that passes the guardrails below in the same run, then report what changed. | The review. Ryan is told, not asked. |
| Public content (any visible text or new page on the website, emails, social posts, anything sent to people) | **Ask first.** | Ryan approves each item. |
| Site technical work with no visible wording change (tracking, structured data, speed, redirects, internal plumbing) | **Autonomous**, within the deploy budget in CLAUDE.md. | The review. |
| Paid account 598-133-4788 | **Recommend only.** Real money. | Ryan decides each item. |

| Agent | Profile | Looks at |
|---|---|---|
| Site visibility | .claude/agents/site-visibility.md | Search visibility, speed, structured data, Ad Grants landing-page quality, new site content to turn into keywords |
| Ad Grants compliance | .claude/agents/adgrants-compliance.md | Program rules, account health, the chart email step's effect on eligibility |
| Ads strategist | .claude/agents/ads-strategist.md | Ad Grants plan and changes to make now; paid account recommendations |

## Goals (in order)

Ad Grants:
1. **Email subscribers.** GA4 `generate_lead` (fired with `sign_up`, `chart_signup`,
   `reminder_signup`). Most come from the chart email step (`chart_signup`, source
   `chart-gate:<song>`). Report signups per week, signups per 100 Ad Grants clicks, and the
   share of `chart_gate_view` that turn into `chart_signup`.
2. **YouTube and Spotify plays.** GA4 `outbound_listen` with `platform` (youtube, spotify,
   apple_music, apple_podcasts). Every link to those hosts fires it, with or without
   `data-out`. Plays themselves are not visible to GA4; see "Measurement backlog".
3. Keep the account eligible: 5% monthly CTR and every other program rule.
4. Use more of the $329/day grant, but never by trading away goals 1 to 3.

Paid account: grow viewers who watch and come back, not subscriber counts. Report watch time,
average view duration, engaged views and returning viewers next to cost per subscriber
(Ryan always wants cost per subscriber shown). Recommend moving budget toward what earns
watch time.

## Autonomous rules for the Ad Grants account

Do without asking: keywords (add, pause, match type, negatives), ad groups and campaigns
(create, split, pause, budgets between campaigns under the $329/day cap), bidding and
conversion goal settings, assets (sitelinks, callouts, structured snippets), automated rules,
geo and schedule settings, Recommendations (apply or dismiss), and responsive search ad text
that only restates wording already live on the landing page.

Guardrails (a change that breaks one is not made; report it instead):
- Every Ad Grants rule in .claude/agents/adgrants-compliance.md stays at Pass. Show the
  projected month CTR after the week's changes; never push it under 5%.
- Landing pages are on westcoastrevival.org and match the keyword.
- New keywords come from site content (song pages, hymn titles, devotional passages,
  /christmas and other seasonal pages), converting search terms, or a best practice found
  online and checked against Google's own pages. Name the source in the log.
- Learning periods: the strategist's conflict check still runs. Do not restart a campaign's
  learning period without a reason that beats waiting. Test bigger ideas in a new ad group or
  campaign instead of reworking one that is improving.
- Every change is logged in `../wcr-private/growth-review/log.md` with before, after,
  the reason, the hypothesis and review date, and how to undo it.
- Never touch the paid account, billing or account access.
- Ad text that adds a claim not already on the site, or any new site wording, goes to Ryan.

Report anything concerning at the top of the report: a policy flag, a disapproved ad, an
eligibility or CTR risk, conversions that stopped recording, or spend that dropped sharply.

## The chart email step (live Dec 11, 2026)

Every chord chart download asks for an email first (src/components/ChartGate.astro).
Signing up unlocks every chart in that browser at once and starts the download; the
confirmation email follows. Song pages keep their lyrics and notes visible, so landing pages
keep their content. Ad Grants' website policy (support.google.com/nonprofits/answer/1657899,
read Dec 11) does not mention sign-up steps, but the program can suspend accounts without
notice, so watch closely:
- Daily: the "WCR Ad Grants eligibility watch" routine (Gmail + GA4, no Mac).
- Weekly: the compliance agent scores "Chart email step" (Pass / At risk) from account
  notifications, ad and keyword policy status, landing-page experience and Quality Score on
  song-page keywords, and google / cpc sessions.
- To turn it off: set `GATE_ON = false` in src/components/ChartGate.astro, build, audit,
  push once. Downloads go back to direct links; nothing else changes.

Conversions: with the step on, a chart download follows a signup, so one person can count as
both `generate_lead` and `chart_download`. In the first run after Dec 11, check Goals >
Conversions: make the email signup (`generate_lead`) primary and decide whether
`chart_download` stays primary (more signal for Maximize conversions) or becomes secondary
(cleaner optimization for signups). Log the choice as a hypothesis.

## Measurement backlog (build in autonomous runs, no public wording involved)

1. YouTube Analytics in the uploadinator `analytics` command: views and watch time by traffic
   source, with external views from westcoastrevival.org and Google Search, and the paid
   account's advertising traffic (watch time, average view duration, subscribers gained).
   Data to the private Drive file only. This is how plays from the site and watch time from
   paid campaigns get measured.
2. Spotify: no public API for plays. Read Spotify for Artists (source of streams, "Your
   profile and catalog" vs other) when Ryan's account is reachable; otherwise use
   `outbound_listen` spotify clicks as the proxy.
3. GA4 key events: confirm `generate_lead` and `outbound_listen` are key events and imported
   into the Ad Grants account.

## Cloud and the Mac

GA4, Search Console, Meta, YouTube and Gmail work from the cloud. Google Ads still needs the
built-in browser on Ryan's Mac (Claude desktop app open), because no Google Ads API access is
set up. The cloud fix is the Google Ads API through uploadinator: a developer token from a
Google Ads manager account linked to both accounts, plus the `adwords` OAuth scope on the
existing Google credentials. Ryan has to apply for the developer token himself (it accepts
Google's API terms). Until then, if the Mac is not reachable, the review still runs on the
cloud data, lists the Ad Grants changes it would have made, and makes them in the next run
that reaches the browser.

## Files

This repo is public, so the review's data lives in the private repo KingZonga007/wcr-private,
cloned next to this one (`../wcr-private` from the wcr-site root). Paths below are under
`../wcr-private/growth-review/`. Never put account numbers, spend, traffic or search data in
wcr-site.

- `snapshots/YYYY-MM-DD.md`: the data the coordinator collected for that run.
- `reports/YYYY-MM-DD.md`: the suggestions sent to Ryan, and his decisions.
- `metrics.csv`: one row per week. The strategist's source for trends.
- `log.md`: every suggestion's outcome (approved, declined, deferred, done), open
  hypotheses with review dates, and standing decisions.
- `notes/<agent>.md`: each agent's running notes: best-practice changes found, what it
  checked, what to recheck.

## How a run works (coordinator)

The coordinator is the session the scheduled task starts.

1. Setup: attach (add_repo, push access) and clone KingZonga007/wcr-site and
   KingZonga007/wcr-private side by side; `npm ci` in wcr-site. Load the built-in-browser skill.
   Read the last report and `log.md`: changes made last week get judged on their review dates.
2. Collect the snapshot and save it as `../wcr-private/growth-review/snapshots/<date>.md`:
   - GA4 and Search Console come from the API, no browser. Attach and clone
     KingZonga007/uploadinator (push access), commit
     `requests/<YYYYMMDD-HHMM>-analytics.json` containing
     `{"command": "analytics", "drive_file": "1qRNIlNYzK7AxoW8xP6DhVZgyB7tcZGca"}` and push.
     Within about 2 minutes `requests/results/<same name>.json` shows `"ok": true`. Then read
     the data from the private Drive file "WCR analytics (latest).json"
     (id 1qRNIlNYzK7AxoW8xP6DhVZgyB7tcZGca) with the Google Drive connector. It holds GA4 last
     7 days vs the previous 7 (sessions by source/medium, key events by event name and by
     landing page, google / cpc landing pages) and Search Console's last 28 days of queries
     and pages. The uploadinator result file holds only row counts: the data never goes in a
     public repo.
   - Facebook and Instagram come from the Meta API, no browser. In the same uploadinator clone,
     commit `requests/<YYYYMMDD-HHMM>-meta-insights.json` containing
     `{"command": "meta-insights", "drive_file": "1lAukEtyXrcf5hymw7K0ynKMSycSuZYwk"}` and push.
     When the result shows `"ok": true`, read the private Drive file "WCR Meta insights
     (latest).json" (id 1lAukEtyXrcf5hymw7K0ynKMSycSuZYwk). It holds Page follows and media
     views last 7 days vs the previous 7, each Facebook post and Reel of the last 28 days
     (views, reactions, comments, shares, Reel plays), Instagram account totals and the last 25
     media, and posts that tag WCR on Instagram. Its `errors` list names metrics Meta refused
     (usually a missing token permission): note them in the snapshot, do not stop.
   - Google Ads still needs the built-in browser. Collect read-only first; changes come in step 4:
   - Google Ads, account 138-524-5456, last 7 days and month to date: per campaign spend,
     impressions, clicks, CTR, conversions, status (Learning, Limited); per ad group the same;
     keywords with impressions, CTR and Quality Score; the top search terms; ads that are
     disapproved or limited; Recommendations headlines. Clear leftover table filters first
     ("No keywords match your filters" means a filter is hiding rows). Rows load lazily:
     scroll the table to read them all. Also read Policy Manager, account notifications
     (bell icon) and Goals > Conversions status.
   - Paid account 598-133-4788, read-only always: last 7 days per campaign spend, conversions,
     cost per conversion (cost per subscriber), views, view rate, average watch time per
     impression or view where shown, and the YouTube Studio numbers for videos it promotes
     (watch time, average view duration, returning viewers) when Studio is reachable.
   The coordinator itself writes the Social section of the report from the Meta data: top 3
   Reels by plays and why they likely worked, what to clip next, follower change on Facebook
   and Instagram, and any posts that tagged WCR worth thanking or resharing (with links).
   - Platform research: read `../wcr-private/research/latest.md` (written by the Monday 5:37am
     research run; spec in `../wcr-private/research/README.md`). If its date is not today, say
     "Research run missing" in the report and carry on.
3. Run the three agents in parallel with the Agent tool (subagent_type = the agent name),
   passing each the snapshot path and the date. Then send the strategist the other two
   agents' suggestions and ask for a short conflict check (anything that would reset a
   learning period or work against the plan).
4. Act on the Ad Grants items. Apply every agent item marked "Apply" that passes the
   autonomous rules and survived the strategist's conflict check, in the built-in browser.
   Re-read each setting after saving. Make allowed site technical changes, build, audit and
   push once. Log every change in `log.md` as "done (auto)" with undo steps. Items that need
   Ryan (public wording, ad claims not on the site, paid account) become numbered asks.
5. Merge into one report (format below). Remove duplicates. Number every item that needs
   Ryan so he can answer by number. Put concerns first. Research findings that are
   Ad Grants changes are applied in step 4 like any other item. Add up to 3 other `[Research]`
   items from `latest.md` that need Ryan (on top of the usual cap), after giving the strategist
   a chance to flag conflicts with the plan. Copy the invites watch line and paid picks as written.
6. Append a row to `metrics.csv`, update `log.md` (new suggestions as "proposed", hypothesis
   verdicts), save `reports/<date>.md`, all in `../wcr-private/growth-review/`. Commit and push
   wcr-private (and wcr-site if step 4 changed it).
7. Send the report to Ryan with SendUserMessage, and a push notification if available.
8. If Ryan replies in the session with approvals, implement exactly those items, verify each
   one (build and audit for site changes; re-read the setting in Google Ads for account
   changes), record them as "done" in `log.md` (in wcr-private), push, and confirm in one short message.
   Declined items go in the log as "declined" with his reason if he gave one. For `[Research]`
   items, also set their status in `../wcr-private/research/log.md` (adopted or declined) and
   add adopted practices to `../wcr-private/research/playbook.md`. If Ryan says he bought a paid
   resource, mark it `subscribed` in `research/paid-resources.md`.

## Report format

```
Weekly growth review, <date>

Concerns: <anything risky, or "None">.

Ad Grants: $X spent last 7 days (Y% of the $329/day grant), Z clicks, CTR A% (month to date
B%). Email signups N (from ads M), signups per 100 ad clicks P. YouTube clicks Q, Spotify
clicks R. Chart email step: <Pass / At risk>, one line.

Changed this week (done, no action needed):
- <change>. Why: ... Judge on: <date>.

Needs your OK (reply with numbers):
1. [Site wording] ...
2. [Paid] ... Cost per subscriber $X now; expected effect on watch time: ...

Paid account: $X spent, N subscribers, $Y cost per subscriber, watch time from paid views,
average view duration. One line on whether paid viewers keep watching.

Social: Facebook follows +X, Instagram +Y. Top Reels: ... Clip next: ... Tagged WCR: <links>

Research: Invites watch: <line>. Worth paying for: <name, price, what it unlocks> (or "none new").

Next 30 to 90 days: <two lines from the strategist>
```

Rules for the report: tight, accurate copy, no em dashes, no flourishes. Each item says what,
why and the expected effect in one or two lines. At most about 8 "Needs your OK" items; the
"Changed this week" list has no cap but each change gets one line. If nothing changed and
nothing needs Ryan, say so.

## Account map (update when campaigns change)

Ad Grants account 138-524-5456, Maximize conversions, $329/day grant cap.

| Campaign | ID | Budget | Purpose |
|---|---|---|---|
| Christmas Charts | 24472335785 | $80/day | Christmas chord charts and carols, We Three Kings. Seasonal: plan wind-down after Dec 25. |
| Chord Charts | 24467132127 | $150/day | Free chord charts: hymns, WCR songs. Behold Our God and All Creatures ad groups paused here (moved to the hero campaign). |
| Behold Our God & All Creatures | 24550023755 | $150/day | Hero campaign for the two lead songs. Enabled Nov 25, 2026. Only those two ad groups enabled. |
| Morning Devotional | 24478527781 | $80/day | Morning Devotional (/devotionals/), podcast and morning worship searches. Renamed from Worship Is Warfare Nov 25, 2026. |

The paid account 598-133-4788 (H/J/K Demand Gen, We Three Kings video): read-only, recommendations
only. The H/J/K stall check routine keeps its own standing approval until it ends Dec 21, 2026.
