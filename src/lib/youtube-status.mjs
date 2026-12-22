// Whether a YouTube video has aired, from the YouTube Data API (YOUTUBE_API_KEY), or without a
// key from uploadinator's state/aired.json (refreshed hourly with WCR's own YouTube login).
// The channel feed lists scheduled livestreams before they air, dated the day they were
// scheduled, so the feed alone can't say whether an episode is out. Every caller treats
// "can't tell" as "not yet": an episode waits rather than going out early.

const API = 'https://www.googleapis.com/youtube/v3/videos';
export const AIRED_URL = 'https://raw.githubusercontent.com/KingZonga007/uploadinator/main/state/aired.json';
const AIRED_MAX_AGE_MS = 6 * 3600 * 1000; // hourly refresh; older means the uploadinator tick stopped
const PHOENIX_OFFSET_MS = -7 * 3600 * 1000; // Arizona, no daylight saving

const phoenixDay = (iso) => new Date(Date.parse(iso) + PHOENIX_OFFSET_MS).toISOString().slice(0, 10);

// { aired: true, date } once a stream has ended (dated the Arizona day it started) or for
// a regular upload (its publish day). { aired: false } for scheduled, live or unknown.
export function airedInfo(item) {
  if (!item?.snippet || item.snippet.liveBroadcastContent !== 'none') return { aired: false };
  const live = item.liveStreamingDetails;
  if (live && (live.scheduledStartTime || live.actualStartTime) && !live.actualEndTime) return { aired: false };
  return { aired: true, date: phoenixDay(live?.actualStartTime || item.snippet.publishedAt) };
}

// Map of id -> API item. Videos YouTube doesn't return (deleted, private) are absent.
// Throws on any API or aired.json error, or when aired.json is stale, so callers hold back.
export async function fetchVideoDetails(ids, { key = process.env.YOUTUBE_API_KEY, fetch: get = fetch, now = Date.now() } = {}) {
  if (!key) return fetchAiredFile(ids, get, now);
  const out = new Map();
  const unique = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 50) {
    const url = new URL(API);
    url.searchParams.set('part', 'snippet,liveStreamingDetails');
    url.searchParams.set('id', unique.slice(i, i + 50).join(','));
    url.searchParams.set('key', key);
    const res = await get(url.toString());
    if (!res.ok) throw new Error(`YouTube API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    for (const item of (await res.json()).items || []) out.set(item.id, item);
  }
  return out;
}

// No key: the channel's newest uploads as uploadinator last saw them (same item shape).
async function fetchAiredFile(ids, get, now) {
  const res = await get(AIRED_URL);
  if (!res.ok) throw new Error(`aired.json ${res.status} (and YOUTUBE_API_KEY is not set)`);
  const data = await res.json();
  const age = now - Date.parse(data.updated);
  if (!(age <= AIRED_MAX_AGE_MS)) throw new Error(`aired.json is stale (updated ${data.updated}); check the uploadinator tick`);
  const out = new Map();
  for (const id of new Set(ids.filter(Boolean))) {
    if (data.items?.[id]) out.set(id, { id, ...data.items[id] });
  }
  return out;
}

// 'available' (aired), 'upcoming', 'live' or 'unknown' (API or aired.json error, not found).
export async function youtubeVideoStatus(id, opts) {
  try {
    const item = (await fetchVideoDetails([id], opts)).get(id);
    if (!item) return 'unknown';
    if (airedInfo(item).aired) return 'available';
    return item.snippet?.liveBroadcastContent === 'live' ? 'live' : 'upcoming';
  } catch {
    return 'unknown';
  }
}
