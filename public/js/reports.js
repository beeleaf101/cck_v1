// System Reports (admin): six server-side SQL reports, one per module, with CSV download and print.
// Uses addEventListener only (no inline handlers) so it works under a strict CSP.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let reports = [];
  let current = null;

  async function getJson(url) {
    const res = await fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function status(text, kind) {
    const el = $('rp-status');
    el.textContent = text;
    el.className = 'rp-status' + (kind ? ' rp-' + kind : '');
  }

  function renderCards() {
    $('rp-cards').innerHTML = reports.map((r) => `
      <button type="button" class="rp-card${current && current.id === r.id ? ' rp-active' : ''}" data-report="${esc(r.id)}">
        <span class="rp-card-title">${esc(r.title)}</span>
        <span class="rp-card-module">${esc(r.module)}</span>
      </button>`).join('');
  }

  function renderTable(d) {
    const numeric = d.columns.map((_, i) => d.rows.length > 0 && d.rows.every((r) => r[i] === null || typeof r[i] === 'number'));
    const head = d.columns.map((c, i) => `<th scope="col"${numeric[i] ? ' class="rp-num"' : ''}>${esc(c)}</th>`).join('');
    const body = d.rows.length
      ? d.rows.map((r) => '<tr>' + r.map((v, i) => `<td${numeric[i] ? ' class="rp-num"' : ''}>${esc(v)}</td>`).join('') + '</tr>').join('')
      : `<tr><td colspan="${d.columns.length}">No data for this report yet.</td></tr>`;
    $('rp-output').innerHTML = `
      <div class="rp-head">
        <h2 id="rp-title">${esc(d.title)}</h2>
        <p class="rp-desc">${esc(d.description)}</p>
        <p class="rp-meta">Module: ${esc(d.module)}${d.semester ? ' · Semester: ' + esc(d.semester) : ''} · ${d.rows.length} rows ·
          Generated ${esc(new Date(d.generated_at).toLocaleString())} · Query ${esc(d.query_ms)} ms</p>
      </div>
      <div class="rp-table-wrap" tabindex="0" role="region" aria-labelledby="rp-title">
        <table class="rp-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
      </div>`;
  }

  async function run(id) {
    current = reports.find((r) => r.id === id) || null;
    renderCards();
    if (!current) return;
    status('Running report…');
    try {
      const d = await getJson('/api/reports/' + encodeURIComponent(id));
      current.data = d;
      renderTable(d);
      $('rp-csv').disabled = false;
      $('rp-print').disabled = false;
      status(`${d.title}: ${d.rows.length} rows`, 'ok');
    } catch (e) {
      status('Could not run the report: ' + e.message, 'err');
    }
  }

  function download() {
    if (!current) return;
    const a = document.createElement('a');
    a.href = '/api/reports/' + encodeURIComponent(current.id) + '?format=csv';
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function print() {
    if (!current || !current.data) return;
    document.body.classList.add('rp-printing');
    const done = () => { document.body.classList.remove('rp-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 1500);
  }

  async function load() {
    const root = $('section-reports');
    if (!root || root.dataset.ready) { if (current) run(current.id); return; }
    root.dataset.ready = '1';
    $('rp-cards').addEventListener('click', (e) => {
      const b = e.target.closest('[data-report]');
      if (b) run(b.dataset.report);
    });
    $('rp-csv').addEventListener('click', download);
    $('rp-print').addEventListener('click', print);
    status('Loading reports…');
    try {
      reports = (await getJson('/api/reports')).reports;
      renderCards();
      await run(reports[0].id);
    } catch (e) {
      status('Could not load the report list: ' + e.message, 'err');
    }
  }

  window.CCKReports = { load };
})();
