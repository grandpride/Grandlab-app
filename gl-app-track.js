/* gl-app-track.js (Build 116): Grandlab customer app usage + issues counter.
   Sends small batches to the Grandlab server (POST /gl/public/ta). Read in the Console, screen "App usage".
   Privacy: no cookie, no customer id, no phone or name, nothing typed, no IP kept. A visit has a random code that lives only in this tab (sessionStorage).
   Error text is cleaned here AND on the server. Failed calls: method + path only, never the query string or what was sent.
   Safe by design: everything is inside try/catch, nothing is awaited, the app's own functions are always called through unchanged, and it can be switched off:
     - set localStorage gl_notrack = "1" on a device, or
     - set the Worker variable APP_TRACK_OFF = 1 (the server then drops everything), or
     - remove the one <script src="gl-app-track.js"> line from index.html.
   Load it as a plain <script> right after gl-backend-config.js (before the backend switch), so the fetch wrapper sees every network call. */
(function () {
  'use strict';
  try {
    var w = window, d = document, ls = null;
    try { ls = w.localStorage; } catch (e) {}
    if (w.GL_TA_OFF || w.__glTa) return;
    var nav = w.navigator || {};
    if (nav.doNotTrack === '1' || w.doNotTrack === '1' || nav.globalPrivacyControl) return;           // respect Do Not Track / GPC
    try { if (ls && ls.getItem('gl_notrack') === '1') return; } catch (e) {}
    /* STAGED ROLLOUT: while TA_ON_FOR_EVERYONE is false it only runs on a device that opened the app once with ?ta=on (remembered; ?ta=off forgets it).
       When the test looks right, change false to true (one word) and it runs for every customer. */
    var TA_ON_FOR_EVERYONE = true;
    if (!TA_ON_FOR_EVERYONE) {
      try {
        var mq = /[?&]ta=(on|off)(?:&|$)/.exec((w.location && w.location.search) || '');
        if (mq && ls) { if (mq[1] === 'on') ls.setItem('gl_ta_on', '1'); else ls.removeItem('gl_ta_on'); }
        if (!(ls && ls.getItem('gl_ta_on') === '1')) return;
      } catch (e) { return; }
    }
    var host = (w.location && w.location.hostname) || '';
    var testing = false; try { testing = !!(ls && ls.getItem('gl_ta_test') === '1'); } catch (e) {}
    if (!testing && (host === 'localhost' || host === '127.0.0.1' || host === '')) return;
    w.__glTa = 1;

    var URL_TA = w.GL_TA_URL || 'https://gl-api.jimmykuek94.workers.dev/gl/public/ta';
    var origFetch = typeof w.fetch === 'function' ? w.fetch.bind(w) : null;     // used only for our own sends
    var t0 = 0; try { t0 = performance.now(); } catch (e) {}
    var now = function () { try { return performance.now(); } catch (e) { return Date.now(); } };

    /* ---------- visit id (random, per tab, resets after 30 minutes idle) ---------- */
    var sid = '', sentFacts = false;
    function rnd(n) { var s = '', a = 'abcdefghijklmnopqrstuvwxyz0123456789'; try { var u = new Uint8Array(n); (w.crypto || w.msCrypto).getRandomValues(u); for (var i = 0; i < n; i++) s += a[u[i] % 36]; } catch (e) { for (var j = 0; j < n; j++) s += a[Math.floor(Math.random() * 36)]; } return s; }
    function getSid() {
      var t = Date.now();
      try {
        var r = w.sessionStorage.getItem('gl_ta'), o = r ? JSON.parse(r) : null;
        if (o && o.id && t - o.t < 30 * 60000) { sid = o.id; sentFacts = !!o.f; }
        else { sid = rnd(16); sentFacts = false; }
        w.sessionStorage.setItem('gl_ta', JSON.stringify({ id: sid, t: t, f: sentFacts ? 1 : 0 }));
      } catch (e) { if (!sid) sid = rnd(16); }
      return sid;
    }

    /* ---------- cleaning ---------- */
    function scrub(v, max) {
      try {
        return String(v == null ? '' : v)
          .replace(/https?:\/\/[^\s"')]+/gi, function (u) { return u.split('?')[0].split('#')[0]; })
          .replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, '[email]')
          .replace(/eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.?[A-Za-z0-9_\-]*/g, '[token]')
          .replace(/\+?\d[\d\s\-]{6,}\d/g, '[number]')
          .replace(/\s+/g, ' ').trim().slice(0, max || 200);
      } catch (e) { return ''; }
    }
    function stack3(st) { try { return scrub(String(st || '').split('\n').slice(0, 3).join(' | ').replace(/https?:\/\/[^\s)]*\//g, ''), 400); } catch (e) { return ''; } }
    function pathOf(u) { try { var x = new URL(u, w.location.href); return x.pathname.slice(0, 100); } catch (e) { return ''; } }
    var HOST_OK = /(^|\.)grandlab\.com\.my$|(^|\.)grandpride\.com\.my$|^gl-api\.[a-z0-9\-]+\.workers\.dev$|\.supabase\.co$/i;

    /* ---------- queue + send ---------- */
    var q = [], timer = 0, caps = { err: 0, api: 0, slow: 0, con: 0, auth: 0 }, seenErr = {}, curScreen = '-', lastScreenAt = 0, lastScreenName = '', opened = false;
    function push(e) {
      try {
        if (q.length >= 60) return;
        q.push(e);
        if (!timer) timer = setTimeout(flush, 2500);
      } catch (x) {}
    }
    function flush(leaving) {
      try {
        if (timer) { clearTimeout(timer); timer = 0; }
        if (!q.length) return;
        getSid();
        var batch = q.splice(0, 20), body = { sid: sid, e: batch };
        if (!sentFacts) {
          var c = nav.connection && nav.connection.effectiveType;
          body.s = { ver: String(w.GL_APP_BUILD || (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '') || '').slice(0, 20) || undefined,
            mode: standalone() ? 'installed' : 'browser', lang: nav.language, vw: w.innerWidth, vh: w.innerHeight,
            conn: /^(slow-2g|2g|3g|4g)$/.test(c || '') ? c : undefined, ms: openMs || undefined };
          sentFacts = true;
          try { w.sessionStorage.setItem('gl_ta', JSON.stringify({ id: sid, t: Date.now(), f: 1 })); } catch (e) {}
        }
        var json = JSON.stringify(body), ok = false;
        try { if (nav.sendBeacon) ok = nav.sendBeacon(URL_TA, new Blob([json], { type: 'text/plain' })); } catch (e) {}
        if (!ok && origFetch) { try { origFetch(URL_TA, { method: 'POST', body: json, keepalive: true, mode: 'cors', credentials: 'omit' }).catch(function () {}); } catch (e) {} }
        if (q.length) timer = setTimeout(flush, 1000);
      } catch (x) {}
    }
    function standalone() { try { return nav.standalone === true || (w.matchMedia && w.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; } }
    var openMs = 0;

    /* ---------- events ---------- */
    function screen(name, ms) {
      try {
        var t = Date.now();
        if (name === lastScreenName && t - lastScreenAt < 400) return;   // the same screen reported twice in a row
        lastScreenName = name; lastScreenAt = t; curScreen = name;
        if (!opened) { opened = true; openMs = Math.round(now() - t0); push({ t: 'open', p: name, n: openMs }); }
        var e = { t: 'screen', p: name }; if (ms != null) e.n = Math.min(120000, Math.round(ms));
        push(e);
        if (ms != null && ms > 3000 && caps.slow < 5) { caps.slow++; push({ t: 'slow', p: name, a: 'render', n: Math.min(120000, Math.round(ms)) }); }
      } catch (x) {}
    }
    function err(msg, stack, line) {
      try {
        var m = scrub(msg, 200); if (!m || m === 'Script error.') return;
        if (seenErr[m] || caps.err >= 8) return; seenErr[m] = 1; caps.err++;
        var e = { t: 'err', p: curScreen, a: m }; var s = stack3(stack); if (s) e.b = s; if (line > 0) e.n = line;
        push(e);
      } catch (x) {}
    }
    w.addEventListener('error', function (ev) { try { if (ev && ev.message && !(ev.target && ev.target !== w)) err(ev.message, ev.error && ev.error.stack, ev.lineno); } catch (x) {} });
    w.addEventListener('unhandledrejection', function (ev) { try { var r = ev && ev.reason; err('Unhandled: ' + (r && r.message ? r.message : typeof r === 'string' ? r : 'rejected'), r && r.stack, 0); } catch (x) {} });
    try {   // the app catches many faults and only logs them with console.error: count those too (text only, objects are not read)
      var ce = console.error;
      console.error = function () {
        try { if (caps.con < 6) { var a = arguments, m = ''; for (var i = 0; i < a.length && i < 3; i++) { var v = a[i]; m += (m ? ' ' : '') + (v && v.message ? v.message : typeof v === 'string' ? v : typeof v === 'number' ? v : ''); } if (m) { caps.con++; err('console: ' + m, null, 0); } } } catch (x) {}
        return ce.apply(console, arguments);
      };
    } catch (e) {}

    /* ---------- network: failed calls (method + path only) ---------- */
    if (origFetch) {
      var wrapped = function (input, init) {
        var p = origFetch.apply(null, arguments), st = now();
        try {
          var u = typeof input === 'string' ? input : (input && input.url) || (input && input.href) || '';
          if (u && u.indexOf('/gl/public/ta') < 0) {
            var h = ''; try { h = new URL(u, w.location.href).hostname; } catch (e) {}
            if (HOST_OK.test(h)) {
              var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
              /* every database call goes to the same address (/db), so the table name and the kind of call (not the data) are added: /gl/public/db/gl_wallet/select */
              var keyFor = function () {
                var path = pathOf(u);
                try { if (/\/db$/.test(path) && init && typeof init.body === 'string') { var bj = JSON.parse(init.body); if (bj && /^[a-z0-9_]{1,40}$/.test(bj.table || '') && /^[a-z_]{1,12}$/.test(bj.op || '')) path += '/' + bj.table + '/' + bj.op; } } catch (e) {}
                return method + ' ' + path;
              };
              var authKind = '';   // Build 117: sign-in steps (which step happened + the HTTP status; never the phone number or the code). A wrong code (4xx) is a step, not a fault.
              try { if (/\/phone-number\/send-otp(\?|$)/.test(u) || /\/auth\/v1\/otp(\?|$)/.test(u)) authKind = 'send'; else if (/\/phone-number\/verify(\?|$)/.test(u) || /\/auth\/v1\/verify(\?|$)/.test(u)) authKind = 'verify'; } catch (e) {}
              p.then(function (r) {
                try {
                  var ms = Math.round(now() - st);
                  if (authKind && caps.auth < 10) { caps.auth++; var okA = !!(r && r.status >= 200 && r.status < 300); push({ t: 'auth', p: curScreen, a: authKind === 'send' ? (okA ? 'otp_sent' : 'otp_send_fail') : (okA ? 'otp_ok' : 'otp_fail'), c: r ? r.status : 0 }); }
                  if (r && r.status >= 400 && caps.api < 12 && !(authKind === 'verify' && r.status < 500)) { caps.api++; push({ t: 'api', p: curScreen, a: keyFor(), c: r.status, n: ms }); }
                  else if (ms > 6000 && caps.slow < 5) { caps.slow++; push({ t: 'slow', p: curScreen, a: 'api ' + keyFor(), n: ms }); }
                } catch (x) {}
              }, function () {
                try { if (authKind && caps.auth < 10) { caps.auth++; push({ t: 'auth', p: curScreen, a: authKind === 'send' ? 'otp_send_fail' : 'otp_fail', c: 0 }); } } catch (x) {}
                try { if (caps.api < 12) { caps.api++; push({ t: 'api', p: curScreen, a: keyFor(), c: 0, n: Math.round(now() - st) }); } } catch (x) {}
              });
            }
          }
        } catch (x) {}
        return p;
      };
      try { w.fetch = wrapped; } catch (e) {}
    }

    /* ---------- screens: wrap the app's own functions (they are always called through unchanged) ---------- */
    var NAMES = ['enterGuest', 'openOutletList', 'openOutletDetail', 'openAddVehicle', 'openMyVehicles', 'openCarDetail', 'openPkgHistory', 'openMembership', 'openNotifications', 'openReferralPage',
      'openWarranty', 'openGLWarranty', 'openMysteryBox', 'openCategory', 'openBrand', 'openFlash', 'openService', 'openDateSheet', 'openPaymentSheet', 'openBooking', 'openTopUp', 'openGiftCard',
      'openSpinTasks', 'openAppSpin', 'openFreeSvc', 'openRewardsList', 'openCoinHistory', 'openRedemptionHistory', 'openVouchers', 'openSettings', 'openFeedback', 'openSupport', 'openPolicies',
      'openAbout', 'openEditProfile', 'openMaintenance', 'renderProfileSetup', 'showStep', 'showInstallSheet', 'openAuth', 'openReferral'];
    function track(fn, nameOf) {
      var f = function () {
        var s = now(), name = '-';
        try { name = nameOf.apply(null, arguments); } catch (x) {}
        var r; try { r = fn.apply(this, arguments); } catch (e) { screen(name, now() - s); throw e; }
        try {
          if (r && typeof r.then === 'function') r.then(function () { screen(name, now() - s); }, function (e2) { screen(name, now() - s); err('Screen failed: ' + (e2 && e2.message ? e2.message : typeof e2 === 'string' ? e2 : 'rejected'), e2 && e2.stack, 0); });
          else screen(name, now() - s);
        } catch (x) {}
        return r;
      };
      f.__glta = 1; return f;
    }
    function hook() {
      try {
        if (typeof w.routeTab === 'function' && !w.routeTab.__glta) w.routeTab = track(w.routeTab, function (t) { return 'tab:' + String(t || 'home').replace(/[^a-z0-9_\-]/gi, '').slice(0, 20); });
        for (var i = 0; i < NAMES.length; i++) {
          (function (n) { try { var f = w[n]; if (typeof f === 'function' && !f.__glta) w[n] = track(f, function () { return n; }); } catch (e) {} })(NAMES[i]);
        }
        if (!opened && typeof w.currentTab === 'string' && w.currentTab) screen('tab:' + w.currentTab.replace(/[^a-z0-9_\-]/gi, '').slice(0, 20), null);
      } catch (x) {}
    }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { hook(); setTimeout(hook, 1500); }); else { hook(); setTimeout(hook, 1500); }
    w.addEventListener('load', function () { hook(); });

    /* ---------- offline, install, leaving ---------- */
    w.addEventListener('offline', function () { push({ t: 'offline', p: curScreen, a: 'off' }); });
    w.addEventListener('online', function () { push({ t: 'offline', p: curScreen, a: 'on' }); });
    w.addEventListener('beforeinstallprompt', function () { push({ t: 'install', p: curScreen, a: 'prompt' }); });
    w.addEventListener('appinstalled', function () { push({ t: 'install', p: curScreen, a: 'installed' }); });
    d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden') flush(true); });
    w.addEventListener('pagehide', function () { flush(true); });
    setInterval(function () { flush(); }, 10000);
    w.GL_TA = { flush: flush, version: '116.1' };
  } catch (e) { /* the tracker must never break the app */ }
})();
