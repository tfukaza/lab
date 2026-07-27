import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const homeAssets = path.join(repositoryRoot, 'apps/home/src/assets');
const fontPath = path.join(
  repositoryRoot,
  'node_modules/@fontsource-variable/bitcount-single/files/bitcount-single-latin-full-normal.woff2',
);

async function dataUrl(filePath, mediaType) {
  return `data:${mediaType};base64,${(await readFile(filePath)).toString('base64')}`;
}

const [font, painterly, interview] = await Promise.all([
  dataUrl(fontPath, 'font/woff2'),
  dataUrl(path.join(homeAssets, 'painterly-shader.png'), 'image/png'),
  dataUrl(path.join(homeAssets, 'interview-prep.png'), 'image/png'),
]);

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
});

async function render(html, outputPath) {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await page.screenshot({ path: outputPath, type: 'png' });
}

const sharedStyles = `
  @font-face {
    font-family: "Bitcount Single Variable";
    src: url("${font}") format("woff2");
    font-style: normal;
    font-weight: 100 900;
  }
  * { box-sizing: border-box; }
  html, body { width: 1200px; height: 630px; margin: 0; overflow: hidden; }
`;

await render(
  `<!doctype html>
  <style>
    ${sharedStyles}
    body {
      padding: 64px 70px 56px;
      color: #10110f;
      background: radial-gradient(circle at 50% 13%, #ffffff 0, #f7f7f5 510px);
      font-family: Inter, ui-sans-serif, sans-serif;
    }
    header { text-align: center; }
    h1 {
      margin: 0;
      font-family: "Bitcount Single Variable", ui-monospace, monospace;
      font-size: 126px;
      font-weight: 350;
      line-height: .82;
      letter-spacing: -.035em;
    }
    p {
      margin: 25px 0 0;
      color: #777974;
      font-family: "Bitcount Single Variable", ui-monospace, monospace;
      font-size: 25px;
      font-weight: 350;
      letter-spacing: -.02em;
    }
    .catalog {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 54px;
    }
    .card {
      position: relative;
      height: 292px;
      overflow: hidden;
      border-radius: 20px;
      background: #111;
    }
    .card img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .card:first-child img { object-position: 50% 50%; }
    .card:last-child img { object-position: 50% 15%; }
    .label {
      position: absolute;
      right: 18px;
      bottom: 16px;
      left: 18px;
      padding: 11px 15px 10px;
      border: 1px solid rgba(255, 255, 255, .32);
      border-radius: 12px;
      color: white;
      background: rgba(10, 12, 10, .63);
      font-family: "Bitcount Single Variable", ui-monospace, monospace;
      font-size: 23px;
      font-weight: 410;
      line-height: 1;
      letter-spacing: -.02em;
      backdrop-filter: blur(12px);
    }
  </style>
  <header>
    <h1>Exist.Lab</h1>
    <p>Tomoki’s assortment of playful browser experiments</p>
  </header>
  <section class="catalog">
    <div class="card"><img src="${painterly}"><div class="label">Painterly Shader</div></div>
    <div class="card"><img src="${interview}"><div class="label">Agentic Interview</div></div>
  </section>`,
  path.join(repositoryRoot, 'apps/home/public/og/exist-lab.png'),
);

await render(
  `<!doctype html>
  <style>
    ${sharedStyles}
    body { background: #087ecf; }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 50% 50%;
      display: block;
    }
  </style>
  <img src="${painterly}" alt="">`,
  path.join(repositoryRoot, 'experiments/painterly-shader/public/og/painterly-shader.png'),
);

await browser.close();
