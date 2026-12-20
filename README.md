# Classroom Studio

A responsive learning-management platform (students, teachers, admins) built with **Node.js + Express + MongoDB Atlas**. It preserves the original *Classroom Studio* frontend design, fixes its bugs, wires it to a real full‑stack backend, and adds features that Google Classroom doesn't have.

- **Backend:** Express REST API + **MongoDB Atlas** (Mongoose). **JWT auth + bcrypt**, role‑based access control. **Multer** + **MongoDB GridFS** file storage. **Real downloads + bulk ZIP export**. **CORS, helmet, rate‑limiting, compression**. No SQL.
- **Frontend:** responsive vanilla‑JS SPA (no build step) reusing the provided design; works on **laptop + mobile** (breakpoints at 1050 / 760 / 430 px, mobile bottom‑nav, off‑canvas sidebar, dark mode, safe‑area). Served by Express.
- **Original prototype** preserved untouched at **`/prototype`** (offline demo); our bug fixes are applied to its copies in `public/prototype`.

---

## Quick start

```bash
# 1) install
npm install

# 2) configure
cp .env.example .env          # then edit .env

# 3) run
npm run seed                  # optional: create demo admin/teacher/student + sample class
npm start                     # http://localhost:4000
```

`npm run dev` runs with `--watch`.

### Connect MongoDB Atlas (required for production)

1. Create a free cluster at https://www.mongodb.com/atlas.
2. **Database Access** → add a user. **Network Access** → allow your IP (or `0.0.0.0/0` for testing).
3. Put the connection string in `.env`:

   ```
   MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.abcd.mongodb.net/classroom?retryWrites=true&w=majority
   MONGODB_DB=classroom
   JWT_SECRET=<long random string>
   NODE_ENV=production
   ```

**Without `MONGODB_URI`, development mode automatically starts an in‑memory MongoDB** (`mongodb-memory-server`, downloads a `mongod` binary once). In production (`NODE_ENV=production`) `MONGODB_URI` is required. You can force memory mode with `USE_MEMORY_DB=true`.

### Seeded demo (after `npm run seed`)

- admin: `admin@classroom.pk` / `Admin12345!`
- teacher: `amalik@lgs.edu.pk` / `Teacher12345!`
- student: `ahmed.khan@student.pk` / `Student12345!`
- class **join code: `PHY-10A`** (Physics 10)

---

## Feature check: is the original frontend "perfect"?

The original `Classroom-Studio` export is a **static, client‑side demo** (its own README says so: *"Authentication, messaging, analytics and administrative data are demonstration interfaces, not a secure backend… Upload records store filenames only… No file was sent to a server"*). It is **responsive**, but not "perfect". Findings:

**Real bugs fixed**
1. **`Activity` icon was used but never defined** → `ReferenceError` crashing the **Admin dashboard**, **Analytics**, and **Profile** screens. Added `Activity` (and fixed `UserCheck`).
2. **Variable shadowing** in the admin enrollment chart: `.map((h, i) => h("span"…))` shadows the `h()` renderer then calls it → `TypeError`. Renamed to `(v, i)`.
3. **Wrong icons**: `LayoutGrid`, `Library`, `LockKeyhole` reused a file icon; `Sun` collided with `Settings`. Corrected.
4. Confirmation screen said *"No file was sent to a server"* — now files actually upload to MongoDB GridFS and can be downloaded.

**Gaps vs. the real product** (the prototype is a demo): no backend; `localStorage` only; **no real authentication** (`authed` defaults `true`, login accepts anything); **no file upload/download** (filenames only); no persistence; grading is "latest grade on this device"; several placeholder screens; hard‑coded data; calendar is static; messaging isn't real; **no native attendance**; analytics are hard‑coded.

---

## Research: features Google Classroom is missing that users demand

A research sweep (see `research/GOOGLE_CLASSROOM_GAPS.md`) of Google Classroom Help, Workspace Updates, the Google for Education community, Workspace issue tracker, app‑store reviews, and third‑party tooling surfaced these top gaps. We **researched, then decided** which to build:

| Demanded gap in Google Classroom | Built here? |
|---|---|
| **No bulk "Download all" / ZIP export** of class files or submissions (top request; only per‑file + grades CSV) | **Yes** — `…/materials.zip`, `…/submissions.zip`, `…/export.zip`, per‑file download; CSV exports |
| Per‑file download is clunky; can't bulk‑export view‑only files; no least‑privilege scope | **Yes** — real GridFS storage + clean downloads |
| **No native attendance** (only Google Meet attendance, which isn't Classroom attendance; not persisted) | **Yes** — attendance sessions, present/absent/tardy/excused, per‑student rate, **CSV export**, notifications |
| **No native messaging / DMs**; Google Chat separate; no student↔student DMs | **Yes** — conversations + messages, attachments, read receipts, **edit + delete** (GC can't edit/delete private comments), unread count |
| **Unreliable notifications**; generic mobile push; no deep link; no reminders; grade + assignment notifications inconsistent | **Yes** — persisted in‑app notifications with **deep links**, unread count, mark read; notifications on publish / submit / grade / message / attendance / enrollment |
| **Manual grading; no auto‑grade for open‑ended; no AI auto‑grade; rubric can't be edited after grading; no per‑criterion CSV; no grade reset; no grade audit; limited "grade all"; missing/excused confusion** | **Yes** — grade **draft vs final**, feedback, private notes, **rubric scoring**, **grade history**, reclaim, excused, missing, **grade‑all**, per‑criterion + total **CSV**, no caps |
| **No native quiz engine; defers to Google Forms; no question bank; no per‑student timer; no robust lockdown; hidden grade‑import conditions** | **Partly** — **native quizzes** (multiple‑choice, true/false, short‑answer; shuffle; per‑student time‑limit field; **auto‑grade objective**; manual for short‑answer). *Not* full anti‑cheat/proctoring or question‑bank random‑draw (see decisions). |
| **Calendar read‑only snapshot; no events; no recurrence; no two‑way sync; only due‑dated items; missing‑work issues** | **Partly** — `GET /api/calendar` due‑date feed across classes. *Not* custom recurring events (roadmap). |
| **Analytics paid‑only + limited; no mastery; reads gradebook not work; no auto‑reminders; guardians can't see grades** | **Yes** — free class **analytics**: class average, submission rate, per‑assignment turned‑in/missing/late, per‑student, average. |
| **No class folders; no restore; no student‑view; no trash; irreversible delete** | **Partly** — class **folders**, **archive**, **trash + restore** for classes & classwork. *Student‑view* noted as roadmap. |
| **No real‑time** (notifications/chat not instant) | Roadmap — WebSocket/SSE. Currently REST + polling‑friendly. |

### Decisions on what we did **not** build (honest scope)

- **Anti‑cheat / locked‑mode proctoring** for quizzes — research shows Google Classroom itself doesn't reliably provide it; building secure exam lockdown is out of scope. We provide timing + auto‑grade, not surveillance.
- **Question‑bank random‑draw** for quizzes — supported data model is ready; randomization not wired. (Roadmap.)
- **Full graded peer review** — research confirms Google Classroom lacks it, but it's a large feature; roadmap.
- **Custom recurring calendar events + two‑way Google Calendar sync** — roadmap.
- **SCORM/QTI export** — roadmap.
- **Real‑time WebSockets** — roadmap; REST + notifications first.
- **Email sending (SMTP)** — notifications are in‑app; `.env` has no mail keys. Password‑reset is documented but not wired to a mail provider.

---

## Design patterns & OOP (domain layer)

The domain layer in `src/domain/` is framework-free and unit-tested (`node test/domain.js`, 21 checks).

### Patterns

| Pattern | Problem it solves | Participating classes | File where implemented |
|---|---|---|---|
| **Observer** | Students must be notified of new posts and returned grades; teachers of new submissions, without the class room knowing who they are. | `Subject`, `ClassRoomSubject` (concrete subject), `Observer`, `StudentObserver`, `TeacherObserver` | `src/domain/observer/*.js`, dispatched by `src/utils/classroomEvents.js` from the classwork and submission routes |
| **Factory** | Create assignment / quiz / material / question / announcement in one place instead of scattered `new` calls. | `PostFactory` (Creator), `ClassPost` (Product), `AssignmentPost`, `QuizPost`, `MaterialPost`, `QuestionPost`, `AnnouncementPost` | `src/domain/classwork/PostFactory.js` |
| **Strategy** | Each class needs its own grading scheme and late policy, swappable without changing the assignment. | `GradingScheme` → `PointsScheme`, `PercentScheme`, `LetterScheme`, `PassFailScheme`; `LatePenaltyPolicy` → `NoPenalty`, `FlatPenalty`, `DailyPenalty` | `src/domain/grading/GradingScheme.js`, `src/domain/grading/LatePenaltyPolicy.js` |
| **Composite** | `countPending()` and `getTotalMark()` must work on one post or a whole topic the same way. | `ClassComponent` (Component), `PostLeaf` (Leaf), `TopicComposite` (Composite), `ClassComposite` (root), `ClassRoom` (root wrapper) | `src/domain/composite/ClassComposite.js`, `src/domain/classroom/ClassRoom.js` |

### OOP pillars

| Pillar | Where applied | File / class |
|---|---|---|
| **Encapsulation** | Grade, feedback and author are private and only change through validated methods; lists are private fields. | `Submission.applyGrade()` in `src/domain/submissions/Submission.js`; `ClassPost` `#` fields in `src/domain/classwork/ClassPost.js`; `ClassRoom` `#` fields |
| **Inheritance** | Account → Student / Teacher / Admin; ClassPost → Assignment / Quiz / Material / Question / Announcement; ClassComponent → PostLeaf / TopicComposite. | `src/domain/accounts/`, `src/domain/classwork/`, `src/domain/composite/ClassComposite.js` |
| **Polymorphism** | Each post type overrides `acceptsSubmissions()` / `displayType()`; strategies override `label()` / `penaltyPercent()`; accounts override `getRole()` / `canTeach()`. | Same files as above |
| **Abstraction** | Abstract classes `Account`, `ClassPost`, `GradingScheme`, `LatePenaltyPolicy`, `ClassComponent`, `Subject`, `Observer`. | `src/domain/**` |

Other domain behaviour lives in real features, not just classes: **Request Extension** (`ExtensionRequest` model + routes in `src/routes/submissions.js`) lets a student ask for more time and a teacher approve it, which overrides that student's due date for late calculation.

Printable class diagram: `docs/class-diagram.html` (source `docs/class-diagram.mmd`). Filled pattern table and OOP pillars sheet: `docs/PATTERN_JUSTIFICATION.md`.

---

## API overview

Base `/api`. All routes except `/api/auth/*` + `/api/health` require `Authorization: Bearer <JWT>`.

**Auth** `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password`, `POST /auth/logout`.
**Users** `GET /users`, `GET /users/:id`, `POST /users` (admin), `PATCH /users/:id` (admin), `GET /users/:id/classes`.
**Classes** `POST /classes`, `GET /classes`, `GET /classes/:id`, `PATCH /classes/:id`, `DELETE /classes/:id`, `POST /classes/:id/restore`, `POST /classes/:id/archive|unarchive`, `POST /classes/join`, `GET /classes/:id/members`, `POST /classes/:id/members`, `PATCH /classes/:id/members/:userId`, `DELETE /classes/:id/members/:userId`.
**Classwork** `POST /classes/:classId/classwork`, `GET /classes/:classId/classwork`, `GET|PATCH|DELETE /classwork/:id`, `POST /classwork/:id/publish|unpublish|schedule|restore`, `POST /classwork/:id/materials` (multipart `files`), `POST /classwork/:id/materials/link`, `DELETE /classwork/:id/materials/:materialId`, `GET /classwork/:id/materials`.
**Submissions** `POST /classwork/:id/submit` (multipart `files`), `GET /classwork/:id/my-submission`, `PATCH|DELETE …`, `POST /submissions/:id/unsubmit`, `GET /classwork/:id/submissions`, `GET /submissions/:id`, `PATCH /submissions/:id/grade`, `POST /submissions/:id/return|reclaim|excused|missing`, `POST /classwork/:id/excused`, `POST /classwork/:id/grade-all`, `POST /classwork/:id/quiz-attempts`, `GET /classwork/:id/submissions.csv`.
**Extensions** `POST|GET /classwork/:id/extension-requests`, `PATCH /extension-requests/:id` (teacher approves/denies; an approved request overrides that student's due date).
**Quizzes** native `type:"quiz"` classwork + `POST /classwork/:id/quiz-attempts`.
**Files** `POST /files`, `GET /files/:uploadId/download`, `GET /files/:uploadId/view`, **`GET /files/classes/:classId/materials.zip`**, **`GET /files/classwork/:id/materials.zip`**, **`GET /files/classwork/:id/submissions.zip`**, **`GET /files/classes/:classId/export.zip`**.
**Attendance** `GET /attendance/classes/:classId`, `GET …/session`, `POST /attendance/classes/:classId`, `GET …/summary`, `GET …/attendance.csv`.
**Messages** `GET|POST /messages/conversations`, `GET /messages/conversations/:id`, `GET|POST …/messages`, `PATCH|DELETE /messages/messages/:id`, `POST …/read`, `GET /messages/unread-count`.
**Notifications** `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `DELETE /notifications/:id`.
**Gradebook** `GET /classes/:classId/gradebook`, `GET /classes/:classId/gradebook.csv`.
**Analytics** `GET /classes/:classId/analytics`.
**Calendar** `GET /calendar`.
**Health** `GET /api/health`.

See `research/GOOGLE_CLASSROOM_GAPS.md` for the full cited research.

---

## Project layout

```
src/
  server.js            # bootstrap + graceful shutdown
  app.js               # express app, CORS/helmet/static/SPA/error handler
  config.js            # env config (Atlas URI, JWT, uploads…)
  db.js                # mongoose connect + GridFSBucket
  models/              # User, Class, Enrollment, Classwork, Submission, Upload, Attendance, Conversation/Message, Notification
  routes/              # auth, users, classes, classwork, submissions, files, attendance, messages, notifications, gradebook, analytics, calendar
  middleware/          # auth (JWT + roles), classAccess (RBAC), upload (multer)
  utils/               # files (GridFS + safe downloads + ZIP), csv, notify, seed
public/                # responsive vanilla SPA (index.html, css/style.css, js/{dom,icons,api,app}.js)
public/prototype/      # original static prototype (bug‑fixed)
```

---

## Original frontend check

See **"Feature check"** above + `public/prototype/README.md`. Original files are preserved; fixes are applied in `public/js/*` and `public/prototype/js/*`.
