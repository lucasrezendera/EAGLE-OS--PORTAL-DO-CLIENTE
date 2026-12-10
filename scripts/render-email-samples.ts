import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { EMAIL_SAMPLES, escapeHtml } from '../supabase/functions/_shared/email/index.ts';

const OUT_DIR = path.resolve(process.cwd(), 'tmp-email-samples');

await mkdir(OUT_DIR, { recursive: true });

const renderedEntries = EMAIL_SAMPLES.map((entry) => ({
  entry,
  rendered: entry.render(),
}));

for (const { entry, rendered } of renderedEntries) {
  await writeFile(path.join(OUT_DIR, `${entry.id}.html`), rendered.html, 'utf8');
  await writeFile(path.join(OUT_DIR, `${entry.id}.txt`), rendered.text, 'utf8');
  await writeFile(path.join(OUT_DIR, `${entry.id}.subject.txt`), rendered.subject, 'utf8');
}

const cardsHtml = renderedEntries
  .map(({ entry, rendered }) => {
    const bannerPill = entry.banner
      ? `<span class="pill pill-banner">Banner: ${escapeHtml(entry.banner)}.jpg</span>`
      : `<span class="pill pill-nobanner">Sem banner</span>`;
    return `<article class="card" data-group="${escapeHtml(entry.group)}">
      <header class="card-head">
        <div>
          <div class="meta">
            <span class="pill pill-group">${escapeHtml(entry.group)}</span>
            ${bannerPill}
            <code class="id">${escapeHtml(entry.id)}</code>
          </div>
          <h2>${escapeHtml(entry.label)}</h2>
          <p class="subject"><strong>Assunto:</strong> ${escapeHtml(rendered.subject)}</p>
          <p class="summary">${escapeHtml(entry.layoutSummary)}</p>
        </div>
        <div class="actions">
          <a href="./${escapeHtml(entry.id)}.html" target="_blank">HTML</a>
          <a href="./${escapeHtml(entry.id)}.txt" target="_blank">TXT</a>
        </div>
      </header>
      <div class="frame-wrap">
        <iframe src="./${escapeHtml(entry.id)}.html" title="${escapeHtml(entry.id)}" loading="lazy"></iframe>
      </div>
    </article>`;
  })
  .join('\n');

const indexHtml = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Eagle OS — Contact Sheet de E-mails (${renderedEntries.length} templates)</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 24px 64px;
      background: #0f1115;
      color: #f2f4f7;
      font-family: 'Inter Tight', Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
    }
    .top {
      max-width: 1440px;
      margin: 0 auto 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 18px;
      border-bottom: 1px solid #252b36;
    }
    .top h1 { margin: 0 0 6px; font-size: 22px; }
    .top p { margin: 0; color: #a3aeba; font-size: 14px; }
    .filters { display: flex; gap: 8px; flex-wrap: wrap; }
    .filters button {
      background: #1c2129;
      color: #d5dbe3;
      border: 1px solid #2a313e;
      border-radius: 999px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .filters button.active {
      background: #9fdce6;
      color: #0f1115;
      border-color: #9fdce6;
    }
    .grid {
      max-width: 1440px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(620px, 1fr));
      gap: 24px;
    }
    @media (max-width: 680px) {
      .grid { grid-template-columns: 1fr; }
    }
    .card {
      background: #151922;
      border: 1px solid #252b36;
      border-radius: 14px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .card.hidden { display: none; }
    .card-head {
      padding: 16px 20px;
      border-bottom: 1px solid #252b36;
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: flex-start;
    }
    .meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; }
    .pill {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .pill-group { background: rgba(159,220,230,0.14); color: #9fdce6; }
    .pill-banner { background: rgba(94,234,212,0.14); color: #5eead4; }
    .pill-nobanner { background: #1c2129; color: #a3aeba; }
    .id { font-size: 12px; color: #a3aeba; }
    .card-head h2 { margin: 0 0 6px; font-size: 17px; }
    .subject { margin: 0 0 4px; font-size: 13px; color: #d5dbe3; }
    .summary { margin: 0; font-size: 12px; color: #a3aeba; }
    .actions { display: flex; gap: 8px; flex-shrink: 0; }
    .actions a {
      color: #9fdce6;
      text-decoration: none;
      font-size: 12px;
      font-weight: 600;
      padding: 5px 10px;
      border: 1px solid #2a313e;
      border-radius: 8px;
      background: #1c2129;
    }
    .frame-wrap {
      background: #f5f6f8;
      padding: 0;
    }
    iframe {
      width: 100%;
      height: 760px;
      border: 0;
      display: block;
    }
  </style>
</head>
<body>
  <div class="top">
    <div>
      <h1>Eagle OS · Contact Sheet de E-mails (${renderedEntries.length} templates)</h1>
      <p>Cada template possui composição própria mantendo a identidade visual Eagle Digital House.</p>
    </div>
    <div class="filters">
      <button type="button" class="active" data-filter="all">Todos (${renderedEntries.length})</button>
      <button type="button" data-filter="Auth">Auth</button>
      <button type="button" data-filter="Portal">Portal</button>
      <button type="button" data-filter="Financeiro">Financeiro</button>
    </div>
  </div>
  <main class="grid">
    ${cardsHtml}
  </main>
  <script>
    const buttons = document.querySelectorAll('.filters button');
    const cards = document.querySelectorAll('.card');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const filter = btn.dataset.filter;
        cards.forEach((card) => {
          card.classList.toggle('hidden', filter !== 'all' && card.dataset.group !== filter);
        });
      });
    });
  </script>
</body>
</html>`;

await writeFile(path.join(OUT_DIR, 'index.html'), indexHtml, 'utf8');

console.log(`Geradas ${renderedEntries.length} amostras + index.html em ${OUT_DIR}`);
