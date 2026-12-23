// Enregistre le service worker (mode hors-ligne) sur le site web uniquement
if ("serviceWorker" in navigator && !window.Capacitor) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function (e) { console.warn("SW non enregistré", e); });
  });
}
