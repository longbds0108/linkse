'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'public');
const extensions = new Set(['.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico']);
const excluded = new Set(['.git', 'node_modules', 'public', 'db', 'scripts', 'server', 'contracts', 'docs-private', '.vercel']);

function copyTree(from, relative = '') {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (!relative && excluded.has(entry.name)) continue;
    const source = path.join(from, entry.name);
    const rel = path.join(relative, entry.name);
    if (entry.isDirectory()) {
      copyTree(source, rel);
      continue;
    }
    if (entry.name === 'server.js' || !extensions.has(path.extname(entry.name).toLowerCase())) continue;
    if (entry.name.startsWith('.')) continue;
    const target = path.join(output, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  }
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
copyTree(root);
const planSource = path.join(root, 'docs', 'PLAN.md');
if (fs.existsSync(planSource)) {
  const planTarget = path.join(output, 'docs', 'PLAN.md');
  fs.mkdirSync(path.dirname(planTarget), { recursive: true });
  fs.copyFileSync(planSource, planTarget);
}
console.log('Static site copied to public/.');
