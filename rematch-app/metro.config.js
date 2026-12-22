const fs = require('node:fs');
const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Browsers only let the app talk to its own address, so pass its calls on. Phones call the site directly.
async function toSite(req, res) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const { host, connection, 'content-length': length, ...headers } = req.headers;
  const site = process.env.EXPO_PUBLIC_SITE || 'http://localhost:3000';
  const answer = await fetch(site + req.url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
  res.writeHead(answer.status, { 'content-type': answer.headers.get('content-type') });
  res.end(Buffer.from(await answer.arrayBuffer()));
}

// The browser map runs its worker from its own file, which Metro can't bundle.
fs.mkdirSync(path.join(__dirname, 'public/maplibre'), { recursive: true });
for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
  fs.copyFileSync(path.join(__dirname, 'node_modules/maplibre-gl/dist', file), path.join(__dirname, 'public/maplibre', file));
}

// The website's race types, courses and sign-up words, so the two can't drift apart.
config.watchFolders = [path.join(__dirname, '../rematch/public')];

// Only for looking at the app in a browser: the database there needs wasm and these two headers.
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => async (req, res, next) => {
  if (/^\/(api|img|face)\//.test(req.url)) return toSite(req, res);
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = config;
