const CACHE_NAME = 'ark-smartvote-v1';

const APP_SHELL = [
  './',
  './index.html',
  './vote.html',
  './site.webmanifest',
  './assets/icons/favicon.svg',
  './assets/prepared-icons/favicon.ico',
  './assets/prepared-icons/favicon-32.png',
  './assets/prepared-icons/favicon-192.png',
  './assets/prepared-icons/app-icon-192.png',
  './assets/prepared-icons/app-icon-512.png',
  './css/main.css',
  './css/admin.css',
  './css/dashboard.css',
  './css/elections.css',
  './css/positions.css',
  './css/candidates.css',
  './css/voters.css',
  './css/devices.css',
  './css/reports.css',
  './css/settings.css',
  './css/help.css',
  './css/vote.css',
  './js/app.js',
  './js/router.js',
  './js/firebase/config.js',
  './js/firebase/auth.js',
  './js/firebase/database.js',
  './js/firebase/storage.js',
  './js/utils/helpers.js',
  './js/utils/validators.js',
  './js/utils/tokenGenerator.js',
  './js/utils/excelImport.js',
  './js/utils/pdfGenerator.js',
  './js/utils/charts.js',
  './js/services/adminIdentityService.js',
  './js/services/candidateService.js',
  './js/services/cloudinaryService.js',
  './js/services/deviceService.js',
  './js/services/electionService.js',
  './js/services/emailService.js',
  './js/services/notificationService.js',
  './js/services/positionService.js',
  './js/services/reportService.js',
  './js/services/voteService.js',
  './js/services/voterService.js',
  './js/admin/common.js',
  './js/admin/dashboard.js',
  './js/admin/elections.js',
  './js/admin/positions.js',
  './js/admin/candidates.js',
  './js/admin/voters.js',
  './js/admin/devices.js',
  './js/admin/results.js',
  './js/admin/reports.js',
  './js/admin/settings.js',
  './js/admin/help.js',
  './js/admin/globalControls.js',
  './js/voter/login.js',
  './js/voter/ballot.js',
  './js/voter/success.js',
  './pages/admin/dashboard.html',
  './pages/admin/elections.html',
  './pages/admin/positions.html',
  './pages/admin/candidates.html',
  './pages/admin/voters.html',
  './pages/admin/devices.html',
  './pages/admin/results.html',
  './pages/admin/reports.html',
  './pages/admin/settings.html',
  './pages/admin/help.html',
  './pages/voter/login.html',
  './pages/voter/ballot.html',
  './pages/voter/success.html'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;

  if (url.origin !== self.location.origin) {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          return response;
        })
        .catch(() => caches.match(request).then(cached => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request).then(response => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
        }
        return response;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
