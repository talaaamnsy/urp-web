// Offline Service Worker for uRP PWA
// OTA revision: v63.34
const CACHE_NAME = 'urp-cache-v63';

const PRECACHE_ASSETS = [
  './',
  './urp-manifest.json',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './src/css/tokens.css',
  './src/css/app.css',
  './src/js/main.js',
  './src/js/core/analytics.js',
  './src/js/core/autoSync.js',
  './src/js/core/backup.js',
  './src/js/core/calculator.js',
  './src/js/core/conflictMerge.js',
  './src/js/core/currencies.js',
  './src/js/core/dateCycle.js',
  './src/js/core/ledger.js',
  './src/js/core/providers.js',
  './src/js/core/recapAndStreak.js',
  './src/js/core/receiptParser.js',
  './src/js/core/searchEngine.js',
  './src/js/core/syncCoordinator.js',
  './src/js/core/syncCrypto.js',
  './src/js/platform/firebaseClientBridge.js',
  './src/js/platform/firestoreTransport.js',
  './src/js/platform/googleAuth.js',
  './src/js/platform/googleDriveTransport.js',
  './src/js/platform/pwaRuntime.js',
  './src/js/platform/receiptScanner.js',
  './src/js/platform/storage.js',
  './src/js/ui/billsSection.js',
  './src/js/ui/homeView.js',
  './src/js/ui/icons.js',
  './src/js/ui/manualModal.js',
  './src/js/ui/mascot.js',
  './src/js/ui/motion.js',
  './src/js/ui/recapModal.js',
  './src/js/ui/searchView.js',
  './src/js/ui/settingsView.js',
  './src/js/ui/shellState.js',
  './src/js/ui/statisticsEditorial.js',
  './src/js/ui/transactionsView.js',
  './src/js/ui/walletCards.js',
  './src/js/ui/welcomeView.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const isAccessAuthRedirect = response && (/cdn-cgi\/access/i.test(response.url || '') || (event.request.mode === 'navigate' && response.redirected));
        if (response && response.status === 200 && !response.redirected && response.type === 'basic' && !isAccessAuthRedirect) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((hit) => hit || (event.request.mode === 'navigate' ? caches.match('./') : undefined))
      )
  );
});
