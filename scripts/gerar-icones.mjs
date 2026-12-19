// Gera os ícones PNG (neutros: dois círculos sobrepostos) com o Chromium do Playwright.
import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const svg = (tam, margem) => {
  const r = tam * (0.22 - margem * 0.08);
  const c = tam / 2;
  const d = r * 0.62;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 ${tam} ${tam}">
  <rect width="${tam}" height="${tam}" fill="#1a0b11"/>
  <circle cx="${c - d}" cy="${c}" r="${r}" fill="none" stroke="#e8798f" stroke-width="${tam * 0.045}"/>
  <circle cx="${c + d}" cy="${c}" r="${r}" fill="none" stroke="#f6ece9" stroke-opacity="0.9" stroke-width="${tam * 0.045}"/>
</svg>`;
};

const alvos = [
  ["public/icons/icon-192.png", 192, 0],
  ["public/icons/icon-512.png", 512, 0],
  ["public/icons/icon-maskable-512.png", 512, 1],
  ["public/icons/apple-touch-icon.png", 180, 0],
  ["src/app/icon.png", 64, 0],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [arq, tam, margem] of alvos) {
  await page.setViewportSize({ width: tam, height: tam });
  await page.setContent(`<html><body style="margin:0">${svg(tam, margem)}</body></html>`);
  await writeFile(arq, await page.screenshot({ omitBackground: false }));
}
await browser.close();
console.log("ícones gerados");
