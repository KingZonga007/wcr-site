# Weekly growth review

Three expert agents review the website and the Google Ad Grants account every week.
They only suggest. Ryan picks what to implement; nothing changes without his approval.

| Agent | Profile | Looks at |
|---|---|---|
| Site visibility | .claude/agents/site-visibility.md | Search visibility, speed, structured data, Ad Grants landing-page quality |
| Ad Grants compliance | .claude/agents/adgrants-compliance.md | Program rules, account health, technical fixes |
| Ads strategist | .claude/agents/ads-strategist.md | Long-term plan, progress over time, new campaigns, leave alone vs pivot |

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
   - Google Ads still needs the built-in browser (read-only: never click Apply, Pause, Enable,
     Save, Remove or Dismiss):
   - Google Ads, account 138-524-5456, last 7 days and month to date: per campaign spend,
     impressions, clicks, CTR, conversions, status (Learning, Limited); per ad group the same;
     keywords with impressions, CTR and Quality Score; the top search terms; ads that are
     disapproved or limited; Recommendations headlines. Clear leftover table filters first
     ("No keywords match your filters" means a filter is hiding rows). Rows load lazily:
     scroll the table to read them all.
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
4. Merge into one report (format below). Remove duplicates. Number every suggestion so Ryan
   can answer by number. Put compliance items marked "Now" first. Add up to 3 `[Research]`
   items from `latest.md` (on top of the usual cap), after giving the strategist a chance to
   flag conflicts with the plan. Copy the invites watch line and paid picks as written.
5. Append a row to `metrics.csv`, update `log.md` (new suggestions as "proposed", hypothesis
   verdicts), save `reports/<date>.md`, all in `../wcr-private/growth-review/`. Commit and push
   wcr-private. Nothing in wcr-site changes, so there is no deploy.
6. Send the report to Ryan with SendUserMessage, and a push notification if available.
7. If Ryan replies in the session with approvals, implement exactly those items, verify each
   one (build and audit for site changes; re-read the setting in Google Ads for account
   changes), record them as "done" in `log.md` (in wcr-private), push, and confirm in one short message.
   Declined items go in the log as "declined" with his reason if he gave one. For `[Research]`
   items, also set their status in `../wcr-private/research/log.md` (adopted or declined) and
   add adopted practices to `../wcr-private/research/playbook.md`. If Ryan says he bought a paid
   resource, mark it `subscribed` in `research/paid-resources.md`.

## Report format

```
Weekly growth review, <date>

Snapshot: $X spent last 7 days (Y% of the $329/day grant), Z clicks, CTR A% (month to date B%),
N conversions. One line on the trend.
Compliance: <Compliant / At risk>. One line.

Suggested changes (reply with the numbers you want done):
1. [Compliance, Now] ...  Why: ...  Effect: ...
2. [Strategy] ...
3. [Site] ...

Social: Facebook follows +X, Instagram +Y. Top Reels: ... Clip next: ... Tagged WCR: <links>

Research: Invites watch: <line>. Items: [Research] numbered above. Worth paying for: <name,
price, what it unlocks> (or "none new").

Leave alone this week: <items and the date each gets judged>
Next 30 to 90 days: <two lines from the strategist>
```

Rules for the report: tight, accurate copy, no em dashes, no flourishes. Each item says what,
why and the expected effect in one or two lines. No more than about 8 items; the agents rank
and cut. If nothing needs changing, say so.

## Account map (update when campaigns change)

Ad Grants account 138-524-5456, Maximize conversions, $329/day grant cap.

| Campaign | ID | Budget | Purpose |
|---|---|---|---|
| Christmas Charts | 24472335785 | $80/day | Christmas chord charts and carols, We Three Kings. Seasonal: plan wind-down after Dec 25. |
| Chord Charts | 24467132127 | $150/day | Free chord charts: hymns, WCR songs. Behold Our God and All Creatures ad groups paused here (moved to the hero campaign). |
| Behold Our God & All Creatures | 24550023755 | $150/day | Hero campaign for the two lead songs. Enabled Nov 25, 2026. Only those two ad groups enabled. |
| Morning Devotional | 24478527781 | $80/day | Morning Devotional (/devotionals/), podcast and morning worship searches. Renamed from Worship Is Warfare Nov 25, 2026. |

The paid account 598-133-4788 (H/J/K Demand Gen, We Three Kings video) is out of scope.
