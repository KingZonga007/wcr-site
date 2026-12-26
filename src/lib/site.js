export const PREVIEW = import.meta.env.PUBLIC_PREVIEW === '1';

// Root-relative link that also works in flat-file preview builds.
export function href(p) {
  if (/^(https?:|mailto:|#)/.test(p)) return p;
  if (!PREVIEW) {
    // One URL form per page: directory URLs end in a slash (matches canonicals and the sitemap).
    const [path, hash] = p.split('#');
    const out = path.endsWith('/') || /\.[a-z0-9]+$/i.test(path) ? path : path + '/';
    return out + (hash ? '#' + hash : '');
  }
  const [path, hash] = p.split('#');
  const out = path === '/' ? '/index.html' : path.replace(/\/$/, '') + '.html';
  return out + (hash ? '#' + hash : '');
}

export const SITE = {
  name: 'West Coast Revival',
  url: 'https://westcoastrevival.org',
  mission:
    'West Coast Revival (Jonathan and Ryan Baird) exists to magnify Jesus Christ through songs that marry timeless truth with untamed affection.',
  tagline: 'Timeless truth. Untamed affection.',
  homeTitle: 'West Coast Revival | Nonprofit Worship Ministry',
  description:
    'West Coast Revival is a 501(c)(3) nonprofit worship ministry serving churches and communities with free chord charts, worship songs and a morning devotional, a broadcast and podcast of worship and Scripture.',
  credential: 'The writers of "Behold Our God" and the popular adaptation of "All Creatures of Our God and King."',
  give: 'https://secure.ncfgiving.com/GXDonateNow?id=a0UVx000007gBnqMAE', // National Christian Foundation
  email: 'info@westcoastrevival.org', // forwards via Porkbun
  // Seasonal features. Shown at build time inside the window, and hidden in the browser after `to`.
  season: { christmas: { from: '2026-11-01', to: '2027-01-07' } },
  // New-song promo band (home page) and pre-save button (song page, links page). Dates are
  // Arizona days. Pre-save shows from `from` to the day before `release`; "Out now" shows from
  // `release` to `to`. Pages built before a date still switch on time in the browser.
  promo: {
    slug: 'and-can-it-be',
    title: 'And Can It Be',
    presave: 'https://distrokid.com/hyperfollow/westcoastrevival/and-can-it-be',
    from: '2027-01-26',
    release: '2027-02-05',
    to: '2027-02-25',
    releaseLabel: 'February 5',
  },
  // Listen pages (/listen/<slug>/): one link per new song to share. Pre-save until release, then the
  // platform links. Dates and the pre-save link stay here after SITE.promo moves to the next song.
  listen: {
    'and-can-it-be': {
      presave: 'https://distrokid.com/hyperfollow/westcoastrevival/and-can-it-be',
      release: '2027-02-05',
      releaseLabel: 'February 5',
      lyric: 'My chains fell off, my heart was free.',
      about: 'A joyful, driving rendition of Charles Wesley’s beloved hymn.',
    },
  },
  gaId: 'G-GT6LKH05SW', // Google Analytics 4 (owner: westcoastrevival@gmail.com)
  // Legal identity shown in the footer, Give and Contact pages.
  // Matches the IRS record (Pub 78) and the Arizona Corporation Commission filing (entity 23831063).
  legalName: 'West Coast Revival',
  ein: '39-2579605',
  address: '264 S Port Dr, Gilbert, AZ 85233',
  addressParts: { street: '264 S Port Dr', city: 'Gilbert', region: 'AZ', postal: '85233', country: 'US' },
  social: {
    spotify: 'https://open.spotify.com/artist/5K4EsfuyB0ltAeK7GmxLT5',
    applePodcasts: 'https://podcasts.apple.com/podcast/id1864799495',
    youtube: 'https://www.youtube.com/@westcoastrevival',
    // Every episode, streamed or pre-recorded (the channel's Live tab only lists streams).
    youtubeEpisodes: 'https://www.youtube.com/playlist?list=PLh15XPcKUo4KxAKIadnLfh4Q_xAALuqqS',
    youtubeSubscribe: 'https://www.youtube.com/@westcoastrevival?sub_confirmation=1',
    podcastRss: 'https://anchor.fm/s/10d3ef9dc/podcast/rss',
    facebook: 'https://www.facebook.com/1716877360446420',
    instagram: 'https://www.instagram.com/westcoastrevival/',
  },
  wiw: {
    days: [4], // Thursday
    hour: 6, // 6am MST (Arizona, no daylight saving)
    label: 'Thursdays, 6am MST',
  },
};

// True when today (build time) falls inside a SITE.season window.
export function inSeason(name) {
  const w = SITE.season && SITE.season[name];
  if (!w) return false;
  const today = new Date().toISOString().slice(0, 10);
  return today >= w.from && today <= w.to;
}

// Today's date in Arizona (no daylight saving), YYYY-MM-DD.
export function azToday(now = Date.now()) {
  return new Date(now - 7 * 3600e3).toISOString().slice(0, 10);
}

// The day before an ISO date.
export function dayBefore(d) {
  return new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
}

// Promo windows: pre-save [from, release - 1 day], out now [release, to].
export function promoWindows(p = SITE.promo) {
  if (!p) return null;
  return { presave: { from: p.from, until: dayBefore(p.release) }, out: { from: p.release, until: p.to } };
}

// True when `today` falls inside a window.
export function inWindow(w, today = azToday()) {
  return !!w && today >= w.from && today <= w.until;
}
