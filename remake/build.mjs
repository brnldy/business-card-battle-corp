// Build: empacota src/ com esbuild.
//   node build.mjs --dev   → dist/index.html + dist/bundle.js (assets por URL; rode `node serve.mjs` e abra /dist/)
//   node build.mjs         → ../BusinessCardBattleCorp.html
//                            (arquivos únicos: abrem com dois cliques, offline)
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dev = process.argv.includes('--dev');
const MIME = { '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.glb': 'model/gltf-binary' };
const dataUri = (f) => `data:${MIME[path.extname(f)]};base64,${fs.readFileSync(f).toString('base64')}`;
// modelos usados (manter igual a MODEL_LIST em src/assets.js)
const MODELS = ['business_man', 'business_woman', 'Television_01', 'hanging_industrial_lamp', 'mounted_fluorescent_lights', 'drawer_cabinet', 'wall_clock', 'vintage_stapler', 'binder_notebook', 'metal_office_desk', 'modern_arm_chair_01'];

const result = await build({ entryPoints: [path.join(root, 'src/main.js')], bundle: true, format: 'iife', minify: !dev, write: false, target: 'es2022', legalComments: 'none' });
const js = result.outputFiles[0].text;
const css = fs.readFileSync(path.join(root, 'src/tokens.css'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src/style.css'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src/hud/hud.css'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src/lobby.css'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src/ds/ds.css'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src/ds/ds-game.css'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src/ds/ds-screens.css'), 'utf8');

const fonts = [
  ['Apple Garamond', 400, 'normal', 'AppleGaramond-400-normal.ttf'], ['Apple Garamond', 700, 'normal', 'AppleGaramond-700-normal.ttf'],
  ['Apple Garamond', 400, 'italic', 'AppleGaramond-400-italic.ttf'], ['Apple Garamond', 700, 'italic', 'AppleGaramond-700-italic.ttf'],
  ['Helvena', 400, 'normal', 'Helvena-400-normal.ttf'],
  // Títulos da interface (teste da Sprint 6). SIL OFL. O 5º item aumenta a fonte, que é pequena por desenho.
  ['VT323', 400, 'normal', 'VT323-400-normal.ttf', '112%'],
  // Fala do investidor monstro no final (15/12/2026): arquivo do autor.
  ['Ancient Runes', 400, 'normal', 'AncientRunes-400-normal.ttf'],
  // Fonte da interface (Sprint 4). Comercial (Colophon Foundry): os arquivos ficam fora do Git até a licença ser confirmada.
  // Sem eles, o build segue e a interface cai na Helvena (ver --f-ui em src/tokens.css).
  ['Basis Grotesque Pro', 400, 'normal', 'BasisGrotesquePro-400-normal.otf'], ['Basis Grotesque Pro', 500, 'normal', 'BasisGrotesquePro-500-normal.otf'],
  ['Basis Grotesque Pro', 700, 'normal', 'BasisGrotesquePro-700-normal.otf'], ['Basis Grotesque Pro', 400, 'italic', 'BasisGrotesquePro-400-italic.otf'],
];
const fontCss = fonts.filter(([fam, , , file]) => {
  const ok = fs.existsSync(path.join(root, 'assets/fonts', file));
  if (!ok) console.warn(`fonte ausente: ${file} (${fam} usa o fallback)`);
  return ok;
}).map(([fam, w, st, file, adjust]) => {
  const src = dev ? `../assets/fonts/${file}` : dataUri(path.join(root, 'assets/fonts', file));
  const format = file.endsWith('.otf') ? 'opentype' : 'truetype';
  return `@font-face{font-family:'${fam}';src:url('${src}') format('${format}');font-weight:${w};font-style:${st};font-display:block${adjust ? `;size-adjust:${adjust}` : ''}}`;
}).join('\n');

const html = (head, script) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<link rel="icon" href="data:,">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Business Card Battle Corp.</title>
<style>
${fontCss}
${css}
</style>
</head>
<body>
<canvas id="gl"></canvas>
<div id="ui"></div>
${head}
${script}
</body>
</html>
`;
if (dev) {
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist/bundle.js'), js);
  fs.writeFileSync(path.join(root, 'dist/index.html'), html('<script>window.__ASSET_BASE__="../"</script>', '<script src="bundle.js"></script>'));
  // laboratório do design system do HUD (só no build de desenvolvimento)
  const lab = await build({ entryPoints: [path.join(root, 'src/lab.js')], bundle: true, format: 'iife', write: false, target: 'es2022' });
  fs.writeFileSync(path.join(root, 'dist/lab.js'), lab.outputFiles[0].text);
  fs.writeFileSync(path.join(root, 'dist/lab.html'), `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>HUD · design system</title><style>${fontCss}
${fs.readFileSync(path.join(root, 'src/tokens.css'), 'utf8')}
${fs.readFileSync(path.join(root, 'src/hud/hud.css'), 'utf8')}
${fs.readFileSync(path.join(root, 'src/lab.css'), 'utf8')}</style></head><body class="theme-buckshot"><div id="app"></div><script>window.__ASSET_BASE__="../"</script><script src="lab.js"></script></body></html>`);
  // laboratório dos personagens: o rival na sala, com câmera livre, poses, gestos e animações (ver src/charlab.js)
  const chars = await build({ entryPoints: [path.join(root, 'src/charlab.js')], bundle: true, format: 'iife', write: false, target: 'es2022' });
  fs.writeFileSync(path.join(root, 'dist/personagens.js'), chars.outputFiles[0].text);
  fs.writeFileSync(path.join(root, 'dist/personagens.html'), `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Personagens · BCBC</title><style>${fontCss}</style></head><body><script>window.__ASSET_BASE__="../"</script><script src="personagens.js"></script></body></html>`);
  // estúdio dos personagens, fora do jogo: bancada neutra para montar, inspecionar e validar os corpos (ver src/chars/studio.js).
  // src/chars/ está em obra: se o estúdio não compilar, avisa e segue sem derrubar o resto do build de desenvolvimento.
  try {
    const studio = await build({ entryPoints: [path.join(root, 'src/chars/studio.js')], bundle: true, format: 'iife', write: false, target: 'es2022', logLevel: 'silent' });
    fs.writeFileSync(path.join(root, 'dist/estudio.js'), studio.outputFiles[0].text);
    fs.writeFileSync(path.join(root, 'dist/estudio.html'), `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><link rel="icon" href="data:,"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Estúdio · personagens</title><style>${fs.readFileSync(path.join(root, 'src/chars/studio.css'), 'utf8')}</style></head><body><script>window.__ASSET_BASE__="../"</script><script src="estudio.js"></script></body></html>`);
  } catch (e) {
    console.warn('AVISO: o estúdio (src/chars/studio.js) não compilou:\n' + (e.errors?.map((x) => `  ${x.location?.file ?? ''}:${x.location?.line ?? ''} ${x.text}`).join('\n') || e.message));
  }
  // catálogo do design system: os componentes sozinhos, fora do jogo
  const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  fs.writeFileSync(path.join(root, 'dist/ds.html'), `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Design system · BCBC</title><style>${fontCss}
${rd('src/tokens.css')}
${rd('src/ds/ds.css')}
${rd('src/ds/catalog.css')}</style></head><body>${rd('src/ds/catalog.html')}</body></html>`);
  console.log('dev build ok', (js.length / 1024).toFixed(0) + 'KB', '+ lab + personagens + estudio');
} else {
  const shared = {};
  for (const dir of ['cards', 'img', 'music', 'sfx']) for (const f of fs.readdirSync(path.join(root, 'assets', dir))) shared[`${dir}/${f}`] = dataUri(path.join(root, 'assets', dir, f));
  const inline = `<script>${js.replace(/<\/script/g, '<\\/script')}</script>`;
  const map = { ...shared };
  for (const m of MODELS) map[`models/${m}.glb`] = dataUri(path.join(root, 'assets/models', `${m}.glb`));
  const out = path.join(root, '..', 'BusinessCardBattleCorp.html');
  fs.writeFileSync(out, html(`<script>window.__ASSETS__=${JSON.stringify(map)}</script>`, inline));
  console.log('ok →', path.basename(out), (fs.statSync(out).size / 1048576).toFixed(1) + 'MB');
}
