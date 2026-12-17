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
    l.id = 'cck-guide-css'; l.rel = 'stylesheet'; l.href = '/js/guide.css';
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

  // ------------------------------------------------------------ staff portals
  function portalBar() {
    var P = PORTALS[MODE];
    var main = document.querySelector('main.portal-content, main.main, main');
    if (!P || !main) return;
    var bar = el('section', 'cg-bar');
    bar.id = 'cck-task-bar';
    bar.setAttribute('aria-label', 'Your task');
    main.insertBefore(bar, main.firstChild);
    var last = '';

    function render() {
      var st = statusOf(MODE), S = STATE[st];
      var compact = store('cck_guide_compact_' + MODE) === '1';
      var sig = st + '|' + compact + '|' + semKey();
      if (sig === last) return;
      last = sig;
      bar.className = 'cg-bar' + (compact ? ' cg-compact' : '');
      bar.innerHTML = '';

      var left = el('div', 'cg-left');
      left.appendChild(el('div', 'cg-eyebrow', 'Your task \u00b7 ' + semLabel(semKey())));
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
    setInterval(render, 1500);
    window.addEventListener('storage', function () { last = ''; render(); });
  }

  // ------------------------------------------------------------ admin
  var SUB = {
    dashboard: null, // set by the dashboard itself (semester)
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

  function workflowCard(host) {
    var sk = semKey();
    var sts = ORDER.map(function (p) { return statusOf(p); });
    var sig = sk + '|' + sts.join(',');
    if (host.dataset.sig === sig) return;
    host.dataset.sig = sig;
    var approved = sts.filter(function (s) { return s === 'approved'; }).length;
    var waiting = ORDER.filter(function (p, i) { return sts[i] === 'submitted'; });
    host.innerHTML = '';
    host.className = 'cg-flow';

    var head = el('div', 'cg-flow-head');
    var h = el('h3', 'cg-flow-title', 'Semester workflow \u00b7 ' + semLabel(sk));
    head.appendChild(h);
    var meta = el('span', 'cg-flow-meta', approved + ' of ' + ORDER.length + ' portals approved');
    head.appendChild(meta);
    host.appendChild(head);

    var bar = el('div', 'cg-progress');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(ORDER.length));
    bar.setAttribute('aria-valuenow', String(approved));
    bar.setAttribute('aria-label', 'Portals approved');
    var fill = el('span', 'cg-progress-fill'); fill.style.width = (100 * approved / ORDER.length) + '%';
    bar.appendChild(fill);
    host.appendChild(bar);

    var row = el('ol', 'cg-flow-steps');
    ORDER.forEach(function (p, i) {
      var S = STATE[sts[i]];
      var li = el('li', 'cg-flow-step cg-' + S.cls);
      var btn = el('button', 'cg-flow-btn');
      btn.type = 'button';
      btn.appendChild(el('span', 'cg-flow-num', String(i + 1)));
      var txt = el('span', 'cg-flow-txt');
      txt.appendChild(el('span', 'cg-flow-name', PORTALS[p].label));
      txt.appendChild(el('span', 'cg-flow-desc', PORTALS[p].name));
      txt.appendChild(el('span', 'cg-flow-st', S.pill));
      btn.appendChild(txt);
      btn.title = 'Open Portal Review';
      btn.addEventListener('click', function () { goSection('portal-review'); });
      li.appendChild(btn);
      row.appendChild(li);
    });
    host.appendChild(row);

    var next = el('div', 'cg-next');
    var msg;
    if (waiting.length) msg = 'Next: review ' + waiting.map(function (p) { return PORTALS[p].label; }).join(', ') + ' in Portal Review.';
    else if (approved === ORDER.length) msg = 'All portals are approved. You can run the allocation and publish timetables.';
    else msg = 'Waiting for the portals to submit. Nothing needs your approval right now.';
    next.appendChild(el('span', 'cg-next-text', msg));
    if (waiting.length) {
      var go = el('button', 'cg-submit', 'Open Portal Review');
      go.type = 'button';
      go.addEventListener('click', function () { goSection('portal-review'); });
      next.appendChild(go);
    }
    host.appendChild(next);
  }

  function adminTick() {
    // dashboard workflow tracker
    var dash = document.getElementById('dashboard-content') || document.getElementById('section-dashboard');
    if (dash && dash.offsetParent !== null) {
      var host = document.getElementById('cck-workflow-card');
      if (!host) {
        host = el('section');
        host.id = 'cck-workflow-card';
        host.setAttribute('aria-label', 'Semester workflow');
        var banner = dash.querySelector('.cg-sem-banner');
        if (banner && banner.parentNode) banner.parentNode.insertBefore(host, banner.nextSibling);
        else dash.insertBefore(host, dash.firstChild);
      }
      workflowCard(host);
    }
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
      window.addEventListener('storage', function () { var h = document.getElementById('cck-workflow-card'); if (h) h.dataset.sig = ''; });
    } else {
      portalBar();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.CCKGuide = { statusOf: statusOf, portals: ORDER };
})();
