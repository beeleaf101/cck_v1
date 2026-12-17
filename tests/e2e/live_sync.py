"""Live updates between two open pages, with no reload.
The HOD submits in one browser; we time how long the admin's open Home page takes to show it.
The admin approves; we time how long the HOD's open page takes to show "Approved by Admin".
Synthetic accounts only. Usage: python3 tests/e2e/live_sync.py --base http://127.0.0.1:8788 --out tests/results/live.json"""
import argparse, json, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('--base', default='http://127.0.0.1:8788'); ap.add_argument('--out')
A = ap.parse_args(); B = A.base


def login(pg, u, pw):
    pg.goto(B + '/'); pg.fill('#login-id', u); pg.fill('#login-password', pw)
    pg.click('#login-form button[type=submit]'); pg.wait_for_timeout(4000)


def wait_for(fn, limit=15):
    t = time.time()
    while time.time() - t < limit:
        if fn(): return round(time.time() - t, 1)
        time.sleep(0.2)
    return None


errs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ad = b.new_context(viewport={'width': 1440, 'height': 900}).new_page(); ad.on('pageerror', lambda e: errs.append(str(e)))
    hod = b.new_context(viewport={'width': 1440, 'height': 900}).new_page(); hod.on('pageerror', lambda e: errs.append(str(e)))
    login(ad, 'admin', 'Test-Admin-Pass-01'); login(hod, 'hod', 'Test-Hod-Pass-01')
    hod.click('#btn-submit-admin')
    t1 = wait_for(lambda: 'Waiting for Admin approval' in ad.inner_text('#cck-workflow-card'))
    cta = ad.inner_text('#cck-home .cg-cta') if ad.locator('#cck-home .cg-cta').count() else ''
    ad.click('#cck-home .cg-cta'); ad.wait_for_timeout(1000)
    tab = ad.evaluate("[...document.querySelectorAll('.pr-tab.active')].map(e => e.textContent.trim())")
    ad.evaluate("prApprove('hod')")
    t2 = wait_for(lambda: 'Approved by Admin' in hod.inner_text('#cck-task-bar') and 'pprov' in hod.inner_text('#btn-submit-admin'))
    hod.wait_for_timeout(300)
    toast = hod.inner_text('#cg-toasts') if hod.locator('#cg-toasts').count() else ''
    b.close()

res = {'admin_sees_submission_s': t1, 'next_step_button': cta, 'button_opens_tab': tab,
       'hod_sees_approval_s': t2, 'hod_message': toast, 'page_errors': errs,
       'passed': bool(t1 is not None and t2 is not None and 'HOD' in ' '.join(tab) and 'approved' in toast and not errs)}
print(json.dumps(res, indent=1))
if A.out: json.dump(res, open(A.out, 'w'), indent=1)
raise SystemExit(0 if res['passed'] else 1)
