#!/usr/bin/env node
/**
 * Stores the ESV text of each new Worship Is Warfare episode's readings in
 * src/data/scripture-esv.json. Runs in GitHub Actions right after update-content.mjs
 * (same commit, so no extra Netlify deploy). Replaces the recap task's esv.org
 * browser step.
 *
 * Text comes from the site's own /api/esv function (Crossway's ESV API; the key
 * lives in Netlify), so this job needs no key of its own.
 *
 * Rules (same as before):
 *  - Only episodes numbered FROM_EPISODE or later (older ones never had stored text).
 *  - Stored text stays at or under CAP verses site-wide (Crossway allows 500 without
 *    written permission). A reference that would pass the cap is skipped and reported.
 *  - A whole-chapter reference ("Revelation 22") keeps the first 12 verses and sets
 *    "more" to the chapter's last verse.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STORE = path.join(ROOT, 'src/data/scripture-esv.json');
const EPISODES = path.join(ROOT, 'src/data/episodes.json');
export const CAP = 450;
export const FROM_EPISODE = 125;
const CHAPTER_KEEP = 12;
const API = process.env.ESV_ENDPOINT || 'https://westcoastrevival.org/api/esv';

const count = (store) => Object.values(store).reduce((n, e) => n + e.verses.length, 0);

export function plan(episodes, store, from = FROM_EPISODE) {
  const out = [];
  for (const ep of [...episodes].sort((a, b) => b.number - a.number)) {
    if (ep.number < from) continue;
    for (const ref of ep.scripture || []) if (!store[ref] && !out.includes(ref)) out.push(ref);
  }
  return out;
}

export function toEntry(ref, verses) {
  if (ref.includes(':') || verses.length <= CHAPTER_KEEP) return { verses };
  return { verses: verses.slice(0, CHAPTER_KEEP), more: verses[verses.length - 1].n };
}

export async function fill({ episodes, store, fetchVerses, cap = CAP, from = FROM_EPISODE }) {
  const r = { added: [], skipped: [], failed: [], total: count(store) };
  for (const ref of plan(episodes, store, from)) {
    let verses = [];
    try {
      verses = await fetchVerses(ref);
    } catch {
      verses = [];
    }
    if (!verses.length) { r.failed.push(ref); continue; }
    const entry = toEntry(ref, verses);
    if (r.total + entry.verses.length > cap) { r.skipped.push(ref); continue; }
    store[ref] = entry;
    r.total += entry.verses.length;
    r.added.push(ref);
  }
  return r;
}

async function siteVerses(ref) {
  const res = await fetch(`${API}?q=${encodeURIComponent(ref)}`);
  if (!res.ok) throw new Error(`${res.status}`);
  const j = await res.json();
  return (j.passages?.[0]?.verses || []).filter((v) => v.text);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const store = JSON.parse(fs.readFileSync(STORE, 'utf8'));
  const episodes = JSON.parse(fs.readFileSync(EPISODES, 'utf8'));
  const r = await fill({ episodes, store, fetchVerses: siteVerses });
  if (r.added.length) fs.writeFileSync(STORE, JSON.stringify(store, null, 2) + '\n');
  console.log(JSON.stringify(r));
  if (r.skipped.length) console.log(`::warning::ESV cap of ${CAP} verses reached; skipped ${r.skipped.join(', ')}. Written permission from Crossway is needed for more.`);
  if (r.failed.length) console.log(`::warning::No ESV text returned for ${r.failed.join(', ')}`);
}
