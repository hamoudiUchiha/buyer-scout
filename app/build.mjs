// Bundles the app into one self-contained dist/index.html (React, ECharts, PapaParse and SheetJS inlined)
// and copies the files published next to it: demo.json and the sample/ CSVs. Both are SYNTHETIC (made up).
// Run `node scripts/make_demo.mjs` first (or `npm run build`, which does both).
import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const dev = process.argv.includes('--dev');
const out = 'dist';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'sample'), { recursive: true });

const r = await esbuild.build({
  entryPoints: ['src/main.jsx'], bundle: true, write: false, outdir: 'build-tmp', format: 'iife', minify: !dev, target: ['es2020'],
  jsx: 'automatic', loader: { '.js': 'jsx' }, define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' }, legalComments: 'none', logLevel: 'warning',
});
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
const css = r.outputFiles.find((f) => f.path.endsWith('.css')).text.replace(/<\/style/gi, '<\\/style');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Buyer Scout</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>
`;
fs.writeFileSync(path.join(out, 'index.html'), html);
if (!fs.existsSync('data/demo.json')) throw new Error('data/demo.json missing: run `node scripts/make_demo.mjs` first');
fs.copyFileSync('data/demo.json', path.join(out, 'demo.json'));
for (const f of fs.readdirSync('sample')) fs.copyFileSync(path.join('sample', f), path.join(out, 'sample', f));
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB', '| demo.json', (fs.statSync('data/demo.json').size / 1024).toFixed(0) + ' KB');
