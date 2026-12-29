// Service worker KaaJate : fonctionnement hors-ligne
// Le nom du cache suit la version de update.json (npm run version:set) ; le site web y ajoute le numéro de déploiement.
var CACHE = "kaajate-1.4.0";
var LOCAL = ["assets/theme-init.js", "assets/sw-register.js", "assets/icon/apple-touch-icon.png", "assets/icon/favicon-48.png", "assets/icon/icon-192.png", "assets/icon/icon-512.png", "assets/icon/logo.png", "assets/icon/maskable-512.png", "assets/styles/components.css", "assets/styles/documents.css", "assets/styles/layout.css", "assets/styles/modules.css", "assets/styles/theme.css", "index.html", "main.js", "manifest.json", "src/apropos/apropos.html", "src/ca/ca.html", "src/ca/ca.js", "src/ca/charts.js", "src/coffre/coffre.html", "src/coffre/coffre.js", "src/contact/contact.html", "src/contact/contact.js", "src/contact/vcard.js", "src/documents/docdata.js", "src/documents/entete-images.js", "src/entetes/logo-csc.js", "src/documents/documents.html", "src/documents/documents.js", "src/documents/peinture.js", "src/documents/print.js", "src/documents/recu-groups.js", "src/entetes/entetes.html", "src/entetes/entetes.js", "src/entetes/templates.js", "src/epargne/epargne.html", "src/epargne/epargne.js", "src/home/home.html", "src/home/home.js", "src/home/slider.js", "src/utils/backbutton.js", "src/utils/updater.js", "src/utils/auth-return.js", "src/utils/version.js", "src/apropos/apropos.js", "src/impayes/dettes.js", "src/impayes/impayes.html", "src/impayes/impayes.js", "src/login/login.html", "src/login/login.js", "src/menu/menu.html", "src/menu/menu.js", "src/notifications/notifications.js", "src/operations/operations.html", "src/operations/operations.js", "src/operations/ops.js", "src/peinture/peinture.html", "src/peinture/peinture.js", "src/produits/produits.html", "src/produits/produits.js", "src/profile/profile.html", "src/profile/profile.js", "src/rappel/rappel.html", "src/rappel/rappel.js", "src/recu-rapide/recu-rapide.html", "src/recu-rapide/recu-rapide.js", "src/registre/registre.html", "src/registre/registre.js", "src/router/router.js", "src/settings/settings.html", "src/settings/settings.js", "src/utils/config.js", "src/utils/db.js", "src/utils/detail.js", "src/utils/lock.js", "src/utils/more.js", "src/utils/native.js", "src/utils/pending.js", "src/utils/scanner.js", "src/utils/services.js", "src/utils/swipe.js", "src/utils/sync.js", "src/utils/tabbar.js", "src/utils/utils.js", "src/utils/vendor.js", "src/vente/vente-logic.js", "src/vente/vente.html", "src/vente/vente.js"];
var CDN = ["https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css", "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js", "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (cache) {
    var jobs = LOCAL.concat(CDN).map(function (u) {
      return cache.add(u).catch(function () { /* on continue même si un fichier échoue */ });
    });
    return Promise.all(jobs);
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  var url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.hostname.indexOf("supabase.co") !== -1) return; // jamais en cache : données et connexion

  // Le cache répond tout de suite, et se met à jour en arrière-plan
  e.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(req, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
        return res;
      }).catch(function () { return cached || Response.error(); });
      return cached || network;
    });
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(function (list) {
    if (list.length) return list[0].focus();
    return self.clients.openWindow("./index.html");
  }));
});
