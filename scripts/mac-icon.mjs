// Renders build/icon.svg into build/icon.png for macOS packaging: the tile
// sits on the 824 px grid of a transparent 1024 px canvas, like system icons.
// Run with Electron: npx electron scripts/mac-icon.mjs
import { app, BrowserWindow } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../build/icon.svg", import.meta.url));
const target = fileURLToPath(new URL("../build/icon.png", import.meta.url));
const tile = readFileSync(source, "utf8").replace(
  /<svg[^>]*>/,
  '<svg xmlns="http://www.w3.org/2000/svg" x="100" y="100" width="824" height="824" viewBox="0 0 256 256">',
);
const html = `<!doctype html><html style="background:transparent;overflow:hidden">
<body style="margin:0;background:transparent;overflow:hidden">
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" style="display:block">${tile}</svg>
</body></html>`;

app.dock?.hide();
// Not a top-level await: an ESM main script must finish loading before
// Electron emits "ready".
app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    webPreferences: { offscreen: true },
  });
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  const image = await window.webContents.capturePage();
  const icon = image.resize({ width: 1024, height: 1024, quality: "best" });
  writeFileSync(target, icon.toPNG());
  // BGRA: the corner outside the tile must stay transparent.
  const cornerAlpha = icon.toBitmap()[3];
  console.log(`mac icon: ${target} (${image.getSize().width}px captured, corner alpha ${cornerAlpha})`);
  app.quit();
});
