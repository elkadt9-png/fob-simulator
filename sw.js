// sw.js — "service worker": a small helper the browser runs in the background so the
// installed app still opens with no internet.
//
// Rule: try the internet first (so you always get the newest version when online);
// if that fails, use the copy saved last time. Only works when the simulator is on a
// website (https), not when index.html is double-clicked.

const CACHE = 'fob-sim-v57';

// Files to save straight away so the app works offline after the first visit.
const FILES = [
  './', './index.html', './fob.html', './css/style.css', './manifest.webmanifest',
  './js/config.js', './js/input.js', './js/touch.js', './js/shapes.js', './js/scenarios.js',
  './js/anatomy.js', './js/airway.js', './js/scope.js', './js/hud.js', './js/scopeview.js', './js/effects.js', './js/debris.js', './js/jaw.js', './js/lesion.js', './js/awake.js', './js/fx.js', './js/contact.js', './js/labels.js', './js/session.js', './js/monitor.js', './js/tubestep.js', './js/prep.js', './js/docs.js', './js/pageframe.js', './js/algo.js', './algorithm.html',
  './cric.html', './css/cric.css', './js/cric/neck.js', './js/cric/body.js', './js/cric/hand.js', './js/cric/scalpel.js', './js/cric/tube.js', './js/cric/dissect.js', './js/cric/cico.js', './js/cric/main.js',
  './cric-manual.html', './cric-anatomy.html', './cric-quiz.html', './js/quiz.js', './js/cric/quiz-data.js',
  './img/cric/front-skin.jpg', './img/cric/front-xray.jpg', './img/cric/oblique-xray.jpg', './img/cric/female-xray.jpg',
  './img/cric/obese-skin.jpg', './img/cric/side-male.jpg', './img/cric/side-obese.jpg',
  './blocks.html', './css/blocks.css', './js/blocks/tissue.js', './js/blocks/mouth.js', './js/blocks/main.js',
  './dlt.html', './css/dlt.css', './js/dlt/tree.js', './js/dlt/tube.js', './js/dlt/laryngo.js', './js/dlt/olv.js', './js/dlt/main.js',
  './iso.html', './js/iso/blocker.js', './js/iso/main.js', './js/iso/rtube.js', './js/iso/rdlt.js', './js/iso/slt.js',
  './ilma.html', './css/ilma.css', './js/ilma/model.js', './js/ilma/side.js', './js/ilma/view3d.js', './js/ilma/gel.js', './js/ilma/video.js', './js/ilma/main.js',
  './laryngoscopy.html', './css/laryng.css', './js/laryng/model.js', './js/laryng/view.js', './js/laryng/side.js', './js/laryng/video.js', './js/laryng/main.js',
  './laryngoscopy-manual.html', './laryngoscopy-anatomy.html', './laryngoscopy-guide.html', './laryngoscopy-quiz.html', './js/laryng/quiz-data.js',
  './bronch.html', './js/bronch/tree.js', './js/bronch/clinical.js', './js/bronch/main.js', './trach.html', './js/trach/scope.js', './js/trach/main.js', './bronch-manual.html', './bronch-anatomy.html', './bronch-guide.html', './bronch-quiz.html', './js/bronch/quiz-data.js', './js/modmenu.js',
  './ilma-manual.html', './ilma-anatomy.html', './ilma-guide.html', './ilma-quiz.html', './js/ilma/quiz-data.js',
  './img/ilma/s-ant.jpg', './img/ilma/s-epi.jpg', './img/ilma/s-gel.jpg', './img/ilma/s-good.jpg', './img/ilma/s-oeso.jpg', './img/ilma/v-ant.jpg', './img/ilma/v-deep.jpg', './img/ilma/v-epi.jpg', './img/ilma/v-fog.jpg', './img/ilma/v-ideal.jpg', './img/ilma/v-oeso.jpg', './img/ilma/v-post.jpg', './img/ilma/v-shallow.jpg', './img/ilma/v-tube.jpg',
  './js/dlt/challenge.js', './js/dlt/quiz-data.js', './dlt-manual.html', './dlt-guide.html', './dlt-anatomy.html', './blocks-anatomy.html', './dlt-quiz.html', './iso-manual.html', './iso-guide.html', './iso-quiz.html', './js/iso/quiz-data.js',
  './img/dlt/a-trachea.jpg', './img/dlt/a-right.jpg', './img/dlt/a-bi.jpg', './img/dlt/a-left.jpg', './img/blocks/mouth.jpg', './img/blocks/neck-front.jpg',
  './img/dlt/t-ideal.jpg', './img/dlt/b-ideal.jpg', './img/dlt/t-deep.jpg', './img/dlt/b-deep.jpg', './img/dlt/t-shallow.jpg', './img/dlt/t-hern.jpg', './img/dlt/t-right.jpg', './img/dlt/b-right.jpg', './img/dlt/b-trachea.jpg', './img/dlt/t-leak.jpg',
  './us-airway.html', './css/us.css', './js/us/engine.js', './js/us/airway-tissue.js', './js/us/find.js', './js/us/tubecheck.js', './js/us/main.js',
  './us-manual.html', './us-anatomy.html', './us-quiz.html', './js/us/quiz-data.js',
  './img/us/above-3d.jpg', './img/us/above.jpg', './img/us/cords-3d.jpg', './img/us/cords.jpg', './img/us/obese.jpg', './img/us/oeso-3d.jpg', './img/us/oeso.jpg', './img/us/pearls-3d.jpg', './img/us/pearls.jpg', './img/us/taca-a.jpg', './img/us/taca-c.jpg', './img/us/taca-t.jpg', './img/us/trachea-3d.jpg', './img/us/trachea.jpg', './img/us/tube-before.jpg', './img/us/tube-oeso.jpg', './img/us/vessels-3d.jpg', './img/us/vessels.jpg',
  './js/menu.js', './js/main.js',
  './manual.html', './anatomy.html', './quiz.html', './js/quiz-data.js', './css/pages.css',
  './img/manual/screen-computer.jpg', './img/manual/screen-phone.jpg',
  './img/anatomy/oral-1-mouth.jpg', './img/anatomy/oral-2-uvula.jpg', './img/anatomy/oral-3-epiglottis.jpg',
  './img/anatomy/oral-4-larynx.jpg', './img/anatomy/oral-5-cords.jpg', './img/anatomy/oral-6-trachea.jpg',
  './img/anatomy/oral-7-carina.jpg', './img/anatomy/nasal-1-nostril.jpg', './img/anatomy/nasal-2-turbinates.jpg',
  './img/anatomy/nasal-3-choana.jpg', './img/anatomy/nasal-4-from-above.jpg',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Delete saved copies from older versions.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
