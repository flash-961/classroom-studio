const fs = require('fs');
const file = 'public/js/app.js';
let s = fs.readFileSync(file, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 70)); s = s.split(a).join(b); };

// 1) State: filter menu instead of the missing-only toggle.
rep("  const [sortBy, setSortBy] = useState('name');\n  const [onlyMissing, setOnlyMissing] = useState(false);",
  "  const [sortBy, setSortBy] = useState('name');\n  const [filterBy, setFilterBy] = useState('all');");

// 2) Filtering + sorting with more options.
rep(`  const missingOf = r => r.cells.filter(c => c.status === 'missing' && !c.excused).length;
  let rows = allRows.slice();
  if (onlyMissing) rows = rows.filter(r => missingOf(r) > 0);
  if (sortBy === 'high') rows.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
  else if (sortBy === 'low') rows.sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101));
  else if (sortBy === 'missing') rows.sort((a, b) => missingOf(b) - missingOf(a));
  else rows.sort((a, b) => (a.student.name || '').localeCompare(b.student.name || ''));`,
  `  const missingOf = r => r.cells.filter(c => c.status === 'missing' && !c.excused).length;
  const needsGrading = r => r.cells.some(c => c.status === 'submitted' && typeof c.points !== 'number' && !c.excused);
  const hasGraded = r => r.cells.some(c => typeof c.points === 'number' && !c.excused);
  let rows = allRows.slice();
  if (filterBy === 'missing') rows = rows.filter(r => missingOf(r) > 0);
  else if (filterBy === 'ungraded') rows = rows.filter(needsGrading);
  else if (filterBy === 'graded') rows = rows.filter(hasGraded);
  if (sortBy === 'high') rows.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
  else if (sortBy === 'low') rows.sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101));
  else if (sortBy === 'missing') rows.sort((a, b) => missingOf(b) - missingOf(a));
  else if (sortBy === 'fewest') rows.sort((a, b) => missingOf(a) - missingOf(b));
  else if (sortBy === 'nameDesc') rows.sort((a, b) => (b.student.name || '').localeCompare(a.student.name || ''));
  else rows.sort((a, b) => (a.student.name || '').localeCompare(b.student.name || ''));`);

// 3) Controls: two pickers, no legend.
const controlsStart = "    isTeacher && h('div', { className: 'gb-controls' },";
const controlsEnd = "      h('span', { className: 'muted' }, rows.length + ' of ' + allRows.length + ' students')),";
const cs = s.indexOf(controlsStart);
const ce = s.indexOf(controlsEnd, cs);
if (cs < 0 || ce < 0) throw new Error('gb controls not found');
s = s.slice(0, cs) + `    isTeacher && h('div', { className: 'gb-controls' },
      h(MenuSelect, {
        value: sortBy, className: 'gb-sort', menuWidth: 220, onChange: v => setSortBy(v),
        options: [
          { value: 'name', label: 'Name A → Z' },
          { value: 'nameDesc', label: 'Name Z → A' },
          { value: 'high', label: 'Highest % first' },
          { value: 'low', label: 'Lowest % first' },
          { value: 'missing', label: 'Most missing first' },
          { value: 'fewest', label: 'Fewest missing first' },
        ],
      }),
      h(MenuSelect, {
        value: filterBy, className: 'gb-filter', menuWidth: 210, onChange: v => setFilterBy(v),
        options: [
          { value: 'all', label: 'All students' },
          { value: 'missing', label: 'Only missing work' },
          { value: 'ungraded', label: 'Needs grading' },
          { value: 'graded', label: 'Has graded work' },
        ],
      }),
      h('span', { className: 'muted' }, rows.length + ' of ' + allRows.length + ' students')),` + s.slice(ce + controlsEnd.length);

// 4) Drop the colour legend.
const legendStart = "    isTeacher && h('div', { className: 'gb-legend' },";
const legendEnd = "      h('span', { className: 'grade-pill excused' }, 'Excused')),";
const ls = s.indexOf(legendStart);
const le = s.indexOf(legendEnd, ls);
if (ls < 0 || le < 0) throw new Error('legend not found');
s = s.slice(0, ls) + s.slice(le + legendEnd.length + 1);

// 5) Cell click jumps to that student's grading row.
rep("onClick: classId ? () => openClasswork(classId, c.classworkId) : undefined,",
  "onClick: classId ? () => { state.focusStudentId = String(r.student._id); openClasswork(classId, c.classworkId); } : undefined,");

// 6) SubmissionRow: anchor id, focus highlight, auto-expand a graded row.
rep("function SubmissionRow({ r, cwId, pointsPossible = 0, onGraded }) {",
  "function SubmissionRow({ r, cwId, pointsPossible = 0, onGraded, focus = false }) {");
rep("  const [editing, setEditing] = useState(false);", "  const [editing, setEditing] = useState(!!(focus && r.status === 'returned'));");
rep("  return h('div', { className: 'sub-row' + (graded ? ' sub-row-graded' : '') },",
  "  return h('div', { className: 'sub-row' + (graded ? ' sub-row-graded' : '') + (focus ? ' sub-row-focus' : ''), id: 'sub-' + String(st._id || '') },");
rep("const row = (r) => h(SubmissionRow, { key: (r.student && r.student._id) || r.student, r, cwId, pointsPossible: cw.pointsPossible, onGraded });",
  "const row = (r) => h(SubmissionRow, { key: (r.student && r.student._id) || r.student, r, cwId, pointsPossible: cw.pointsPossible, onGraded, focus: String((r.student && r.student._id) || '') === String(state.focusStudentId || '') });");

// 7) Scroll to the focused student once the roster is on the page.
rep("  useEffect(() => { if (isTeacher) API.get(`/classwork/${cwId}/submissions`).then(r => setRoster(r.items)).catch(() => {}); }, [cwId, isTeacher, mySub ? mySub._id : '']);",
  `  useEffect(() => { if (isTeacher) API.get(\`/classwork/\${cwId}/submissions\`).then(r => setRoster(r.items)).catch(() => {}); }, [cwId, isTeacher, mySub ? mySub._id : '']);
  // Opened from a gradebook cell: jump straight to that student's grading row.
  useEffect(() => {
    const focus = state.focusStudentId;
    if (!focus || !roster || roster.length === 0) return;
    state.focusStudentId = null;
    const el = document.getElementById('sub-' + focus);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [roster]);`);

fs.writeFileSync(file, s);
console.log('gradebook refinements applied');
