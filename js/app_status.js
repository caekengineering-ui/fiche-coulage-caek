/* Voyant de connexion et signal de mise à jour. Aucun rechargement ni écriture métier. */
(function () {
  'use strict';
  var VERSION = 'caek-beton-v108';
  var connected = false;
  var status = 'Connexion en cours de vérification';
  var generation = 0, request = null, lastProbe = 0, lastUpdate = 0;
  var registration = null;
  function tr(text) { return window.I18N ? I18N.T(text) : text; }
  function render(ok, text) {
    connected = ok; status = text;
    var button = document.getElementById('connection-status');
    if (!button) { return; }
    button.classList.toggle('is-online', ok);
    button.setAttribute('aria-label', tr(text));
    button.title = tr(text);
  }
  function checkConnection(force) {
    if (document.hidden) { return Promise.resolve(); }
    if (!force && Date.now() - lastProbe < 60000) { return Promise.resolve(); }
    lastProbe = Date.now();
    var current = ++generation;
    if (request) { request.abort(); request = null; }
    if (navigator.onLine === false) {
      render(false, 'Hors ligne — saisie locale possible'); return Promise.resolve();
    }
    if (!window.CAEKServer || !CAEKServer.configured()) {
      render(false, 'Connexion au serveur non configurée'); return Promise.resolve();
    }
    render(false, 'Connexion en cours de vérification');
    var controller = new AbortController(); request = controller;
    var timer = setTimeout(function () { controller.abort(); }, 8000);
    // Endpoint de santé public : aucune lecture de fiche, aucun jeton opérateur.
    return fetch(CAEK_CONFIG.SUPABASE_URL + '/auth/v1/health', {
      method: 'GET', cache: 'no-store', credentials: 'omit', signal: controller.signal,
      headers: { apikey: CAEK_CONFIG.SUPABASE_ANON }
    }).then(function (response) {
      if (current !== generation) { return; }
      var ok = response.ok && navigator.onLine !== false;
      render(ok, ok ? 'En ligne — serveur joignable' : 'Serveur inaccessible — saisie locale possible');
    }).catch(function () {
      if (current === generation) { render(false, 'Serveur inaccessible — saisie locale possible'); }
    }).then(function () {
      clearTimeout(timer);
      if (request === controller) { request = null; }
    });
  }
  function inspectWorker(worker) {
    if (!worker || typeof MessageChannel === 'undefined') { return; }
    var channel = new MessageChannel();
    var timer = setTimeout(close, 3000);
    function close() { clearTimeout(timer); channel.port1.close(); channel.port2.close(); }
    channel.port1.onmessage = function (event) {
      var version = String(event.data && event.data.version || '');
      if (/^caek-beton-v\d+$/.test(version) && Number(version.split('-v')[1]) > Number(VERSION.split('-v')[1])) {
        var button = document.getElementById('app-update-available');
        if (button) { button.hidden = false; button.textContent = tr('Mise à jour disponible'); }
      }
      close();
    };
    try { worker.postMessage({ type: 'version' }, [channel.port2]); } catch (error) { close(); }
  }
  function checkUpdate(force) {
    if (!registration || document.hidden || navigator.onLine === false) { return; }
    inspectWorker(registration.waiting || registration.active);
    if (!force && Date.now() - lastUpdate < 900000) { return; }
    lastUpdate = Date.now();
    registration.update().then(function () { inspectWorker(registration.waiting || registration.active); }).catch(function () {});
  }
  function attach(reg) {
    if (!reg || reg === registration) { return; }
    registration = reg;
    function watchInstalling() {
      var worker = reg.installing;
      if (!worker) { return; }
      worker.addEventListener('statechange', function () {
        if (worker.state === 'installed' || worker.state === 'activated') { inspectWorker(worker); }
      });
    }
    reg.addEventListener('updatefound', watchInstalling);
    watchInstalling();
    checkUpdate(true);
  }
  function resume() { checkConnection(false); checkUpdate(false); }
  function init() {
    var dot = document.getElementById('connection-status');
    if (dot) { dot.addEventListener('click', function () {
      alert(tr(status) + '\n' + tr('Le voyant indique la connexion, pas la transmission de toutes les données.'));
      checkConnection(true);
    }); }
    var update = document.getElementById('app-update-available');
    if (update) { update.addEventListener('click', function () {
      alert(tr('Enregistrez votre saisie et terminez tout enregistrement audio.') + '\n' +
        tr('Fermez toutes les fenêtres CAEK puis rouvrez l’application pour appliquer la mise à jour.'));
    }); }
    var build = document.getElementById('app-build');
    if (build) { build.textContent = VERSION; }
    checkConnection(true);
    window.addEventListener('offline', function () {
      ++generation;
      if (request) { request.abort(); request = null; }
      render(false, 'Hors ligne — saisie locale possible');
    });
    window.addEventListener('online', function () { checkConnection(true); checkUpdate(true); });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { resume(); }
    });
    window.addEventListener('pageshow', resume);
    setInterval(resume, 120000);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(attach).catch(function () {});
      navigator.serviceWorker.ready.then(attach).catch(function () {});
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        inspectWorker(navigator.serviceWorker.controller);
      });
    }
  }
  window.CAEKStatus = { version: VERSION, checkConnection: checkConnection, checkUpdate: checkUpdate };
  document.addEventListener('DOMContentLoaded', init, { once: true });
})();
