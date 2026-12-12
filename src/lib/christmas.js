import songs from '../data/songs.json';

// Simple arrangements of Christmas hymns, in the order they appear on the site.
export const XMAS_HYMN_SLUGS = [
  'o-come-o-come-emmanuel',
  'come-thou-long-expected-jesus',
  'hark-the-herald-angels-sing',
  'angels-we-have-heard-on-high',
  'o-come-all-ye-faithful',
  'go-tell-it-on-the-mountain',
  'joy-to-the-world',
];
export const XMAS_HYMNS = XMAS_HYMN_SLUGS.map((slug) => songs.find((s) => s.slug === slug)).filter(Boolean);
