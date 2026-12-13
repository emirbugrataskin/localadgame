// Renders the app icons from an inline SVG. Needs Playwright available to Node:
//   NODE_PATH=$(npm root -g) node scripts/gen-icons.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fa7ff"/><stop offset="1" stop-color="#bfe4ff"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <rect y="210" width="512" height="302" fill="#e3c489"/>
  <polygon points="196,210 316,210 480,512 32,512" fill="#8f8a80"/>
  <polygon points="256,210 258,210 262,512 250,512" fill="#f4efe6" opacity=".7"/>
  <g stroke="#1c1e26" stroke-width="10" stroke-linejoin="round">
    <rect x="96" y="150" width="160" height="150" fill="#2f9bff" fill-opacity=".85"/>
    <rect x="256" y="150" width="160" height="150" fill="#ff4747" fill-opacity=".85"/>
  </g>
  <g font-family="Arial Rounded MT Bold, Arial, sans-serif" font-weight="900" font-size="84" text-anchor="middle" fill="#fff" stroke="#1c1e26" stroke-width="9" paint-order="stroke">
    <text x="176" y="256">×2</text><text x="336" y="256">−3</text>
  </g>
  <g stroke="#1c1e26" stroke-width="9">
    <g fill="#5f7d3a">
      <rect x="150" y="372" width="64" height="76" rx="18"/><rect x="224" y="352" width="64" height="76" rx="18"/><rect x="298" y="372" width="64" height="76" rx="18"/>
    </g>
    <g fill="#4d6630">
      <circle cx="182" cy="352" r="30"/><circle cx="256" cy="332" r="30"/><circle cx="330" cy="352" r="30"/>
    </g>
  </g>
  <g stroke="#fff3c4" stroke-width="10" stroke-linecap="round"><line x1="182" y1="310" x2="182" y2="286"/><line x1="330" y1="310" x2="330" y2="286"/></g>
</svg>`;

const browser = await chromium.launch();
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
  await page.screenshot({ path: path.join(out, name) });
  await page.close();
}
await browser.close();
console.log('icons written to', out);
