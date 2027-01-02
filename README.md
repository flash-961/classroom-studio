# Classroom Studio

A responsive full-stack learning management platform (students, teachers, admins) built with **Node.js + Express + MongoDB Atlas**. It pairs a zero-build vanilla-JS Progressive Web App (PWA) frontend with a REST API, GridFS file storage, an OOP domain layer, and features designed to fill common gaps in Google Classroom.

- **Backend:** Express REST API + **MongoDB Atlas** (Mongoose) with **JWT auth + bcrypt**, role-based access control, **Multer + MongoDB GridFS** file storage, bulk ZIP export, email/verification/reset utilities, and real-time events. Secured with CORS, Helmet, rate limiting, and compression.
- **Frontend:** Responsive vanilla-JS SPA (no build step) with dark mode, mobile bottom-nav, off-canvas sidebar, and offline/PWA support (`sw.js`, `site.webmanifest`, `offline.js`).
- **Original Prototype:** Preserved at `/prototype` (`public/prototype`) with original frontend bug fixes applied.

---

## Quick Start

```bash
# 1) Install dependencies
npm install

# 2) Configure environment variables
cp .env.example .env          # edit .env with your settings

# 3) Optional: seed demo data
npm run seed

# 4) Run the server
npm start                     # http://localhost:4000
```

For local development with auto-reload, run `npm run dev`.

### MongoDB Atlas Setup (Required for Production)

1. Create a cluster at https://www.mongodb.com/atlas.
2. Under **Database Access**, create a database user.
3. Under **Network Access**, allow your server IP (restrict `0.0.0.0/0` before going live with real data).
4. Add your connection details to `.env`:

```env
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.abcd.mongodb.net/classroom?retryWrites=true&w=majority
MONGODB_DB=classroom
JWT_SECRET=<long-random-string>
NODE_ENV=production
```

> **Development fallback:** When `MONGODB_URI` is omitted in development, the app automatically starts an in-memory MongoDB instance (`mongodb-memory-server`). You can force this mode with `USE_MEMORY_DB=true`. In production (`NODE_ENV=production`), `MONGODB_URI` is required.

### Scripts

- `npm start` — start the production server (`src/server.js`)
- `npm run dev` — start with `--watch`
- `npm run seed` — populate demo accounts and sample data (`scripts/seed-demo.js` / `src/utils/seed.js`)
- `scripts/create-admin.js` — create an admin account directly
- `node test/domain.js` — run OOP domain layer unit checks
- `node test/smoke.js` — run API smoke tests

### Demo Credentials (Local Only)

After running `npm run seed` (change or avoid these in production):

- **Admin:** `admin@classroom.pk` / `Admin12345!`
- **Teacher:** `amalik@lgs.edu.pk` / `Teacher12345!`
- **Student:** `ahmed.khan@student.pk` / `Student12345!`
- **Sample Class Join Code:** `PHY-10A` (Physics 10)

---

## Key Features

- **Authentication & Security:** Register, login, email verification (`EmailVerification`), password reset (`PasswordReset`), JWT sessions, role-based access control, and audit logging (`AuditLog`).
- **Classes, Groups & Enrollment:** Create/archive/trash/restore classes, join via code, manage rosters and roles, and organize student groups.
- **Classwork & Quizzes:** Assignments, quizzes, materials, questions, and announcements with draft/publish/schedule/restore flows, plus AI-assisted **quiz generation** (`quizGenerate`) and **file text extraction** (`fileText.js`).
- **Submissions & Grading:** File/link submissions, extension requests (`ExtensionRequest`), rubric scoring, draft vs. final grades, grade history, bulk grade-all, excused/missing states, and CSV exports.
- **File Storage & Bulk Exports:** Real GridFS uploads, inline viewing/downloading, PDF utilities (`pdf.js`), and ZIP exports for class materials, submissions, and full class exports.
- **Attendance & Analytics:** Attendance sessions (present, absent, tardy, excused), per-student summaries, CSV exports, dashboards, and class analytics.
- **Communication & Notifications:** Direct messaging/conversations, classwork comments, persisted in-app notifications with preferences (`NotificationPreference`), email utilities (`mail.js`), digests (`digests.js`), reminders (`reminders.js`), and live event streaming (`events.js`).
- **AI Assistant & Support:** Built-in assistant threads/messages (`assistant.js`) and support ticketing (`support.js`).
- **Admin & Settings:** Dedicated admin routes (`admin.js`) with configurable platform settings (`Setting`).
- **PWA & Offline Support:** Service worker (`public/sw.js`), web manifest (`public/site.webmanifest`), and offline helper (`public/js/offline.js`).

---

## Original Prototype Fixes

The static frontend prototype is preserved in `public/prototype` with these bugs fixed:

1. Added the missing `Activity` icon (and fixed `UserCheck`) to prevent `ReferenceError` crashes on Admin, Analytics, and Profile screens.
2. Fixed variable shadowing in the admin enrollment chart (`.map((v, i) => h("span"...))`).
3. Fixed incorrect icon mappings (`LayoutGrid`, `Library`, `LockKeyhole`, and `Sun`).
4. Replaced placeholder upload confirmations with real MongoDB GridFS uploads and downloads in the main app.

---

## Design Patterns & OOP (Domain Layer)

The framework-free domain layer lives in `src/domain/` and is verified by `node test/domain.js`.

| Pattern | Purpose | Key Classes | Location |
|---|---|---|---|
| **Observer** | Notify students of new posts/grades and teachers of submissions without tight coupling. | `Subject`, `ClassRoomSubject`, `Observer`, `StudentObserver`, `TeacherObserver` | `src/domain/observer/*.js`, `src/utils/classroomEvents.js` |
| **Factory** | Centralize creation of users and classwork post types. | `AccountFactory`, `PostFactory`, `ClassPost`, `AssignmentPost`, `QuizPost`, `MaterialPost`, `QuestionPost`, `AnnouncementPost` | `src/domain/accounts/AccountFactory.js`, `src/domain/classwork/PostFactory.js` |
| **Strategy** | Swap grading schemes and late penalty policies per class. | `GradingScheme`, `LatePenaltyPolicy` | `src/domain/grading/*.js` |
| **Composite** | Compute totals and pending counts uniformly across posts and topics. | `ClassComponent`, `PostLeaf`, `TopicComposite`, `ClassComposite`, `ClassRoom` | `src/domain/composite/ClassComposite.js`, `src/domain/classroom/ClassRoom.js` |

**OOP Pillars:** Encapsulation (`Submission` & `ClassPost` validation/private fields), Inheritance (`Account`, `ClassPost`, `ClassComponent` hierarchies), Polymorphism (overridden role, display, and grading methods), and Abstraction (base classes in `src/domain/**`).

---

## API Overview

Base path: `/api`. Protected routes require `Authorization: Bearer <JWT>`.

- **Auth & Users:** `/auth/*`, `/users/*`
- **Classes & Groups:** `/classes/*`, `/groups/*`
- **Classwork & Comments:** `/classes/:classId/classwork`, `/classwork/*`, `/comments/*`
- **Submissions & Extensions:** `/classwork/:id/submit`, `/submissions/*`, `/classwork/:id/extension-requests`, `/extension-requests/:id`
- **Quiz Generation:** `/quizGenerate` (routes in `src/routes/quizGenerate.js`)
- **Files & Exports:** `/files/*` (single upload/download/view + `materials.zip`, `submissions.zip`, `export.zip`)
- **Gradebook & Analytics:** `/classes/:classId/gradebook(.csv)`, `/classes/:classId/analytics`, `/dashboard/*`
- **Attendance & Calendar:** `/attendance/*`, `/calendar/*`
- **Messaging, Notifications & Events:** `/messages/*`, `/notifications/*`, `/events/*`
- **AI Assistant & Support:** `/assistant/*`, `/support/*`
- **Admin & Extras:** `/admin/*`, `/extras/*`

See `research/GOOGLE_CLASSROOM_GAPS.md` for feature research and `DEPLOY.md` / `render.yaml` for deployment details.

---

## Project Layout

```text
src/
  server.js            # bootstrap & graceful shutdown
  app.js               # express app, middleware, static SPA, error handler
  config.js            # environment configuration
  db.js                # mongoose connection & GridFSBucket
  domain/              # framework-free OOP domain layer & design patterns
  middleware/          # auth, classAccess (RBAC), upload (multer)
  models/              # 20 Mongoose models (User, Class, Classwork, Submission, etc.)
  routes/              # 21 REST API route modules
  utils/               # files, csv, pdf, fileText, mail, digests, reminders, events, quiz, quizGenerate, notify, seed, settings
public/                # responsive vanilla-JS SPA + PWA assets (sw.js, offline.js)
public/prototype/      # original static prototype (bug-fixed)
scripts/               # create-admin.js, seed-demo.js
test/                  # domain.js, smoke.js
research/              # GOOGLE_CLASSROOM_GAPS.md
```

---

## Deployment

Deployment instructions for Render are documented in `DEPLOY.md` and configured in `render.yaml`. Ensure `.env` stays untracked (`.gitignore`) and only `.env.example` is committed to GitHub.