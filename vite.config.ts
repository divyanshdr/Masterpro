import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null,
        includeAssets: ['.nojekyll'],
        manifest: {
          id: './',
          name: 'FMGE Master Prep — High-Yield Medical MCQ Atlas',
          short_name: 'FMGEMaster',
          description:
            'High-yield FMGE medical MCQ atlas with automatic offline sync, option elimination, mistake recall memory, and illustrated clinical banks.',
          theme_color: '#1E40AF',
          background_color: '#0B0F17',
          display: 'standalone',
          start_url: './',
          scope: './',
          icons: [
            {
              src: 'pwa-192x192.png?v=2',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png?v=2',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png?v=2',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          ignoreURLParametersMatching: [/^t$/, /^v$/],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            'assets/aistudio/**',
            'src/assets/**',
            'assets/anatomy-diagrams/**',
            'assets/staticFallbackBank-*.js',
            'assets/favicon.ico',
            // Cached on first view (runtimeCaching); precaching them blocks app updates
            'mindmaps/**',
          ],
          manifestTransforms: [
            async (manifestEntries) => {
              const distDir = path.resolve(process.cwd(), 'dist');
              const seenUrls = new Set<string>();
              const manifest = [];
              for (const entry of manifestEntries) {
                if (seenUrls.has(entry.url)) continue;
                seenUrls.add(entry.url);
                if (entry.revision !== null) {
                  manifest.push(entry);
                  continue;
                }
                const candidatePath = path.resolve(distDir, entry.url);
                if (
                  candidatePath.startsWith(distDir + path.sep) &&
                  fs.existsSync(candidatePath) &&
                  fs.statSync(candidatePath).isFile()
                ) {
                  const hash = crypto
                    .createHash('md5')
                    .update(fs.readFileSync(candidatePath))
                    .digest('hex');
                  manifest.push({ ...entry, revision: hash });
                  continue;
                }
                manifest.push(entry);
              }
              return { manifest, warnings: [] };
            },
          ],
          runtimeCaching: [
            {
              urlPattern: /\/api\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'api-live-network',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 5,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.json(\?.*)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'mcq-json-live',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|webp|svg)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'clinical-images-cache',
                expiration: {
                  maxEntries: 3500,
                  maxAgeSeconds: 60 * 60 * 24 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Transforms root index.html entry during Vite build
      {
        name: 'transform-boot-html',
        apply: 'build',
        enforce: 'pre',
        transformIndexHtml: {
          order: 'pre',
          handler(html: string): string {
            return html
              .replace(/\s*<link\s+rel="manifest"\s+href="\.\/manifest\.webmanifest"\s*\/?>/i, '')
              .replace(
                /<script id="app-boot">[\s\S]*?<\/script>/,
                '<script type="module" src="/src/main.tsx"></script>',
              );
          },
        },
      },
      // Prepares clean single-output dist/ bundle for server and GitHub Actions Pages deployment
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        enforce: 'post',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = process.cwd();
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          // Exclude any raw source PDFs from compiled static outputs
          const distAiStudio = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAiStudio)) {
            for (const entry of fs.readdirSync(distAiStudio)) {
              if (entry.toLowerCase().endsWith('.pdf')) {
                fs.rmSync(path.resolve(distAiStudio, entry), { force: true });
              }
            }
          }

          // Compute deterministic build hash from compiled JS/CSS for CDN cache-busting
          const distIndex = path.resolve(distDir, 'index.html');
          const mainJsPath = path.resolve(distDir, 'assets/main.js');
          const mainCssPath = path.resolve(distDir, 'assets/main.css');
          const hashInput = crypto.createHash('md5');
          if (fs.existsSync(mainJsPath)) {
            hashInput.update(fs.readFileSync(mainJsPath));
          }
          if (fs.existsSync(mainCssPath)) {
            hashInput.update(fs.readFileSync(mainCssPath));
          }
          const buildVer = hashInput.digest('hex').slice(0, 10);

          const stampBundleUrls = (html: string): string =>
            html
              .replace(/\.\/assets\/main\.js(?:\?v=[a-f0-9]+)?/g, `./assets/main.js?v=${buildVer}`)
              .replace(/\.\/assets\/main\.css(?:\?v=[a-f0-9]+)?/g, `./assets/main.css?v=${buildVer}`);

          if (fs.existsSync(distIndex)) {
            const stampedDistHtml = stampBundleUrls(fs.readFileSync(distIndex, 'utf-8'));
            fs.writeFileSync(distIndex, stampedDistHtml, 'utf-8');

            // Keep Workbox precache revision for index.html aligned with the stamped HTML
            const distSwPath = path.resolve(distDir, 'sw.js');
            if (fs.existsSync(distSwPath)) {
              const newIndexRev = crypto.createHash('md5').update(stampedDistHtml).digest('hex');
              const swContent = fs.readFileSync(distSwPath, 'utf-8');
              const updatedSw = swContent.replace(
                /(\{url:"index\.html",revision:")[a-f0-9]+("\})/,
                `$1${newIndexRev}$2`,
              );
              fs.writeFileSync(distSwPath, updatedSw, 'utf-8');
            }

            // Emit build-version.json so main/root static index.html always cache-busts JS/CSS bundles
            fs.writeFileSync(
              path.resolve(distDir, 'build-version.json'),
              JSON.stringify(
                { version: buildVer, builtAt: new Date().toISOString() },
                null,
                2,
              ) + '\n',
              'utf-8',
            );

            // Copy dist/index.html to dist/404.html for GitHub Pages SPA routing
            fs.copyFileSync(distIndex, path.resolve(distDir, '404.html'));
          }

          // Ensure .nojekyll in dist to prevent GitHub Pages Jekyll processing
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          entryFileNames: 'assets/main.js',
          chunkFileNames: 'assets/[name]-[hash].js',
          manualChunks(id) {
            if (
              id.includes('/node_modules/react/') ||
              id.includes('/node_modules/react-dom/') ||
              id.includes('/node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
          },
          assetFileNames: (assetInfo) => {
            if (assetInfo.names?.some((n) => n.endsWith('.css'))) {
              return 'assets/main.css';
            }
            return 'assets/[name].[ext]';
          },
        },
      },
    },
    // Pre-bundle core and lazily imported libraries at boot so lazy discovery
    // with HMR disabled cannot split deps or cause 504 Outdated Optimize Dep errors.
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'firebase/app',
        'firebase/auth',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
    },
    server: {
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
