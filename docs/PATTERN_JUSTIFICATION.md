# Pattern Justification & OOP Pillars — Classroom Studio

Fill the printed tables from this sheet. Everything below is checked against the code in `src/domain/`.

## Pattern justification table

| Pattern | Problem it solves in our project | Participating classes (real names) | File / class where implemented |
|---|---|---|---|
| **Observer** | Students must be notified of new posts, due dates and returned grades; teachers of new submissions, without the class room knowing who they are. | `Subject` (Subject), `ClassRoomSubject` (ConcreteSubject), `Observer` (Observer), `StudentObserver`, `TeacherObserver` (ConcreteObservers) | `src/domain/observer/Observer.js`, `Subject.js`, `ClassRoomSubject.js`, `StudentObserver.js`, `TeacherObserver.js` — dispatched by `src/utils/classroomEvents.js` from `src/routes/classwork.js` (publish) and `src/routes/submissions.js` (submit / return grade) |
| **Factory** | Create Announcement / Assignment / Quiz / Material / Question in one place instead of scattered `new` calls. | `PostFactory` (Creator), `ClassPost` (Product), `AssignmentPost`, `QuizPost`, `MaterialPost`, `QuestionPost`, `AnnouncementPost` (ConcreteProducts) | `src/domain/classwork/PostFactory.js` (+ `ClassPost.js` and subclasses) — used by `createClasswork()` in `src/routes/classwork.js`. Second factory: `AccountFactory` → `Student` / `Teacher` / `Admin` in `src/domain/accounts/AccountFactory.js` |
| **Strategy** | Each assignment needs its own grading scheme and late policy, swappable without changing Assignment. | `GradingScheme` (Strategy) → `PointsScheme`, `PercentScheme`, `LetterScheme`, `PassFailScheme` (ConcreteStrategies); `LatePenaltyPolicy` (Strategy) → `NoPenalty`, `FlatPenalty`, `DailyPenalty` (ConcreteStrategies); Context = gradebook / return-grade | `src/domain/grading/GradingScheme.js`, `src/domain/grading/LatePenaltyPolicy.js` — used in `src/routes/gradebook.js` and `src/routes/submissions.js` (`return`) |
| **Composite** | `countPending()` and `getTotalMark()` must work on a single post or a whole topic the same way. | `ClassComponent` (Component), `PostLeaf` (Leaf), `TopicComposite` (Composite), `ClassComposite` (root), `ClassRoom` (root wrapper) | `src/domain/composite/ClassComposite.js`, `src/domain/classroom/ClassRoom.js` — used by `listClasswork()` in `src/routes/classwork.js` |

## OOP pillars

| Pillar | Where applied in our design | File / class |
|---|---|---|
| **Encapsulation** | `Submission` grade and feedback are private; only a Teacher can set them through `applyGrade()`. `ClassPost` state is private with getters and a validated setter. `ClassRoom` members, topics and observers are private. | `src/domain/submissions/Submission.js` (`Submission.applyGrade`); `src/domain/classwork/ClassPost.js`; `src/domain/classroom/ClassRoom.js` |
| **Inheritance** | `Account` → `Student`, `Teacher`, `Admin`; `ClassPost` → `AssignmentPost`, `QuizPost`, `MaterialPost`, `QuestionPost`, `AnnouncementPost`; `ClassComponent` → `PostLeaf`, `TopicComposite` → `ClassComposite`; `GradingScheme` → 4 schemes; `LatePenaltyPolicy` → 3 policies. | `src/domain/accounts/`, `src/domain/classwork/`, `src/domain/composite/ClassComposite.js`, `src/domain/grading/` |
| **Polymorphism** | Each post type overrides `acceptsSubmissions()` and `displayType()`; strategies override `label()` / `penaltyPercent()`; accounts override `getRole()` / `canTeach()` / `canAdminister()`. | Same files as above |
| **Abstraction** | Abstract classes `Account`, `ClassPost`, `GradingScheme`, `LatePenaltyPolicy`, `ClassComponent`, `Subject`, `Observer`. | `src/domain/**` |

## Pattern-role labels for the chart paper

Write these labels above the matching boxes (one colour per pattern):

- **Observer** — Subject: `Subject` · ConcreteSubject: `ClassRoomSubject` (held by `ClassRoom`) · Observer: `Observer` · ConcreteObserver: `StudentObserver`, `TeacherObserver`
- **Factory** — Creator: `PostFactory` · Product: `ClassPost` · ConcreteProduct: `AssignmentPost`, `QuizPost`, `MaterialPost`, `QuestionPost`, `AnnouncementPost`
- **Strategy** — Strategy: `GradingScheme`, `LatePenaltyPolicy` · ConcreteStrategy: `PointsScheme`, `PercentScheme`, `LetterScheme`, `PassFailScheme`, `NoPenalty`, `FlatPenalty`, `DailyPenalty` · Context: gradebook / return-grade
- **Composite** — Component: `ClassComponent` · Composite: `TopicComposite` (and `ClassComposite`) · Leaf: `PostLeaf` · Root: `ClassRoom`

## Diagram files

- `docs/class-diagram.html` — printable diagram (open in a browser, print to A3).
- `docs/class-diagram.mmd` — Mermaid source (edit or paste at https://mermaid.live).
