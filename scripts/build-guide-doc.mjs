// Writes docs/moderator-guide.md from the text in lib/strings.js (admin.guide), so the printed guide and the one on the desk never differ.
// Run:  node scripts/build-guide-doc.mjs        (tests/feedback.test.mjs fails if the file is out of date)
import { writeFileSync } from 'node:fs';
import { strings } from '../lib/strings.js';

export function guideMarkdown() {
  const G = strings.admin.guide;
  const out = [`# ${G.title}`, '', G.intro, ''];
  for (const sec of G.sections) {
    out.push(`## ${sec.title}`, '');
    for (const it of sec.items) out.push(`- ${it}`);
    out.push('');
  }
  out.push('_This file is written by `node scripts/build-guide-doc.mjs` from `lib/strings.js`. Edit the text there, then run the script._', '');
  return out.join('\n');
}

if (process.argv[1] && process.argv[1].endsWith('build-guide-doc.mjs')) {
  writeFileSync(new URL('../docs/moderator-guide.md', import.meta.url), guideMarkdown());
  console.log('docs/moderator-guide.md written');
}
