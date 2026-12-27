// Classroom Studio: original screen layouts converted to browser-native JavaScript.
const roleNav = {
    student: [
        { id: 'dashboard', label: 'Home', icon: Home },
        { id: 'classes', label: 'My classes', icon: BookOpen },
        { id: 'todo', label: 'To-do', icon: ListTodo },
        { id: 'calendar', label: 'Calendar', icon: CalendarDays },
        { id: 'grades', label: 'Grades', icon: TrendingUp },
        { id: 'progress', label: 'Progress', icon: BarChart3 },
    ],
    teacher: [
        { id: 'dashboard', label: 'Home', icon: Home },
        { id: 'classes', label: 'My classes', icon: BookOpen },
        { id: 'classwork-management', label: 'Classwork', icon: ClipboardCheck },
        { id: 'gradebook', label: 'Gradebook', icon: GraduationCap },
        { id: 'attendance', label: 'Attendance', icon: UserCheck },
        { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    ],
    admin: [
        { id: 'dashboard', label: 'Overview', icon: Home },
        { id: 'users', label: 'Users', icon: Users },
        { id: 'student-records', label: 'Students', icon: GraduationCap },
        { id: 'teacher-records', label: 'Teachers', icon: UserCheck },
        { id: 'classes', label: 'Classes', icon: BookOpen },
        { id: 'reports', label: 'Reports', icon: BarChart3 },
        { id: 'permissions', label: 'Permissions', icon: ShieldCheck },
        { id: 'system-settings', label: 'System settings', icon: Settings },
    ],
};
const extraScreens = {
    student: ['join-class', 'stream', 'classwork', 'assignment-details', 'submission', 'confirmation', 'attendance', 'classmates', 'materials', 'announcements'],
    teacher: ['create-class', 'stream', 'create-assignment', 'create-quiz', 'upload-materials', 'submissions', 'grading', 'student-management', 'announcements', 'class-settings'],
    admin: [],
};
const commonNav = [
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'help', label: 'Help center', icon: HelpCircle },
    { id: 'archived-classes', label: 'Archived', icon: Archive },
];
const courses = [
    { code: 'BIO 241', title: 'Molecular Biology', instructor: 'Dr. Evelyn Reed', color: '#338F83', progress: 72, room: 'Science 410', students: 28 },
    { code: 'CS 305', title: 'Human–Computer Interaction', instructor: 'Prof. Marcus Chen', color: '#CF6349', progress: 58, room: 'Tech 204', students: 34 },
    { code: 'HIS 218', title: 'Modern World History', instructor: 'Dr. Maya Okafor', color: '#F6A36A', progress: 84, room: 'Humanities 118', students: 31 },
    { code: 'STAT 201', title: 'Applied Statistics', instructor: 'Prof. Adrian Cole', color: '#20434D', progress: 65, room: 'Math 302', students: 26 },
];
const assignments = [
    { title: 'Cell Signaling Lab Report', course: 'Molecular Biology', due: 'Today, 11:59 PM', points: 100, status: 'Due today' },
    { title: 'Usability Heuristics Audit', course: 'Human–Computer Interaction', due: 'Tomorrow, 5:00 PM', points: 80, status: 'In progress' },
    { title: 'Primary Sources Reflection', course: 'Modern World History', due: 'Oct 24, 11:59 PM', points: 50, status: 'Not started' },
    { title: 'Regression Problem Set', course: 'Applied Statistics', due: 'Oct 27, 11:59 PM', points: 75, status: 'Not started' },
];
const people = [
    ['Olivia Martin', 'olivia.martin@northstar.edu', 'Student', 'Active'],
    ['Noah Williams', 'noah.williams@northstar.edu', 'Student', 'Active'],
    ['Evelyn Reed', 'e.reed@northstar.edu', 'Teacher', 'Active'],
    ['Marcus Chen', 'm.chen@northstar.edu', 'Teacher', 'Active'],
    ['Sophia Bennett', 's.bennett@northstar.edu', 'Student', 'Invited'],
];
const titleMap = {
    dashboard: 'Good morning, Alex', classes: 'Classes', todo: 'My to-do', calendar: 'Calendar',
    grades: 'Grades', progress: 'Learning progress', 'join-class': 'Join a class', stream: 'Class stream',
    classwork: 'Classwork', 'assignment-details': 'Assignment details', submission: 'Submit your work',
    confirmation: 'Submission complete', attendance: 'Attendance', classmates: 'Classmates',
    materials: 'Learning materials', announcements: 'Announcements', 'create-class': 'Create a class',
    'classwork-management': 'Classwork management', 'create-assignment': 'Create assignment',
    'create-quiz': 'Create quiz', 'upload-materials': 'Upload materials', submissions: 'Submissions',
    grading: 'Grade submission', gradebook: 'Gradebook', 'student-management': 'Students',
    analytics: 'Class analytics', 'class-settings': 'Class settings', users: 'User directory',
    'student-records': 'Student records', 'teacher-records': 'Teacher records', reports: 'Reports',
    permissions: 'Roles & permissions', 'system-settings': 'System settings', messages: 'Messages',
    notifications: 'Notifications', profile: 'Profile', 'edit-profile': 'Edit profile', search: 'Search',
    settings: 'Preferences', help: 'Help center', 'archived-classes': 'Archived classes',
};
// Avatar: builds this section of the classroom interface.
function Avatar({ name = 'Alex Johnson', size = 'md' }) {
    const initials = name.split(' ').map(x => x[0]).join('').slice(0, 2);
    return h("div", { className: `avatar avatar-${size}` }, initials);
}
// Badge: builds this section of the classroom interface.
function Badge({ children, tone = 'green' }) {
    return h("span", { className: `badge badge-${tone}` }, children);
}
// Empty State: builds this section of the classroom interface.
function EmptyState({ title = 'Nothing here yet', body = 'New items will appear here when they are added.' }) {
    return h("div", { className: "empty-state" },
        h("div", { className: "empty-icon" },
            h(Inbox, { size: 24 })),
        h("h3", null, title),
        h("p", null, body),
        h("button", { className: "btn btn-secondary" }, "Refresh"));
}
// Stat Card: builds this section of the classroom interface.
function StatCard({ label, value, delta, icon: Icon }) {
    return h("div", { className: "card stat-card" },
        h("div", { className: "stat-icon" },
            h(Icon, { size: 20 })),
        h("div", null,
            h("p", { className: "eyebrow" }, label),
            h("h2", null, value),
            h("span", { className: "positive" },
                h(TrendingUp, { size: 13 }),
                " ",
                delta)));
}
// Dashboard: builds this section of the classroom interface.
function Dashboard({ role, go }) {
    if (role === 'admin')
        return h("div", { className: "screen-stack" },
            h("div", { className: "hero compact" },
                h("div", null,
                    h(Badge, null, "Live campus"),
                    h("h1", null, "Everything is running smoothly."),
                    h("p", null, "Northstar University \u00B7 Fall semester")),
                h("button", { className: "btn btn-primary", onClick: () => go('reports') },
                    h(BarChart3, { size: 17 }),
                    " View reports")),
            h("div", { className: "stat-grid" },
                h(StatCard, { label: "TOTAL STUDENTS", value: "2,846", delta: "8.2% this term", icon: GraduationCap }),
                h(StatCard, { label: "FACULTY", value: "184", delta: "12 new", icon: UserCheck }),
                h(StatCard, { label: "ACTIVE CLASSES", value: "136", delta: "96% active", icon: BookOpen }),
                h(StatCard, { label: "ENGAGEMENT", value: "91.4%", delta: "3.1% higher", icon: Activity })),
            h("div", { className: "split" },
                h("div", { className: "card section-card" },
                    h(SectionTitle, { title: "Enrollment overview", action: "View report" }),
                    h("div", { className: "chart" }, [42, 55, 48, 67, 62, 76, 71, 84, 79, 91, 88, 96].map((v, i) => h("span", { key: i, style: { height: `${v}%` } }))),
                    h("div", { className: "chart-labels" },
                        h("span", null, "Aug"),
                        h("span", null, "Sep"),
                        h("span", null, "Oct"),
                        h("span", null, "Nov"))),
                h(ActivityFeed, null)));
    if (role === 'teacher')
        return h("div", { className: "screen-stack" },
            h("div", { className: "hero" },
                h("div", null,
                    h("span", { className: "kicker" }, "MONDAY, OCTOBER 21"),
                    h("h1", null, "Good morning, Dr. Reed"),
                    h("p", null, "You have 12 submissions ready to review and two classes today."),
                    h("div", { className: "hero-actions" },
                        h("button", { className: "btn btn-primary", onClick: () => go('create-assignment') },
                            h(Plus, { size: 17 }),
                            " Create assignment"),
                        h("button", { className: "btn btn-ghost", onClick: () => go('create-class') }, "New class"))),
                h("div", { className: "hero-art" },
                    h(Sparkles, null),
                    h("strong", null, "91%"),
                    h("span", null, "class average"))),
            h("div", { className: "stat-grid three" },
                h(StatCard, { label: "SUBMISSIONS TO GRADE", value: "12", delta: "4 new today", icon: ClipboardCheck }),
                h(StatCard, { label: "ACTIVE STUDENTS", value: "86", delta: "94% attendance", icon: Users }),
                h(StatCard, { label: "UPCOMING CLASSES", value: "2", delta: "Next at 10:30", icon: Clock3 })),
            h("div", { className: "split" },
                h(AssignmentList, { teacher: true, go: go }),
                h(Schedule, null)));
    return h("div", { className: "screen-stack" },
        h("div", { className: "hero" },
            h("div", null,
                h("span", { className: "kicker" }, "MONDAY, OCTOBER 21"),
                h("h1", null, "Ready for a productive week?"),
                h("p", null, "You\u2019re all caught up in 3 of 4 classes. Keep the momentum going."),
                h("div", { className: "hero-actions" },
                    h("button", { className: "btn btn-primary", onClick: () => go('todo') },
                        "View my tasks ",
                        h(ArrowRight, { size: 17 })),
                    h("button", { className: "btn btn-ghost", onClick: () => go('classes') }, "Browse classes"))),
            h("div", { className: "hero-art" },
                h(Zap, null),
                h("strong", null, "8 day"),
                h("span", null, "learning streak"))),
        h("div", { className: "quick-grid" },
            h("div", { className: "card quick" },
                h("div", { className: "ring" }, "78%"),
                h("div", null,
                    h("span", null, "Weekly goal"),
                    h("strong", null, "6h 14m learned"))),
            h("div", { className: "card quick" },
                h("div", { className: "quick-icon peach" },
                    h(ClipboardCheck, null)),
                h("div", null,
                    h("span", null, "Due this week"),
                    h("strong", null, "4 assignments"))),
            h("div", { className: "card quick" },
                h("div", { className: "quick-icon gold" },
                    h(GraduationCap, null)),
                h("div", null,
                    h("span", null, "Average grade"),
                    h("strong", null, "91.2% \u00B7 A\u2013")))),
        h("div", { className: "split" },
            h(AssignmentList, { go: go }),
            h(Schedule, null)),
        h("div", null,
            h(SectionTitle, { title: "Your classes", action: "View all", onAction: () => go('classes') }),
            h(CourseGrid, { limit: 3, go: go })));
}
// Section Title: builds this section of the classroom interface.
function SectionTitle({ title, action, onAction }) {
    return h("div", { className: "section-title" },
        h("h2", null, title),
        action && h("button", { onClick: onAction },
            action,
            " ",
            h(ChevronRight, { size: 15 })));
}
// Assignment List: builds this section of the classroom interface.
function AssignmentList({ teacher = false, go }) {
    return h("div", { className: "card section-card" },
        h(SectionTitle, { title: teacher ? 'Needs your review' : 'Coming up', action: "View all", onAction: () => go(teacher ? 'submissions' : 'todo') }),
        h("div", { className: "list" }, assignments.slice(0, 3).map((a, i) => h("button", { className: "assignment-row", key: a.title, onClick: () => go(teacher ? 'grading' : 'assignment-details') },
            h("div", { className: `file-icon c${i}` },
                h(FileText, { size: 18 })),
            h("div", { className: "grow" },
                h("strong", null, a.title),
                h("span", null, a.course)),
            h("div", { className: "due" },
                h("strong", null, teacher ? `${8 - i * 2} submitted` : a.due),
                h("span", null,
                    a.points,
                    " points")),
            h(ChevronRight, { size: 17 })))));
}
// Schedule: builds this section of the classroom interface.
function Schedule() {
    return h("div", { className: "card section-card" },
        h(SectionTitle, { title: "Today\u2019s schedule", action: "Calendar" }),
        h("div", { className: "timeline" },
            h("div", null,
                h("time", null, "10:30"),
                h("i", null),
                h("section", null,
                    h("strong", null, "Molecular Biology"),
                    h("span", null, "Science 410 \u00B7 60 min"))),
            h("div", null,
                h("time", null, "1:00"),
                h("i", { className: "orange" }),
                h("section", null,
                    h("strong", null, "HCI Studio"),
                    h("span", null, "Tech 204 \u00B7 90 min"))),
            h("div", null,
                h("time", null, "3:30"),
                h("i", { className: "gold" }),
                h("section", null,
                    h("strong", null, "Study group"),
                    h("span", null, "Library Commons")))));
}
// Course Grid: builds this section of the classroom interface.
function CourseGrid({ limit = 4, go }) {
    return h("div", { className: "course-grid" }, courses.slice(0, limit === 4 ? courses.length : limit).map((c, i) => h("button", { className: "card course-card", key: c.code, onClick: () => go('stream') },
        h("div", { className: "course-top", style: { background: c.color } },
            h("span", null, c.code),
            h(MoreHorizontal, null),
            h("div", { className: "course-shape" }, ['⌁', '○', '△', '◇'][i])),
        h("div", { className: "course-body" },
            h("h3", null, c.title),
            h("p", null, c.instructor),
            h("div", { className: "progress-label" },
                h("span", null, "Course progress"),
                h("strong", null,
                    c.progress,
                    "%")),
            h("div", { className: "progress" },
                h("span", { style: { width: `${c.progress}%`, background: c.color } })),
            h("div", { className: "course-meta" },
                h("span", null,
                    h(Users, { size: 14 }),
                    c.students),
                h("span", null, c.room))))));
}
// Activity Feed: builds this section of the classroom interface.
function ActivityFeed() {
    return h("div", { className: "card section-card" },
        h(SectionTitle, { title: "Recent activity" }),
        h("div", { className: "feed" }, people.slice(0, 4).map((p, i) => h("div", { key: p[1] },
            h(Avatar, { name: p[0], size: "sm" }),
            h("p", null,
                h("strong", null, p[0]),
                h("span", null, i % 2 ? 'joined a new class' : 'updated their profile')),
            h("time", null,
                i + 1,
                "h")))));
}
// Classes Screen: builds this section of the classroom interface.
function ClassesScreen({ role, go, notify }) {
    return h("div", { className: "screen-stack" },
        h("div", { className: "page-actions" },
            h("div", { className: "filter-tabs" },
                h("button", { className: "active" }, "Active"),
                h("button", { onClick: () => go('archived-classes') }, "Archived")),
            h("button", { className: "btn btn-primary", onClick: () => go(role === 'student' ? 'join-class' : 'create-class') },
                h(Plus, { size: 17 }),
                role === 'student' ? 'Join class' : 'Create class')),
        h(CourseGrid, { go: go }),
        h("button", { className: "text-button", onClick: () => notify('Class list synced') }, "Sync class list"));
}
// Form Screen: builds this section of the classroom interface.
function FormScreen({ screen, go, notify }) {
    const isJoin = screen === 'join-class';
    const isClass = screen === 'create-class';
    const isQuiz = screen === 'create-quiz';
    const isUpload = screen === 'upload-materials' || screen === 'submission';
    // Validate and store the form's data locally; a server can replace this storage later.
    const submit = (e) => {
        e.preventDefault(); const fields = [...e.currentTarget.querySelectorAll('input,textarea')];
        const title = fields[0].value.trim();
        if (isJoin) { if (!courses.some(c=>c.code.replace(/\s/g,'').toLowerCase()===title.replace(/\s/g,'').toLowerCase()) && title.toUpperCase()!=='BIO-7K2') {notify('Class code not found');return;} notify('Class is available in My classes');go('classes');return; }
        if (isClass) { const c={title,code:fields[2].value||'NEW',instructor:'Alex Johnson',color:'#338F83',progress:0,room:fields[3].value||'Online',students:0}; courses.push(c);saveLocal('studio-courses',courses.slice(4));go('classes'); }
        else if(isUpload) { const files=[...fields[1].files]; if(!files.length){notify('Select a file first');return;} if(files.some(f=>f.size>50*1024*1024)){notify('File exceeds 50 MB');return;} saveLocal('studio-last-upload',{title,files:files.map(f=>f.name)});go('confirmation'); }
        else {assignments.push({title,course:'Molecular Biology',due:fields[2].value,points:Number(fields[3].value),status:'Not started'});saveLocal('studio-assignments',assignments.slice(4));go('classwork-management');}
        notify('Saved on this device');
    };
    return h("form", { className: "card form-card", onSubmit: submit },
        h("div", { className: "form-head" },
            h("div", { className: "form-icon" }, isJoin ? h(BookOpen, null) : isUpload ? h(Upload, null) : isQuiz ? h(ClipboardCheck, null) : h(Pencil, null)),
            h("div", null,
                h("h2", null, titleMap[screen]),
                h("p", null, isJoin ? 'Enter the 7-character code shared by your instructor.' : 'Add the details below. You can edit them again before publishing.'))),
        isJoin ? h("label", null,
            "Class code",
            h("input", { required: true, autoFocus: true, placeholder: "e.g. BIO-7K2", minLength: 5 }),
            h("small", null, "Class codes use letters, numbers, and dashes.")) : h(Fragment, null,
            h("label", null,
                "Title",
                h("input", { required: true, placeholder: isClass ? 'e.g. Biology 241' : isQuiz ? 'Midterm knowledge check' : 'Cell signaling lab report' })),
            !isUpload && h("label", null,
                "Description",
                h("textarea", { placeholder: "Add instructions, context, or learning objectives\u2026", rows: 4 })),
            isClass && h("div", { className: "form-grid" },
                h("label", null,
                    "Course code",
                    h("input", { placeholder: "BIO 241" })),
                h("label", null,
                    "Section",
                    h("input", { placeholder: "Section A" }))),
            !isClass && !isUpload && h("div", { className: "form-grid" },
                h("label", null,
                    "Due date",
                    h("input", { type: "date", defaultValue: "2025-10-28" })),
                h("label", null,
                    "Points",
                    h("input", { type: "number", defaultValue: "100" }))),
            isUpload && h("label", { className: "dropzone" },
                h(Upload, null),
                h("strong", null, "Drop files here or click to browse"),
                h("span", null, "PDF, DOCX, PPTX, JPG or PNG \u00B7 max 50 MB"),
                h("input", { type: "file", multiple: true }))),
        h("div", { className: "form-actions" },
            h("button", { type: "button", className: "btn btn-secondary", onClick: () => go('dashboard') }, "Cancel"),
            h("button", { className: "btn btn-primary" }, isJoin ? 'Join class' : isUpload ? 'Upload files' : 'Save draft')));
}
// Table Screen: builds this section of the classroom interface.
function TableScreen({ screen, go }) {
    const grade = screen === 'gradebook' || screen === 'grades';
    const attendance = screen === 'attendance';
    return h("div", { className: "card table-card" },
        h("div", { className: "table-toolbar" },
            h("div", { className: "search-box" },
                h(Search, { size: 17 }),
                h("input", { placeholder: "Search records\u2026" })),
            h("button", { className: "btn btn-secondary" },
                h(ChevronDown, { size: 16 }),
                " All statuses"),
            h("button", { className: "btn btn-primary", onClick: () => go(screen === 'users' ? 'profile' : 'grading') },
                screen === 'users' ? h(Plus, { size: 16 }) : h(Pencil, { size: 16 }),
                " ",
                screen === 'users' ? 'Add user' : 'Edit records')),
        h("div", { className: "table-scroll" },
            h("table", null,
                h("thead", null,
                    h("tr", null,
                        h("th", null, "Name"),
                        h("th", null, grade ? 'Current grade' : attendance ? 'Attendance' : 'Email'),
                        h("th", null, grade ? 'Completed' : attendance ? 'Last class' : 'Role'),
                        h("th", null, "Status"),
                        h("th", null))),
                h("tbody", null, people.map((p, i) => h("tr", { key: p[1] },
                    h("td", null,
                        h("div", { className: "person" },
                            h(Avatar, { name: p[0], size: "sm" }),
                            h("div", null,
                                h("strong", null, p[0]),
                                h("span", null,
                                    "ID \u00B7 NSU-20",
                                    24 + i,
                                    "8")))),
                    h("td", null, grade ? h("strong", null,
                        [94, 88, 91, 86, 97][i],
                        "%") : attendance ? `${[96, 89, 94, 91, 98][i]}%` : p[1]),
                    h("td", null, grade ? `${[12, 11, 12, 10, 12][i]}/12` : attendance ? 'Present' : p[2]),
                    h("td", null,
                        h(Badge, { tone: p[3] === 'Active' ? 'green' : 'yellow' }, p[3])),
                    h("td", null,
                        h("button", { className: "icon-btn" },
                            h(MoreHorizontal, { size: 18 })))))))));
}
// Analytics Screen: builds this section of the classroom interface.
function AnalyticsScreen() {
    return h("div", { className: "screen-stack" },
        h("div", { className: "stat-grid three" },
            h(StatCard, { label: "CLASS AVERAGE", value: "88.6%", delta: "2.4% this month", icon: TrendingUp }),
            h(StatCard, { label: "SUBMISSION RATE", value: "94%", delta: "6% this week", icon: ClipboardCheck }),
            h(StatCard, { label: "ENGAGEMENT", value: "8.4h", delta: "Per student", icon: Activity })),
        h("div", { className: "card section-card" },
            h(SectionTitle, { title: "Performance trend", action: "Last 8 weeks" }),
            h("div", { className: "line-chart" },
                h("div", { className: "grid-lines" }),
                h("svg", { viewBox: "0 0 800 220", preserveAspectRatio: "none" },
                    h("path", { d: "M0 180 C80 160 120 170 190 125 S320 145 390 100 S520 105 590 62 S710 75 800 35", fill: "none", stroke: "#338F83", strokeWidth: "5", strokeLinecap: "round" }),
                    h("path", { d: "M0 180 C80 160 120 170 190 125 S320 145 390 100 S520 105 590 62 S710 75 800 35 L800 220 L0 220Z", fill: "url(#fade)" }),
                    h("defs", null,
                        h("linearGradient", { id: "fade", x1: "0", y1: "0", x2: "0", y2: "1" },
                            h("stop", { stopColor: "#338F83", stopOpacity: ".25" }),
                            h("stop", { offset: "1", stopColor: "#338F83", stopOpacity: "0" })))))));
}
// Calendar Screen: builds this section of the classroom interface.
function CalendarScreen() {
    const days = Array.from({ length: 35 }, (_, i) => i - 1);
    return h("div", { className: "card calendar-card" },
        h("div", { className: "calendar-head" },
            h("button", { className: "icon-btn" },
                h(ArrowLeft, { size: 18 })),
            h("h2", null, "October 2025"),
            h("button", { className: "icon-btn" },
                h(ArrowRight, { size: 18 })),
            h("button", { className: "btn btn-secondary" }, "Today")),
        h("div", { className: "weekdays" }, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => h("span", { key: d }, d))),
        h("div", { className: "month-grid" }, days.map((d, i) => h("div", { className: `${d < 1 ? 'muted' : ''} ${d === 21 ? 'today' : ''}`, key: i },
            h("b", null, d < 1 ? 30 + d : d > 31 ? d - 31 : d),
            [8, 12, 17, 21, 24, 28].includes(d) && h("span", { className: `event e${i % 3}` }, d === 21 ? 'Lab report due' : 'Class session')))));
}
// Messages Screen: builds this section of the classroom interface.
function MessagesScreen() {
    const [sent, setSent] = useState(readLocal('studio-messages', []));
    const [text, setText] = useState('');
    return h("div", { className: "messages card" },
        h("aside", null,
            h("div", { className: "search-box" },
                h(Search, { size: 16 }),
                h("input", { placeholder: "Search messages" })),
            people.slice(0, 4).map((p, i) => h("button", { className: i === 0 ? 'active' : '', key: p[0] },
                h(Avatar, { name: p[0], size: "sm" }),
                h("p", null,
                    h("strong", null, p[0]),
                    h("span", null, i ? 'Thanks, that makes sense!' : 'Can you review my draft?')),
                h("time", null,
                    i + 2,
                    "m")))),
        h("section", null,
            h("header", null,
                h(Avatar, { name: "Olivia Martin", size: "sm" }),
                h("div", null,
                    h("strong", null, "Olivia Martin"),
                    h("span", null, "Online")),
                h("button", { className: "icon-btn" },
                    h(MoreHorizontal, null))),
            h("div", { className: "chat" },
                h("div", { className: "bubble them" },
                    "Hi! Could you help me understand the feedback on section three?",
                    h("small", null, "10:24 AM")),
                h("div", { className: "bubble me" },
                    "Of course. Your research is strong \u2014 the connection to the core hypothesis just needs to be clearer.",
                    h("small", null, "10:27 AM")),
                sent.map((s, i) => h("div", { className: "bubble me", key: i },
                    s,
                    h("small", null, "Now")))),
            h("form", { className: "composer", onSubmit: e => { e.preventDefault(); if (text.trim()) {
                    saveLocal('studio-messages', [...sent,text]); setSent([...sent, text]);
                    setText('');
                } } },
                h("button", { type: "button", className: "icon-btn" },
                    h(Paperclip, null)),
                h("input", { value: text, onChange: e => setText(e.target.value), placeholder: "Write a message\u2026" }),
                h("button", { className: "send-btn" },
                    h(Send, { size: 18 })))));
}
// Profile Screen: builds this section of the classroom interface.
function ProfileScreen({ go }) {
    return h("div", { className: "profile-grid" },
        h("div", { className: "card profile-card" },
            h("div", { className: "profile-cover" }),
            h(Avatar, { name: "Alex Johnson", size: "lg" }),
            h("h2", null, "Alex Johnson"),
            h("p", null, "Computer Science \u00B7 Class of 2026"),
            h(Badge, null, "Active student"),
            h("button", { className: "btn btn-secondary", onClick: () => go('edit-profile') },
                h(Pencil, { size: 16 }),
                " Edit profile"),
            h("div", { className: "profile-meta" },
                h("span", null,
                    h(Mail, null),
                    "alex.johnson@northstar.edu"),
                h("span", null,
                    h(BookOpen, null),
                    "4 active courses"),
                h("span", null,
                    h(Activity, null),
                    "8 day learning streak"))),
        h("div", { className: "card section-card" },
            h(SectionTitle, { title: "Academic snapshot" }),
            h("div", { className: "snapshot" },
                h("div", null,
                    h("span", null, "Overall GPA"),
                    h("strong", null, "3.82")),
                h("div", null,
                    h("span", null, "Credits earned"),
                    h("strong", null, "68")),
                h("div", null,
                    h("span", null, "Completion"),
                    h("strong", null, "74%"))),
            h(SectionTitle, { title: "Recent achievements" }),
            h("div", { className: "achievement" },
                h("div", { className: "quick-icon gold" },
                    h(Sparkles, null)),
                h("div", null,
                    h("strong", null, "Perfect week"),
                    h("p", null, "Completed every assignment on time"))),
            h("div", { className: "achievement" },
                h("div", { className: "quick-icon peach" },
                    h(TrendingUp, null)),
                h("div", null,
                    h("strong", null, "On the rise"),
                    h("p", null, "Improved average by 8% this month")))));
}
// Generic Screen: builds this section of the classroom interface.
let selectedAssignment = assignments[0];
function GenericScreen({ screen, role, go, notify }) {
    // Additional workflow screens missing from the original prototype.
    if (screen === 'todo' || screen === 'classwork-management' || screen === 'classwork') return h('div',{className:'screen-stack'}, role==='teacher' && h('div',{className:'hero-actions'}, ...[['create-assignment','Create assignment'],['create-quiz','Create quiz'],['upload-materials','Upload materials'],['submissions','Submissions']].map(([id,label])=>h('button',{className:'btn btn-primary',onClick:()=>go(id)},label))), h('div',{className:'card section-card'},h('h2',null,'Assignments'),...assignments.map(a=>h('button',{className:'assignment-row',onClick:()=>{selectedAssignment=a;go(role==='teacher'?'grading':'assignment-details');}},h(FileText,null),h('div',{className:'grow'},h('strong',null,a.title),h('span',null,a.course)),h('span',null,a.due)))));
    if(screen==='assignment-details') return h('div',{className:'card form-card'},h('h2',null,selectedAssignment.title),h('p',null,selectedAssignment.course+' · '+selectedAssignment.points+' points'),h('p',null,'Due: '+selectedAssignment.due),h('button',{className:'btn btn-primary',onClick:()=>go('submission')},'Submit work'));
    if(screen==='grading') return h('form',{className:'card form-card',onSubmit:e=>{e.preventDefault();saveLocal('studio-grade',{points:e.currentTarget.querySelector('input').value,feedback:e.currentTarget.querySelector('textarea').value});notify('Grade saved locally');go('gradebook');}},h('h2',null,'Grade submission'),h('label',null,'Points',h('input',{type:'number',min:0,max:100,required:true})),h('label',null,'Feedback',h('textarea',{rows:4})),h('button',{className:'btn btn-primary'},'Save grade'));
    if(screen==='search') return h('div',{className:'card section-card'},h('h2',null,'Search results'),...courses.map(c=>h('button',{className:'assignment-row',onClick:()=>go('stream')},c.title)));
    if (screen === 'dashboard')
        return h(Dashboard, { role: role, go: go });
    if (screen === 'classes')
        return h(ClassesScreen, { role: role, go: go, notify: notify });
    if (['join-class', 'create-class', 'create-assignment', 'create-quiz', 'upload-materials', 'submission'].includes(screen))
        return h(FormScreen, { screen: screen, go: go, notify: notify });
    if (['grades', 'gradebook', 'attendance', 'users', 'student-records', 'teacher-records', 'student-management', 'submissions'].includes(screen))
        return h(TableScreen, { screen: screen, go: go });
    if (['analytics', 'progress', 'reports'].includes(screen))
        return h(AnalyticsScreen, null);
    if (screen === 'calendar')
        return h(CalendarScreen, null);
    if (screen === 'messages')
        return h(MessagesScreen, null);
    if (screen === 'profile')
        return h(ProfileScreen, { go: go });
    if (screen === 'archived-classes')
        return h("div", { className: "card section-card" },
            h(EmptyState, { title: "No archived classes", body: "Classes you archive will be kept safely here." }));
    if (screen === 'confirmation')
        return h("div", { className: "card success-card" },
            h("div", null,
                h(Check, { size: 34 })),
            h("h2", null, "Turned in successfully"),
            h("p", null, "Your file selection was recorded on this device. No file was sent to a server."),
            h("button", { className: "btn btn-primary", onClick: () => go('classwork') }, "Back to classwork"));
    if (screen === 'notifications')
        return h("div", { className: "card section-card" },
            h(SectionTitle, { title: "Today" }),
            h("div", { className: "notification-list" }, assignments.map((a, i) => h("button", { key: a.title },
                h("div", { className: `quick-icon ${i % 2 ? 'peach' : 'gold'}` }, i % 2 ? h(MessageSquare, null) : h(ClipboardCheck, null)),
                h("p", null,
                    h("strong", null, i % 2 ? 'New feedback from Dr. Reed' : `${a.title} is due soon`),
                    h("span", null, i % 2 ? '“Strong analysis, Alex. Revisit the final paragraph.”' : `${a.course} · ${a.due}`)),
                h("time", null,
                    i + 1,
                    "h")))));
    if (['stream', 'classwork', 'assignment-details', 'materials', 'announcements', 'classwork-management'].includes(screen))
        return h("div", { className: "screen-stack" },
            h("div", { className: "class-banner" },
                h("span", null, "BIO 241"),
                h("h1", null, "Molecular Biology"),
                h("p", null, "Dr. Evelyn Reed \u00B7 Science 410"),
                h("div", { className: "class-tabs" }, ['stream', 'classwork', 'classmates', 'materials'].map(x => h("button", { className: screen === x ? 'active' : '', onClick: () => go(x), key: x }, titleMap[x] || x)))),
            h(AssignmentList, { teacher: role === 'teacher', go: go }));
    if (['settings', 'system-settings', 'permissions', 'class-settings', 'edit-profile'].includes(screen))
        return h("div", { className: "card settings-card" },
            ['Account preferences', 'Email notifications', 'Course reminders', 'Weekly progress summary', 'Dark appearance'].map((x, i) => h("div", { key: x },
                h("div", null,
                    h("strong", null, x),
                    h("p", null, i === 0 ? 'Manage how your account works across Classroom Studio.' : 'Choose whether you receive this update.')),
                i === 0 ? h("button", { className: "btn btn-secondary" }, "Manage") : h("label", { className: "switch" },
                    h("input", { type: "checkbox", defaultChecked: i < 4 }),
                    h("span", null)))),
            h("button", { className: "btn btn-primary", onClick: () => notify('Preferences saved') }, "Save preferences"));
    if (screen === 'help')
        return h("div", { className: "screen-stack" },
            h("div", { className: "help-hero" },
                h(HelpCircle, null),
                h("h2", null, "How can we help?"),
                h("div", { className: "search-box large" },
                    h(Search, null),
                    h("input", { placeholder: "Search guides, tutorials, and answers\u2026" }))),
            h("div", { className: "help-grid" }, ['Getting started', 'Assignments & grades', 'Classes & enrollment', 'Account & privacy'].map((x, i) => h("button", { className: "card", key: x },
                h("div", { className: "quick-icon" }, [Zap, ClipboardCheck, BookOpen, ShieldCheck].map((I, j) => j === i ? h(I, { key: j }) : null)),
                h("strong", null, x),
                h("span", null,
                    "Browse helpful articles ",
                    h(ArrowRight, null))))));
    return h("div", { className: "card section-card" },
        h(EmptyState, { title: `${titleMap[screen] || screen} is ready`, body: "There are no records to display in this demo view yet." }));
}
// Auth Screen: builds this section of the classroom interface.
function AuthScreen({ onEnter }) {
    const [mode, setMode] = useState('welcome');
    const [role, setRole] = useState('student');
    if (mode === 'welcome')
        return h("main", { className: "auth welcome" },
            h("section", null,
                h("div", { className: "brand" },
                    h("span", null,
                        h(GraduationCap, null)),
                    "Classroom Studio"),
                h(Badge, null, "Learning, beautifully organized"),
                h("h1", null,
                    "Where great learning",
                    h("br", null),
                    h("em", null, "comes together.")),
                h("p", null, "A calmer, smarter classroom for students, educators, and institutions."),
                h("div", { className: "auth-actions" },
                    h("button", { className: "btn btn-primary", onClick: () => setMode('signup') },
                        "Get started free ",
                        h(ArrowRight, null)),
                    h("button", { className: "btn btn-ghost", onClick: () => setMode('login') }, "I have an account")),
                h("div", { className: "trusted" },
                    h(Avatar, { name: "Maya Lee", size: "sm" }),
                    h(Avatar, { name: "Jon Bell", size: "sm" }),
                    h(Avatar, { name: "Sam Reed", size: "sm" }),
                    h("span", null, "Trusted by 10,000+ learners"))),
            h("aside", null,
                h("div", { className: "float-card one" },
                    h(CheckCircle2, null),
                    h("div", null,
                        h("strong", null, "Lab report submitted"),
                        h("span", null, "Just now \u00B7 Biology 241"))),
                h("div", { className: "mock-app" },
                    h("div", { className: "mock-side" }),
                    h("div", { className: "mock-main" },
                        h("span", null),
                        h("h3", null, "Your learning, in focus."),
                        h("div", null),
                        h("div", null),
                        h("div", null))),
                h("div", { className: "float-card two" },
                    h(TrendingUp, null),
                    h("div", null,
                        h("strong", null, "+12% this month"),
                        h("span", null, "Excellent progress")))));
    const submit = (e) => { e.preventDefault(); if (mode === 'login')
        onEnter(role);
    else if (mode === 'signup')
        setMode('role');
    else if (mode === 'role')
        setMode('profile');
    else if (mode === 'reset')
        setMode('otp');
    else if (mode === 'otp')
        setMode('login');
    else
        onEnter(role); };
    return h("main", { className: "auth-shell" },
        h("button", { className: "auth-back", onClick: () => setMode('welcome') },
            h(ArrowLeft, null),
            " Back"),
        h("form", { className: "auth-card", onSubmit: submit },
            h("div", { className: "brand center" },
                h("span", null,
                    h(GraduationCap, null)),
                "Classroom Studio"),
            h("h1", null, mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : mode === 'role' ? 'How will you use Studio?' : mode === 'reset' ? 'Reset your password' : mode === 'otp' ? 'Check your inbox' : 'Complete your profile'),
            h("p", null, mode === 'otp' ? 'We sent a six-digit code to your email.' : 'Enter your details to continue.'),
            mode === 'role' ? h("div", { className: "role-grid" }, ['student', 'teacher', 'admin'].map(r => h("button", { type: "button", onClick: () => setRole(r), className: role === r ? 'active' : '', key: r },
                h("div", null, r === 'student' ? h(GraduationCap, null) : r === 'teacher' ? h(BookOpen, null) : h(ShieldCheck, null)),
                h("strong", null, r[0].toUpperCase() + r.slice(1)),
                h("span", null, r === 'student' ? 'Learn and submit work' : r === 'teacher' ? 'Teach and guide classes' : 'Manage your institution')))) : mode === 'otp' ? h("div", { className: "otp" }, [1, 2, 3, 4, 5, 6].map(x => h("input", { key: x, maxLength: 1, inputMode: "numeric" }))) : h(Fragment, null,
                mode !== 'reset' && h("label", null,
                    "Full name",
                    h("input", { required: true, placeholder: "Alex Johnson", defaultValue: mode === 'login' ? 'Alex Johnson' : '' })),
                h("label", null,
                    "Email address",
                    h("input", { type: "email", required: true, placeholder: "you@university.edu" })),
                !['reset'].includes(mode) && h("label", null,
                    "Password",
                    h("input", { type: "password", required: true, placeholder: "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" }))),
            h("button", { className: "btn btn-primary wide" },
                mode === 'login' ? 'Sign in' : mode === 'reset' ? 'Send reset code' : mode === 'otp' ? 'Verify code' : 'Continue',
                " ",
                h(ArrowRight, null)),
            mode === 'login' && h("button", { type: "button", className: "text-button", onClick: () => setMode('reset') }, "Forgot password?"),
            h("div", { className: "auth-demo" }, "Demo login \u00B7 select a portal after entering")));
}
// App: builds this section of the classroom interface.
function App() {
    const [authed, setAuthed] = useState(true);
    const [role, setRole] = useState('student');
    const [screen, setScreen] = useState('dashboard');
    const [dark, setDark] = useState(false);
    const [sidebar, setSidebar] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [toast, setToast] = useState('');
    const [loading, setLoading] = useState(false);
    useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
    const title = titleMap[screen] || screen;
    const go = (id) => { setLoading(true); setScreen(id); setSidebar(false); setTimeout(() => setLoading(false), 180); };
    const notify = (message) => { setToast(message); setTimeout(() => setToast(''), 2600); };
    const nav = useMemo(() => roleNav[role], [role]);
    if (!authed)
        return h(AuthScreen, { onEnter: r => { setRole(r); setAuthed(true); setScreen('dashboard'); } });
    return h("div", { className: "app-shell" },
        h("aside", { className: `sidebar ${sidebar ? 'open' : ''}` },
            h("div", { className: "brand" },
                h("span", null,
                    h(GraduationCap, null)),
                h("b", null, "Classroom"),
                h("em", null, "Studio"),
                h("button", { className: "mobile-close", onClick: () => setSidebar(false) },
                    h(X, null))),
            h("nav", null,
                h("small", null, "WORKSPACE"),
                nav.map(n => h("button", { className: screen === n.id ? 'active' : '', onClick: () => go(n.id), key: n.id },
                    h(n.icon, null),
                    h("span", null, n.label),
                    screen === n.id && h("i", null))),
                h("small", null, "CONNECT"),
                commonNav.slice(0, 2).map(n => h("button", { className: screen === n.id ? 'active' : '', onClick: () => go(n.id), key: n.id },
                    h(n.icon, null),
                    h("span", null, n.label),
                    n.id === 'messages' && h("b", { className: "count" }, "3")))),
            h("div", { className: "sidebar-bottom" },
                h("button", { onClick: () => go('help') },
                    h(HelpCircle, null),
                    "Help & support"),
                h("div", { className: "user-switch" },
                    h(Avatar, { size: "sm" }),
                    h("div", null,
                        h("strong", null, "Alex Johnson"),
                        h("span", null,
                            role,
                            " portal")),
                    h("button", { onClick: () => setAuthed(false), title: "Sign out" },
                        h(LogOut, null))))),
        sidebar && h("button", { className: "scrim", onClick: () => setSidebar(false) }),
        h("div", { className: "main-area" },
            h("header", { className: "topbar" },
                h("button", { className: "mobile-menu", onClick: () => setSidebar(true) },
                    h(Menu, null)),
                h("div", { className: "breadcrumb" },
                    h("span", null, "Workspace"),
                    h(ChevronRight, null),
                    h("strong", null, title)),
                h("div", { className: "top-actions" },
                    h("button", { className: "search-trigger", onClick: () => setSearchOpen(true) },
                        h(Search, null),
                        h("span", null, "Search anything"),
                        h("kbd", null, "\u2318 K")),
                    h("button", { className: "icon-btn", onClick: () => setDark(!dark) }, dark ? h(Sun, null) : h(Moon, null)),
                    h("button", { className: "icon-btn notification", onClick: () => go('notifications') },
                        h(Bell, null),
                        h("i", null)),
                    h("div", { className: "role-select" },
                        h("button", null,
                            h(Avatar, { size: "sm" }),
                            h("span", null, role),
                            h(ChevronDown, null)),
                        h("div", null, ['student', 'teacher', 'admin'].map(r => h("button", { key: r, onClick: () => { setRole(r); go('dashboard'); } },
                            r === 'student' ? h(GraduationCap, null) : r === 'teacher' ? h(BookOpen, null) : h(ShieldCheck, null),
                            r[0].toUpperCase() + r.slice(1))))))),
            h("main", { className: "content" },
                h("div", { className: "page-heading" },
                    h("div", null,
                        h("p", null, role === 'admin' ? 'INSTITUTION PORTAL' : role === 'teacher' ? 'FACULTY WORKSPACE' : 'MY LEARNING'),
                        h("h1", null, title)),
                    extraScreens[role].includes(screen) && h("button", { className: "btn btn-secondary", onClick: () => go('dashboard') },
                        h(ArrowLeft, null),
                        " Back")),
                loading ? h("div", { className: "loading" },
                    h("span", null),
                    h("span", null),
                    h("span", null)) : h(GenericScreen, { screen: screen, role: role, go: go, notify: notify }))),
        h("nav", { className: "bottom-nav" },
            nav.slice(0, 4).map(n => h("button", { className: screen === n.id ? 'active' : '', onClick: () => go(n.id), key: n.id },
                h(n.icon, null),
                h("span", null, n.label.split(' ')[0]))),
            h("button", { onClick: () => setSidebar(true) },
                h(Menu, null),
                h("span", null, "More"))),
        searchOpen && h("div", { className: "modal", onMouseDown: () => setSearchOpen(false) },
            h("div", { className: "command", onMouseDown: e => e.stopPropagation() },
                h("div", null,
                    h(Search, null),
                    h("input", { autoFocus: true, placeholder: "Search classes, people, assignments\u2026", onKeyDown: e => { if (e.key === 'Enter') {
                            setSearchOpen(false);
                            go('search');
                        } } }),
                    h("button", { onClick: () => setSearchOpen(false) },
                        h(X, null))),
                h("small", null, "QUICK LINKS"),
                [...nav, ...commonNav].slice(0, 6).map(n => h("button", { onClick: () => { setSearchOpen(false); go(n.id); }, key: n.id },
                    h(n.icon, null),
                    h("span", null, n.label),
                    h(ArrowRight, null))))),
        toast && h("div", { className: "toast" },
            h(CheckCircle2, null),
            h("span", null, toast)));
}

// Restore locally saved classroom records (demo only).
function readLocal(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function saveLocal(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
courses.push(...readLocal('studio-courses', []));
assignments.push(...readLocal('studio-assignments', []));
start(App);
