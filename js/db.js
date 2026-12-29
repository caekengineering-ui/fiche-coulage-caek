/* ============================================================
   Fiche de coulage terrain - CAEK
   db.js - Acces IndexedDB (stockage local hors-ligne)
   T2 : magasins "projets" et "meta".
   (Les magasins coulages / photos / compteurs viendront en T3-T6.)
   ============================================================ */

var CAEKDB = (function () {
  "use strict";

  var DB_NAME = "caek_coulage";
  var DB_VERSION = 6;
  var _dbPromise = null;

  function open() {
    if (_dbPromise) { return _dbPromise; }
    _dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        if (!db.objectStoreNames.contains("projets")) {
          db.createObjectStore("projets", { keyPath: "codeProjet" });
        }
        if (!db.objectStoreNames.contains("clients")) {
          db.createObjectStore("clients", { keyPath: "clientId" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "cle" });
        }
        if (!db.objectStoreNames.contains("coulages")) {
          db.createObjectStore("coulages", { keyPath: "ref" });
        }
        if (!db.objectStoreNames.contains("compteurs")) {
          db.createObjectStore("compteurs", { keyPath: "codeProjet" });
        }
        if (!db.objectStoreNames.contains("photos")) {
          var sp = db.createObjectStore("photos", { keyPath: "id", autoIncrement: true });
          sp.createIndex("ref", "ref", { unique: false });
        }
        // T7+ : module bassin de conservation.
        // Lots d'eprouvettes en bassin (repartis, en attente d'ecrasement ou ecrases <24h).
        if (!db.objectStoreNames.contains("lots")) {
          var sl = db.createObjectStore("lots", { keyPath: "id", autoIncrement: true });
          sl.createIndex("ref", "ref", { unique: false });
          sl.createIndex("statut", "statut", { unique: false });
        }
        // Archives permanentes des eprouvettes ecrasees (jamais supprimees).
        if (!db.objectStoreNames.contains("archives")) {
          var sa = db.createObjectStore("archives", { keyPath: "id", autoIncrement: true });
          sa.createIndex("ref", "ref", { unique: false });
          sa.createIndex("dateReelle", "dateReelle", { unique: false });
        }
        // Journal des actions (repartition, ecrasement) pour tracabilite.
        if (!db.objectStoreNames.contains("journal")) {
          var sj = db.createObjectStore("journal", { keyPath: "id", autoIncrement: true });
          sj.createIndex("ref", "ref", { unique: false });
          sj.createIndex("date", "date", { unique: false });
        }
        // Phase 1 : OUTBOX persistante des operations a synchroniser.
        // Une entree = une operation idempotente { key (idempotencyKey), ref,
        // uuid, action, attempts, lastError, createdAt, ackAt }.
        if (!db.objectStoreNames.contains("outbox")) {
          var so = db.createObjectStore("outbox", { keyPath: "key" });
          so.createIndex("ref", "ref", { unique: false });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return _dbPromise;
  }

  function tx(store, mode) {
    return open().then(function (db) {
      return db.transaction(store, mode).objectStore(store);
    });
  }

  /* ---------- Projets ---------- */

  // Fusion par CodeProjet : ajout ou mise a jour, sans suppression.
  // Retourne { ajoutes, misAJour }.
  function upsertProjets(liste) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction("projets", "readwrite");
        var store = t.objectStore("projets");
        var res = { ajoutes: 0, misAJour: 0 };
        var i = 0;

        function next() {
          if (i >= liste.length) { return; }
          var item = liste[i++];
          var getReq = store.get(item.codeProjet);
          getReq.onsuccess = function () {
            if (getReq.result) { res.misAJour++; } else { res.ajoutes++; }
            store.put(item);
            next();
          };
          getReq.onerror = function () { next(); };
        }

        next();
        t.oncomplete = function () { resolve(res); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    });
  }

  function getAllProjets() {
    return tx("projets", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function countProjets() {
    return tx("projets", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.count();
        req.onsuccess = function () { resolve(req.result || 0); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* ---------- Clients ---------- */

  // Fusion par clientId : ajout ou mise a jour, sans suppression.
  function upsertClients(liste) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction("clients", "readwrite");
        var store = t.objectStore("clients");
        var res = { ajoutes: 0, misAJour: 0 };
        var i = 0;

        function next() {
          if (i >= liste.length) { return; }
          var item = liste[i++];
          var getReq = store.get(item.clientId);
          getReq.onsuccess = function () {
            if (getReq.result) { res.misAJour++; } else { res.ajoutes++; }
            store.put(item);
            next();
          };
          getReq.onerror = function () { next(); };
        }

        next();
        t.oncomplete = function () { resolve(res); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    });
  }

  function getAllClients() {
    return tx("clients", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getClient(clientId) {
    return tx("clients", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.get(clientId);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function countClients() {
    return tx("clients", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.count();
        req.onsuccess = function () { resolve(req.result || 0); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* ---------- Meta ---------- */

  function setMeta(cle, valeur) {
    return tx("meta", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.put({ cle: cle, valeur: valeur });
        req.onsuccess = function () { resolve(); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getMeta(cle) {
    return tx("meta", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.get(cle);
        req.onsuccess = function () { resolve(req.result ? req.result.valeur : null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getProjet(codeProjet) {
    return tx("projets", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.get(codeProjet);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* ---------- Compteurs (dernier n° par code projet) ---------- */

  // Le compteur historique inclut les suppressions. Seules les fiches
  // encore présentes peuvent réserver un numéro sur cet appareil.
  function peekNextNumero(codeProjet, minimum) {
    return getAllCoulages().then(function (rows) {
      var used = new Set();
      rows.forEach(function (c) {
        if (c.refProvisoire || !c.ref || c.ref.indexOf(codeProjet) !== 0) { return; }
        if (c.codeProjet && c.codeProjet !== codeProjet) { return; }
        var suffix = c.ref.slice(codeProjet.length);
        if (/^[0-9]+$/.test(suffix)) { used.add(Number(suffix)); }
      });
      var n = Number.isSafeInteger(minimum) && minimum > 0 ? minimum : 1;
      if (codeProjet === "API") { n = Math.max(75, n); }
      if (codeProjet === "ECPM") { n = Math.max(159, n); }
      while (used.has(n)) { n++; }
      return n;
    });
  }

  function getCompteur(codeProjet) {
    return getAllCoulages().then(function (rows) {
      return rows.filter(function (c) { return c.codeProjet === codeProjet && !c.refProvisoire; }).length;
    });
  }

  function getCoulage(ref) {
    return tx("coulages", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.get(ref);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function refExists(ref) {
    return getCoulage(ref).then(function (c) { return !!c; });
  }

  function getAllCoulages() {
    return tx("coulages", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  // Contrôle atomique de la référence dans la transaction IndexedDB.
  // Retourne { ok, error }.
  function saveCoulage(coulage) {
    return open().then(function (db) {
      return new Promise(function (resolve) {
        var t = db.transaction(["coulages"], "readwrite");
        var sCoul = t.objectStore("coulages");
        var existe = sCoul.get(coulage.ref);
        existe.onsuccess = function () {
          if (existe.result) {
            t.abort();
            resolve({ ok: false, error: "La référence " + coulage.ref + " existe déjà." });
            return;
          }
          sCoul.put(coulage);
        };
        t.oncomplete = function () { resolve({ ok: true }); };
        t.onerror = function () { resolve({ ok: false, error: t.error && t.error.message }); };
        t.onabort = function () { /* resolu plus haut */ };
      });
    });
  }

  /* ---------- Photos ---------- */

  function addPhoto(ref, categorie, blob, metadata) {
    return tx("photos", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.add({
          ref: ref, categorie: categorie, blob: blob,
          metadata: (metadata && typeof metadata === "object") ? metadata : {},
          dateAjout: new Date().toISOString()
        });
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getPhotosByRef(ref) {
    return tx("photos", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var out = [];
        var idx = store.index("ref");
        var req = idx.openCursor(IDBKeyRange.only(ref));
        req.onsuccess = function (ev) {
          var cur = ev.target.result;
          if (cur) { out.push(cur.value); cur.continue(); }
          else { resolve(out); }
        };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function updatePhoto(photo) {
    return tx("photos", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.put(photo);
        req.onsuccess = function () { resolve({ ok: true }); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function deletePhoto(id) {
    return tx("photos", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.delete(id);
        req.onsuccess = function () { resolve(); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  // Met a jour un coulage existant (ecrase). Ne touche pas au compteur.
  function updateCoulage(coulage) {
    return tx("coulages", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.put(coulage);
        req.onsuccess = function () { resolve({ ok: true }); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  // Le prochain numéro sera recalculé à partir des fiches restantes.
  function deleteCoulage(ref) {
    return getPhotosByRef(ref).then(function (photos) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var t = db.transaction(["coulages", "photos"], "readwrite");
          t.objectStore("coulages").delete(ref);
          var sp = t.objectStore("photos");
          (photos || []).forEach(function (p) { if (p && p.id != null) { sp.delete(p.id); } });
          t.oncomplete = function () { resolve({ ok: true }); };
          t.onerror = function () { reject(t.error); };
          t.onabort = function () { reject(t.error); };
        });
      });
    });
  }

  /* ---------- Lots bassin ---------- */

  function addLots(lots) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction("lots", "readwrite");
        var store = t.objectStore("lots");
        (lots || []).forEach(function (l) { store.add(l); });
        t.oncomplete = function () { resolve({ ok: true }); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    });
  }

  function getAllLots() {
    return tx("lots", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getLotsByRef(ref) {
    return tx("lots", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var out = [];
        var idx = store.index("ref");
        var req = idx.openCursor(IDBKeyRange.only(ref));
        req.onsuccess = function (ev) {
          var cur = ev.target.result;
          if (cur) { out.push(cur.value); cur.continue(); }
          else { resolve(out); }
        };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getLot(id) {
    return tx("lots", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function updateLot(lot) {
    return tx("lots", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.put(lot);
        req.onsuccess = function () { resolve({ ok: true }); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function deleteLot(id) {
    return tx("lots", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.delete(id);
        req.onsuccess = function () { resolve({ ok: true }); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* ---------- Archives ---------- */

  function addArchive(rec) {
    return tx("archives", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.add(rec);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getAllArchives() {
    return tx("archives", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* ---------- Outbox (Phase 1 : operations a synchroniser) ---------- */

  function outboxPut(entry) {
    return tx("outbox", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.put(entry);
        req.onsuccess = function () { resolve(entry); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function outboxGet(key) {
    return tx("outbox", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function outboxAll() {
    return tx("outbox", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function outboxByRef(ref) {
    return outboxAll().then(function (all) {
      return all.filter(function (e) { return e.ref === ref; });
    });
  }

  function outboxDelete(key) {
    return tx("outbox", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.delete(key);
        req.onsuccess = function () { resolve(); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  // Adoption d'une reference OFFICIELLE allouee par le serveur : re-cle le
  // coulage (PK locale = ref) et toutes les donnees rattachees (photos, lots,
  // journal, outbox) de l'ancienne reference provisoire vers la nouvelle.
  function rekeyCoulage(oldRef, newRef) {
    if (!oldRef || !newRef || oldRef === newRef) { return Promise.resolve({ ok: true }); }
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(["coulages", "photos", "lots", "journal", "outbox"], "readwrite");
        var sC = t.objectStore("coulages");
        var getC = sC.get(oldRef);
        getC.onsuccess = function () {
          var c = getC.result;
          if (!c) { return; }
          sC.delete(oldRef);
          c.ref = newRef;
          sC.put(c);
          ["photos", "lots", "journal"].forEach(function (name) {
            var st = t.objectStore(name);
            var idx = st.index("ref");
            idx.openCursor(IDBKeyRange.only(oldRef)).onsuccess = function (ev) {
              var cur = ev.target.result;
              if (cur) {
                var v = cur.value;
                v.ref = newRef;
                cur.update(v);
                cur.continue();
              }
            };
          });
          var so = t.objectStore("outbox");
          so.index("ref").openCursor(IDBKeyRange.only(oldRef)).onsuccess = function (ev) {
            var cur = ev.target.result;
            if (cur) { var e = cur.value; e.ref = newRef; cur.update(e); cur.continue(); }
          };
        };
        t.oncomplete = function () { resolve({ ok: true }); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    });
  }

  /* ---------- Journal des actions ---------- */

  function addJournal(rec) {
    rec.date = rec.date || new Date().toISOString();
    return tx("journal", "readwrite").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.add(rec);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getAllJournal() {
    return tx("journal", "readonly").then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  return {
    upsertProjets: upsertProjets,
    getAllProjets: getAllProjets,
    countProjets: countProjets,
    getProjet: getProjet,
    upsertClients: upsertClients,
    getAllClients: getAllClients,
    getClient: getClient,
    countClients: countClients,
    setMeta: setMeta,
    getMeta: getMeta,
    getCompteur: getCompteur,
    peekNextNumero: peekNextNumero,
    getCoulage: getCoulage,
    refExists: refExists,
    getAllCoulages: getAllCoulages,
    saveCoulage: saveCoulage,
    updateCoulage: updateCoulage,
    deleteCoulage: deleteCoulage,
    addPhoto: addPhoto,
    getPhotosByRef: getPhotosByRef,
    updatePhoto: updatePhoto,
    deletePhoto: deletePhoto,
    addLots: addLots,
    getAllLots: getAllLots,
    getLotsByRef: getLotsByRef,
    getLot: getLot,
    updateLot: updateLot,
    deleteLot: deleteLot,
    addArchive: addArchive,
    getAllArchives: getAllArchives,
    addJournal: addJournal,
    getAllJournal: getAllJournal,
    outboxPut: outboxPut,
    outboxGet: outboxGet,
    outboxAll: outboxAll,
    outboxByRef: outboxByRef,
    outboxDelete: outboxDelete,
    rekeyCoulage: rekeyCoulage
  };
})();
