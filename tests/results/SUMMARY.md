# CCK SIS – test results

Run: 2026-12-17 18:16 +03  
**Overall: COMPLETE – ALL PASSED**

| Suite | Tool | Checks | Failed | Status |
|---|---|---|---|---|
| Unit + integration + security | Node.js test runner | 73 | 0 | Complete – Passed |
| Code coverage (server) | node --experimental-test-coverage | 92.37% lines | 0 | Complete – Passed (85.4% branches) |
| Code quality | ESLint 10 | all .js files | 0 | Complete – Passed |
| HTML validation | html-validate 11 | 8 pages | 0 | Complete – Passed |
| Secret scan | secretlint 14 | all files | 0 | Complete – Passed |
| Dependency audit | npm audit | all packages | 0 | Complete – Passed |
| Private data in repository | scan_private_data.py | 117 files | 0 | Complete – Passed |
| Data validation (real files) | validate_dataset.py | 19 | 0 | Complete – Passed |
| End-to-end workflow | Playwright (Chromium) | 78 | 0 | Complete – Passed |
| Every button, every screen | Playwright crawl | 539 clicks / 42 screens | 0 | Complete – Passed |
| Accessibility (WCAG 2.1 AA) | axe-core 4 | 21 screens | 0 | Complete – Passed |
| Load (100 students) | Python threads | 600 requests | 0 | Complete – Passed (199.9 req/s) |
