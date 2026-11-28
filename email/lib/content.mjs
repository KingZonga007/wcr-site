import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { repoRoot } from './paths.mjs';

const SEQUENCES_DIR_ = () => path.join(repoRoot(), 'emails', 'sequences');
const CAMPAIGNS_DIR_ = () => path.join(repoRoot(), 'emails', 'campaigns');

export function loadSequenceSteps(name) {
  const dir = path.join(SEQUENCES_DIR_(), name);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  return files
    .map((file) => {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const { data, content } = matter(raw);
      return {
        step: `${name}:${path.basename(file, '.md')}`,
        delayDays: Number(data.delay_days ?? 0),
        subject: data.subject,
        preheader: data.preheader || '',
        meta: data,
        body: content.trim(),
      };
    })
    .sort((a, b) => a.delayDays - b.delayDays);
}

// Any single email file (campaign, sequence step or example), for previews.
export function loadEmailFile(filePath) {
  const { data, content } = matter(fs.readFileSync(filePath, 'utf8'));
  return { id: path.basename(filePath, '.md'), subject: data.subject, meta: data, body: content.trim() };
}

export function loadCampaignFiles() {
  const CAMPAIGNS_DIR = CAMPAIGNS_DIR_();
  if (!fs.existsSync(CAMPAIGNS_DIR)) return [];
  const files = fs.readdirSync(CAMPAIGNS_DIR).filter((f) => f.endsWith('.md') && !f.startsWith('_'));
  return files.map((file) => {
    const raw = fs.readFileSync(path.join(CAMPAIGNS_DIR, file), 'utf8');
    const { data, content } = matter(raw);
    return {
      id: path.basename(file, '.md'),
      subject: data.subject,
      preheader: data.preheader || '',
      segment: data.segment || 'all',
      sendAt: data.send_at,
      meta: data,
      body: content.trim(),
    };
  });
}
