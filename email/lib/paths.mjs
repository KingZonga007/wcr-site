// Finds the repo root (the folder holding emails/ and src/data/). In a Netlify Function the
// code is bundled into one file, so a path relative to this module isn't reliable; the
// email files are shipped beside it via netlify.toml `included_files`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let root;

export function repoRoot() {
  if (root) return root;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    process.env.EMAIL_REPO_ROOT,
    path.resolve(here, '..', '..'),
    process.env.LAMBDA_TASK_ROOT,
    process.cwd(),
    here,
    path.resolve(here, '..'),
  ].filter(Boolean);
  root = candidates.find((d) => fs.existsSync(path.join(d, 'emails', 'sequences'))) || candidates[1];
  return root;
}
