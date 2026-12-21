/* gl-wallet-note.js — "Wallet gift due" note for the till (additive, shows only a message).
   After a Bathe Essence wash is taken off a customer's 10x package, ask the server whether the wash count is now exactly 5
   (Free Windscreen Coating) or 10 (Free 3 Steps Hydro Coat). If so, show a gold banner the staff taps away.
   Read only. Never throws, never blocks a sale: any error or no login = nothing happens.
   Use:  glWalletGiftNote(phone)   (call after a wash was deducted)                                              */
(function (g) {
  'use strict';
  function ls(k) { try { return g.localStorage.getItem(k); } catch (e) { return null; } }
  function base() { return String(ls('gl_api_base') || 'https://api.grandlab.com.my').replace(/\/+$/, ''); }
  function show(lines) {
    try {
      var d = g.document, old = d.getElementById('glwNote'); if (old) old.remove();
      var b = d.createElement('div'); b.id = 'glwNote';
      b.setAttribute('style', 'position:fixed;left:12px;right:12px;bottom:16px;z-index:99999;background:#111;color:#f5e6b3;border:2px solid #d4af37;border-radius:14px;padding:14px 16px;font:600 15px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.45)');
      b.innerHTML = '<div style="color:#d4af37;font-weight:800;margin-bottom:6px">🎁 Wash card reward due</div>' + lines.map(function (l) { return '<div></div>'; }).join('');
      var kids = b.querySelectorAll('div'); lines.forEach(function (l, i) { kids[i + 1].textContent = l; });
      var ok = d.createElement('button'); ok.textContent = 'OK, noted';
      ok.setAttribute('style', 'margin-top:10px;background:#d4af37;color:#000;border:0;border-radius:10px;padding:8px 16px;font-weight:800;font-size:14px');
      ok.onclick = function () { b.remove(); }; b.appendChild(ok); d.body.appendChild(b);
    } catch (e) { /* never block */ }
  }
  g.glWalletGiftNote = function (phone) {
    try {
      var t = ls('gl_ba_token'), p = String(phone || '').replace(/\D/g, '');
      if (!t || p.length < 7) return Promise.resolve();
      return g.fetch(base() + '/gl/api/wallet/due?phone=' + encodeURIComponent(p), { headers: { Authorization: 'Bearer ' + t }, credentials: 'omit' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || !j.due || !j.due.length) return;
          show(j.due.map(function (x) { return 'Wash ' + x.at + ' of ' + x.total + ': ' + x.gift + '. Please give it to the customer.'; }));
        }).catch(function () {});
    } catch (e) { return Promise.resolve(); }
  };
})(window);
