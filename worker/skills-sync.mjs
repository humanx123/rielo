// Uploads Claude Code skills to the Worker's KV so the Worker can use them as model instructions.
// The skill text stays out of git. Usage (from worker/):
//   node skills-sync.mjs --local  rf-viral-hooks [more skills…]   # wrangler dev
//   node skills-sync.mjs --remote rf-viral-hooks                  # deployed Worker
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const where = args.includes('--remote') ? '--remote' : '--local';
const names = args.filter(a => !a.startsWith('--'));
if (!names.length) { console.error('Indica al menos una skill, por ejemplo: rf-viral-hooks'); process.exit(1); }

const root = process.env.SKILLS_DIR || join(homedir(), '.claude', 'skills');
const skip = new Set(['README.md', 'LICENSE', 'LICENSE.md']);
const tmp = mkdtempSync(join(tmpdir(), 'rielo-skills-'));
try {
  for (const name of names) {
    const dir = join(root, name);
    const files = ['SKILL.md', ...readdirSync(dir).filter(f => f.endsWith('.md') && f !== 'SKILL.md' && !skip.has(f)).sort()];
    // Drop the frontmatter: it is for Claude Code's skill picker, not for the model.
    const text = files.map(f => readFileSync(join(dir, f), 'utf8').replace(/^---[\s\S]*?---\s*/, '')).join('\n\n');
    const file = join(tmp, `${name}.md`);
    writeFileSync(file, text);
    execFileSync('wrangler', ['kv', 'key', 'put', '--binding', 'ACCOUNTS', where, `skill:${name}`, '--path', file], { stdio: 'inherit', shell: process.platform === 'win32' });
    console.log(`skill:${name} → ${Math.round(text.length / 1024)} KB (${files.join(', ')})`);
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }
