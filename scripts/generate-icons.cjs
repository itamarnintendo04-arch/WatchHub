/**
 * Generates every app icon / splash / banner from one vector logo definition.
 * Usage: node scripts/generate-icons.cjs   (needs Playwright + Chromium installed)
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const BG_DARK = '#0F0F1A';

const defs = (id = '') => `
  <defs>
    <linearGradient id="bg${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6C4BFF"/>
      <stop offset="0.55" stop-color="#B04CFF"/>
      <stop offset="1" stop-color="#FF4F9A"/>
    </linearGradient>
    <radialGradient id="glow${id}" cx="0.25" cy="0.15" r="0.8">
      <stop offset="0" stop-color="#fff" stop-opacity=".28"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <mask id="ringMask${id}">
      <rect width="512" height="512" fill="#fff"/>
      ${nodes().map(([x, y]) => `<circle cx="${x}" cy="${y}" r="42" fill="#000"/>`).join('')}
    </mask>
  </defs>`;

function nodes() {
  return [-90, 30, 150].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return [+(256 + 148 * Math.cos(a)).toFixed(2), +(256 + 148 * Math.sin(a)).toFixed(2)];
  });
}

/** The mark: orbit ring with three addon "nodes" around a play button. */
const mark = (id = '', color = '#fff') => `
  <g>
    <circle cx="256" cy="256" r="148" fill="none" stroke="${color}" stroke-opacity=".92" stroke-width="20" mask="url(#ringMask${id})"/>
    ${nodes().map(([x, y]) => `<circle cx="${x}" cy="${y}" r="24" fill="${color}"/>`).join('')}
    <path d="M214 186 L214 326 L336 256 Z" fill="${color}" stroke="${color}" stroke-width="30" stroke-linejoin="round"/>
  </g>`;

const svg = (body, w = 512, h = 512, vb = '0 0 512 512') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}">${body}</svg>`;

const VARIANTS = {
  rounded: (id = 'r') =>
    svg(`${defs(id)}<rect width="512" height="512" rx="116" fill="url(#bg${id})"/><rect width="512" height="512" rx="116" fill="url(#glow${id})"/>${mark(id)}`),
  full: (id = 'f') =>
    svg(`${defs(id)}<rect width="512" height="512" fill="url(#bg${id})"/><rect width="512" height="512" fill="url(#glow${id})"/>${mark(id)}`),
  round: (id = 'c') =>
    svg(`${defs(id)}<circle cx="256" cy="256" r="256" fill="url(#bg${id})"/><circle cx="256" cy="256" r="256" fill="url(#glow${id})"/><g transform="translate(256 256) scale(.86) translate(-256 -256)">${mark(id)}</g>`),
  /** Android adaptive-icon foreground: mark only, inside the 66/108 safe zone. */
  foreground: (id = 'g') => svg(`${defs(id)}<g transform="translate(256 256) scale(.56) translate(-256 -256)">${mark(id)}</g>`),
  /** macOS-style: rounded tile with transparent padding. */
  padded: (id = 'p') =>
    svg(`${defs(id)}<g transform="translate(256 256) scale(.82) translate(-256 -256)"><rect width="512" height="512" rx="116" fill="url(#bg${id})"/><rect width="512" height="512" rx="116" fill="url(#glow${id})"/>${mark(id)}</g>`),
  monochrome: (id = 'm') => svg(`${defs(id)}${mark(id, '#fff')}`),
};

const wordmark = (w, h, iconSize, fontSize, bg = BG_DARK) => {
  const gap = iconSize * 0.28;
  const textW = fontSize * 5.45;
  const total = iconSize + gap + textW;
  const x0 = (w - total) / 2;
  const s = iconSize / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    ${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ''}
    <g transform="translate(${x0} ${(h - iconSize) / 2}) scale(${s})">${defs('w')}<rect width="512" height="512" rx="116" fill="url(#bgw)"/><rect width="512" height="512" rx="116" fill="url(#gloww)"/>${mark('w')}</g>
    <text x="${x0 + iconSize + gap}" y="${h / 2}" dominant-baseline="central" font-family="Inter, 'Segoe UI', Roboto, 'DejaVu Sans', Arial, sans-serif" font-weight="800" font-size="${fontSize}" fill="#fff" letter-spacing="-0.5">Watch<tspan fill="#B98CFF">Hub</tspan></text>
  </svg>`;
};

const splash = (w, h) => {
  const size = Math.round(Math.min(w, h) * 0.3);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${BG_DARK}"/>
    <g transform="translate(${(w - size) / 2} ${(h - size) / 2}) scale(${size / 512})">${defs('s')}<rect width="512" height="512" rx="116" fill="url(#bgs)"/><rect width="512" height="512" rx="116" fill="url(#glows)"/>${mark('s')}</g>
  </svg>`;
};

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const render = async (svgText, out, w, h, opaque = false) => {
    const [, sw, sh] = svgText.match(/width="([\d.]+)" height="([\d.]+)"/);
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(
      `<html><body style="margin:0;background:${opaque ? BG_DARK : 'transparent'}">` +
        svgText.replace(`width="${sw}" height="${sh}"`, `width="${w}" height="${h}"`) +
        '</body></html>',
    );
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out, omitBackground: !opaque, clip: { x: 0, y: 0, width: w, height: h } });
    console.log('wrote', path.relative(ROOT, out), `${w}x${h}`);
  };
  const P = (...p) => path.join(ROOT, ...p);

  // source SVGs
  fs.writeFileSync(P('assets/logo.svg'), VARIANTS.rounded());
  fs.writeFileSync(P('assets/logo-full.svg'), VARIANTS.full());
  fs.writeFileSync(P('assets/logo-wordmark.svg'), wordmark(1200, 300, 220, 150, null));
  fs.writeFileSync(P('public/icon.svg'), VARIANTS.rounded());

  // web / PWA
  await render(VARIANTS.rounded(), P('public/icons/icon-192.png'), 192, 192);
  await render(VARIANTS.rounded(), P('public/icons/icon-512.png'), 512, 512);
  await render(VARIANTS.full(), P('public/icons/maskable-512.png'), 512, 512);
  await render(VARIANTS.full(), P('public/icons/apple-touch-icon.png'), 180, 180);
  await render(VARIANTS.rounded(), P('public/icons/favicon-32.png'), 32, 32);
  await render(wordmark(1200, 630, 210, 128), P('public/icons/og-image.png'), 1200, 630, true);

  // iOS app icon (no transparency) – copied into the Xcode project by CI
  await render(VARIANTS.full(), P('assets/ios-icon-1024.png'), 1024, 1024, true);
  await render(splash(2732, 2732), P('assets/ios-splash-2732.png'), 2732, 2732, true);

  // desktop (electron-builder converts build/icon.png to .ico/.icns)
  await render(VARIANTS.padded(), P('desktop/build/icon.png'), 1024, 1024);

  // Android launcher icons
  const res = P('android/app/src/main/res');
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    await render(VARIANTS.rounded(), `${res}/mipmap-${d}/ic_launcher.png`, 48 * k, 48 * k);
    await render(VARIANTS.round(), `${res}/mipmap-${d}/ic_launcher_round.png`, 48 * k, 48 * k);
    await render(VARIANTS.foreground(), `${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, 108 * k);
    await render(VARIANTS.monochrome(), `${res}/mipmap-${d}/ic_launcher_monochrome.png`, 108 * k, 108 * k);
  }
  // Android splash screens
  const splashDens = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
  for (const [d, [w, h]] of Object.entries(splashDens)) {
    await render(splash(w, h), `${res}/drawable-port-${d}/splash.png`, w, h, true);
    await render(splash(h, w), `${res}/drawable-land-${d}/splash.png`, h, w, true);
  }
  await render(splash(480, 320), `${res}/drawable/splash.png`, 480, 320, true);
  // Android TV banner (320x180 @ xhdpi)
  await render(wordmark(320, 180, 62, 35), `${res}/drawable-xhdpi/tv_banner.png`, 320, 180, true);

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
