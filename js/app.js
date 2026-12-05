/* ============================================================
   Fiche de coulage terrain - CAEK
   app.js - T1 : navigation entre ecrans + init PWA
   Aucune logique metier (pas d'UPDATE, pas de compteur,
   pas de fiche, pas de photo, pas d'export).
   ============================================================ */

(function () {
  "use strict";

  /* ---------- Navigation entre ecrans ---------- */
  function showScreen(id) {
    if (id !== "screen-validation" && window.CAEKValidation && CAEKValidation.releaseMedias) {
      CAEKValidation.releaseMedias();
    }
    var screens = document.querySelectorAll(".screen");
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.remove("is-active");
    }
    var target = document.getElementById(id);
    if (target) {
      target.classList.add("is-active");
      window.scrollTo(0, 0);
    }
    onScreenShown(id);
  }

  // Ecrans qui affichent une barre de synthese / des pastilles a recalculer.
  var SYNTH_SCREENS = {
    "screen-accueil": 1, "screen-coulage": 1, "screen-repertoire": 1,
    "screen-bassin": 1, "screen-repartir": 1, "screen-bassin-virtuel": 1,
    "screen-compression": 1, "screen-comp-atester": 1, "screen-comp-historique": 1
  };

  // Hook : rafraichit le contenu dynamique quand un ecran s'affiche
  function onScreenShown(id) {
    if (SYNTH_SCREENS[id] && window.CAEKBadges) { CAEKBadges.refresh(); }
    if (id === "screen-nouveau" && window.CAEKNouveau) { CAEKNouveau.refresh(); }
    if (id === "screen-update") { refreshUpdateStatus(); }
    if (id === "screen-repertoire" && window.CAEKRepertoire) { CAEKRepertoire.refresh(); }
    if (id === "screen-validation" && window.CAEKValidation) { CAEKValidation.refresh(); }
    if (id === "screen-accueil" && window.CAEKValidation) { CAEKValidation.updateBadge(); }
    if (id === "screen-accueil" && window.CAEKAlertes) { CAEKAlertes.refresh(); }
    if (id === "screen-accueil" && window.CAEKLaboFilter) { CAEKLaboFilter.refresh(); }
    if (id === "screen-profil" && window.CAEKProfil) { CAEKProfil.fillForm(); }
    if (id === "screen-profil" && window.CAEKPush) { CAEKPush.renderState(); }
    if ((id === "screen-profil" || id === "screen-login" || id === "screen-operateurs") && window.CAEKOperateurs) {
      CAEKOperateurs.renderAll();
    }
    if (id === "screen-operateurs" && window.CAEKFormulations) { CAEKFormulations.refreshAdmin(); }
    if (window.CAEKBassin) {
      if (id === "screen-bassin" || id === "screen-bassin-virtuel") { CAEKBassin.refreshBassin(); }
      if (id === "screen-repartir") { CAEKBassin.refreshRepartir(); }
    }
    if (id === "screen-dechets" && window.CAEKDechets) { CAEKDechets.refresh(); }
    if (id === "screen-alertes-coulage" && window.CAEKAlertes) {
      CAEKAlertes.refresh(); CAEKAlertes.refreshReferentiels();
    }
    if (window.CAEKCompression) {
      if (id === "screen-compression" || id === "screen-comp-atester" ||
        id === "screen-comp-historique") { CAEKCompression.refresh(); }
    }
  }

  // Navigation exposee aux autres modules
  window.CAEKApp = { navigate: navigateTo };

  function navigateTo(id, push) {
    showScreen(id);
    if (push !== false) {
      history.pushState({ screen: id }, "", "#" + id);
    }
  }

  // Boutons tuiles + retour : tout element [data-goto]
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest ? ev.target.closest("[data-goto]") : null;
    if (!el) { return; }
    navigateTo(el.getAttribute("data-goto"));
  });

  // Bouton "precedent" du telephone
  window.addEventListener("popstate", function (ev) {
    var id = (ev.state && ev.state.screen) ? ev.state.screen : "screen-accueil";
    showScreen(id);
  });

  // Etat initial : accueil (ou ancre presente dans l'URL)
  document.addEventListener("DOMContentLoaded", function () {
    var initial = (location.hash || "").replace("#", "") || "screen-accueil";
    if (!document.getElementById(initial)) { initial = "screen-accueil"; }
    history.replaceState({ screen: initial }, "", "#" + initial);
    showScreen(initial);
  });

  /* ---------- Ecran "Mise a jour projet" (T2) ---------- */
  function fmtDate(iso) {
    if (!iso) { return "—"; }
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return "—"; }
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() +
      " à " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function refreshUpdateStatus() {
    if (!window.CAEKDB) { return; }
    Promise.all([
      CAEKDB.getMeta("lastImportDate"),
      CAEKDB.countProjets(),
      CAEKDB.getMeta("lastImportFileName"),
      CAEKDB.countClients()
    ]).then(function (out) {
      var dateEl = document.getElementById("status-date");
      var countEl = document.getElementById("status-count");
      var fileEl = document.getElementById("status-file");
      var clientsEl = document.getElementById("status-count-clients");
      if (dateEl) { dateEl.textContent = out[0] ? fmtDate(out[0]) : "Aucun import pour l'instant"; }
      if (countEl) { countEl.textContent = out[1]; }
      if (fileEl) { fileEl.textContent = out[2] || "—"; }
      if (clientsEl) { clientsEl.textContent = out[3]; }
    });
  }

  function showResult(html, isError) {
    var box = document.getElementById("update-result");
    if (!box) { return; }
    box.hidden = false;
    box.className = "result-card " + (isError ? "is-error" : "is-ok");
    box.innerHTML = html;
  }

  function handleFile(file) {
    if (!file) { return; }
    var reader = new FileReader();
    reader.onload = function () {
      showResult("&#8987; Envoi vers le serveur en cours…", false);
      CAEKSync.pushClientXlsx(reader.result, file.name).then(function (bilan) {
        if (!bilan.ok) { showResult("&#9888; " + escapeHtml(bilan.error), true); return; }
        var msg = "&#10004; Import envoyé au serveur puis synchronisé.<br>Projets : <strong>" +
          bilan.projetsAjoutes + "</strong> · Clients : <strong>" + bilan.clientsAjoutes + "</strong>.";
        var warn = [];
        if (bilan.ignorees) { warn.push(bilan.ignorees + " projet(s) ignoré(s) (code ou nom manquant)"); }
        if (bilan.doublons) { warn.push(bilan.doublons + " doublon(s) de code dans le fichier"); }
        if (bilan.resInvalides) { warn.push(bilan.resInvalides + " résistance(s) non numérique(s) ignorée(s)"); }
        if (bilan.orphelins) { warn.push(bilan.orphelins + " projet(s) sans client correspondant"); }
        if (warn.length) { msg += "<div class=\"warn\">&#9888; " + escapeHtml(warn.join(" · ")) + "</div>"; }
        showResult(msg, false);
        refreshUpdateStatus();
        renderProjetsListe(true);
      }).catch(function (err) {
        showResult("&#9888; Erreur lors de l'import : " + escapeHtml(err && err.message), true);
      });
    };
    reader.onerror = function () { showResult("&#9888; Lecture du fichier impossible.", true); };
    reader.readAsArrayBuffer(file);
  }

  function renderProjetsListe(forceShow) {
    var box = document.getElementById("update-liste");
    if (!box) { return; }
    Promise.all([CAEKDB.getAllProjets(), CAEKDB.getAllClients()]).then(function (out) {
      var list = out[0] || [];
      var clients = out[1] || [];
      var byId = {};
      clients.forEach(function (c) { byId[c.clientId] = c; });
      list.sort(function (a, b) { return a.codeProjet.localeCompare(b.codeProjet); });
      if (!list.length) {
        box.innerHTML = "<p class=\"hint\">Aucun projet en mémoire.</p>";
      } else {
        var rows = list.map(function (p) {
          var cli = byId[p.clientId];
          var nomClient = cli ? cli.nom : (p.entreprise || "");
          return "<li><span class=\"pcode\">" + escapeHtml(p.codeProjet) + "</span>" +
            "<span class=\"pent\">" + escapeHtml(nomClient) + "</span>" +
            "<span class=\"pnom\">" + escapeHtml(p.nomProjet) + "</span></li>";
        }).join("");
        box.innerHTML = "<ul class=\"plist\">" + rows + "</ul>";
      }
      if (forceShow) { box.hidden = false; }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var input = document.getElementById("update-file");
    if (input) {
      input.addEventListener("change", function () {
        handleFile(input.files && input.files[0]);
        input.value = ""; // permet de reimporter le meme fichier
      });
    }
    var btnVoir = document.getElementById("btn-voir-projets");
    if (btnVoir) {
      btnVoir.addEventListener("click", function () {
        var box = document.getElementById("update-liste");
        if (!box) { return; }
        if (box.hidden) { renderProjetsListe(true); btnVoir.textContent = "Masquer les projets"; }
        else { box.hidden = true; btnVoir.textContent = "Voir les projets chargés"; }
      });
    }
    refreshUpdateStatus();

    // --- Outil interne : donnees d'exemple V2.01 (prefixe DEMO-) ---
    function showDemoResult(html, isError) {
      var box = document.getElementById("demo-result");
      if (!box) { return; }
      box.hidden = false;
      box.className = "result-card " + (isError ? "is-error" : "is-ok");
      box.innerHTML = html;
    }
    var btnDemoLoad = document.getElementById("btn-demo-load");
    if (btnDemoLoad) {
      btnDemoLoad.addEventListener("click", function () {
        if (!window.CAEKDemo) { showDemoResult("&#9888; Module exemple indisponible.", true); return; }
        btnDemoLoad.disabled = true;
        CAEKDemo.load().then(function (r) {
          showDemoResult("&#10004; Données exemple chargées : <strong>" + r.coulages +
            "</strong> coulage(s) + <strong>" + r.lots + "</strong> lot(s) « DEMO- ». " +
            "Vérifiez les badges du menu, le bassin et le module Test de compression.", false);
          if (window.CAEKBadges) { CAEKBadges.refresh(); }
        }).catch(function (err) {
          showDemoResult("&#9888; " + escapeHtml(err && err.message || err), true);
        }).then(function () { btnDemoLoad.disabled = false; });
      });
    }
    var btnDemoClear = document.getElementById("btn-demo-clear");
    if (btnDemoClear) {
      btnDemoClear.addEventListener("click", function () {
        if (!window.CAEKDemo) { showDemoResult("&#9888; Module exemple indisponible.", true); return; }
        if (!window.confirm("Supprimer uniquement les données exemple DEMO ?")) { return; }
        btnDemoClear.disabled = true;
        CAEKDemo.clear().then(function (r) {
          showDemoResult("&#10004; " + (r.coulages + r.lots) + " enregistrement(s) « DEMO- » supprimé(s). " +
            "Vos vraies fiches sont intactes.", false);
          if (window.CAEKBadges) { CAEKBadges.refresh(); }
        }).catch(function (err) {
          showDemoResult("&#9888; " + escapeHtml(err && err.message || err), true);
        }).then(function () { btnDemoClear.disabled = false; });
      });
    }

    if (window.CAEKProfil) { CAEKProfil.init(); }
    if (window.CAEKOperateurs) { CAEKOperateurs.init(); }
    if (window.CAEKSync) { CAEKSync.init(); }
    if (window.CAEKCoulages) { CAEKCoulages.init(); }
    if (window.CAEKLots) { CAEKLots.init(); }
    if (window.CAEKValidation) { CAEKValidation.init(); }
    if (window.CAEKFormulations) { CAEKFormulations.init(); }
    if (window.CAEKCentrales) { CAEKCentrales.init(); }
    if (window.CAEKLaboFilter) { CAEKLaboFilter.init(); }
    if (window.CAEKPush) { CAEKPush.init(); }
    if (window.CAEKNotifLocale) { CAEKNotifLocale.init(); }
    document.addEventListener("caek-sync-done", refreshUpdateStatus);
    if (window.CAEKNouveau) { CAEKNouveau.init(); }
    if (window.CAEKFiche) { CAEKFiche.init(); }
    if (window.CAEKPhotos) { CAEKPhotos.init(); }
    if (window.CAEKRepertoire) { CAEKRepertoire.init(); }
    if (window.CAEKBassin) { CAEKBassin.init(); }
    if (window.CAEKDechets) { CAEKDechets.init(); }
    if (window.CAEKCompression) { CAEKCompression.init(); }
    if (window.CAEKAlertes) { CAEKAlertes.init(); }
    if (window.CAEKBadges) { CAEKBadges.refresh(); }
  });

  /* ---------- Version affichee en pied d'ecran ----------
     On demande sa version au service worker ACTIF plutot que d'ecrire un
     numero en dur : c'est le seul moyen de savoir ce que l'appareil execute
     reellement. Si le telephone tourne encore sur un ancien cache, l'ancien
     numero s'affiche et l'utilisateur sait qu'il doit rafraichir. */
  // Le pied porte data-i18n-skip (le numero de version ne doit jamais etre
  // traduit ni inverse) : les messages d'etat sont donc traduits ici, a la
  // pose. Un numero comme « caek-beton-v94 » n'est pas une cle du
  // dictionnaire et traverse I18N.T inchange.
  function afficherVersion(texte) {
    var el = document.getElementById("app-build");
    if (!el) { return; }
    el.textContent = (window.I18N && I18N.T) ? I18N.T(texte) : texte;
  }

  function lireVersionServiceWorker() {
    // Le worker peut avoir changé alors que cette page garde ses anciens scripts.
    if (window.CAEKStatus) { afficherVersion(CAEKStatus.version); return; }
    if (!("serviceWorker" in navigator)) { afficherVersion("hors cache"); return; }
    navigator.serviceWorker.getRegistration().then(function (reg) {
      var sw = reg && (reg.active || reg.waiting || reg.installing);
      if (!sw) { afficherVersion("hors cache"); return; }
      // MessageChannel : reponse directe, sans écouteur global a nettoyer.
      var canal = new MessageChannel();
      var repondu = false;
      canal.port1.onmessage = function (ev) {
        repondu = true;
        if (ev.data && ev.data.version) { afficherVersion(ev.data.version); }
      };
      sw.postMessage({ type: "version" }, [canal.port2]);
      // Ancien service worker en cache : il ignore ce message et ne repond
      // jamais. Rendre ce cas visible est precisement le but de l'affichage.
      setTimeout(function () {
        if (!repondu) { afficherVersion("version ancienne — rafraîchir"); }
      }, 1500);
    }).catch(function () { afficherVersion(""); });
  }

  /* ---------- Service Worker (hors-ligne) ---------- */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("service-worker.js").then(function () {
        return navigator.serviceWorker.ready;
      }).then(lireVersionServiceWorker).catch(function (err) {
        console.warn("Service Worker non enregistre :", err);
        afficherVersion("hors cache");
      });
    });
  } else {
    window.addEventListener("load", function () { afficherVersion("hors cache"); });
  }
})();
