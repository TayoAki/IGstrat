const fs = require('node:fs');
const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The browser map runs its worker from its own file, which Metro can't bundle.
fs.mkdirSync(path.join(__dirname, 'public/maplibre'), { recursive: true });
for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
  fs.copyFileSync(path.join(__dirname, 'node_modules/maplibre-gl/dist', file), path.join(__dirname, 'public/maplibre', file));
}

// Only for looking at the app in a browser: the database there needs wasm and these two headers.
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = config;
