// CCK SIS – workflow guide.
// Staff portals: a "Your task" bar at the top of the page showing the three steps
// (make changes → submit to Admin → Admin approves), the current status and a Submit button
// that uses the portal's own submit action. Admin: a semester workflow tracker on the
// dashboard and clear page subtitles. Login: a short "how to sign in" hint.
// Read-only: it never changes data itself; the Submit button clicks the portal's existing button.
(function () {
  'use strict';
  var me = document.currentScript;
  var MODE = (me && me.dataset.portal) || 'admin';

  var PORTALS = {
    hod: { key: 'cck_hod_status_v3', label: 'HOD', name: 'Course assignment',
      task: 'Assign courses to each instructor, check nobody is over their limit, then submit to the Admin.', btn: '#btn-submit-admin' },
    reg1: { key: 'cck_reg1_status', label: 'Registration 1', name: 'Course credits and sections',
      task: 'Check each course\u2019s credits and sections, press Save on any change, then submit to the Admin.', btn: '#btn-submit-admin' },
    reg2: { key: 'cck_reg2_status', label: 'Registration 2', name: 'Instructor setup',
      task: 'Set each instructor\u2019s type, hours and maximum credits, press Save All, then submit to the Admin.', btn: '#btn-submit-admin' },
    facility: { key: 'cck_fac_status', label: 'Facility', name: 'Rooms and labs',
      task: 'Keep the rooms, labs and halls list up to date, then submit to the Admin.', btn: '#btn-submit-admin' },
    nehad: { key: 'cck_nehad_status', label: 'Timetable', name: 'Timetable (Nehad)',
      task: 'Give every course a day and time slot, then submit the timetable to the Admin.', btn: '#tt-submit-btn' },
  };
  var ORDER = ['hod', 'reg1', 'reg2', 'facility', 'nehad'];
  var STATE = {
    draft: { pill: 'Not submitted yet', cls: 'draft', step: 1 },
    resubmit: { pill: 'Changed \u2013 submit again', cls: 'warn', step: 1 },
    rejected: { pill: 'Returned by Admin \u2013 please update', cls: 'bad', step: 1 },
    returned: { pill: 'Returned by Admin \u2013 please update', cls: 'bad', step: 1 },
    submitted: { pill: 'Waiting for Admin approval', cls: 'wait', step: 3 },
    approved: { pill: 'Approved by Admin', cls: 'ok', step: 4 },
    archived: { pill: 'Archived \u2013 read only', cls: 'draft', step: 4 },
  };

  function css() {
    if (document.getElementById('cck-guide-css')) return;
    var l = document.createElement('link');
    l.id = 'cck-guide-css'; l.rel = 'stylesheet'; l.href = '/js/guide.css?v=20261218a';
    document.head.appendChild(l);
  }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
    return null;
  }
  function semKey() {
    try { if (window.CCK && CCK.getActiveSemKey) return CCK.getActiveSemKey() || 'spring2026'; } catch (e) { /* ignore */ }
    return 'spring2026';
  }
  function semLabel(k) {
    try { if (window.CCK && CCK.getSemesterByKey) { var s = CCK.getSemesterByKey(k); if (s && s.label) return s.label; } } catch (e) { /* ignore */ }
    var m = /^(spring|fall|summer)(\d{4})$/.exec(k || '');
    return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) + ' ' + m[2] : k;
  }
  function statusOf(p) {
    var sk = semKey(), v;
    try { v = (JSON.parse(store(PORTALS[p].key) || '{}'))[sk] || 'draft'; } catch (e) { v = 'draft'; }
    try { if (window.CCK && CCK.isArchived && CCK.isArchived(sk)) v = 'archived'; } catch (e) { /* ignore */ }
    return STATE[v] ? v : 'draft';
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // ------------------------------------------------------------ shared: toast, live badge, route
  function toast(msg, kind) {
    var host = document.getElementById('cg-toasts');
    if (!host) { host = el('div', 'cg-toasts'); host.id = 'cg-toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    var t = el('div', 'cg-toast cg-toast-' + (kind || 'info'), msg);
    host.appendChild(t);
    setTimeout(function () { t.classList.add('cg-toast-out'); }, 5200);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 5600);
  }
  function liveBadge() {
    var foot = document.querySelector('.cg-side-foot, .portal-sidebar-footer, .sb-foot, aside.sidebar .sb-bottom, aside.sidebar .sb-foot');
    if (!foot) return;
    var b = document.getElementById('cg-live');
    if (!b) {
      b = el('div', 'cg-live'); b.id = 'cg-live';
      b.innerHTML = '<span class="cg-live-dot" aria-hidden="true"></span><span class="cg-live-txt">Live updates</span>';
      b.title = 'Changes made in other tabs and on other computers appear here within a few seconds';
      foot.insertBefore(b, foot.firstChild);
    }
    var st = window.cckStore && cckStore.status ? cckStore.status() : null;
    var txt = b.querySelector('.cg-live-txt'), v;
    if (!st || !st.role) v = 'Not signed in';
    else if (!st.ok) v = 'Reconnecting\u2026';
    else {
      var s2 = Math.max(0, Math.round((Date.now() - st.last) / 1000));
      v = 'Live: updated ' + (s2 < 5 ? 'just now' : s2 + ' s ago');
    }
    b.classList.toggle('cg-live-off', !st || !st.ok || !st.role);
    if (txt.textContent !== v) txt.textContent = v;
  }
  // the five portals as one route: approved stops are filled, the stop that needs the admin is highlighted
  function route(sts, onPick) {
    var ol = el('ol', 'cg-route');
    ORDER.forEach(function (p, i) {
      var S = STATE[sts[i]];
      var li = el('li', 'cg-stop cg-' + S.cls);
      var b = el('button', 'cg-stop-btn'); b.type = 'button'; b.dataset.portal = p;
      var dot = el('span', 'cg-stop-dot', sts[i] === 'approved' ? '\u2713' : String(i + 1)); dot.setAttribute('aria-hidden', 'true');
      b.appendChild(dot);
      var tx = el('span', 'cg-stop-txt');
      tx.appendChild(el('span', 'cg-stop-name', PORTALS[p].label));
      tx.appendChild(el('span', 'cg-stop-desc', PORTALS[p].name));
      tx.appendChild(el('span', 'cg-stop-st', S.pill));
      b.appendChild(tx);
      b.addEventListener('click', function () { onPick(p); });
      li.appendChild(b); ol.appendChild(li);
    });
    return ol;
  }

  // ------------------------------------------------------------ staff portals
  function portalBar() {
    var P = PORTALS[MODE];
    var main = document.querySelector('main.portal-content, main.main, main');
    if (!P || !main) return;
    var bar = el('section', 'cg-bar');
    bar.id = 'cck-task-bar';
    bar.setAttribute('aria-label', 'Your task');
    main.insertBefore(bar, main.firstChild);
    var last = '', prevSt = null;

    function render() {
      var st = statusOf(MODE), S = STATE[st];
      if (prevSt !== null && st !== prevSt) {
        // the status changed in another tab or on the admin's computer: update the page's own button too
        try { if (typeof window.updateSubmitState === 'function') window.updateSubmitState(); } catch (e) { /* ignore */ }
        try { if (typeof window.updateTTSubmitBar === 'function') window.updateTTSubmitBar(); } catch (e) { /* ignore */ }
        if (st === 'approved') toast('The Admin approved your work for ' + semLabel(semKey()) + '.', 'ok');
        else if (st === 'rejected' || st === 'returned') toast('The Admin returned your work. Make the changes and submit again.', 'bad');
      }
      prevSt = st;
      var compact = store('cck_guide_compact_' + MODE) === '1';
      var sig = st + '|' + compact + '|' + semKey();
      if (sig === last) return;
      last = sig;
      bar.className = 'cg-bar' + (compact ? ' cg-compact' : '');
      bar.innerHTML = '';

      var left = el('div', 'cg-left');
      left.appendChild(el('div', 'cg-eyebrow', 'Your task for ' + semLabel(semKey())));
      left.appendChild(el('div', 'cg-title', P.name));
      if (!compact) left.appendChild(el('p', 'cg-text', P.task));
      bar.appendChild(left);

      var steps = el('ol', 'cg-steps');
      ['Make your changes', 'Submit to Admin', 'Admin approves'].forEach(function (t, i) {
        var n = i + 1;
        var li = el('li', n < S.step ? 'cg-done' : (n === S.step ? 'cg-now' : ''));
        var dot = el('span', 'cg-dot', n < S.step ? '\u2713' : String(n));
        dot.setAttribute('aria-hidden', 'true');
        li.appendChild(dot);
        li.appendChild(el('span', 'cg-step-label', t));
        if (n === S.step) li.setAttribute('aria-current', 'step');
        steps.appendChild(li);
      });
      bar.appendChild(steps);

      var right = el('div', 'cg-right');
      var pill = el('span', 'cg-pill cg-' + S.cls, S.pill);
      pill.setAttribute('role', 'status');
      right.appendChild(pill);
      var canSubmit = st === 'draft' || st === 'resubmit' || st === 'rejected' || st === 'returned';
      if (canSubmit) {
        var b = el('button', 'cg-submit', st === 'draft' ? 'Submit to Admin' : 'Submit again');
        b.type = 'button';
        b.addEventListener('click', function () {
          var orig = document.querySelector(P.btn);
          if (orig) orig.click();
          setTimeout(render, 300);
        });
        right.appendChild(b);
      }
      var t = el('button', 'cg-toggle', compact ? 'Show steps' : 'Hide steps');
      t.type = 'button';
      t.setAttribute('aria-expanded', compact ? 'false' : 'true');
      t.addEventListener('click', function () { store('cck_guide_compact_' + MODE, compact ? '0' : '1'); last = ''; render(); });
      right.appendChild(t);
      bar.appendChild(right);
    }
    render();
    setInterval(function () { render(); liveBadge(); }, 1000);
    window.addEventListener('storage', function () { last = ''; render(); });
    window.addEventListener('cck:remote-update', function () { last = ''; render(); });
  }

  // ------------------------------------------------------------ admin
  var SUB = {
    dashboard: 'Start here: choose a task, or follow the semester workflow',
    students: 'Find, add and edit students; click a row to see the full record',
    allocation: 'Step 1 of scheduling: assign students and sections with the AI engine',
    instructors: 'Instructor availability, loads and assignments',
    timetable: 'Step 2 of scheduling: generate and publish timetables',
    analytics: 'Semester charts with PDF and Excel export',
    predictions: 'Expected enrollment per course from past semesters',
    advising: 'Student progress and recommended courses',
    reports: 'Six server reports, one per module \u2013 download as CSV or print',
    'portal-review': 'Approve or return each portal\u2019s submission',
  };

  function goSection(sec) {
    var a = document.querySelector('.nav-link[data-section="' + sec + '"]');
    if (a) a.click();
  }


  // ------------------------------------------------------------ admin: menu groups
  function navGroups() {
    document.querySelectorAll('.nav-group').forEach(function (g) {
      var btn = g.querySelector('.nav-group-toggle');
      if (!btn || btn.dataset.ready) return;
      btn.dataset.ready = '1';
      var key = 'cck_nav_open_' + g.dataset.group;
      var set = function (open) {
        g.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      };
      set(store(key) === '1');
      btn.addEventListener('click', function () {
        var open = !g.classList.contains('open');
        set(open); store(key, open ? '1' : '0');
      });
    });
  }
  function navTick() {
    // keep the group of the open page expanded, and show how many approvals wait
    var active = document.querySelector('.nav-link.active');
    var g = active && active.closest('.nav-group');
    if (g && !g.classList.contains('open')) {
      g.classList.add('open');
      var b = g.querySelector('.nav-group-toggle');
      if (b) b.setAttribute('aria-expanded', 'true');
    }
    var waiting = ORDER.filter(function (p) { return statusOf(p) === 'submitted'; }).length;
    var pr = document.querySelector('.nav-link[data-section="portal-review"]');
    if (pr && !document.getElementById('pr-badge-total')) {
      var bd = pr.querySelector('.cg-nav-badge');
      if (!bd) { bd = el('span', 'cg-nav-badge'); pr.appendChild(bd); }
      bd.textContent = waiting ? String(waiting) : '';
      bd.style.display = waiting ? '' : 'none';
      bd.setAttribute('aria-label', waiting + ' waiting');
    }
    return waiting;
  }


  // ------------------------------------------------------------ admin: page header (title, breadcrumb, icon)
  var PAGE = {
    dashboard: ['Home', 'Start here', 'home', 'g'],
    students: ['Student Management', 'Daily work', 'students', ''],
    'portal-review': ['Portal Review', 'Daily work', 'approve', 'g'],
    reports: ['System Reports', 'Daily work', 'reports', 'g'],
    allocation: ['Course Allocation', 'More tools \u203a Scheduling', 'schedule', ''],
    timetable: ['Timetable Generation', 'More tools \u203a Scheduling', 'schedule', 'g'],
    instructors: ['Instructor Management', 'More tools \u203a Scheduling', 'students', ''],
    analytics: ['Reports & Analytics', 'More tools \u203a Analysis and advising', 'reports', ''],
    predictions: ['Enrollment Predictions', 'More tools \u203a Analysis and advising', 'predict', 'g'],
    advising: ['Course Advising', 'More tools \u203a Analysis and advising', 'advising', ''],
  };
  function headerTick() {
    var active = document.querySelector('.nav-link.active');
    if (!active) return;
    var P = PAGE[active.dataset.section];
    if (!P) return;
    var t = document.getElementById('admin-page-title');
    if (t && t.textContent !== P[0]) t.textContent = P[0];
    var c = document.getElementById('cg-crumb');
    var crumb = P[1] === 'Start here' ? 'CCK Student Information System' : 'Home \u203a ' + P[1];
    if (c && c.dataset.v !== crumb) { c.dataset.v = crumb; c.textContent = crumb; }
    var hd = document.querySelector('.admin-header');
    var tone = active.dataset.section === 'dashboard' ? 'plain' : (P[3] ? 'green' : 'red');
    if (hd && hd.dataset.tone !== tone) hd.dataset.tone = tone;
    var ic = document.getElementById('cg-page-icon');
    if (ic && ic.dataset.v !== P[2] + P[3]) { ic.dataset.v = P[2] + P[3]; ic.className = 'cg-page-icon' + (P[3] ? ' ' + P[3] : ''); ic.innerHTML = svg(P[2] === 'home' ? 'home' : P[2]); }
    if (document.title.indexOf(P[0]) !== 0) document.title = P[0] + ' \u2013 CCK SIS';
    // keep the connection badge in the sidebar, where it cannot cover the page
    var slot = document.getElementById('cg-status-slot'), badge = document.getElementById('db-status-container');
    if (slot && badge && badge.parentNode !== slot) slot.appendChild(badge);
  }
  function mobileMenu() {
    var b = document.getElementById('cg-menu-btn');
    if (!b || b.dataset.ready) return;
    b.dataset.ready = '1';
    var set = function (open) { document.body.classList.toggle('cg-nav-open', open); b.setAttribute('aria-expanded', open ? 'true' : 'false'); };
    b.addEventListener('click', function () { set(!document.body.classList.contains('cg-nav-open')); });
    document.addEventListener('click', function (e) {
      if (!document.body.classList.contains('cg-nav-open')) return;
      if (e.target.closest('.nav-link') || (!e.target.closest('.admin-sidebar') && !e.target.closest('#cg-menu-btn'))) set(false);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  }

  // ------------------------------------------------------------ admin: home page
  var ICON = {
    students: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    approve: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    schedule: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h2v2H8z"/>',
    reports: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="5"/><rect x="12" y="8" width="3" height="9"/><rect x="17" y="5" width="3" height="12"/>',
    advising: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    predict: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    arrow: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  };
  function svg(name, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>';
  }
  var TILES = [
    { sec: 'students', icon: 'students', title: 'Find or add a student', text: 'Search, add, edit and view any student\u2019s record and history.' },
    { sec: 'portal-review', icon: 'approve', title: 'Approve portal work', text: 'Review what HOD, Registration, Facility and Timetable submitted.', badge: true },
    { sec: 'allocation', icon: 'schedule', title: 'Build the schedule', text: 'Allocate courses and sections, then generate the timetables.' },
    { sec: 'reports', icon: 'reports', title: 'Download a report', text: 'Six ready reports for every module, as Excel (CSV) or PDF.' },
    { sec: 'advising', icon: 'advising', title: 'Advise a student', text: 'Check progress and the courses a student should take next.' },
    { sec: 'predictions', icon: 'predict', title: 'Plan next semester', text: 'See expected enrollment per course from past semesters.' },
  ];
  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? 'Good morning' : (h < 17 ? 'Good afternoon' : 'Good evening');
  }
  function tabKey(t) { var m = /prSwitchTab\('([a-z0-9]+)'/.exec(t.getAttribute('onclick') || ''); return m ? m[1] : ''; }
  function openPortalTab(p) {
    goSection('portal-review');
    setTimeout(function () {
      document.querySelectorAll('#section-portal-review .pr-tab').forEach(function (t) { if (tabKey(t) === p) t.click(); });
    }, 150);
  }
  function nextStep(sts) {
    var waiting = ORDER.filter(function (p, i) { return sts[i] === 'submitted'; });
    var approved = sts.filter(function (s) { return s === 'approved'; }).length;
    if (waiting.length) return { msg: 'Next: review ' + waiting.map(function (p) { return PORTALS[p].label; }).join(', ') + ' in Portal Review.',
      cta: waiting.length === 1 ? 'Review 1 submission' : 'Review ' + waiting.length + ' submissions', go: function () { openPortalTab(waiting[0]); } };
    if (approved === ORDER.length) return { msg: 'All portals are approved. You can run the allocation and publish timetables.', cta: 'Build the schedule', go: function () { goSection('allocation'); } };
    var back = ORDER.filter(function (p, i) { return sts[i] === 'rejected' || sts[i] === 'returned' || sts[i] === 'resubmit'; });
    if (back.length) return { msg: 'Waiting for ' + back.map(function (p) { return PORTALS[p].label; }).join(', ') + ' to send their changes again.', cta: '', go: null };
    return { msg: 'Waiting for the portals to submit. Nothing needs your approval right now.', cta: '', go: null };
  }
  function homeBlock(dash, waiting) {
    var host = document.getElementById('cck-home');
    var sk = semKey();
    var sts = ORDER.map(function (p) { return statusOf(p); });
    var sig = sk + '|' + sts.join(',') + '|' + greeting();
    if (host && host.dataset.sig === sig) return host;
    if (!host) {
      host = el('div', 'cg-home');
      host.id = 'cck-home';
      dash.insertBefore(host, dash.firstChild);
    }
    host.dataset.sig = sig;
    var approved = sts.filter(function (x) { return x === 'approved'; }).length;
    var N = nextStep(sts);
    host.innerHTML =
      '<section class="cg-hero" aria-label="Welcome">' +
        '<img class="cg-hero-logo" src="/images/cck-logo-small.png" alt="" aria-hidden="true">' +
        '<div class="cg-hero-head">' +
          '<div class="cg-hero-text">' +
            '<p class="cg-hero-eyebrow">' + semLabel(sk) + ' semester</p>' +
            '<h2 class="cg-hero-title">' + greeting() + ', Admin</h2>' +
          '</div>' +
        '</div>' +
        '<section id="cck-workflow-card" class="cg-flow" aria-label="Semester workflow">' +
          '<div class="cg-flow-head"><h3 class="cg-flow-title">Semester progress</h3><span class="cg-flow-meta">' + approved + ' of ' + ORDER.length + ' portals approved</span></div>' +
          '<div class="cg-route-slot"></div>' +
          '<div class="cg-next"><span class="cg-next-text">' + N.msg + '</span>' + (N.cta ? '<button type="button" class="cg-cta">' + N.cta + '</button>' : '') + '</div>' +
        '</section>' +
      '</section>' +
      '<h3 class="cg-home-h">What would you like to do?</h3>' +
      '<div class="cg-tiles">' + TILES.map(function (t, i) {
        var bd = t.badge && waiting ? '<span class="cg-tile-badge">' + waiting + ' waiting</span>' : '';
        return '<button type="button" class="cg-tile cg-tone-' + (i % 3) + '" data-go="' + t.sec + '">' +
          '<span class="cg-tile-icon">' + svg(t.icon) + '</span>' +
          '<span class="cg-tile-body"><span class="cg-tile-title">' + t.title + bd + '</span><span class="cg-tile-text">' + t.text + '</span></span>' +
          svg('arrow', 'cg-tile-arrow') + '</button>';
      }).join('') + '</div>';
    host.querySelector('.cg-route-slot').appendChild(route(sts, openPortalTab));
    var cta = host.querySelector('.cg-cta');
    if (cta && N.go) cta.addEventListener('click', N.go);
    host.querySelectorAll('[data-go]').forEach(function (b) {
      b.addEventListener('click', function () { goSection(b.dataset.go); });
    });
    return host;
  }

  // Portal Review: the same route on top, and a status dot on every portal tab
  function reviewRoute() {
    var sec = document.getElementById('section-portal-review');
    if (!sec || !sec.classList.contains('active')) return;
    var sts = ORDER.map(function (p) { return statusOf(p); });
    var sig = semKey() + '|' + sts.join(',');
    var host = document.getElementById('cg-pr-route');
    if (!host) {
      host = el('section', 'cg-pr-route'); host.id = 'cg-pr-route'; host.setAttribute('aria-label', 'Portal status');
      var root = document.getElementById('pr-root');
      sec.insertBefore(host, root || sec.firstChild);
    }
    if (host.dataset.sig !== sig) {
      host.dataset.sig = sig; host.innerHTML = '';
      var waiting = sts.filter(function (x) { return x === 'submitted'; }).length;
      var approved = sts.filter(function (x) { return x === 'approved'; }).length;
      var head = el('div', 'cg-flow-head');
      head.appendChild(el('h3', 'cg-flow-title', waiting ? waiting + (waiting === 1 ? ' portal is' : ' portals are') + ' waiting for you' : (approved === ORDER.length ? 'Every portal is approved' : 'Nothing is waiting for you')));
      head.appendChild(el('span', 'cg-flow-meta', approved + ' of ' + ORDER.length + ' approved. Pick a portal to see its work.'));
      host.appendChild(head);
      host.appendChild(route(sts, function (p) { openPortalTab(p); }));
    }
    sec.querySelectorAll('.pr-tab').forEach(function (t) {
      var i = ORDER.indexOf(tabKey(t));
      var v = i === -1 ? '' : STATE[sts[i]].cls;
      if (t.dataset.st !== v) t.dataset.st = v;
    });
  }

  function adminTick() {
    // dashboard workflow tracker
    navGroups();
    mobileMenu();
    headerTick();
    var waiting = navTick();
    var dash = document.getElementById('section-dashboard');
    if (dash && dash.offsetParent !== null && dash.querySelector('.admin-stats-grid')) homeBlock(dash, waiting);
    reviewRoute();
    liveBadge();
    // subtitles that match the open section
    var active = document.querySelector('.nav-link.active');
    var sub = document.getElementById('admin-page-subtitle');
    if (active && sub) {
      var s = SUB[active.dataset.section];
      if (s && sub.textContent !== s) sub.textContent = s;
    }
    // the database badge belongs to the signed-in app, not the login screen
    var badge = document.getElementById('db-status-container');
    var portal = document.getElementById('admin-portal');
    if (badge) badge.style.display = portal && portal.classList.contains('active') ? 'flex' : 'none';
  }

  // ------------------------------------------------------------ login page
  function loginHelp() {
    var form = document.getElementById('login-form');
    if (!form || document.getElementById('cg-login-help')) return;
    var help = el('div', 'cg-login-help');
    help.id = 'cg-login-help';
    var p1 = el('p'); p1.innerHTML = '<strong>Staff:</strong> your username and password.';
    var p2 = el('p'); p2.innerHTML = '<strong>Students:</strong> your Student ID, and your Civil ID as the password.';
    help.appendChild(p1); help.appendChild(p2);
    form.insertBefore(help, form.firstChild);
    var wrap = document.querySelector('#login-screen .login-wrapper');
    if (wrap && !document.getElementById('cg-login-art')) {
      var art = el('aside', 'cg-login-art'); art.id = 'cg-login-art';
      art.innerHTML = '<img src="/images/cck-logo-small.png" alt="" width="64" height="64" class="cg-login-mark">' +
        '<p class="cg-login-kicker">Canadian College of Kuwait</p>' +
        '<h2 class="cg-login-h">One place for every student, course and timetable.</h2>' +
        '<ul class="cg-login-list"><li>Staff prepare the semester in their own portal</li><li>The Admin reviews and approves each part</li><li>Students see their courses, grades and timetable</li></ul>';
      wrap.insertBefore(art, wrap.firstChild);
      wrap.classList.add('cg-login-split');
    }
    var forgot = document.querySelector('.forgot-link');
    if (forgot) {
      var tip = el('p', 'cg-forgot-tip', 'Students: your password is your Civil ID. Staff: ask the Admin to set a new password for you.');
      tip.id = 'cg-forgot-tip';
      tip.hidden = true;
      forgot.setAttribute('aria-controls', 'cg-forgot-tip');
      forgot.setAttribute('aria-expanded', 'false');
      forgot.setAttribute('role', 'button');
      var grp = forgot.closest('.form-group');
      if (grp) grp.appendChild(tip);
      forgot.addEventListener('click', function (e) {
        e.preventDefault();
        tip.hidden = !tip.hidden;
        forgot.setAttribute('aria-expanded', tip.hidden ? 'false' : 'true');
      });
    }
  }

  function start() {
    css();
    if (MODE === 'admin') {
      loginHelp();
      adminTick();
      setInterval(adminTick, 1000);
      // correct the page title at once whenever other code changes it
      var tt = document.getElementById('admin-page-title');
      if (tt && window.MutationObserver) new MutationObserver(function () { headerTick(); }).observe(tt, { childList: true, characterData: true, subtree: true });
      var nav = document.querySelector('.admin-nav');
      if (nav) nav.addEventListener('click', function (e) {
        setTimeout(headerTick, 0);
        // a new page starts at the top, not where the last page was scrolled to
        if (e.target.closest('.nav-link')) setTimeout(function () { window.scrollTo(0, 0); var c = document.querySelector('.admin-content'); if (c) c.scrollTop = 0; }, 0);
      });
      // build the home page in the same frame the dashboard is drawn, so nothing jumps
      var d = document.getElementById('section-dashboard');
      if (d && window.MutationObserver) {
        var busy = false;
        new MutationObserver(function () { if (busy) return; busy = true; try { adminTick(); } finally { busy = false; } })
          .observe(d, { childList: true });
      }
      var redo = function () { var h = document.getElementById('cck-home'); if (h) h.dataset.sig = ''; var r = document.getElementById('cg-pr-route'); if (r) r.dataset.sig = ''; adminTick(); };
      window.addEventListener('storage', redo);
      window.addEventListener('cck:remote-update', function (e) {
        redo();
        var keys = (e.detail && e.detail.keys) || [];
        if (keys.indexOf('cck_registration_requests') !== -1) {
          var before = {};
          (window.RegistrationRequests || []).forEach(function (r) { before[r.id] = r.status; });
          try { window.RegistrationRequests = JSON.parse(localStorage.getItem('cck_registration_requests') || '[]'); } catch (x) { /* ignore */ }
          var role = window.CCK_SESSION && CCK_SESSION.role;
          (window.RegistrationRequests || []).forEach(function (r) {
            if (role === 'student' && before[r.id] && before[r.id] !== r.status) toast('Your registration request was ' + r.status + '.', r.status === 'approved' ? 'ok' : 'info');
            if (role !== 'student' && !before[r.id] && r.status === 'pending') toast('New registration request from ' + (r.studentName || r.studentId || 'a student') + '.', 'info');
          });
        }
      });
    } else if (MODE === 'hub') {
      setInterval(liveBadge, 1000);
    } else {
      portalBar();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.CCKGuide = { statusOf: statusOf, portals: ORDER, toast: toast };
})();
