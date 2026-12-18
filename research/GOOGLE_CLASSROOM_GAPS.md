# Research: What Google Classroom is missing that users demand

Researched 2026. Sources swept: Google Classroom Help, Google Workspace Updates blog, Google for Education community, Google Workspace Developers Issue Tracker / discuss.google.dev, Apple App Store & Google Play reviews (2024‑2026), and third‑party tools/Chrome extensions that exist precisely to fill gaps. Google does not publish vote totals for Classroom feature requests, so ranking = breadth + intensity + recency across sources, not a measured count.

## Top demanded gaps (ranked)

### 1. No built-in bulk "Download all files" / ZIP export  *(file/download)*
- Native Classroom has **no "Download all"** for assignment attachments, course materials, or student submissions; files live in Google Drive and are fetched per‑file or per‑folder. (support.google.com/edu/classroom/answer/10204459; community 132734848 "not currently possible… export course files / convert to SCORM".)
- Native **"Download all grades as CSV" / "Copy all grades to Google Sheets" is grades‑only**, web‑only, returned‑grades‑only, no rubric breakdown. (answer/6020294; answer/9199710.)
- Third‑party demand is strong: **Classroom Pro Downloader** (single‑click structured ZIP; class → assignment/topic → files; Workspace→PDF), **Classroom Quick Downloader**, **ClassGrab**, **One‑Click Downloader**, bulk bookmarklets, "Bulk Export Google Classroom Documents to PDF", "end‑of‑year archiving". 
- **API gap:** no least‑privilege scope for attachments; `drive.file` can't read newly‑encountered Classroom attachments; `drive.readonly` is restricted; feature request for `drive.classroomattachments.readonly`. (issuetracker.google.com/issues/575022283, Oct 2026, "No update yet".)
- "Unfortunately, that's not currently possible in Google Classroom." (community). Per‑file download only; can't reliably bulk‑download view‑only Drive files without extra extensions.

### 2. No native attendance tracking  *(attendance)*
- Classroom has no roster marking (present/absent/tardy/excused) or attendance record. 
- **Google Meet attendance ≠ Classroom attendance**: only meetings with 2+ participants; paid editions (Education Plus / Teaching & Learning); CSV via Sheets; short retention. (answer/10090454.)
- Mobile random student selector can mark Absent but **doesn't persist**. (answer/16642267.)
- Workarounds: daily "I am here" Question + export; Sheets+Forms self‑check‑in; add‑ons (OneTap, Classroom Attendance Tracker). No auto‑reminder/guardian email. (Teq; Sheetgo; OneTap.)

### 3. No native messaging / chat; no student↔student DMs; comments immutable  *(messaging)*
- No built‑in direct messaging; "not a traditional chat app"; only assignment‑specific class/private comments + email. 
- **Private comments can't be edited or deleted** after posting. (answer/16643267.)
- Feature request **"Internal Communication or Chatbox" marked Won't fix / Infeasible** → "use Google Chat". (issuetracker…/548843030.) Google Chat is separate; often disabled for students; no chat button inside Classroom. Student↔student messaging not native. 

### 4. Unreliable notifications; no reminders; no real deep links  *(messaging)*
- **iOS (2025):** notifications become **generic** (no title/class/deep link); tapping opens homepage; crashes; "fix rolling out". (community 387232478/464831873; App Store.)
- **Android (2025):** push not received in background; real‑time fails; email stops when app installed. (community 355947942; …295241139 Sep 2024 "nothing since February".)
- No unified reliable notification center; per‑class + global toggles; no automatic due‑date reminder engine; grade/assignment notifications inconsistent; allowlist concerns. 

### 5. Grading is manual; no auto‑grade; rubric + export constraints; no grade reset/audit  *(grading)*
- No grading engine; open‑ended/lab reports graded by hand; **no AI auto‑grading** (Gemini **drafts comments/rubrics**, doesn't score, one student at a time, can't enter grades; Education Plus required; review‑before‑send). 
- **Bulk grading limited:** "Grade all" (Jan 2025) applies **one score** to all + override + auto‑return; **web‑only**; no per‑student bulk; bulk mark missing/excused separate. (workspaceupdates 2025/01.)
- **Rubrics:** can't edit/delete after grading starts; API read‑only; not enforced; max 50 criteria/10 levels; **CSV export omits per‑criterion breakdown**; can't share across CourseWork via API; totals manually overridable. (answer/9335428; developers…rubrics/limitations.)
- **Comments immutable**; no grade reset; grade history doesn't record *who* changed; **complete/missing/excused not distinctly identifiable in API**; no overall‑course grade read/write; grading scales/periods not in API. 
- **Close‑submissions‑after‑due‑date** exists in UI (Jul 2023) but **not exposed/settable via API**; can't set on API‑created assignments. (issuetracker…384844205 + dup; workspaceupdates 2023/07.)
- **Gradebook export limits:** only **returned** grades; no final average; no SCORM; can't restore deleted assignments; no full audit; historical caps (200 assignments); Google‑Forms grades / ordering issues. 
- **SIS export** (paid Education Plus/T&L; since Jul 2024) is **one‑way grades only**, returned‑grades‑only, OneRoster partners, many constraints; not files. 

### 6. No native quiz engine; defers to Google Forms; no question bank; no per‑student timer; no robust lockdown  *(quizzes)*
- "Create a quiz assignment… Google Forms quiz…"; native **Question** is short‑answer/MC only; grade import from Forms. (answer/9095575; 6270174.)
- **No question bank / random pool:** shuffle question order + shuffle options only; everyone answers every question. (formester; responsly; PeerSpot; compare Canvas/Moodle.)
- **No per‑student timer:** no countdown; close date ends for everyone; Forms time limit is whole‑form not per‑student retake. 
- **No robust anti‑cheat / locked mode everywhere:** "Locked mode… only on Quiz assignments… school‑managed Chromebooks… personal device blocked not unlocked… no proctoring/fullscreen/tab‑monitoring." (workspaceupdates locked‑mode.)
- **No partial credit per criterion / negative marking** native; short‑answer manual; no SCORM/QTI.
- **Grade import from Forms has hidden conditions:** must be quiz; collect email; **one response**; **attachment‑only**; same domain; **manual Import grades**; re‑import after re‑grade; release separate; **pooled if same form across classes**. 

### 7. Calendar is a read‑only snapshot; no events; no recurrence; no two‑way sync  *(calendar)*
- "You can't add anything to the Classroom calendar"; "just a snapshot"; **only items with due dates**; announcements not shown; no sync with Google Calendar events. (answer/6272985; 7184151; community 174074224.)
- **No recurring assignments** native; one‑off schedule; no recurrence. (Classroom schedule ≠ calendar recurrence.)
- **Assigned‑to‑individual** items show on teacher calendar but not students' Google Calendar; mobile needs synced calendar; class calendar not restorable if deleted; archived calendars remain. 
- **To‑Do vs calendar mismatch**; default **11:59 pm** due vs explicit time; missing‑work handling; no dedicated "missing work" view on mobile; time‑zone/due‑date pitfalls; dueDate UTC in API. 
- AddEvent on mobile adds to **Google Calendar**, not Classroom. 

### 8. Analytics limited + paid‑only; no mastery; no auto‑reminders; guardians can't see grades  *(analytics)*
- **Education Plus / T&L required**; custom admin role for EDU_ANALYTICS_DATA_ACCESS + temporary class access; no free full analytics. (workspaceupdates 2025/06; admin actions.)
- Metrics: assignment completion; grade trends; missing/late; not‑visited; unopened/unedited Drive attachments; engagement; insights; learning‑goals (needs rubric standards + manual scoring); **no time‑on‑task; no per‑question item analysis; no concept mastery; reads gradebook not submissions; no automatic "why".**
- **No native auto‑reminder engine** tied to analytics; can email selected status groups; guardian summaries separate. 
- **Guardians ≠ grades:** missing + upcoming + recent activity; **no marks**; no real‑time; admin enable + per‑class toggle. 
- API gaps: complete/missing/excused not distinct; grading scales not API; no overall grade read/write. 

### 9. Mobile apps lack parity + reliability; many web‑only features  *(mobile)*
- **Web‑only:** reorder classes; schedule across multiple classes; quick links; class templates; **Grade all**; download grades; schedule posts + multi‑class; **add‑on discovery + add‑on attachments**; **rubric create/edit/delete**; **iPhone can't select rubric levels**; etc. (docs; mobile‑journey.)
- **No Windows mobile app**; Chrome app support removed; separate Docs/Sheets/Slides/Meet apps. 
- **Offline = Android‑only** subset; iOS/web not equivalent; no offline grading. 
- **Dark mode mobile‑only**; **web has no native dark theme**. 
- Reliability: app ratings ~**2.0–2.1 iOS** / ~**3.1 Android**; glitches; missing assignments; navigation; input lag; long load; can't turn in; attach errors; no search on mobile; no missing‑work folder; PDF editor loses work; crashes; notification issues. 

### 10. Organization & admin limits  *(organization/admin)*
- **No class folders**; only reorder + archive; no nested org. 
- **Archiving** hides + preserves + restorable + multi‑archive; students can't unenroll from archived; archived calendars remain; **deleting class irreversible**; **no restore deleted classwork**; no assignment audit. 
- **Reuse** exists (reuse post; copy class; templates; reusable rubrics) but **not recurring**; no bulk‑assignment edit; no bulk multi‑class apply after scheduling. 
- **No "student view"** toggle; workarounds incognito/test‑student/sandbox; requested repeatedly. 
- **Roles are coarse:** primary teacher / co‑teacher / student (+ temporary education‑leader; visitor); **no external‑domain co‑teachers starting Dec 2025**; groups ≤10; **no per‑class custom permissions**; no parent app. 
- **Admin** can manage OUs/groups; roster at scale (SIS/Clever/OneRoster, paid); custom roles; audit logs + BigQuery; **but no assignment restore; no complete assignment audit; `Close submissions after due date` not API; grading scales not API; …**. 
- **Edition gating** for many features + Gemini rollout issues. 

### 11. No built-in peer review / peer assessment  *(grading/organization)*
- Native rubrics can be **manually** used for peer grading; Classroom doesn't assign reviewers, collect responses, anonymize, or compute peer/self/teacher weighted grades; compare **Moodle Workshop**. Workarounds: shared "edit" docs, copy rubric templates, Apps Script/Forms, add‑ons. Repeatedly requested. 

### 12. No real threaded discussion board / graded discussions  *(messaging/organization)*
- Native **class comments** (flat) + **Questions**; no separate discussion activity; no graded discussion; no thread view; no requirement to post‑before‑see; no anonymous; no peer‑nesting; community asks for "complete discussion forum with thread view". 

---

## "Download all files" — what's actually available vs requested
- Per‑file download; Drive auto‑created `Classroom/<course>/<assignment…>`; **no Classroom zip**; no "download all attachments"; no "download all submissions"; no combined files+grades package; **no SCORM**. 
- **Google Takeout / "Export your data from Google Classroom"**: class info; people; classwork; submissions; grades; comments; rubric scores; practice sets; video; guardians; **Drive folder info/URLs; Drive files exported separately; not a bulk attachment zip; deleted data excluded**. 
- **Grades CSV** separate, web‑only, returned‑only, no rubric breakdown, no average, no SCORM. **SIS grade** export paid + constrained. 
- Third‑party Chrome extensions + Apps Script fill the gap; **no least‑privilege API scope** (issuetracker 575022283). 

## What is NOT missing (accuracy)
Native rubrics; grading scales; weighted categories (no auto‑calc); grading periods; excused/missing/complete; missing default 0; draft vs assigned grade; grade history; Grade all; bulk mark; comment bank; audio/video/screencast feedback; originality reports; practice sets; video questions (some paid); scheduling; drafts; reuse; multi‑class posting; assign‑to‑individuals/groups; topics; class templates (paid); reorder/archive; copy class; co‑teacher; guardian summaries; Meet; add‑ons/API; SIS roster + grade export (paid/limited); Classroom analytics (paid/limited); Meet attendance (not Classroom attendance); Google Chat (separate); Android offline; mobile dark mode. Requests submittable; some API requests public + votable; internal chat request "Won't fix"; rubric API read‑only; close‑submissions API gap open; attachment scope request open; assignment‑recovery/audit request open.

---

## Our decision (what Classroom Studio builds)

**Built:** real auth + RBAC; real MongoDB Atlas persistence; real file uploads (GridFS) + **per‑file download** + **bulk ZIP** (materials / submissions / full class export); **CSV exports** (gradebook, submissions w/ rubric breakdown, attendance); **native attendance**; **native messaging** (DMs + attachments + read + **edit/delete**); **reliable persisted notifications w/ deep links + unread**; **grading** (draft/final, feedback, private notes, rubric, history, reclaim, excused/missing, grade‑all, no caps); **native quizzes** (MC/TF/short‑answer, shuffle, time‑limit, **auto‑grade objective**); **class analytics** (free); **calendar feed**; **class folders + archive + trash + restore**; **close submissions after due date**; **allow/disallow late**; **assigned‑to‑individuals**; **scheduled publishing**.

**Roadmap (documented, not built):** anti‑cheat proctoring; question‑bank random‑draw; **graded peer review**; custom **recurring** calendar events + Google Calendar two‑way sync; SCORM/QTI; **real‑time WebSocket/SSE**; **email (SMTP) notifications + password reset**; **student view**; richer admin/role customization; per‑criterion rubric **editing after grading** (we currently prevent edits to avoid inconsistency).

**Source list (selected):** Google Classroom Help (answers 6020294, 9199710, 9335069, 9335428, 9095575, 6270174, 9356369, 10090454, 6272985, 7184151, 6149813, 16642267, 6190760, 6118390, 11015503, 15077792, 10204459, 10011324, 132734848…); Google Workspace Updates (2023 close‑submissions; 2024 rubrics/dark‑mode/SIS; 2024 grading; 2025 grade‑all; 2025/2026 analytics; 2026 AI‑feedback…); Google for Education community; Google Workspace Developers docs + issuetracker (548843030; 384844205/308007921; 575022283; 415659…); Apple/Google Play reviews; Classroom Pro Downloader/Quick Downloader/ClassGrab; Teq/Sheetgo/OneTap; Moodle Workshop; etc.
