#!/usr/bin/env node
/**
 * Compõe os 8 banners finais (1200x400 retina, exibidos a 600x200) em public/email/banners/
 * combinando as ilustrações 3D geradas no Nano Banana com tipografia real Inter Tight (PT-BR).
 *
 * Uso:
 *   node scripts/generate-email-banners.mjs
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT_DIR = path.resolve(process.cwd(), 'public/email/banners');
const ART_DIR =
  process.env.BANNER_ART_DIR ||
  'C:\\Users\\lucas\\.gemini\\antigravity\\brain\\566d1442-8529-4720-90c8-115c1034e024';

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
    const globalPlaywright = path.join(globalRoot, 'playwright', 'index.mjs');
    return await import(pathToFileURL(globalPlaywright).href);
  }
}

async function launchBrowser(chromium) {
  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);

  for (const executablePath of candidates) {
    if (existsSync(executablePath)) {
      return chromium.launch({ headless: true, executablePath });
    }
  }
  return chromium.launch({ headless: true });
}

const BANNERS = [
  {
    name: 'overdue',
    artFile: 'overdue_1796813762881.jpg',
    bg: '#181114',
    accent: '#F87171',
    accentBg: 'rgba(248, 113, 113, 0.16)',
    accentBorder: 'rgba(248, 113, 113, 0.38)',
    tag: 'FINANCEIRO · PENDÊNCIA',
    title: 'Não recebemos\no pagamento',
    subtitle: 'Regularize sua fatura em aberto diretamente pelo portal.',
  },
  {
    name: 'invoice',
    artFile: 'invoice_1796813774535.jpg',
    bg: '#111820',
    accent: '#9FDCE6',
    accentBg: 'rgba(159, 220, 230, 0.14)',
    accentBorder: 'rgba(159, 220, 230, 0.34)',
    tag: 'FINANCEIRO · COBRANÇA',
    title: 'Nova fatura\nem aberto',
    subtitle: 'Consulte os itens, o vencimento e<br />pague por Pix, boleto ou cartão.',
  },
  {
    name: 'payment-confirmed',
    artFile: 'payment_confirmed_1796813762161.jpg',
    bg: '#0E1A18',
    accent: '#5EEAD4',
    accentBg: 'rgba(94, 234, 212, 0.15)',
    accentBorder: 'rgba(94, 234, 212, 0.36)',
    tag: 'FINANCEIRO · QUITADO',
    title: 'Pagamento\nconfirmado',
    subtitle: 'Recebemos sua compensação e<br />seu histórico já foi atualizado.',
  },
  {
    name: 'receipt',
    artFile: 'receipt_1796813768022.jpg',
    bg: '#131720',
    accent: '#5EEAD4',
    accentBg: 'rgba(94, 234, 212, 0.14)',
    accentBorder: 'rgba(94, 234, 212, 0.32)',
    tag: 'COMPROVANTE OFICIAL',
    title: 'Seu recibo\nde pagamento',
    subtitle: 'Comprovante de quitação emitido<br />pela Eagle Digital House.',
  },
  {
    name: 'approval-needed',
    artFile: 'approval_needed_1796813761104.jpg',
    bg: '#1A1610',
    accent: '#FBBF24',
    accentBg: 'rgba(251, 191, 36, 0.16)',
    accentBorder: 'rgba(251, 191, 36, 0.38)',
    tag: 'PORTAL · AÇÃO NECESSÁRIA',
    title: 'Aprovação\nnecessária',
    subtitle: 'Há uma entrega aguardando revisão<br />para seguir em produção.',
  },
  {
    name: 'approval-decided',
    artFile: 'approval_decided_1796813769279.jpg',
    bg: '#111720',
    accent: '#9FDCE6',
    accentBg: 'rgba(159, 220, 230, 0.14)',
    accentBorder: 'rgba(159, 220, 230, 0.34)',
    tag: 'PORTAL · DECISÃO REGISTRADA',
    title: 'Revisão\nconcluída',
    subtitle: 'Uma decisão foi registrada na<br />linha do tempo da entrega.',
  },
  {
    name: 'new-delivery',
    artFile: 'new_delivery_1796813762892.jpg',
    bg: '#10151E',
    accent: '#9FDCE6',
    accentBg: 'rgba(159, 220, 230, 0.14)',
    accentBorder: 'rgba(159, 220, 230, 0.34)',
    tag: 'ENTREGAS · NOVA VERSÃO',
    title: 'Nova entrega\nno portal',
    subtitle: 'Material publicado e pronto para<br />você visualizar e baixar.',
  },
  {
    name: 'welcome',
    artFile: 'welcome_1796813768557.jpg',
    bg: '#12161F',
    accent: '#9FDCE6',
    accentBg: 'rgba(159, 220, 230, 0.14)',
    accentBorder: 'rgba(159, 220, 230, 0.34)',
    tag: 'EAGLE OS · PORTAL DO CLIENTE',
    title: 'Boas-vindas\nao seu portal',
    subtitle: 'Entregas, aprovações, conversas e<br />financeiro em um só lugar.',
  },
];

function buildBannerHtml(banner, dataUri) {
  const titleHtml = banner.title.replaceAll('\n', '<br />');
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1200px;
      height: 400px;
      overflow: hidden;
      background: ${banner.bg};
      font-family: 'Inter Tight', 'Inter', 'Segoe UI', Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas {
      position: relative;
      width: 1200px;
      height: 400px;
      background: ${banner.bg};
      display: flex;
      align-items: center;
      padding: 44px 72px;
      overflow: hidden;
    }
    .art {
      position: absolute;
      top: 0;
      right: 0;
      width: 820px;
      height: 400px;
      object-fit: cover;
      object-position: right center;
      pointer-events: none;
    }
    .scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(
        90deg,
        ${banner.bg} 0%,
        ${banner.bg} 36%,
        rgba(15, 17, 21, 0.72) 56%,
        rgba(15, 17, 21, 0.10) 78%,
        rgba(15, 17, 21, 0) 100%
      );
      pointer-events: none;
    }
    .top-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 5px;
      background: ${banner.accent};
      z-index: 3;
    }
    .content {
      position: relative;
      z-index: 2;
      max-width: 640px;
    }
    .tag {
      display: inline-block;
      padding: 8px 16px;
      border-radius: 999px;
      background: ${banner.accentBg};
      border: 1.5px solid ${banner.accentBorder};
      color: ${banner.accent};
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      margin-bottom: 22px;
      backdrop-filter: blur(8px);
    }
    h1 {
      color: #F2F4F7;
      font-size: 56px;
      font-weight: 700;
      line-height: 1.06;
      letter-spacing: -0.025em;
      margin-bottom: 16px;
      text-shadow: 0 2px 18px rgba(0, 0, 0, 0.45);
    }
    p {
      color: #C3CCD8;
      font-size: 22px;
      font-weight: 500;
      line-height: 1.38;
      max-width: 560px;
      text-shadow: 0 1px 10px rgba(0, 0, 0, 0.45);
    }
  </style>
</head>
<body>
  <div class="canvas">
    <img class="art" src="${dataUri}" alt="" />
    <div class="scrim"></div>
    <div class="top-bar"></div>
    <div class="content">
      <div class="tag">${banner.tag}</div>
      <h1>${titleHtml}</h1>
      <p>${banner.subtitle}</p>
    </div>
  </div>
</body>
</html>`;
}

await mkdir(OUT_DIR, { recursive: true });

const { chromium } = await loadPlaywright();
const browser = await launchBrowser(chromium);

try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 400 },
    deviceScaleFactor: 1,
  });

  for (const banner of BANNERS) {
    const artPath = path.join(ART_DIR, banner.artFile);
    const artBytes = await readFile(artPath);
    const dataUri = `data:image/jpeg;base64,${artBytes.toString('base64')}`;

    await page.setContent(buildBannerHtml(banner, dataUri), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);

    const outPath = path.join(OUT_DIR, `${banner.name}.jpg`);
    await page.screenshot({ path: outPath, type: 'jpeg', quality: 86 });
    const info = await stat(outPath);
    const kb = (info.size / 1024).toFixed(1);
    console.log(`${banner.name}.jpg -> ${info.size} bytes (${kb} KB)`);
  }
} finally {
  await browser.close();
}
