'use strict';

/*
 * Sinh docs/plan.html từ docs/PLAN.md (Markdown) với giao diện của site.
 * Chạy khi PLAN.md thay đổi:  npm run docs:build
 * File HTML đã sinh được commit, nên build trên Vercel không cần marked.
 */

const fs = require('node:fs');
const path = require('node:path');
const { marked } = require('marked');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'docs', 'PLAN.md');
const target = path.join(root, 'docs', 'plan.html');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function slug(text) {
  return text
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'muc';
}

const md = fs.readFileSync(source, 'utf8');
const lines = md.split('\n');

// Tiêu đề trang lấy từ dòng H1 đầu tiên; phần còn lại là nội dung.
const titleLine = lines.find((l) => /^# /.test(l)) || '# Kế hoạch';
const title = titleLine.replace(/^#\s+/, '').trim();
const updated = (md.match(/^Cập nhật:\s*(.+)$/m) || [])[1] || '';
const body = lines.slice(lines.indexOf(titleLine) + 1).join('\n').replace(/^\s*Cập nhật:.*$/m, '');

let html = marked.parse(body, { gfm: true });

// Bảng bọc trong khung cuộn được, dùng lớp .table có sẵn của site.
html = html.replace(/<table>/g, '<div class="table-wrap"><table class="table doc-table">').replace(/<\/table>/g, '</table></div>');

// Mục lục từ các H2, gắn id để neo.
const toc = [];
html = html.replace(/<h2>(.*?)<\/h2>/g, (_, inner) => {
  const text = inner.replace(/<[^>]+>/g, '');
  const id = slug(text);
  toc.push({ id, text });
  return `<h2 id="${id}">${inner}</h2>`;
});

const tocHtml = toc.map((s) => `<li><a href="#${s.id}">${esc(s.text)}</a></li>`).join('');

const page = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)} — Likeness</title>
  <meta name="description" content="Kế hoạch xây dựng Likeness trên Arc: mục tiêu, kiến trúc, contract, lộ trình và rủi ro.">
  <meta name="theme-color" content="#ececee">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%23111113'/%3E%3Ccircle cx='16' cy='16' r='9' fill='none' stroke='%23ececee' stroke-width='2'/%3E%3Ccircle cx='16' cy='16' r='4' fill='none' stroke='%23ececee' stroke-width='2'/%3E%3C/svg%3E">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,300..600&display=swap">
  <link rel="stylesheet" href="../styles.css">
  <link rel="stylesheet" href="../app.css">
  <script>document.documentElement.classList.add('js');</script>
</head>
<body data-shell="public" data-page="plan">
  <main id="content" class="page">
    <div class="container">
      <div class="rule-row" data-reveal>
        <p class="micro">Tài liệu</p>
        <p class="micro">${esc(updated ? 'Cập nhật ' + updated : 'Kế hoạch dự án')}</p>
      </div>

      <header class="doc-head">
        <h1 class="section-title" data-split>${esc(title)}</h1>
      </header>

      <div class="doc-layout">
        <nav class="doc-toc" aria-label="Mục lục">
          <p class="micro">Mục lục</p>
          <ol>${tocHtml}</ol>
        </nav>
        <article class="panel doc-prose">
${html}
        </article>
      </div>
    </div>
  </main>

  <script src="/api/bootstrap.js"></script>
  <script src="../data.js"></script>
  <script src="../i18n-app.js"></script>
  <script src="../app.js"></script>
</body>
</html>
`;

fs.writeFileSync(target, page);
console.log(`Đã sinh ${path.relative(root, target)} từ ${path.relative(root, source)}.`);
