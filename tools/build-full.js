const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'full');
fs.mkdirSync(outDir, { recursive: true });

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (!html.startsWith('<!DOCTYPE html>\n<html lang="ja">')) {
  throw new Error('index.html opening changed; update tools/build-full.js');
}
html = html.replace('<html lang="ja">', '<html lang="ja" data-app="full">');
html = html.replaceAll('./favicon', '../favicon');
html = html.replaceAll('./apple-touch', '../apple-touch');
html = html.replaceAll('./icons/', '../icons/');
html = html.replaceAll('./sns_scooters.json', '../sns_scooters.json');
html = html.replaceAll('./privacy.html', '../privacy.html');
if (html.includes('href="./full/') || html.includes("href='./full/")) {
  throw new Error('user page must not link the full path');
}
const kaikeiJs = fs.readFileSync(path.join(__dirname, 'kaikei-sjis.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'kaikei-full.js'), 'utf8');
if (/<\/script/i.test(kaikeiJs)) throw new Error('kaikei snippet closes script');
if (!html.includes('\ninit();\n')) throw new Error('init() marker missing');
html = html.replace('\ninit();\n', '\n' + kaikeiJs + '\ninit();\n');
const kaikeiCss = '\n#kaikei-root{scroll-margin-top:12px;}\n.kaikei-pre{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-all;font-size:12px;line-height:1.45;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px;max-height:320px;overflow:auto;}\n';
html = html.replace('</style>', kaikeiCss + '</style>');
if (!html.includes('会計CSV変換')) throw new Error('kaikei ui missing from full build');
const previousFull = fs.existsSync(path.join(outDir, 'index.html')) ? fs.readFileSync(path.join(outDir, 'index.html'), 'utf8') : '';
if (previousFull.includes('supabase') && !html.includes('supabase')) {
  throw new Error('refusing to overwrite full/index.html because the generator would drop the Supabase login');
}
fs.writeFileSync(path.join(outDir, 'index.html'), html);

const manifest = {
  name: 'Delivenue Keeper',
  short_name: 'Keeper',
  description: 'Delivenue Keeper。整備、配達、故障コードを、このスマホの中だけに記録します。',
  start_url: './index.html',
  scope: './',
  display: 'standalone',
  background_color: '#000000',
  theme_color: '#000000',
  lang: 'ja',
  icons: [
    { src: '../icons/delivenue-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '../icons/delivenue-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '../icons/delivenue-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
};
fs.writeFileSync(path.join(outDir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');

let sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
sw = sw.replace("const CACHE = 'avenis-techou-v35';", "const CACHE = 'avenis-techou-full-v35';");
sw = sw.replace("const TILE_CACHE = 'delivenue-tiles-v1';", "const TILE_CACHE = 'delivenue-full-tiles-v1';");
sw = sw.replace(
  `      await Promise.all(keys.filter((key) => {
        if (key === CACHE || key === TILE_CACHE) return false;
        if (key.indexOf('avenis-techou-full') === 0 || key.indexOf('delivenue-full-tiles') === 0) return false;
        return key.indexOf('avenis-techou-v') === 0 || key.indexOf('delivenue-tiles-') === 0;
      }).map((key) => caches.delete(key)));`,
  `      await Promise.all(keys.filter((key) => {
        if (key === CACHE || key === TILE_CACHE) return false;
        return key.indexOf('avenis-techou-full-') === 0 || key.indexOf('delivenue-full-tiles-') === 0;
      }).map((key) => caches.delete(key)));`
);
sw = sw.replace("  if (url.origin === self.location.origin && url.pathname.indexOf('/full/') >= 0) return;\n", '');
sw = sw.replace("icon: './icon-192.png'", "icon: '../icon-192.png'");
sw = sw.replace(/const ASSETS = \[([\s\S]*?)\];/, (block, body) => {
  const lines = body.split('\n').map((line) => {
    const trimmed = line.trim();
    if (trimmed === "'./'," || trimmed.startsWith("'./index.html'")) return line;
    return line.replace("'./", "'../");
  });
  return 'const ASSETS = [' + lines.join('\n') + '];';
});
if (!sw.includes("const CACHE = 'avenis-techou-full-v35';")) throw new Error('full cache name missing');
if (sw.includes("/full/') >= 0")) throw new Error('full SW still ignores its own path');
fs.writeFileSync(path.join(outDir, 'sw.js'), sw);
console.log('wrote full/index.html, full/sw.js, full/manifest.webmanifest');
