// Code PWA réel, réponses différées isolées, aucune connexion serveur.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const { JSDOM } = require(require.resolve('jsdom', { paths: [path.join(root, '.audit-runtime')] }));
const dom = new JSDOM('<section id="screen-accueil" class="screen"><span id="badge-validation" hidden></span></section><section id="screen-login" class="screen"></section><div id="valid-liste"></div>', { runScripts: 'outside-only', url: 'https://isolated.invalid/' });
const w = dom.window;
let token = 'session-A', admin = true;
const requests = [];
const tick = () => new Promise(resolve => setImmediate(resolve));
w.scrollTo = () => {};
w.CAEKOperateurs = { isAdmin: () => admin, token: () => token, init() {}, renderAll() {} };
w.CAEKServer = {
  configured: () => true,
  listCoulages: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
  listLots: async () => [], adminListLabos: async () => ({ labos: [] })
};
for (const name of ['model', 'integrite', 'validation', 'app']) {
  w.eval(fs.readFileSync(path.join(root, 'module_beton_caek/js', name + '.js'), 'utf8'));
}
const rows = n => Array.from({ length: n }, (_, i) => ({ ref: 'TEST-' + i, statut: 'soumis', payload: {} }));
const badge = w.document.getElementById('badge-validation');
(async () => {
  try {
    await tick();
    for (const r of requests.splice(0)) r.resolve([]);
    await tick();
    w.CAEKApp.navigate('screen-accueil');
    const old = requests.at(-1);
    w.CAEKApp.navigate('screen-login');
    token = 'session-B';
    w.CAEKApp.navigate('screen-accueil');
    requests.at(-1).resolve(rows(2));
    await tick();
    old.resolve(rows(9));
    await tick();
    assert.equal(badge.textContent, '2', 'La réponse de la session A ne remplace pas le compteur B');
    w.CAEKValidation.updateBadge();
    const earlier = requests.at(-1);
    w.CAEKValidation.updateBadge();
    requests.at(-1).resolve(rows(3));
    await tick();
    earlier.resolve(rows(8));
    await tick();
    assert.equal(badge.textContent, '3', 'Ordre inversé dans la même session');
    for (const change of [() => { token = 'session-C'; }, () => { admin = false; }]) {
      w.CAEKValidation.updateBadge();
      change();
      requests.at(-1).resolve(rows(7));
      await tick();
      assert.equal(badge.textContent, '3', 'Contexte changé sans nouvelle requête : réponse ignorée');
    }
    w.CAEKValidation.updateBadge();
    assert.equal(badge.hidden, true, 'Accueil sans droit : badge masqué');
    admin = true;
    w.CAEKValidation.updateBadge();
    const stale = requests.at(-1);
    const refresh = w.CAEKValidation.refresh();
    requests.at(-1).resolve(rows(4));
    await refresh;
    stale.resolve(rows(6));
    await tick();
    assert.equal(badge.textContent, '4', 'Un badge ancien ne remplace pas le rendu de validation');
    console.log('OK : navigation/session, ordre inversé, droits et concurrence avec refresh.');
  } finally { w.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
