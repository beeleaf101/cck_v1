# CCK SIS – Student Information System

Student Information System for the Canadian College of Kuwait: AI course allocation, timetable
generation, enrollment predictions, a student portal and an admin dashboard.

It runs on **Cloudflare Workers** with a **Cloudflare D1** database. The Worker serves the
website and a small JSON API; private data (students, enrollments, grades) lives only in D1 and
is returned only to logged-in users.

## How it fits together

```
Browser ──► Cloudflare Worker (src/worker.js)
              ├─ /            static site from public/
              └─ /api/*       login + data API ──► D1 database (cck-sis-db)
```

| Who | Logs in with | Opens | Can see / do |
|-----|--------------|-------|--------------|
| Admin | `admin` | Admin portal (+ every staff page) | Everything; approves portal submissions and student requests |
| HOD | `hod` | `hod.html` | Assign courses to instructors, submit to admin |
| Registration 1 | `reg1` | `registration1.html` | Course credits, submit to admin |
| Registration 2 | `reg2` | `registration2.html` | Instructors: full/part time, qualification, hours, max credits |
| Facility | `facility` | `facility.html` | Classrooms, labs, halls |
| Course Structure | `nehad` | `nehad.html` | Lecture/lab structure and timetable slots |
| Student | Student ID + Civil ID | Student portal / `student_hub.html` | Own record and grades; registration requests |

All logins go through the server, and staff pages are blocked for anyone without the right login.

### How the portals work together

The portals keep their working data in `cck_*` keys (originally browser localStorage).
`public/js/cck-store.js` stores those keys in the D1 table `shared_state`, so every user on
every device sees the same data. A portal saves drafts and **submits**; the admin sees the
submission under **Portal Review** and **approves** or returns it. Only the admin can approve
(the server refuses an "approved" status from anyone else), and Course Allocation uses a
portal's data only once it is approved.

Passwords are checked on the server. Sessions use an HttpOnly cookie. After 5 wrong
passwords from one address, login is locked for 15 minutes.

## Project structure

```
├── src/worker.js            Cloudflare Worker: website + API
├── wrangler.jsonc           Worker and D1 settings
├── database/
│   ├── schema.sql           D1 schema (all tables, views, settings)
│   └── schema.postgres.sql  Original Supabase schema, for reference
├── tools/
│   ├── build-seed.mjs       Builds SQL to load data into D1
│   └── generate_excel_timetable.py
└── public/                  The website
    ├── index.html, app.js, styles.css
    ├── courses.json, instructors.json, study_plans*.json, ...   (public data)
    └── js/
        ├── d1-client.js             Talks to the API (replaces Supabase)
        ├── database-integration.js  Allocations, timetables, semesters
        ├── data-sync.js             "Sync All Data" admin tools
        └── enrollment-prediction.js AI predictions
```

`students.json`, `enrollments.json` and `historical_grades.json` are **not** in this repo.
They contain personal data and are loaded straight into D1.

## Setup

```bash
npm install

# 1. Create the database, then put its id in wrangler.jsonc ("database_id")
npx wrangler d1 create cck-sis-db

# 2. Create the tables
npm run db:schema

# 3. Load data: put students.json, enrollments.json and historical_grades.json
#    in a private/ folder (ignored by git), then:
node tools/build-seed.mjs --admin-password "choose-a-strong-password"
npm run db:seed

# 4. Deploy
npm run deploy
```

To run locally: `npm run db:schema:local && npm run db:seed:local && npm run dev`, then open
http://localhost:8787.

### Deploy on every push

In the Cloudflare dashboard: **Workers & Pages → Create → Import a repository**, pick this repo.
Cloudflare then builds and deploys each push to `main`. To use your own domain:
**the Worker → Settings → Domains & Routes → Add → Custom domain**.

## API

| Method | Path | Who |
|--------|------|-----|
| POST | `/api/auth/login` | anyone |
| POST | `/api/auth/logout` | logged in |
| GET | `/api/auth/me` | anyone |
| POST | `/api/auth/password` | admin |
| GET | `/api/data` | logged in (scoped by role) |
| GET | `/api/historical-grades` | logged in (scoped by role) |
| POST / PUT / DELETE | `/api/students[/:id]` | admin |
| POST | `/api/query` | admin (allocations, timetables, sync) |
| POST | `/api/admin/delete-all` | admin + password |
| POST | `/api/admin/staff-password` | admin (set a staff account's password) |
| GET | `/api/state` | logged in (shared portal data, filtered by role) |
| PUT | `/api/state/:key` | logged in (write rules depend on role) |
| GET | `/api/reports` | admin (list of system reports) |
| GET | `/api/reports/:id[?format=csv]` | admin (run one report; CSV download) |
| GET | `/api/health` | anyone |

### Ease of use

- Every staff portal opens with a **Your task** bar: what to do this semester, the three steps (make changes → submit to Admin → Admin approves), the current status and a Submit button.
- The admin dashboard shows a **Semester workflow** tracker for the five portals with what to do next.
- The admin **Home** page greets the user and offers six task tiles (find a student, approve portal work, build the schedule, download a report, advise a student, plan next semester).
- The admin menu shows only four main items (Home, Student Management, Portal Review with a count of approvals waiting, System Reports); the other tools are folded under **More tools → Scheduling** and **Analysis and advising**.
- The workflow guide is `public/js/guide.js` and `public/js/guide.css`; it only reads the saved status and uses each portal's own Submit button.

### System reports

Admin → **System Reports** runs six reports on the server, one per module, and downloads any of them as CSV (Excel) or prints them:

| Report | Module |
|---|---|
| Course enrollment | Registration 1, SIS entry |
| Student status and academic standing | Student management, Student Hub |
| Grade distribution and pass rate | Academic history, prediction |
| Instructor workload | HOD assignment, Registration 2 |
| Room and facility utilisation | Facility, Nehad timetable |
| Portal submission and approval | Approval workflow, all portals |

The portals also keep their own exports: admin analytics PDF/Excel, HOD instructor summaries, timetable Excel/CSV (Nehad) and the student's timetable PDF and calendar file.

## Data statistics

| Entity | Count |
|--------|-------|
| Students | 662 |
| Courses | 131 |
| Instructors | 24 |
| Enrollment rows | 2,527 |
| Historical grade records | 2,235 |

---
Canadian College of Kuwait
