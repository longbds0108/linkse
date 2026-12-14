'use strict';

const esbuild = require('esbuild');
const { NodeModulesPolyfillPlugin } = require('@esbuild-plugins/node-modules-polyfill');
const { NodeGlobalsPolyfillPlugin } = require('@esbuild-plugins/node-globals-polyfill');

esbuild.build({
  entryPoints: ['js/circle-wallet-sdk-entry.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  outfile: 'js/circle-wallet-sdk.bundle.js',
  define: { global: 'globalThis' },
  plugins: [
    NodeGlobalsPolyfillPlugin({ buffer: true, process: true }),
    NodeModulesPolyfillPlugin()
  ]
}).catch(() => process.exit(1));
