// Classroom Studio - live API-driven responsive SPA. Vanilla JS + the bundled micro-renderer.
const ROLE_NAV = {
  student: [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'classes', label: 'My classes', icon: BookOpen },
    { id: 'todo', label: 'To-do', icon: ListTodo },
    { id: 'missing', label: 'Missing', icon: Inbox },
    { id: 'grades', label: 'Grades', icon: TrendingUp },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'help', label: 'Help & support', icon: HelpCircle },
  ],
  teacher: [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'classes', label: 'My classes', icon: BookOpen },
    { id: 'gradebook', label: 'Gradebook', icon: GraduationCap },
    { id: 'attendance', label: 'Attendance', icon: UserCheck },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'help', label: 'Help & support', icon: HelpCircle },
  ],
  // The admin portal is an operator console: no end-user distractions like
  // Messages or Calendar. Notifications stay for system alerts.
  admin: [
    { id: 'dashboard', label: 'Overview', icon: Home },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'classes', label: 'Classes', icon: BookOpen },
    { id: 'audit', label: 'Audit log', icon: Activity },
    { id: 'support', label: 'Support', icon: Inbox },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'notifications', label: 'Notifications', icon: Bell },
  ],
};

const TITLES = {
  dashboard: 'Home', classes: 'My classes', todo: 'To-do', grades: 'Grades',
  gradebook: 'Gradebook', attendance: 'Attendance', messages: 'Messages',
  notifications: 'Notifications', profile: 'Profile', 'class': 'Class', classwork: 'Classwork',
  calendar: 'Calendar', users: 'Users', audit: 'Audit log', help: 'Help & support', missing: 'Missing work',
  settings: 'Settings', support: 'Support',
};

function Avatar({ name = 'A', size = 'md', color, src }) {
  const initials = String(name).split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase();
  if (src) return h('div', { className: `avatar avatar-${size} avatar-photo` }, h('img', { src, alt: name }));
  return h('div', { className: `avatar avatar-${size}`, style: color ? { background: color, color: '#fff' } : null }, initials);
}
// URL of a user's uploaded profile photo ('' when they have none).
function avatarSrc(user) { return user && user.avatarUpload ? '/api/avatars/' + user._id : ''; }
// Loads an external script once (used for the Google Drive picker).
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if ([...document.scripts].some(s => s.src === src)) { resolve(); return; }
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('Could not load Google libraries.'));
    document.head.appendChild(el);
  });
}
function Badge({ children, tone = 'green' }) { return h('span', { className: `badge badge-${tone}` }, children); }

// Reusable dropdown: a styled button + floating menu (a native <select> menu cannot be styled).
// The menu is position:fixed so table/overflow containers never clip it.
function MenuSelect({ value, options, onChange, className = '', placeholder = 'Select', menuWidth = 200, searchable = false }) {
  const [menu, setMenu] = useState(null); // { x, y } while open
  const [menuQuery, setMenuQuery] = useState('');
  const [menuId] = useState(() => 'menu-select-' + Math.random().toString(36).slice(2));
  const current = (options || []).find(o => String(o.value) === String(value));
  function focusTrigger(path) {
    requestAnimationFrame(() => {
      const trigger = findByPath(path);
      if (trigger) trigger.focus();
    });
  }
  function toggle(e, keyboard = false) {
    e.stopPropagation();
    if (menu) { setMenu(null); state.menuCloser = null; return; }
    closeOpenMenu();
    setMenuQuery('');
    const rect = e.currentTarget.getBoundingClientRect();
    const triggerPath = e.currentTarget.__csPath;
    setMenu({ x: Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8)), y: rect.bottom + 4 });
    state.menuCloser = () => setMenu(null);
    if (keyboard) requestAnimationFrame(() => {
      const trigger = findByPath(triggerPath);
      const menuEl = trigger && trigger.nextElementSibling;
      const first = menuEl && menuEl.querySelector('.menu-select-item');
      if (first) first.focus();
    });
  }
  function pick(v, restoreFocus = false, triggerPath) {
    state.menuCloser = null;
    setMenu(null);
    onChange(v);
    if (restoreFocus && triggerPath) focusTrigger(triggerPath);
  }
  function keydown(e) {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle(e, true);
    } else if (e.key === 'Escape' && menu) {
      e.preventDefault();
      setMenu(null);
      state.menuCloser = null;
    }
  }
  function itemKeydown(e, v) {
    const items = [...e.currentTarget.parentElement.querySelectorAll('.menu-select-item')];
    const index = items.indexOf(e.currentTarget);
    if (e.key === 'Escape') {
      e.preventDefault();
      const trigger = e.currentTarget.closest('.menu-select-menu').previousElementSibling;
      setMenu(null);
      state.menuCloser = null;
      if (trigger) trigger.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      items[(index + delta + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const trigger = e.currentTarget.closest('.menu-select-menu').previousElementSibling;
      pick(v, true, trigger && trigger.__csPath);
    }
  }
  const q = menuQuery.trim().toLowerCase();
  const shown = q ? (options || []).filter(o => String(o.label || '').toLowerCase().includes(q)) : (options || []);
  return h('div', { className: 'menu-select ' + className },
    h('button', {
      type: 'button', className: 'menu-select-btn', onClick: toggle, onKeyDown: keydown,
      'aria-haspopup': 'listbox', 'aria-expanded': !!menu, 'aria-controls': menuId,
    },
      h('span', null, current ? current.label : placeholder),
      h(ChevronDown, { size: 13 })),
    menu && h('div', { id: menuId, role: 'listbox', className: 'menu-select-menu', style: { left: menu.x + 'px', top: menu.y + 'px', width: menuWidth + 'px' }, onClick: e => e.stopPropagation() },
      searchable && h('input', { className: 'menu-select-search', value: menuQuery, autofocus: true, placeholder: 'Search...', onInput: e => setMenuQuery(e.target.value) }),
      shown.length === 0 ? h('p', { className: 'muted' }, 'No matches') :
        shown.map(o => h('button', {
          key: o.value, type: 'button', role: 'option', tabIndex: 0,
          className: 'menu-select-item' + (String(o.value) === String(value) ? ' active' : ''),
          'aria-selected': String(o.value) === String(value),
          onClick: () => pick(o.value),
          onKeyDown: e => itemKeydown(e, o.value),
        }, o.dot && h('span', { className: 'menu-dot', style: { background: o.dot } }), o.label))));
}

// ---------- Google Drive consent redirect ----------
// Google returns with #access_token=... after the Drive consent screen. Keep
// the token for the file picker and restore the page the user came from.
(function captureDriveRedirect() {
  const raw = location.hash || '';
  if (!raw.includes('access_token=') && !raw.includes('error=')) return;
  const params = new URLSearchParams(raw.slice(1));
  let back = '#dashboard';
  try {
    back = sessionStorage.getItem('cs.driveReturn') || back;
    sessionStorage.removeItem('cs.driveReturn');
    if (params.get('access_token')) sessionStorage.setItem('cs.driveToken', params.get('access_token'));
    if (params.get('error')) sessionStorage.setItem('cs.driveError', params.get('error'));
    sessionStorage.setItem('cs.driveResume', '1');
  } catch { /* private mode */ }
  history.replaceState(null, '', location.pathname + location.search + back);
})();

// ---------- global app state ----------
// Switching accounts on the same device must not reuse another user's component state.
API.onChange(() => {
  state.aiOpen = false; state.aiMessages = []; state.aiThreadId = null; state.aiThreads = [];
  state.aiHistoryOpen = false; state.aiFiles = []; state.aiAbort = null; state.activeQuiz = null;
  state.quizInProgress = false; state.filePreview = null; state.offlineFiles = {};
  // Clear cached user files on login/logout/account switch so data never leaks.
  if (typeof OfflineFiles !== 'undefined') OfflineFiles.clearAll().catch(() => {});
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({ type: 'clear-file-cache' });
  }
  resetApp(); resetScroll(); schedule(true);
});

const _startRoute = ((location.hash || '#dashboard').slice(1) || 'dashboard').split('/');
const state = {
  screen: _startRoute[0] || 'dashboard',
  viewClassId: _startRoute[1] || null,
  viewClassworkId: _startRoute[2] || null,
  dim: CSStorage.get('cs.dim') === '1', // soft dim theme (not dark)
  sidebar: false,
  notifUnread: 0,
  msgUnread: 0,
  // bumped by real-time SSE events so open screens refresh their data
  dataVersion: 0,
  messageVersion: 0,
  // Global confirmation dialog: { title, lines, confirmLabel, danger, onConfirm }
  confirm: null,
  // AI assistant panel (opened from the topbar sparkle or dashboard hero orb).
  aiOpen: false,
  aiMessages: [],
  aiThreadId: null,
  aiThreads: [],
  aiHistoryOpen: false,
  aiFiles: [],
  aiAbort: null,
  activeQuiz: null,
  quizInProgress: false,
  filePreview: null,
  offlineFiles: {},
};
// Open a confirmation dialog (rendered at the app root so it covers everything).
function openConfirm(cfg) { state.confirm = cfg; schedule(true); }
// A one-button message dialog for errors that deserve more than a toast.
function openAlert(title, lines) { openConfirm({ title, lines, confirmLabel: 'OK', hideCancel: true }); }
// Students with a started quiz cannot use the assistant until they submit it.
function openAiAssistant() {
  if (state.quizInProgress && state.activeQuiz) {
    const q = state.activeQuiz;
    openConfirm({
      title: 'Finish your quiz first',
      lines: [
        'The AI assistant is disabled while a quiz is in progress.',
        `Submit "${q.title || 'your quiz'}" first, then you can come back and chat with the AI assistant.`,
      ],
      confirmLabel: 'Go to quiz',
      cancelLabel: 'Close',
      onConfirm: () => { if (q.classId && q.classworkId) openClasswork(q.classId, q.classworkId); else go('todo'); },
    });
    return;
  }
  state.aiOpen = true;
  schedule(true);
}
// Hash routes carry their ids (#class/<classId>, #classwork/<classId>/<cwId>)
// so refresh, back/forward, and shared links land on the same screen.
function hashTarget() {
  const raw = (location.hash || '#dashboard').slice(1) || 'dashboard';
  const [screen, a, b] = raw.split('/');
  return { screen: screen || 'dashboard', a: a || null, b: b || null };
}
// Every screen starts at the top; never inherit the previous screen's scroll position.
function resetScroll() {
  if (typeof window === 'undefined') return;
  window.scrollTo(0, 0);
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
}
function go(id, a, b) {
  state.screen = id; if (id !== 'users') state.openCreateUser = false;
  const nextHash = '#' + id + (a ? '/' + a : '') + (b ? '/' + b : '');
  if (location.hash !== nextHash) location.hash = nextHash;
  resetScroll();
  schedule(true);
}
// Toasts live outside the re-rendered tree so unrelated updates never restart
// their animation (that is what made them flicker).
function notify(msg) {
  if (typeof document === 'undefined' || !document.body) return;
  let el = document.getElementById('app-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'app-toast';
    el.className = 'toast';
    el.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M7 12l3 3 7-7"/></svg><span></span>';
    document.body.appendChild(el);
  }
  el.querySelector('span').textContent = msg;
  el.classList.remove('show');
  void el.offsetWidth; // restart the entrance transition
  el.classList.add('show');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => el.classList.remove('show'), 2600);
}
window.addEventListener('error', e => {
  const message = e && e.message ? e.message : 'Unexpected browser error';
  notify('UI error: ' + message + '. Reload if the page stops responding.');
});
window.addEventListener('unhandledrejection', e => {
  const reason = e && e.reason;
  const message = reason && reason.message ? reason.message : String(reason || 'Unexpected async error');
  notify('Unexpected error: ' + message + '. Reload if the page stops responding.');
});
// Only one dropdown is open at a time, and any click outside it closes it.
// (A document listener is used instead of a full-screen overlay: an overlay
// inside a hover-transformed card shrinks to that card and blocks clicks.)
function closeOpenMenu() { const closer = state.menuCloser; state.menuCloser = null; if (closer) closer(); }
document.addEventListener('click', closeOpenMenu);
// Clipboard with a fallback for non-secure contexts.
function copyText(text, label = 'Text') {
  if (!text) { notify('Nothing to copy'); return; }
  const fallback = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      notify(ok ? label + ' copied' : 'Could not copy');
    } catch { notify('Could not copy'); }
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => notify(label + ' copied')).catch(fallback);
  else fallback();
}
function openClass(id) { state.viewClassId = id; go('class', id); }
function openClasswork(classId, cwId) { state.viewClassId = classId; state.viewClassworkId = cwId; go('classwork', classId, cwId); }

// Parse a notification/link path and navigate the SPA. Links look like
// /classes/:classId, /classes/:classId/classwork/:cwId, /classes/:classId/attendance, /messages, ...
function navigateLink(link) {
  if (!link) return;
  const parts = String(link).split('/').filter(Boolean);
  // /classes/:classId/classwork/:cwId[/submissions]
  if (parts[0] === 'classes' && parts[2] === 'classwork' && parts[3]) { openClasswork(parts[1], parts[3]); return; }
  if (parts[0] === 'classes' && parts[1] && parts[2] === 'attendance') { state.viewClassId = parts[1]; go('attendance', parts[1]); return; }
  if (parts[0] === 'classes' && parts[1] && parts[2] === 'members') { openClass(parts[1]); return; }
  if (parts[0] === 'classes' && parts[1]) { openClass(parts[1]); return; }
  if (parts[0] === 'messages') { go('messages'); return; }
  if (parts[0] === 'classwork' && parts[1]) { openClasswork(state.viewClassId, parts[1]); return; }
  go(parts[0] || 'notifications');
}

// ---------- Auth screen ----------
function AuthScreen() {
  const initialMode = state.authMode || 'login';
  const googleInfo = state.googleSignup || null;
  state.authMode = undefined; state.googleSignup = null;
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState('form'); // form | verify
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [role, setRole] = useState('student');
  const [pendingEmail, setPendingEmail] = useState('');
  const [devCode, setDevCode] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [code, setCode] = useState('');
  const [fpEmail, setFpEmail] = useState('');
  const [fpStage, setFpStage] = useState('email');
  const [fpCode, setFpCode] = useState('');
  const [fpNew, setFpNew] = useState('');
  const [fpConfirm, setFpConfirm] = useState('');
  const [fpDevCode, setFpDevCode] = useState('');
  // Controlled fields: a re-render (role switch, eye toggle) must never wipe
  // what the user typed.
  const [name, setName] = useState((googleInfo && googleInfo.name) || '');
  const [email, setEmail] = useState((googleInfo && googleInfo.email) || '');
  const [password, setPassword] = useState('');
  const [googleId, setGoogleId] = useState('');
  useEffect(() => {
    fetch('/api/public-settings').then(r => r.json()).then(d => setGoogleId((d.settings || {}).googleClientId || '')).catch(() => {});
  }, []);
  function startGoogle() {
    const params = new URLSearchParams({
      client_id: googleId, redirect_uri: location.origin + '/', response_type: 'code',
      scope: 'openid email profile', prompt: 'select_account',
    });
    if (mode === 'signup') params.set('state', role);
    location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString();
  }

  function switchMode(next) {
    setMode(next); setErr(''); setShowPw(false); setStep('form'); setCode(''); setDevCode('');
  }

  // Forgot password: request a code by email, then set a new password with it.
  async function startReset(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await API.post('/auth/forgot-password', { email: fpEmail });
      if (!r.devCode && r.sent === false) { setErr('No account is registered with that email address.'); return; }
      setFpDevCode(r.devCode || '');
      setFpStage('code');
      notify('If that email has an account, a reset code was sent');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }
  async function finishReset(e) {
    e.preventDefault(); setErr('');
    if (fpNew !== fpConfirm) { setErr('New passwords do not match'); return; }
    setBusy(true);
    try {
      await API.post('/auth/reset-password', { email: fpEmail, code: fpCode, newPassword: fpNew });
      notify('Password reset - sign in with your new password');
      setFpStage('email'); setFpCode(''); setFpNew(''); setFpConfirm(''); setFpDevCode('');
      switchMode('login');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  async function submit(e) {
    e.preventDefault();
    const form = e && e.currentTarget;
    const live = n => form && form.querySelector('[name=' + n + ']') ? form.querySelector('[name=' + n + ']').value : null;
    const lEmail = live('email') !== null ? live('email') : email;
    const lPass = live('password') !== null ? live('password') : password;
    const lName = live('name') !== null ? live('name') : name;
    setErr(''); setBusy(true);
    try {
      if (mode === 'login') {
        const r = await API.post('/auth/login', { email: lEmail, password: lPass });
        API.setSession(r.token, r.user); go('dashboard');
      } else {
        const r = await API.post('/auth/register/start', { name: lName, email: lEmail, password: lPass, role });
        setPendingEmail(r.email); setDevCode(r.devCode || ''); setCode(''); setErr(''); setStep('verify');
        setEmailSent(!!r.emailSent);
      }
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  async function verify(e) {
    e.preventDefault();
    if (code.trim().length < 6) { setErr('Enter the 6-digit code.'); return; }
    setErr(''); setBusy(true);
    try {
      const r = await API.post('/auth/register/verify', { email: pendingEmail, code: code.trim() });
      API.setSession(r.token, r.user); go('dashboard');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  async function resend() {
    setErr(''); setBusy(true);
    try {
      const r = await API.post('/auth/register/resend', { email: pendingEmail });
      setDevCode(r.devCode || '');
      setEmailSent(!!r.emailSent);
      notify(r.emailSent ? 'A new code was emailed' : 'A new code was generated');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  const brandPanel = h('section', { className: 'auth-brand' },
    h('div', { className: 'brand' }, h('span', null, h(GraduationCap, null)), 'Classroom Studio'),
    h('div', { className: 'auth-brand-copy' },
      h('h2', null, 'Your classroom, all in one place.'),
      h('p', null, 'Assignments, grades, attendance and messages - for students and teachers.'),
      h('ul', { className: 'auth-points' },
        [['Real-time notifications & messaging', Bell],
          ['AI quiz builder · auto-graded, timed & unique per student', Sparkles],
          ['Live gradebook, analytics & attendance insights', TrendingUp],
          ['File sharing and exports', Paperclip]].map(([label, icon]) =>
          h('li', { key: label }, h(icon, { size: 15 }), label)))),
    h('p', { className: 'auth-brand-foot' }, 'Built for real classrooms.'));

  const loginForm = h('form', { className: 'auth-card', onSubmit: submit },
    h('div', { className: 'brand center' }, h('span', null, h(GraduationCap, null)), 'Classroom Studio'),
    h('h1', null, mode === 'login' ? 'Welcome back' : 'Create your account'),
    h('p', { className: 'auth-sub' }, mode === 'login' ? 'Sign in to continue to your classroom.' : 'A few details and you are in.'),
    mode === 'signup' && h('label', null, 'Full name',
      h('input', { name: 'name', required: true, placeholder: 'Alex Johnson', autoComplete: 'name', value: name, onInput: e => setName(e.target.value) })),
    h('label', null, 'Email address',
      h('input', { type: 'email', name: 'email', required: true, placeholder: 'you@gmail.com', autoComplete: 'email', value: email, onInput: e => setEmail(e.target.value) })),
    h('label', null, 'Password',
      h('div', { className: 'password-field' },
        h('input', { type: showPw ? 'text' : 'password', name: 'password', required: true, minLength: 8, placeholder: 'At least 8 characters', autoComplete: mode === 'login' ? 'current-password' : 'new-password', value: password, onInput: e => setPassword(e.target.value) }),
        h('button', { type: 'button', className: 'pw-toggle', title: showPw ? 'Hide password' : 'Show password', onClick: () => setShowPw(v => !v) },
          h(showPw ? EyeOff : Eye, { size: 16 })))),
    mode === 'login' && h('button', { type: 'button', className: 'text-button forgot-link', onClick: () => switchMode('forgot') }, 'Forgot password?'),
    mode === 'signup' && h('div', { className: 'role-field' },
      h('span', { className: 'role-label' }, 'I am joining as'),
      h('div', { className: 'role-segment' },
        [['student', 'Student', GraduationCap], ['teacher', 'Teacher', BookOpen]].map(([val, label, icon]) =>
          h('button', { key: val, type: 'button', className: role === val ? 'active' : '', onClick: () => setRole(val) }, h(icon, { size: 16 }), label)))),
    err && h('p', { className: 'auth-error' }, err),
    h('button', { className: 'btn btn-primary wide', disabled: busy },
      busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Continue', ' ', h(ArrowRight, null)),
    googleId && h(Fragment, null,
      h('div', { className: 'auth-divider' }, h('span', null, 'or')),
      h('button', { type: 'button', className: 'btn btn-secondary wide google-btn', onClick: startGoogle },
        h(GoogleG, { size: 16 }), ' Continue with Google')),
    h('div', { className: 'auth-switch' },
      h('span', null, mode === 'login' ? 'New here?' : 'Already have an account?'),
      h('button', { type: 'button', className: 'text-button', onClick: () => switchMode(mode === 'login' ? 'signup' : 'login') },
        mode === 'login' ? 'Create an account' : 'Sign in')));

  const verifyPanel = h('div', { className: 'auth-card verify-panel' },
    h('div', { className: 'verify-icon' }, h(Mail, { size: 24 })),
    h('h1', null, 'Verify your email'),
    h('p', { className: 'auth-sub' }, emailSent ? 'Enter the 6-digit code we emailed to ' : 'Enter the 6-digit code for ', h('strong', null, pendingEmail), '.'),
    devCode && h('div', { className: 'dev-code' },
      h('span', null, 'The code could not be emailed, so use this code:'),
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } },
        h('strong', null, devCode),
        h('button', { type: 'button', className: 'text-button', onClick: () => copyText(devCode, 'Code') }, 'Copy'))),
    h('form', { onSubmit: verify },
      h('label', null, 'Verification code',
        h('input', {
          className: 'code-input', value: code, inputMode: 'numeric', maxLength: 6, placeholder: '000000', autoComplete: 'one-time-code',
          onInput: e => setCode(String(e.target.value).replace(/[^0-9]/g, '').slice(0, 6)),
        })),
      err && h('p', { className: 'auth-error' }, err),
      h('button', { className: 'btn btn-primary wide', disabled: busy },
        busy ? 'Verifying...' : 'Verify email', ' ', h(Check, null))),
    h('div', { className: 'verify-links' },
      h('button', { className: 'text-button', type: 'button', onClick: resend, disabled: busy }, 'Resend code'),
      h('button', { className: 'text-button', type: 'button', onClick: () => { setStep('form'); setErr(''); setCode(''); setDevCode(''); } }, 'Use a different email')));

  const forgotPanel = fpStage === 'email'
    ? h('form', { className: 'auth-card', onSubmit: startReset },
      h('div', { className: 'brand center' }, h('span', null, h(GraduationCap, null)), 'Classroom Studio'),
      h('h1', null, 'Reset your password'),
      h('p', { className: 'auth-sub' }, 'Enter your account email and we will send a 6-digit reset code.'),
      h('label', null, 'Email address',
        h('input', { type: 'email', required: true, value: fpEmail, onInput: e => setFpEmail(e.target.value), placeholder: 'you@gmail.com', autoComplete: 'email' })),
      err && h('p', { className: 'auth-error' }, err),
      h('button', { className: 'btn btn-primary wide', disabled: busy }, busy ? 'Please wait...' : 'Send reset code'),
      h('div', { className: 'auth-switch' },
        h('span', null, 'Remembered it?'),
        h('button', { type: 'button', className: 'text-button', onClick: () => switchMode('login') }, 'Back to sign in')))
    : h('form', { className: 'auth-card', onSubmit: finishReset },
      h('div', { className: 'brand center' }, h('span', null, h(GraduationCap, null)), 'Classroom Studio'),
      h('h1', null, 'Reset your password'),
      h('p', { className: 'auth-sub' }, 'Enter the code sent to ', h('strong', null, maskEmail(fpEmail)), ' and choose a new password.'),
      fpDevCode && h('div', { className: 'dev-code' },
        h('span', null, 'The code could not be emailed, so use this code:'),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } },
          h('strong', null, fpDevCode),
          h('button', { type: 'button', className: 'text-button', onClick: () => copyText(fpDevCode, 'Code') }, 'Copy'))),
      h('label', null, 'Reset code',
        h('input', { className: 'code-input', value: fpCode, inputMode: 'numeric', maxLength: 6, placeholder: '000000', autoComplete: 'one-time-code', onInput: e => setFpCode(String(e.target.value).replace(/[^0-9]/g, '').slice(0, 6)) })),
      h('label', null, 'New password',
        h('input', { type: 'password', required: true, minLength: 8, value: fpNew, onInput: e => setFpNew(e.target.value), placeholder: 'At least 8 characters', autoComplete: 'new-password' })),
      h('label', null, 'Confirm new password',
        h('input', { type: 'password', required: true, value: fpConfirm, onInput: e => setFpConfirm(e.target.value), autoComplete: 'new-password' })),
      err && h('p', { className: 'auth-error' }, err),
      h('button', { className: 'btn btn-primary wide', disabled: busy }, busy ? 'Please wait...' : 'Set new password'),
      h('div', { className: 'auth-switch' },
        h('button', { type: 'button', className: 'text-button', onClick: () => { setFpStage('email'); setErr(''); } }, 'Request a new code')));

  return h('main', { className: 'auth-shell' },
    h('div', { className: 'auth-split' },
      brandPanel,
      h('section', { className: 'auth-form-side' }, step === 'verify' ? verifyPanel : mode === 'forgot' ? forgotPanel : loginForm)));
}

// ---------- generic async hook-ish ----------
function useAsync(fn, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => { let alive = true; setLoading(true); setError(''); fn().then(d => { if (alive) { setData(d); setError(''); } }).catch(e => { if (alive) { setData(null); setError(e.message || 'Could not load data.'); } }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [...deps, revision]);
  return { data, loading, error, setData, reload: () => setRevision(v => v + 1) };
}

// ---------- Dashboard ----------
function Dashboard() {
  const rawRole = API.user ? API.user.role : 'student';
  const role = rawRole === 'teacher' || rawRole === 'admin' ? 'teacher' : 'student';
  const todo = useAsync(async () => {
    if (role === 'teacher') return { items: [], classes: [] };
    // Coming up means future deadlines only; overdue work belongs in To-do/Missing.
    const r = await API.get('/me/todo');
    const items = r.items || [];
    const now = Date.now();
    return {
      items: items.filter(cw => cw.dueAt && new Date(cw.dueAt).getTime() >= now)
        .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt)).slice(0, 6),
      classes: r.classes || [],
    };
  }, [state.dataVersion, role]);

  // Teachers get their ungraded submissions on the home screen.
  const review = useAsync(() => (role === 'teacher' ? API.get('/me/dashboard') : Promise.resolve(null)), [state.dataVersion]);
  const classView = role === 'teacher'
    ? { data: review.data && review.data.classes || [], loading: review.loading, error: review.error, reload: review.reload }
    : { data: todo.data && todo.data.classes || [], loading: todo.loading, error: todo.error, reload: todo.reload };
  return h('div', { className: 'screen-stack' },
    h('div', { className: 'hero' },
      h('div', null,
        h('span', { className: 'kicker' }, new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })),
        h('h1', null, `Welcome back, ${(API.user && API.user.name.split(' ')[0]) || 'there'}`),
        h('p', null, role === 'teacher' ? 'Manage your classes, review submissions, and grade work.' : 'See your classes, to-dos, and grades in one place.'),
        h('div', { className: 'hero-actions' },
          h('button', { className: 'btn btn-primary', onClick: () => go('classes') }, h(Plus, { size: 17 }), role === 'teacher' ? ' Create class' : ' Join class'),
          h('button', { className: 'btn btn-ghost', onClick: () => go('todo') }, 'View my tasks'))),
      h('button', { type: 'button', className: 'hero-art ai-orb', title: 'Ask AI assistant', 'aria-label': 'Ask AI assistant', onClick: openAiAssistant }, h(Sparkles, null))),
    h('div', null,
      h(SectionTitle, { title: 'Your classes', action: 'View all', onAction: () => go('classes') }),
      classView.loading ? h(Loading, null) : classView.error ? h(Err, { msg: classView.error, onRetry: classView.reload }) :
        (classView.data && classView.data.length
          ? h('div', { className: 'course-grid' }, classView.data.slice(0, 4).map((c, i) => h(CourseCard, { c, i })))
          : h(Empty, { title: 'No classes yet', body: role === 'teacher' ? 'Create a class to get started.' : 'Join a class with a code from your instructor.', onClick: () => go('classes'), label: role === 'teacher' ? 'Create class' : 'Join class' }))),
    role === 'teacher' && review.data && h('div', { className: 'card section-card' },
      h(SectionTitle, { title: 'To review' + (review.data.teacher && review.data.teacher.toReviewTotal ? ' (' + review.data.teacher.toReviewTotal + ')' : ''), action: review.data.teacher && review.data.teacher.toReviewTotal > 8 ? 'Open gradebook' : undefined, onAction: () => go('gradebook') }),
      (!review.data.teacher || review.data.teacher.toReview.length === 0)
        ? h('p', { className: 'muted' }, 'Nothing waiting - all submitted work is graded.')
        : h('div', { className: 'list' }, review.data.teacher.toReview.slice(0, 4).map(r => h('button', { key: r._id, className: 'assignment-row', onClick: () => { state.focusStudentId = String((r.student && r.student._id) || ''); openClasswork(r.class && r.class._id, r.classwork && r.classwork._id); } },
            h('div', { className: 'file-icon' }, h(FileText, { size: 18 })),
            h('div', { className: 'grow' },
              h('strong', null, (r.student && r.student.name) || 'Student'),
              h('span', null, [(r.classwork && r.classwork.title) || '', (r.class && r.class.title) || ''].filter(Boolean).join(' · '))),
            h('div', { className: 'due' },
              h('strong', null, r.submittedAt ? fmtDate(r.submittedAt) : ''),
              h('span', null, r.late ? 'late' : 'submitted')),
            h(ChevronRight, { size: 17 }))))),
    role !== 'teacher' && h('div', { className: 'card section-card' },
      h(SectionTitle, { title: 'Coming up' }),
      todo.loading ? h(Loading, null) :
        (todo.data && todo.data.items && todo.data.items.length
          ? h('div', { className: 'list' }, todo.data.items.map(cw => h('button', { className: 'assignment-row', key: cw._id, onClick: () => openClasswork(cw.class, cw._id) },
            h('div', { className: 'file-icon' }, h(FileText, { size: 18 })),
            h('div', { className: 'grow' }, h('strong', null, cw.title), h('span', null, cw.className)),
            h('div', { className: 'due' }, h('strong', null, fmtDate(cw.dueAt)), h('span', null, cw.pointsPossible > 0 ? `${cw.pointsPossible} pts` : cw.type)),
            h(ChevronRight, { size: 17 }))))
          : h('p', { className: 'muted' }, 'You are all caught up - nothing due.'))));
}

function CourseCard({ c, i }) {
  const [menu, setMenu] = useState(false);
  const role = API.user ? API.user.role : 'student';
  const isStudent = role === 'student';
  const canTeach = c.myRole === 'teacher' || c.myRole === 'admin' || role === 'admin';
  // Refresh the surrounding screens in place instead of reloading the page.
  function refresh() { state.dataVersion = (state.dataVersion || 0) + 1; setMenu(false); schedule(); }
  async function archive(e) {
    if (e) e.stopPropagation();
    if (c.userArchived) { try { await API.post(`/classes/${c._id}/unarchive-self`); notify('Class unarchived'); refresh(); } catch (ex) { notify(ex.message); } return; }
    openConfirm({
      title: 'Archive "' + c.title + '"?',
      lines: ['Archived classes are hidden from your active classes list.', 'You can restore the class at any time.'],
      confirmLabel: 'Archive class',
      onConfirm: async () => { try { await API.post(`/classes/${c._id}/archive-self`); notify('Class archived'); refresh(); } catch (ex) { notify(ex.message); } },
    });
  }
  async function archiveClass(e) {
    if (e) e.stopPropagation();
    if (c.archived) { try { await API.post(`/classes/${c._id}/unarchive`); notify('Class restored'); refresh(); } catch (ex) { notify(ex.message); } return; }
    openConfirm({
      title: 'Archive "' + c.title + '"?',
      lines: ['Archived classes are hidden from active lists but all classwork, grades and files stay saved.', 'You can restore the class at any time.'],
      confirmLabel: 'Archive class',
      onConfirm: async () => { try { await API.post(`/classes/${c._id}/archive`); notify('Class archived'); refresh(); } catch (ex) { notify(ex.message); } },
    });
  }
  async function unenroll() { try { await API.del(`/classes/${c._id}/members/${API.user._id}`); notify('Left ' + c.title); refresh(); } catch (ex) { notify(ex.message); } }
  function copyCode(e) {
    e.stopPropagation(); setMenu(false);
    const code = c.joinCode || '';
    if (!code) { notify('No class code to copy'); return; }
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = code; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        notify(ok ? 'Class code copied' : 'Could not copy code');
      } catch { notify('Could not copy code'); }
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(code).then(() => notify('Class code copied')).catch(fallback);
    } else fallback();
  }
  return h('div', { className: 'card course-card', key: c._id, onClick: () => openClass(c._id), role: 'button', tabIndex: 0, style: { position: 'relative', cursor: 'pointer', zIndex: menu ? 30 : 1 } },
    h('div', { className: 'course-top', style: { background: c.color || '#338F83' } },
      h('span', null, c.code || c.title.slice(0, 8)),
      h('button', {
        className: 'more', title: 'Options',
        onClick: e => {
          e.stopPropagation();
          if (menu) { setMenu(false); state.menuCloser = null; }
          else { closeOpenMenu(); setMenu(true); state.menuCloser = () => setMenu(false); }
        },
      }, h(MoreHorizontal, null)),
      h('div', { className: 'course-avatar', title: c.ownerName || '' }, h(Avatar, { name: c.ownerName || c.title, size: 'md' })),
      h('div', { className: 'course-shape' }, ['~', 'O', '/', '<>'][i % 4])),
    h('div', { className: 'course-body' },
      h('h3', null, c.title), h('p', null, [c.section, c.ownerName].filter(Boolean).join(' · ') || c.code || ''),
      c.toReview > 0 && h('div', { className: 'review-pill' }, h(ClipboardCheck, { size: 13 }), c.toReview + ' to review'),
      h('div', { className: 'course-meta' }, h('span', null, h(Users, { size: 14 }), String(c.studentCount || c.memberCount || 0)), h('span', null, c.room || 'Online'))),
    menu && h('div', { className: 'card-menu', onClick: e => e.stopPropagation() },
      h('button', { onClick: copyCode }, 'Copy class code'),
      isStudent
        ? (c.archived
            ? h('button', { disabled: true, style: { opacity: .5, cursor: 'default' } }, 'Archived by teacher')
            : h('button', { onClick: archive }, c.userArchived ? 'Unarchive' : 'Archive'))
        : canTeach && h('button', { onClick: archiveClass }, c.archived ? 'Restore class' : 'Archive class'),
      isStudent && h('button', {
        style: { color: '#b03a23' },
        onClick: () => {
          setMenu(false); state.menuCloser = null;
          openConfirm({
            title: 'Unenroll from ' + c.title + '?',
            lines: ['You will be removed from this class.', 'Your submitted work and files will stay with your teacher.'],
            confirmLabel: 'Unenroll',
            danger: true,
            onConfirm: unenroll,
          });
        },
      }, 'Unenroll')));
}

// ---------- Classes ----------
function ClassesScreen() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState('active');
  const role = API.user ? API.user.role : 'student';
  const reload = () => API.get(`/classes?archived=${view === 'archived'}`).then(r => setItems(r.items)).catch(e => setErr(e.message));
  useEffect(() => { reload(); }, [view, state.dataVersion]);

  const [joinCode, setJoinCode] = useState('');
  const [newTitle, setNewTitle] = useState('');

  async function join(e) { e.preventDefault(); try { await API.post('/classes/join', { joinCode }); notify('Joined class'); setJoinCode(''); reload(); } catch (ex) { notify(ex.message); } }
  async function create(e) { e.preventDefault(); if (!newTitle.trim()) return; try { const r = await API.post('/classes', { title: newTitle }); notify('Class created · code ' + r.class.joinCode); setNewTitle(''); reload(); go('classes'); } catch (ex) { notify(ex.message); } }

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'page-actions' },
      h('div', { className: 'filter-tabs' }, h('button', { className: view === 'active' ? 'active' : '', onClick: () => setView('active') }, 'Active'), h('button', { className: view === 'archived' ? 'active' : '', onClick: () => setView('archived') }, 'Archived'))),
    h('div', { className: 'grid2' },
      h('form', { className: 'card', onSubmit: join, style: { padding: '16px' } },
        h('strong', null, 'Join a class'), h('p', { className: 'muted' }, 'Enter the class code shared with you (for example BIO-7K2).'),
        h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px' } },
          h('input', { value: joinCode, onChange: e => setJoinCode(e.target.value), placeholder: 'e.g. BIO-7K2', style: { flex: 1, padding: '9px', borderRadius: '9px', border: '1px solid var(--line)' } }),
          h('button', { className: 'btn btn-primary' }, 'Join'))),
      (role === 'teacher' || role === 'admin') && h('form', { className: 'card', onSubmit: create, style: { padding: '16px' } },
        h('strong', null, 'Create a class'), h('p', { className: 'muted' }, "You'll get a shareable join code."),
        h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px' } },
          h('input', { value: newTitle, onChange: e => setNewTitle(e.target.value), placeholder: 'e.g. Biology 241', style: { flex: 1, padding: '9px', borderRadius: '9px', border: '1px solid var(--line)' } }),
          h('button', { className: 'btn btn-primary' }, 'Create')))),
    err && h(Err, { msg: err, onRetry: reload }),
    items === null ? h(Loading, null) :
      items.length === 0 ? h(Empty, { title: 'No classes yet', body: role === 'teacher' ? 'Create a class to get started.' : 'Join a class with a code from your instructor.', onClick: () => go('classes'), label: role === 'teacher' ? 'Create class' : 'Join class' }) :
        h('div', { className: 'course-grid' }, items.map((c, i) => h(CourseCard, { c, i }))));
}

// ---------- Class view ----------
function ClassView() {
  const id = state.viewClassId;
  const [klass, setKlass] = useState(null);
  const [tab, setTab] = useState('stream');
  const [cw, setCw] = useState([]);
  const [members, setMembers] = useState([]);
  const [loadError, setLoadError] = useState('');
  const role = klass ? klass.myRole : 'student';

  useEffect(() => {
    if (!id) return;
    setLoadError('');
    API.get(`/classes/${id}`).then(r => { setKlass(r); setLoadError(''); }).catch(e => setLoadError(e.message || 'Could not load this class.'));
    API.get(`/classes/${id}/classwork`).then(r => { setCw(r.items); }).catch(() => {});
    API.get(`/classes/${id}/members`).then(r => setMembers(r.items)).catch(() => {});
  }, [id]);
  function reloadMembers() { API.get(`/classes/${id}/members`).then(r => setMembers(r.items)).catch(() => {}); }

  if (!klass) return loadError
    ? h(Err, { msg: loadError, onRetry: () => { setLoadError(''); API.get(`/classes/${id}`).then(r => setKlass(r)).catch(e => setLoadError(e.message || 'Could not load this class.')); } })
    : h(Loading, null);
  const k = klass.class;
  const isTeacher = role === 'teacher' || (API.user && API.user.role === 'admin');

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'class-banner' },
      h('span', null, k.code || 'CLASS'), h('h1', null, k.title),
      h('p', null, [k.section, k.room || 'Online', (klass.memberCount || members.length) + ' members'].filter(Boolean).join(' · ')),
      k.description && h('p', { className: 'class-desc' }, k.description),
      h('div', { className: 'class-code-row' },
        h('span', null, 'Class code'), h('strong', null, k.joinCode || '·'),
        h('button', { className: 'dl-btn', onClick: () => copyText(k.joinCode, 'Class code') }, 'Copy')),
      h('div', { className: 'class-tabs' },
        ['stream', 'classwork', 'materials', 'people', 'attendance', 'gradebook', ...(isTeacher ? ['analytics', 'settings'] : [])].map(t =>
          h('button', { className: tab === t ? 'active' : '', onClick: () => setTab(t), key: t }, t)))),
    tab === 'stream' ? h(StreamTab, { k, cw, isTeacher, onViewAll: () => setTab('classwork') }) :
    tab === 'classwork' ? h(ClassworkTab, { k, cw, isTeacher, reload: () => API.get(`/classes/${id}/classwork`).then(r => setCw(r.items)) }) :
    tab === 'materials' ? h(MaterialsTab, { k, cw }) :
    tab === 'people' ? h(PeopleTab, { members, klass: k, isTeacher, reload: reloadMembers }) :
    tab === 'attendance' ? h(AttendanceTab, { k, isTeacher }) :
    tab === 'gradebook' ? h(GradebookScreen, { classId: id, embedded: true }) :
    tab === 'analytics' ? h(AnalyticsTab, { id }) :
    tab === 'settings' ? h(ClassSettingsTab, { klass: k, onSaved: (nk)=>{ setKlass({...klass, class: nk}); } }) :
    null);
}

function StreamPost({ post, reply = false, onDelete = null }) {
  return h('div', { className: 'card stream-item' + (reply ? ' stream-reply' : '') },
    h(Avatar, { name: (post.author && post.author.name) || 'U', size: 'md', color: post.author && post.author.avatarColor }),
    h('div', { className: 'stream-item-main' },
      h('div', { className: 'stream-item-head' },
        h('strong', null, (post.author && post.author.name) || 'Someone'),
        h('time', null, fmtDate(post.createdAt))),
      post.body && h('p', { className: 'stream-body' }, post.body),
      onDelete && h('button', { className: 'dl-btn stream-delete', onClick: onDelete }, 'Delete'),
      post.attachments && post.attachments.length > 0 && h('div', { className: 'stream-attachments' },
        post.attachments.map(a => a.upload
          ? h('button', { key: String(a.upload), className: 'attachment-chip', onClick: () => API.download(`/files/${a.upload}/download`, a.name).catch(e => notify(e.message)) }, h(Paperclip, { size: 13 }), a.name)
          : h('a', { key: a.url, className: 'attachment-chip', href: a.url, target: '_blank', rel: 'noopener' }, h(Paperclip, { size: 13 }), a.name || a.url)))));
}

function StreamClasswork({ c, classId }) {
  const label = { assignment: 'assignment', quiz: 'quiz', question: 'question', material: 'material' }[c.type] || c.type;
  // The whole post is the click target, not just an "Open" link.
  return h('div', { className: 'card stream-item clickable', role: 'button', tabIndex: 0, onClick: () => openClasswork(classId, c._id) },
    h('div', { className: 'stream-icon ' + (c.type === 'quiz' ? 'quiz' : c.type === 'material' ? 'material' : '') },
      h(c.type === 'quiz' ? ClipboardCheck : c.type === 'material' ? BookOpen : FileText, { size: 18 })),
    h('div', { className: 'stream-item-main' },
      h('div', { className: 'stream-item-head' },
        h('strong', null, 'New ' + label + ': ' + c.title),
        h('time', null, fmtDate(c.createdAt))),
      h('p', { className: 'stream-due' }, [c.dueAt ? 'Due ' + fmtDate(c.dueAt) : '', c.type !== 'material' && c.type !== 'announcement' && (c.pointsPossible || 0) > 0 ? c.pointsPossible + ' points' : '', c.topic].filter(Boolean).join(' · '))),
    h('span', { className: 'stream-open' }, 'Open ', h(ChevronRight, { size: 14 })));
}

function StreamTab({ k, cw, isTeacher, onViewAll }) {
  const [posts, setPosts] = useState([]);
  const [body, setBody] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [links, setLinks] = useState([]);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [showLink, setShowLink] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [commentOpenFor, setCommentOpenFor] = useState('');
  const [allClassComments, setAllClassComments] = useState([]);

  function load() { setLoading(true); Promise.all([API.get('/classes/' + k._id + '/comments?stream=true'), API.get('/classes/' + k._id + '/comments')]).then(([a,b]) => { setPosts(a.items || []); setAllClassComments(b.items || []); }).catch(() => { setPosts([]); setAllClassComments([]); }).finally(() => { setLoading(false); schedule(true); }); }
  useEffect(load, [k._id]);
  function resetComposer() {
    setBody(''); setLinks([]); setAttachedFiles([]); setLinkUrl(''); setLinkName(''); setShowLink(false); setComposerOpen(false);
  }
  async function post(e) {
    e.preventDefault();
    const form = e && e.currentTarget;
    const ta = form ? form.querySelector('textarea.stream-input') : null;
    const liveBody = ta ? ta.value : body;
    const liveFiles = form ? [...(form.querySelector('input[type=file]') ? form.querySelector('input[type=file]').files : [])] : attachedFiles;
    if (!liveBody.trim() && links.length === 0 && liveFiles.length === 0) return;
    try {
      if (liveFiles.length > 0) {
        const fd = new FormData();
        fd.append('body', liveBody);
        fd.append('attachments', JSON.stringify(links));
        for (const f of liveFiles) fd.append('files', f);
        await API.upload('/classes/' + k._id + '/comments', fd);
      } else {
        await API.post('/classes/' + k._id + '/comments', { body: liveBody, attachments: links });
      }
      resetComposer(); load(); notify('Posted');
    } catch (err) { notify(err.message); }
  }
  function addLink() {
    const url = linkUrl.trim();
    if (!url) return;
    setLinks(ls => [...ls, { name: linkName.trim() || url, url }]);
    setLinkUrl(''); setLinkName(''); setShowLink(false);
  }
  function deletePost(post) {
    openConfirm({
      title: 'Delete this comment?', lines: ['It disappears for everyone in the class.'], confirmLabel: 'Delete', danger: true,
      onConfirm: async () => { try { await API.del('/comments/' + post._id); notify('Comment deleted'); load(); } catch (err) { notify(err.message); } },
    });
  }
  const canDeletePost = p => isTeacher || String((p.author && p.author._id) || '') === String((API.user && API.user._id) || '');
  async function postStreamComment(e, item) {
    if (e && e.preventDefault) e.preventDefault();
    const form = e && e.currentTarget;
    const input = form ? form.querySelector('input,textarea') : null;
    const value = (input && input.value !== undefined) ? input.value : replyBody;
    if (!value.trim()) return;
    const payload = item.kind === 'post'
      ? { body: value.trim(), parent: item.data._id }
      : { body: value.trim(), classwork: item.data._id };
    try {
      await API.post('/classes/' + k._id + '/comments', payload);
      setReplyBody('');
      if (input) input.value = '';
      load();
    } catch (err) { notify(err.message); }
  }

  // One feed mixing announcements and posted classwork, newest first.
  const feed = [
    ...posts.filter(p => !p.parent).map(p => ({ kind: 'post', at: p.createdAt, data: p })),
    ...(cw || []).filter(c => c.state !== 'draft').map(c => ({ kind: 'cw', at: c.createdAt, data: c })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 40);

  const upcoming = (cw || [])
    .filter(c => c.dueAt && c.type !== 'material' && c.state === 'published' && new Date(c.dueAt).getTime() >= Date.now())
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt)).slice(0, 5);

  const canPost = isTeacher || k.studentCommentsEnabled !== false;
  const composer = !canPost
    ? h('div', { className: 'card stream-composer stream-composer-off' },
        h(MessageSquare, { size: 16 }),
        h('span', null, 'Student comments are disabled in this class. Ask your teacher to enable them.'))
    : h('div', { className: 'card stream-composer' },
    composerOpen
      ? h('form', { onSubmit: post },
          h('textarea', { autofocus: true, rows: 3, value: body, onInput: e => setBody(e.target.value), placeholder: isTeacher ? 'Announce something to your class' : 'Share something with your class', className: 'stream-input' }),
          (links.length > 0 || attachedFiles.length > 0) && h('div', { className: 'composer-attachments' },
            links.map((l, i) => h('span', { key: 'l' + i, className: 'attachment-chip' }, h(Paperclip, { size: 12 }), l.name,
              h('button', { type: 'button', onClick: () => setLinks(ls => ls.filter((_, j) => j !== i)) }, h(X, { size: 12 })))),
            attachedFiles.map((f, i) => h('span', { key: 'f' + i, className: 'attachment-chip' }, h(Paperclip, { size: 12 }), f.name,
              h('button', { type: 'button', onClick: () => setAttachedFiles(fs => fs.filter((_, j) => j !== i)) }, h(X, { size: 12 }))))),
          showLink && h('div', { className: 'link-row' },
            h('input', { value: linkName, onChange: e => setLinkName(e.target.value), placeholder: 'Link text (optional)' }),
            h('input', { value: linkUrl, onChange: e => setLinkUrl(e.target.value), placeholder: 'https://example.com' }),
            h('button', { type: 'button', className: 'btn btn-secondary', onClick: addLink }, 'Add link')),
          h('div', { className: 'stream-composer-actions' },
            h('div', { className: 'composer-tools' },
              h('button', { type: 'button', className: 'tool-btn' + (showLink ? ' active' : ''), title: 'Add a link', onClick: () => setShowLink(v => !v) }, h(Paperclip, { size: 15 })),
              h('label', { className: 'tool-btn', title: 'Attach files' }, h(Upload, { size: 15 }),
                h('input', { type: 'file', multiple: true, style: { display: 'none' }, onChange: e => setAttachedFiles([...(e.target.files || [])]) }))),
            h('button', { type: 'button', className: 'btn btn-secondary', onClick: resetComposer }, 'Cancel'),
            h('button', { className: 'btn btn-primary', type: 'submit' }, 'Post')))
      : h('button', { className: 'stream-composer-collapsed', onClick: () => setComposerOpen(true) },
          h(Avatar, { name: (API.user && API.user.name) || 'A', size: 'sm' }),
          h('span', null, isTeacher ? 'Announce something to your class' : 'Post a comment to the class'),
          h(Pencil, { size: 16 })));

  const feedBlock = loading ? h(Loading, null)
    : feed.length === 0 ? h('div', { className: 'card section-card' }, h('p', { className: 'muted' }, 'Nothing in the stream yet.'))
    : h('div', { className: 'stream-feed' }, feed.map(item => {
        const isAnnouncement = item.kind === 'cw' && item.data.type === 'announcement';
        const targetId = item.kind === 'post' ? item.data._id : item.data._id;
        const targetKey = (item.kind === 'post' ? 'post:' : 'cw:') + targetId;
        const replyList = item.kind === 'post'
          ? posts.filter(x => String(x.parent) === String(item.data._id))
          : (item.kind === 'cw' ? (allClassComments || []).filter(x => String(x.classwork) === String(item.data._id) && !x.parent) : []);
        const count = item.kind === 'post' ? replyList.length : (item.kind === 'cw' ? (allClassComments || []).filter(x => String(x.classwork) === String(item.data._id)).length : 0);
        const open = commentOpenFor === targetKey;
        return h('div', { key: targetKey, className: 'stream-feed-item card' },
          item.kind === 'post'
            ? h(StreamPost, { post: item.data, onDelete: canDeletePost(item.data) ? () => deletePost(item.data) : null })
            : isAnnouncement
              ? h(StreamClasswork, { c: item.data, classId: k._id })
              : h(StreamClasswork, { c: item.data, classId: k._id }),
          h('div', { className: 'stream-item-footer' },
            h('button', { className: 'stream-comment-link', onClick: () => { setCommentOpenFor(open ? '' : targetKey); setReplyBody(''); } },
              h(MessageSquare, { size: 15 }),
              h('span', null, count > 0 ? (count + ' class comment' + (count === 1 ? '' : 's')) : 'Add comment'))),
          open && h('div', { className: 'stream-comments-panel' },
            replyList.length === 0 ? h('p', { className: 'muted' }, 'No class comments yet.') : replyList.map(rep =>
              h('div', { key: rep._id, className: 'stream-comment-row' },
                h(Avatar, { name: (rep.author && rep.author.name) || 'A', size: 'sm' }),
                h('div', { className: 'grow' },
                  h('div', { className: 'stream-comment-head' }, h('strong', null, (rep.author && rep.author.name) || 'Someone'), h('time', null, fmtDate(rep.createdAt))),
                  h('p', null, rep.body || '')),
                canDeletePost(rep) && h('button', { className: 'dl-btn', onClick: () => deletePost(rep) }, 'Delete'))),
            h('form', { className: 'comment-form', onSubmit: e => postStreamComment(e, item) },
              h('input', { value: replyBody, onChange: e => setReplyBody(e.target.value), placeholder: 'Add class comment...' }),
              h('button', { className: 'btn btn-primary', type: 'submit' }, 'Post'))));
      }));
  return h('div', { className: 'stream-layout' },
    h('div', { className: 'stream-main' }, composer, feedBlock),
    h('aside', { className: 'stream-side' },
      h('div', { className: 'card upcoming-card' },
        h('div', { className: 'upcoming-head' }, h('h3', null, 'Upcoming'), h('button', { onClick: onViewAll }, 'View all')),
        upcoming.length === 0
          ? h('p', { className: 'upcoming-empty' }, 'No work due soon!')
          : h('div', { className: 'upcoming-list' }, upcoming.map(c =>
              h('button', { key: c._id, onClick: () => openClasswork(k._id, c._id) },
                h('strong', null, c.title),
                h('span', null, (c.dueAt ? fmtDate(c.dueAt) : '') + ' · ' + (c.pointsPossible || 0) + ' pts')))))));
}

function ClassworkTab({ k, cw, isTeacher, reload }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', type: 'assignment', pointsPossible: 10, dueAt: '', topic: '', description: '', latePenaltyPercent: 0, latePenaltyUnit: 'day' });
  const [attachFiles, setAttachFiles] = useState([]);
  const [attachLink, setAttachLink] = useState('');
  const [attachLinkName, setAttachLinkName] = useState('');
  const [createQuiz, setCreateQuiz] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  function set(key, v) { setForm(f => ({ ...f, [key]: v })); }
  async function create(e) {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      const payload = { ...form, pointsPossible: Number(form.pointsPossible || 0) };
      if (!payload.dueAt) delete payload.dueAt;
      if (form.type === 'quiz') {
        const qz = createQuiz || { questions: [] };
        payload.quiz = { ...qz, shuffleQuestions: qz.shuffleQuestions !== false, shuffleOptions: qz.shuffleOptions !== false, questions: (qz.questions || []).filter(qq => qq.type !== 'short_answer' && String(qq.prompt || '').trim()) };
      }
      const r = await API.post('/classes/' + k._id + '/classwork', payload);
      const createdId = r.classwork && r.classwork._id;
      // Attach materials chosen in the form (files first, then the link).
      if (createdId && attachFiles.length > 0) {
        const fd = new FormData();
        for (const f of attachFiles) fd.append('files', f);
        await API.upload('/classwork/' + createdId + '/materials', fd);
      }
      if (createdId && attachLink.trim()) {
        await API.post('/classwork/' + createdId + '/materials/link', { name: attachLinkName.trim() || attachLink.trim(), url: attachLink.trim() });
      }
      setForm({ title: '', type: 'assignment', pointsPossible: 10, dueAt: '', topic: '', description: '', latePenaltyPercent: 0, latePenaltyUnit: 'day' });
      setAttachFiles([]); setAttachLink(''); setAttachLinkName(''); setCreateQuiz(null);
      setOpen(false); notify('Classwork created'); reload();
    } catch (ex) { notify(ex.message); }
  }
  const shown = cw.filter(x => typeFilter === 'all' || x.type === typeFilter);
  const groups = [];
  const byTopic = {};
  for (const item of shown) {
    const key = item.topic || 'Other';
    if (!byTopic[key]) { byTopic[key] = []; groups.push(key); }
    byTopic[key].push(item);
  }
  const typeLabel = t => ({ assignment: 'Assignment', material: 'Material', quiz: 'Quiz', question: 'Question', announcement: 'Announcement' }[t] || t);
  const typeIcon = t => (t === 'quiz' ? ClipboardCheck : t === 'material' ? BookOpen : FileText);

  return h('div', { className: 'screen-stack classwork-tab' },
    h('div', { className: 'classwork-toolbar' },
      h('div', { className: 'topic-chips type-chips' },
        [['all', 'All types'], ['assignment', 'Assignments'], ['quiz', 'Quizzes'], ['material', 'Materials'], ['question', 'Questions'], ['announcement', 'Announcements']]
          .filter(([v]) => v === 'all' || cw.some(x => x.type === v))
          .map(([v, label]) => h('button', { key: v, className: 'topic-chip type-chip' + (typeFilter === v ? ' active' : ''), onClick: () => setTypeFilter(v) }, label))),
      isTeacher && h('button', { className: 'btn btn-primary', onClick: () => setOpen(!open) }, open ? 'Close' : '+ Create')),

    isTeacher && open && h('form', { className: 'card create-card', onSubmit: create },
      h('div', { className: 'create-head' },
        h('div', null,
          h('strong', null, 'Create classwork'),
          h('p', { className: 'muted' }, 'Share an assignment, quiz, material, question or announcement with your class.')),
        h('button', { className: 'icon-btn', type: 'button', title: 'Close', onClick: () => setOpen(false) }, h(X, { size: 17 }))),
      h('div', { className: 'create-grid' },
        h('label', { className: 'span2' }, h('span', null, 'Title *'), h('input', { value: form.title, onInput: e => set('title', e.target.value), required: true, placeholder: 'e.g. Lab report: Ohm\'s law' })),
        h('label', null, h('span', null, 'Type'), h(MenuSelect, {
          value: form.type, className: 'create-type', menuWidth: 220, onChange: v => set('type', v),
          options: [['assignment', 'Assignment'], ['material', 'Material'], ['quiz', 'Quiz'], ['question', 'Question'], ['announcement', 'Announcement']].map(([value, label]) => ({ value, label })),
        })),
        h('label', null, h('span', null, 'Topic'), h('input', { value: form.topic, onInput: e => set('topic', e.target.value), placeholder: 'e.g. Unit 1' })),
        ['assignment', 'quiz', 'question'].includes(form.type) && h('label', null, h('span', null, 'Points'), h('input', { type: 'number', min: 0, value: form.pointsPossible, onInput: e => set('pointsPossible', e.target.value) })),
        ['assignment', 'quiz', 'question'].includes(form.type) && h('label', null, h('span', null, 'Due date (optional)'), h('input', { type: 'datetime-local', value: form.dueAt, onInput: e => set('dueAt', e.target.value) })),
        ['assignment', 'quiz', 'question'].includes(form.type) && h('label', null, h('span', null, 'Late penalty'),
          h('div', { className: 'late-row' },
            h('input', { type: 'number', min: 0, max: 100, value: form.latePenaltyPercent, onInput: e => set('latePenaltyPercent', e.target.value) }),
            h(MenuSelect, { value: form.latePenaltyUnit || 'day', className: 'late-unit', menuWidth: 150, onChange: v => set('latePenaltyUnit', v), options: [{ value: 'hour', label: '% per hour' }, { value: 'day', label: '% per day' }, { value: 'week', label: '% per week' }] })),
          h('small', { className: 'field-hint' }, latePenaltyHint(form.latePenaltyPercent, form.pointsPossible, form.latePenaltyUnit))),
        h('label', { className: 'span2' }, h('span', null, 'Instructions / description'), h('textarea', { rows: 3, value: form.description, onInput: e => set('description', e.target.value), placeholder: 'Add instructions for students...' })),
        h('div', { className: 'span2 create-attach' },
          h('span', { className: 'create-attach-label' }, 'Attach materials (optional)'),
          h('div', { className: 'create-attach-row' },
            h('label', { className: 'btn btn-secondary attach-btn' }, h(Upload, { size: 14 }), ' Upload files',
              h('input', { type: 'file', multiple: true, style: { display: 'none' }, onChange: e => setAttachFiles([...(e.target.files || [])]) })),
            h('input', { value: attachLinkName, onChange: e => setAttachLinkName(e.target.value), placeholder: 'Link name (optional)', className: 'attach-name' }),
            h('input', { value: attachLink, onChange: e => setAttachLink(e.target.value), placeholder: 'Paste a link (https://...)' })),
          attachFiles.length > 0 && h('div', { className: 'composer-attachments' }, attachFiles.map((f, i) =>
            h('span', { key: i, className: 'attachment-chip' }, h(Paperclip, { size: 12 }), f.name,
              h('button', { type: 'button', onClick: () => setAttachFiles(fs => fs.filter((_, j) => j !== i)) }, h(X, { size: 12 }))))))),
      form.type === 'quiz' && h('div', { className: 'span2 create-quiz' },
        h('div', { className: 'create-quiz-head' }, h('strong', null, 'Quiz questions'), h('span', { className: 'muted' }, 'Add questions now - you can still edit them later.')),
        h(QuizBuilder, { quiz: createQuiz || { questions: [] }, onChange: setCreateQuiz })),
      h('div', { className: 'create-actions' },
        h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => setOpen(false) }, 'Cancel'),
        h('button', { className: 'btn btn-primary', type: 'submit' }, 'Create'))),

    shown.length === 0
      ? h('div', { className: 'card section-card' }, h('p', { className: 'muted' }, isTeacher ? 'No assignments or materials yet. Use Create to add one.' : 'No classwork yet.'))
      : groups.map(topic => h('div', { className: 'card classwork-group', key: topic },
          h('div', { className: 'cw-group-head' },
            h('strong', null, topic),
            h('span', null, byTopic[topic].length + (byTopic[topic].length === 1 ? ' item' : ' items'))),
          h('div', { className: 'cw-items' }, byTopic[topic].map(c =>
            h('button', { className: 'cw-item', key: c._id, onClick: () => openClasswork(k._id, c._id) },
              h('div', { className: 'stream-icon ' + (c.type === 'quiz' ? 'quiz' : c.type === 'material' ? 'material' : '') }, h(typeIcon(c.type), { size: 18 })),
              h('div', { className: 'grow' },
                h('strong', null, c.title),
                h('span', null, [typeLabel(c.type), c.state && c.state !== 'published' ? c.state : null, c.dueAt ? 'Due ' + fmtDate(c.dueAt) : null].filter(Boolean).join(' · '))),
              c.type !== 'material' && c.type !== 'announcement' && (c.pointsPossible || 0) > 0 && h('div', { className: 'cw-item-points' }, c.pointsPossible + ' pts'),
              h(ChevronRight, { size: 17 })))))));
}

function MaterialsTab({ k, cw }) {
  const mats = cw.flatMap(c => (c.materials || []).map(m => ({ ...m, cwTitle: c.title, cwId: c._id })));
  return h('div', { className: 'card section-card' },
    h(SectionTitle, { title: 'Materials' }),
    mats.length === 0 ? h('p', { className: 'muted' }, 'No materials shared yet.') : mats.map(m => h(FileRow, { key: m._id || m.name, m, subtitle: m.cwTitle })));
}

function PeopleTab({ members, klass, isTeacher, reload }) {
  const [email, setEmail] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [result, setResult] = useState(null);
  const me = API.user ? API.user._id.toString() : '';

  async function addMember(e) { e.preventDefault(); if (!email.trim() || !klass) return; if ((members || []).some(m => String(m.email || '').toLowerCase() === email.trim().toLowerCase())) { notify('That person is already in this class'); return; } try { await API.post(`/classes/${klass._id}/members`, { email: email.trim(), role: 'student' }); notify('Added'); setEmail(''); reload && reload(); } catch (ex) { notify(ex.message); } }
  async function toggleRole(m) { try { await API.patch(`/classes/${klass._id}/members/${m.userId}`, { role: m.classRole === 'teacher' ? 'student' : 'teacher' }); notify(m.classRole === 'teacher' ? 'Changed to student' : 'Now a co-teacher'); reload && reload(); } catch (ex) { notify(ex.message); } }
  function removeMember(m) { openConfirm({ title: 'Remove ' + (m.name || 'this member') + '?', lines: ['They will lose access to this class and its work.'], confirmLabel: 'Remove', danger: true, onConfirm: async () => { try { await API.del(`/classes/${klass._id}/members/${m.userId}`); notify('Member removed'); reload && reload(); } catch (ex) { notify(ex.message); } } }); }
  async function messageMember(m) {
    try {
      const r = await API.post('/messages/conversations', { participantIds: [m.userId] });
      state.openConversationId = r.conversation._id;
      state.dataVersion = (state.dataVersion || 0) + 1; // make the Messages screen reload its list
      go('messages');
    } catch (ex) { notify(ex.message); }
  }
  async function importRoster(e) {
    e.preventDefault(); if (!csv.trim() || !klass) return;
    try {
      const r = await API.post(`/classes/${klass._id}/roster/import`, { csv });
      setResult(r); notify(`Imported ${r.added} of ${r.total} rows`); reload && reload();
    } catch (ex) { notify(ex.message); }
  }
  function downloadCredentials() {
    if (!result || !result.created || !result.created.length) return;
    const rows = [['Email', 'Name', 'Role', 'Temporary password'], ...result.created.map(c => [c.email, c.name, c.role, c.password])];
    const text = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = 'class-credentials.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const teachers = (members || []).filter(m => m.classRole === 'teacher' && matchesMember(m));
  const students = (members || []).filter(m => m.classRole !== 'teacher' && matchesMember(m));
  function matchesMember(m) {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return true;
    return String(m.name || '').toLowerCase().includes(q) || String(m.email || '').toLowerCase().includes(q);
  }

  function memberRow(m) {
    const self = m.userId.toString() === me;
    return h('div', { className: 'member-row', key: m.userId },
      h(Avatar, { name: m.name, size: 'md' }),
      h('div', { className: 'member-main' },
        h('div', { className: 'member-name' },
          h('strong', null, m.name + (self ? ' (you)' : '')),
          m.isOwner ? h('span', { className: 'pill pill-archived' }, 'Owner')
            : m.classRole === 'teacher' ? h('span', { className: 'pill pill-active' }, 'Co-teacher') : null),
        h('span', { className: 'member-email' }, m.email)),
      h('div', { className: 'member-actions' },
        !self && h('button', { className: 'member-btn', onClick: () => messageMember(m) }, h(MessageSquare, { size: 14 }), ' Message'),
        isTeacher && !self && h('button', { className: 'member-btn', onClick: () => toggleRole(m) }, m.classRole === 'teacher' ? 'Make student' : 'Make co-teacher'),
        isTeacher && !self && !m.isOwner && h('button', { className: 'member-btn danger-text', onClick: () => removeMember(m) }, 'Remove')));
  }

  return h('div', { className: 'screen-stack people-tab' },
    isTeacher && h('form', { className: 'card people-add', onSubmit: addMember },
      h('strong', null, 'Add a member'),
      h('p', { className: 'muted' }, 'Enroll someone by their account email.'),
      h('div', { className: 'people-add-row' },
        h('input', { value: email, onChange: e => setEmail(e.target.value), placeholder: 'name@example.edu', type: 'email' }),
        h('button', { className: 'btn btn-primary' }, 'Add'),
        h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => setBulkOpen(!bulkOpen) }, bulkOpen ? 'Close bulk import' : 'Bulk import'))),
    isTeacher && bulkOpen && h('form', { className: 'card section-card', onSubmit: importRoster },
      h(SectionTitle, { title: 'Bulk import roster' }),
      h('p', { className: 'muted' }, 'One member per line: email, name, role. Role is student by default; use teacher for a co-teacher. Existing users are enrolled and missing accounts are created with a temporary password.'),
      h('textarea', { rows: 6, value: csv, onInput: e => setCsv(e.target.value), placeholder: 'alex@example.edu, Alex Johnson, student\nmaria@example.edu, Maria Lee, student\nteacher2@example.edu, Jordan Smith, teacher', style: { width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--cream)', color: 'var(--ink)' } }),
      h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 } },
        h('button', { className: 'btn btn-primary', type: 'submit' }, 'Import roster'),
        h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => setCsv('') }, 'Clear')),
      result && h('div', { style: { marginTop: 12 } },
        h('p', null, `Imported ${result.added} of ${result.total} rows.`),
        result.created && result.created.length > 0 && h('div', null,
          h('strong', null, 'New accounts (share these temporary passwords):'),
          h('div', { className: 'table-scroll', style: { marginTop: 8 } }, h('table', null,
            h('thead', null, h('tr', null, h('th', null, 'Email'), h('th', null, 'Name'), h('th', null, 'Role'), h('th', null, 'Temporary password'))),
            h('tbody', null, result.created.map(c => h('tr', { key: c.email }, h('td', null, c.email), h('td', null, c.name), h('td', null, c.role), h('td', null, c.password)))))),
          h('button', { className: 'dl-btn', style: { marginTop: 8 }, type: 'button', onClick: downloadCredentials }, 'Download credentials CSV')))),

    h('div', { className: 'people-search search-box' }, h(Search, { size: 16 }),
      h('input', { value: memberQuery, onChange: e => setMemberQuery(e.target.value), placeholder: 'Search people...' })),

    h('div', { className: 'card people-card' },
      h('div', { className: 'people-head' }, h('h2', null, 'Teachers'), h('span', { className: 'pill pill-active' }, String(teachers.length))),
      teachers.length === 0 ? h('p', { className: 'muted' }, 'No teachers yet.') : teachers.map(memberRow)),

    h('div', { className: 'card people-card' },
      h('div', { className: 'people-head' }, h('h2', null, 'Students'), h('span', { className: 'pill pill-inactive' }, String(students.length))),
      students.length === 0 ? h('p', { className: 'muted' }, 'No students yet.') : students.map(memberRow)),

    isTeacher && klass && h(GroupsBlock, { klass, members, reload }));
}

// ---------- Classwork detail ----------
function TeacherManageBlock({ cw, onChanged }) {
  const [form, setForm] = useState({ title:cw.title||'', description:cw.description||'', topic:cw.topic||'', pointsPossible:cw.pointsPossible||0, dueAt: cw.dueAt ? new Date(cw.dueAt).toISOString().slice(0,16) : '', state:cw.state||'published', latePenaltyPercent: cw.latePenaltyPercent || 0, latePenaltyUnit: cw.latePenaltyUnit || 'day' });
  const [linkName, setLinkName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [saving, setSaving] = useState(false);
  function set(k,v){ setForm(f=>({ ...f, [k]: v })); }
  async function save(e){ e.preventDefault(); setSaving(true); try { await API.patch('/classwork/'+cw._id, { ...form, pointsPossible:Number(form.pointsPossible||0), dueAt: form.dueAt || null }); notify('Saved'); onChanged(); } catch(err){ notify(err.message); } finally { setSaving(false);} }
  async function addLink(e){ e.preventDefault(); if(!linkUrl.trim()) return; try { await API.post('/classwork/'+cw._id+'/materials/link', { name: linkName || linkUrl, url: linkUrl }); setLinkName(''); setLinkUrl(''); notify('Link added'); onChanged(); } catch(err){ notify(err.message);} }
  async function uploadFiles(e){ const files = e.target.files; if(!files || !files.length) return; const fd=new FormData(); for(const f of files) fd.append('files', f); try { await API.upload('/classwork/'+cw._id+'/materials', fd); notify('Material uploaded'); onChanged(); e.target.value=''; } catch(err){ notify(err.message);} }
  async function togglePublish(){ try { await API.post('/classwork/'+cw._id + (cw.state==='published' ? '/unpublish' : '/publish'), {}); notify(cw.state==='published'?'Unpublished':'Published'); onChanged(); } catch(err){ notify(err.message);} }
  const [ quizEditor, setQuizEditor ] = useState(null);
  function openQuizEditor(){
    const q = cw.quiz || {};
    setQuizEditor({
      timeLimitMinutes: q.timeLimitMinutes || 0,
      questionCount: q.questionCount || 0,
      shuffleQuestions: q.shuffleQuestions !== false,
      shuffleOptions: q.shuffleOptions !== false,
      questions: (q.questions || []).filter(x=>x.type!=='short_answer').map(x=>({ prompt:x.prompt||'', type:x.type==='true_false'?'true_false':'multiple_choice', points:x.points||1, options:(x.options||[]).map(o=>({ text:o.text||'', correct:!!o.correct })) }))
    });
  }
  async function saveQuiz(){
    try {
      const payload = {
        timeLimitMinutes: Number(quizEditor.timeLimitMinutes||0),
        questionCount: Number(quizEditor.questionCount||0),
        shuffleQuestions: quizEditor.shuffleQuestions !== false,
        shuffleOptions: quizEditor.shuffleOptions !== false,
        questions: quizEditor.questions.filter(q=>q.type!=='short_answer').map(q=>({
          prompt:q.prompt, type:q.type==='true_false'?'true_false':'multiple_choice', points:Number(q.points||1),
          options: (q.options||[]).map(o=>({ text:o.text, correct:!!o.correct }))
        }))
      };
      await API.patch('/classwork/'+cw._id, { quiz: payload });
      notify('Quiz saved'); setQuizEditor(null); onChanged();
    } catch(err){ notify(err.message); }
  }
  return h('div', { className: 'card section-card manage-block' },
    h('div', { className: 'manage-head' },
      h('div', null, h('h2', null, 'Manage classwork'), h('p', null, 'Edit details, materials, and grading.')),
      h('button', { type: 'button', className: 'pill ' + (cw.state === 'published' ? 'pill-active' : 'pill-archived'), onClick: togglePublish },
        cw.state === 'published' ? 'Published' : 'Draft')),
    h('form', { onSubmit: save, className: 'manage-form' },
      h('label', null, 'Title', h('input', { value: form.title, onInput: e => set('title', e.target.value) })),
      h('div', { className: 'manage-grid' },
        h('label', null, 'Topic', h('input', { value: form.topic, onInput: e => set('topic', e.target.value) })),
        h('label', null, 'Points', h('input', { type: 'number', min: 0, value: form.pointsPossible, onInput: e => set('pointsPossible', e.target.value) })),
        h('label', null, 'Due date', h('input', { type: 'datetime-local', value: form.dueAt, onInput: e => set('dueAt', e.target.value) })),
        h('label', null, 'Late penalty', h('div', { className: 'late-row' },
          h('input', { type: 'number', min: 0, max: 100, value: form.latePenaltyPercent, onInput: e => set('latePenaltyPercent', e.target.value) }),
          h(MenuSelect, { value: form.latePenaltyUnit || 'day', className: 'late-unit', menuWidth: 150, onChange: v => set('latePenaltyUnit', v), options: [{ value: 'hour', label: '% per hour' }, { value: 'day', label: '% per day' }, { value: 'week', label: '% per week' }] })),
          h('small', { className: 'field-hint' }, latePenaltyHint(form.latePenaltyPercent, form.pointsPossible, form.latePenaltyUnit)))),
      h('label', null, 'Instructions', h('textarea', { rows: 3, value: form.description, onInput: e => set('description', e.target.value) })),
      h('div', { className: 'manage-actions' },
        h('button', { className: 'btn btn-primary', type: 'submit', disabled: saving }, saving ? 'Saving...' : 'Save changes'),
        h('button', { type: 'button', className: 'btn btn-secondary', onClick: togglePublish }, cw.state === 'published' ? 'Unpublish (draft)' : 'Publish'))),
    h('div', { className: 'manage-section' },
      h('h3', null, 'Add materials'),
      h('form', { className: 'manage-link-row', onSubmit: addLink },
        h('input', { value: linkName, onInput: e => setLinkName(e.target.value), placeholder: 'Link name (optional)' }),
        h('input', { value: linkUrl, onInput: e => setLinkUrl(e.target.value), placeholder: 'https://...' }),
        h('button', { className: 'btn btn-secondary', type: 'submit' }, 'Add link')),
      h('label', { className: 'manage-upload' }, h(Upload, { size: 15 }), ' Upload files',
        h('input', { type: 'file', multiple: true, onChange: uploadFiles }))),
    cw.type === 'quiz' && h('div', { className: 'manage-section' },
      h('div', { className: 'manage-head' },
        h('h3', null, 'Quiz questions'),
        h('button', { type: 'button', className: 'btn btn-secondary', onClick: openQuizEditor }, 'Edit quiz')),
      quizEditor && h('div', { className: 'manage-quiz-editor' },
        h(QuizBuilder, { quiz: quizEditor, onChange: setQuizEditor }),
        h('div', { className: 'manage-actions' },
          h('button', { type: 'button', className: 'btn btn-primary', onClick: saveQuiz }, 'Save quiz'),
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setQuizEditor(null) }, 'Cancel')))));
}

// Teacher view of pending extension requests (approve extends that student's due date).
function ExtensionRequests({ cwId, onDecided }) {
  const [items, setItems] = useState(null);
  const [dates, setDates] = useState({});
  const [busyId, setBusyId] = useState('');
  function load() {
    API.get(`/classwork/${cwId}/extension-requests`)
      .then(r => setItems(r.items || []))
      .catch(() => setItems([]));
  }
  useEffect(load, [cwId]);
  async function decide(req, status) {
    setBusyId(req._id);
    try {
      await API.patch('/extension-requests/' + req._id, { status, extendedDueAt: dates[req._id] || undefined });
      notify(status === 'approved' ? 'Extension approved' : 'Extension denied');
      load();
      if (onDecided) onDecided();
    } catch (e) { notify(e.message); } finally { setBusyId(''); }
  }
  const pending = (items || []).filter(x => x.status === 'pending');
  const decided = (items || []).filter(x => x.status !== 'pending');
  if (!items || (pending.length === 0 && decided.length === 0)) return null;
  return h('div', { className: 'card cw-block' },
    h('strong', null, 'Extension requests' + (pending.length ? ' (' + pending.length + ')' : '')),
    pending.length > 0 && h('p', { className: 'muted' }, 'Approving extends the due date for that student only.'),
    pending.map(req => h('div', { key: req._id, className: 'ext-row' },
      h('div', { className: 'grow' },
        h('strong', null, (req.student && req.student.name) || 'Student'),
        h('span', { className: 'muted' }, ' · requested ' + fmtDate(req.createdAt)),
        req.reason && h('p', null, req.reason)),
      h('div', { className: 'ext-actions' },
        h('input', { type: 'date', value: dates[req._id] || '', onChange: e => setDates(d => ({ ...d, [req._id]: e.target.value })), title: 'New due date (optional)' }),
        h('button', { className: 'btn btn-primary', disabled: busyId === req._id, onClick: () => decide(req, 'approved') }, 'Approve'),
        h('button', { className: 'btn btn-secondary', disabled: busyId === req._id, onClick: () => decide(req, 'denied') }, 'Deny')))),
    decided.length > 0 && h('div', { className: 'ext-history' },
      h('strong', null, 'History'),
      decided.slice(0, 4).map(req => h('div', { key: req._id, className: 'ext-history-row' },
        h('span', { className: 'grow' }, (req.student && req.student.name) || 'Student'),
        req.extendedDueAt && h('small', null, 'Due ' + fmtDate(req.extendedDueAt)),
        h('span', { className: 'pill ' + (req.status === 'approved' ? 'pill-active' : 'pill-inactive') }, req.status)))));
}

function ClassworkDetail() {
  const cwId = state.viewClassworkId; const classId = state.viewClassId;
  const [cw, setCw] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [mySub, setMySub] = useState(null);
  const [roster, setRoster] = useState(null);
  const [focusRowId, setFocusRowId] = useState('');
  const [commentBank, setCommentBank] = useState([]);
  const [isTeacher, setIsTeacher] = useState(false);
  const [answers, setAnswers] = useState({});
  const [links, setLinks] = useState([]);
  const [files, setFiles] = useState([]);
  const [linkUrl, setLinkUrl] = useState('');
  const [myExt, setMyExt] = useState(null);
  const [extDue, setExtDue] = useState(null);
  const [extOpen, setExtOpen] = useState(false);
  const [extReason, setExtReason] = useState('');
  const [extDate, setExtDate] = useState('');
  const [googleCfg, setGoogleCfg] = useState({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState('upload');
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveResume, setDriveResume] = useState(false);
  const [quizLocked, setQuizLocked] = useState(false);
  const [quizRemainingMs, setQuizRemainingMs] = useState(null);
  const [quizAutoSubmitted, setQuizAutoSubmitted] = useState(false);
  const [quizStarting, setQuizStarting] = useState(false);

  // Google settings power the Drive picker (falls back to a link when absent).
  useEffect(() => { API.get('/public-settings').then(d => setGoogleCfg(d.settings || {})).catch(() => setGoogleCfg({})); }, []);

  // Back from the Drive consent redirect: report an error or reopen the picker.
  useEffect(() => {
    let resume = false; let err = '';
    try {
      resume = sessionStorage.getItem('cs.driveResume') === '1';
      err = sessionStorage.getItem('cs.driveError') || '';
      sessionStorage.removeItem('cs.driveResume');
      sessionStorage.removeItem('cs.driveError');
    } catch { /* private mode */ }
    if (err) notify(err === 'access_denied' ? 'Google Drive access was denied' : 'Google Drive error: ' + err);
    if (resume) setDriveResume(true);
  }, []);
  useEffect(() => {
    if (!driveResume || !googleCfg.googleApiKey) return;
    setDriveResume(false);
    openPicker('drive');
    openDrive();
  }, [driveResume, googleCfg]);

  // ---------- attachment dialog: computer files, Google Drive, link ----------
  function addPendingFile(file) {
    setFiles(fs => (fs.some(x => x.name === file.name && x.size === file.size) ? fs : [...fs, file]));
  }
  // Pending files live in memory: preview them with a temporary blob URL.
  function previewPendingFile(file) {
    try {
      const url = URL.createObjectURL(file);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { notify('Could not preview this file'); }
  }
  function openPicker(tab = 'upload') { setPickerTab(tab); setPickerOpen(true); }
  // Close the dialog as soon as an attachment was added.
  function finishAttach() { setPickerOpen(false); }

  // Opens Google's Drive file picker. The first time it redirects to Google's
  // consent screen (no popup, so cookie blockers cannot break it); the token is
  // kept for the session and reused afterwards.
  async function openDrive() {
    let token = '';
    try { token = sessionStorage.getItem('cs.driveToken') || ''; } catch { /* private mode */ }
    if (!token) {
      if (!googleCfg.googleClientId) {
        window.open('https://drive.google.com/drive/my-drive', '_blank', 'noopener');
        notify('Google Drive opened in a new tab');
        return;
      }
      try { sessionStorage.setItem('cs.driveReturn', location.hash); } catch { /* private mode */ }
      // Full-page OAuth redirect (same mechanism as Google sign-in) - no popup to block.
      const params = new URLSearchParams({
        client_id: googleCfg.googleClientId,
        redirect_uri: location.origin + '/',
        response_type: 'code',
        scope: 'https://www.googleapis.com/auth/drive.file',
        state: 'drive',
        access_type: 'online',
        include_granted_scopes: 'true',
        prompt: 'select_account',
      });
      location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString();
      return;
    }
    if (!googleCfg.googleApiKey) {
      window.open('https://drive.google.com/drive/my-drive', '_blank', 'noopener');
      notify('Google Drive opened in a new tab');
      return;
    }
    setDriveBusy(true);
    try {
      // Make sure the token really carries Drive access before opening the picker.
      const probe = await fetch('https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id)', { headers: { authorization: 'Bearer ' + token } });
      if (!probe.ok) {
        const j = await probe.json().catch(() => ({}));
        if (probe.status === 401 || probe.status === 403) { try { sessionStorage.removeItem('cs.driveToken'); } catch { /* ignore */ } }
        throw new Error('Drive is not authorized (' + probe.status + '): ' + ((j.error && j.error.message) || 'please reconnect') + ' - click Open Google Drive again and tick the Drive checkbox.');
      }
      await loadScript('https://apis.google.com/js/api.js');
      await new Promise((resolve) => window.gapi.load('picker', resolve));
      const driveView = new window.google.picker.DocsView().setIncludeFolders(false).setSelectFolderEnabled(false);
      const appId = String(googleCfg.googleClientId || '').split('-')[0]; // project number
      const picker = new window.google.picker.PickerBuilder()
        .enableFeature(window.google.picker.Feature.SUPPORT_DRIVES)
        .addView(driveView)
        .setOAuthToken(token)
        .setDeveloperKey(googleCfg.googleApiKey)
        .setAppId(appId)
        .setOrigin(location.origin)
        .setCallback(async (data) => {
          if (data.action !== window.google.picker.Action.PICKED) return;
          const picked = data.docs[0];
          // The picker already knows the name and type - no extra metadata request.
          const name = picked.name || 'drive-file';
          const mime = picked.mimeType || '';
          const isGoogleDoc = mime.startsWith('application/vnd.google-apps');
          setDriveBusy(true);
          try {
            const url = isGoogleDoc
              ? `https://www.googleapis.com/drive/v3/files/${picked.id}/export?mimeType=application/pdf`
              : `https://www.googleapis.com/drive/v3/files/${picked.id}?alt=media&supportsAllDrives=true`;
            const doFetch = () => fetch(url, { headers: { authorization: 'Bearer ' + token } });
            let res = await doFetch();
            if (res.status === 404) { await new Promise(ok => setTimeout(ok, 1200)); res = await doFetch(); } // the picker grant can take a moment
            if (!res.ok) {
              let detail = '';
              try { const j = await res.json(); detail = (j.error && j.error.message) || ''; } catch { /* no json body */ }
              if (res.status === 401) { try { sessionStorage.removeItem('cs.driveToken'); } catch { /* ignore */ } throw new Error('Drive session expired - click Open Google Drive again.'); }
              // Fall back to the Drive link so the work can still be handed in.
              const linkUrl = picked.url || ('https://drive.google.com/open?id=' + picked.id);
              setLinks(ls => (ls.includes(linkUrl) ? ls : [...ls, linkUrl]));
              throw new Error('Could not download "' + name + '" (' + res.status + (detail ? ': ' + detail : '') + ') - attached its Drive link instead');
            }
            const blob = await res.blob();
            addPendingFile(new File([blob], isGoogleDoc ? name + '.pdf' : name, { type: isGoogleDoc ? 'application/pdf' : (mime || 'application/octet-stream') }));
            notify('Attached ' + name + ' from Google Drive');
            finishAttach();
          } catch (e) { notify(e.message); } finally { setDriveBusy(false); }
        })
        .build();
      picker.setVisible(true);
    } catch (e) { notify(e.message); } finally { setDriveBusy(false); }
  }

  function loadExtension() {
    API.get(`/classwork/${cwId}/extension-requests`)
      .then(r => { setMyExt((r.items && r.items[0]) || null); setExtDue(r.effectiveDueAt || null); })
      .catch(() => { setMyExt(null); setExtDue(null); });
  }

  function reload() {
    setLoadError('');
    API.get(`/classwork/${cwId}`).then(r => {
      const teacher = r.myRole === 'teacher';
      setCw(r.classwork); setIsTeacher(teacher);
      setQuizLocked(!!r.quizLocked);
      setQuizRemainingMs(typeof r.quizRemainingMs === 'number' ? r.quizRemainingMs : null);
      if (r.mySubmission !== undefined) setMySub(r.mySubmission);
      if (teacher || session?.user?.role === 'admin') {
        API.get('/classes/' + classId + '/comment-bank').then(x => setCommentBank(x.items || [])).catch(() => {});
      } else {
        setCommentBank([]);
      }
      schedule(true);
    }).catch(e => setLoadError(e.message || 'Could not load this classwork.'));
    API.get(`/classwork/${cwId}/my-submission`).then(r => setMySub(r.submission)).catch(() => {});
    loadExtension();
  }
  useEffect(() => {
    setCw(null); setMySub(null); setAnswers({});
    setQuizLocked(false); setQuizRemainingMs(null); setQuizAutoSubmitted(false); setQuizStarting(false);
    reload();
  }, [cwId]);
  useEffect(() => { if (isTeacher) API.get(`/classwork/${cwId}/submissions`).then(r => setRoster(r.items)).catch(() => {}); }, [cwId, isTeacher, mySub ? mySub._id : '']);
  // Quiz timer counts down from the server-provided remaining time.
  // Submission is always manual, confirmed by the student in a dialog.
  useEffect(() => {
    if (typeof quizRemainingMs !== 'number' || quizRemainingMs <= 0 || quizLocked) return;
    const t = setInterval(() => setQuizRemainingMs(ms => (typeof ms === 'number' ? Math.max(0, ms - 1000) : ms)), 1000);
    return () => clearInterval(t);
  }, [quizLocked, quizRemainingMs !== null]);
  // Opened from a gradebook cell: jump straight to that student's grading row.
  useEffect(() => {
    const focus = state.focusStudentId;
    if (!focus || !roster || roster.length === 0) return;
    state.focusStudentId = null;
    setFocusRowId(focus);
    const el = document.getElementById('sub-' + focus);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [roster]);

  if (!cw) return loadError
    ? h(Err, { msg: loadError, onRetry: reload })
    : h(Loading, null);

  async function submitWork() {
    const fd = new FormData();
    if (links.length) fd.append('links', JSON.stringify(links));
    for (const file of files) fd.append('files', file);
    try {
      await API.upload(`/classwork/${cwId}/submit`, fd);
      notify('Submitted');
      setFiles([]); setLinks([]);
      reload();
    } catch (ex) { notify(ex.message); }
  }
  function confirmSubmit() {
    const nothingAttached = links.length === 0 && files.length === 0;
    if (nothingAttached) {
      openConfirm({
        title: 'Turn in without attaching anything?',
        lines: ['You have not attached a file or a link.', 'Your teacher will have nothing to grade.', 'You can still attach something and turn in later.'],
        confirmLabel: 'Turn in anyway', danger: true, onConfirm: submitWork,
      });
      return;
    }
    openConfirm({
      title: 'Turn in your work?',
      lines: ['Your teacher will be able to see and grade it.', 'You can unsubmit until it is graded.'],
      confirmLabel: 'Turn in', onConfirm: submitWork,
    });
  }
  async function removeSubmittedFile(fileId) {
    openConfirm({
      title: 'Remove this file?',
      lines: ['It will be removed from your submission.'],
      confirmLabel: 'Remove', danger: true,
      onConfirm: async () => { try { await API.del(`/submissions/${mySub._id}/files/${fileId}`); notify('File removed'); reload(); } catch (e) { notify(e.message); } },
    });
  }
  async function requestExtension(e) {
    if (e) e.preventDefault();
    if (!extReason.trim()) { notify('Write a short reason for the extension'); return; }
    try {
      await API.post(`/classwork/${cwId}/extension-requests`, { reason: extReason.trim(), requestedDueAt: extDate || undefined });
      notify('Extension requested');
      setExtOpen(false); setExtReason(''); setExtDate('');
      loadExtension();
    } catch (ex) { notify(ex.message); }
  }
  function addLink() {
    const url = linkUrl.trim();
    if (!url) return;
    setLinks(ls => [...ls, url]);
    setLinkUrl('');
    finishAttach();
  }
  async function unsubmit() {
    if (!mySub) return;
    try { await API.post(`/submissions/${mySub._id}/unsubmit`, {}); notify('Submission unsubmitted'); reload(); }
    catch (ex) {
      if (/graded/i.test(ex.message)) openAlert('This work is already graded', [ex.message, 'Ask your teacher to reopen it if you need to make changes.']);
      else notify(ex.message);
    }
  }
  function confirmUnsubmit() {
    openConfirm({
      title: 'Unsubmit your work?',
      lines: ['Your teacher will see the work as not turned in.', 'You can turn it in again afterwards.'],
      confirmLabel: 'Unsubmit', danger: true, onConfirm: unsubmit,
    });
  }
  function confirmDeleteMaterial(id) {
    openConfirm({
      title: 'Remove this material?',
      lines: ['The file will no longer be available in this classwork.'],
      confirmLabel: 'Remove', danger: true, onConfirm: () => deleteMaterial(id),
    });
  }
  async function deleteMaterial(materialId) {
    try { await API.del('/classwork/' + cw._id + '/materials/' + materialId); notify('Material removed'); reload(); } catch (err) { notify(err.message); }
  }
  const materialsBlock = (cw.materials && cw.materials.length > 0) && h('div', { className: 'card cw-block' },
    h('strong', null, 'Materials'),
    h('p', { className: 'muted' }, 'Open or download the files your teacher shared.'),
    cw.materials.map(m => m.kind === 'link'
      ? h('div', { className: 'file-row', key: m._id }, h(Paperclip, { size: 15 }), h('div', { className: 'grow' }, h('div', { className: 'name' }, m.name), h('div', { className: 'meta' }, m.url)), h('a', { className: 'dl-btn', href: m.url, target: '_blank', rel: 'noopener' }, 'Open'), isTeacher && h('button', { className: 'dl-btn file-remove', onClick: () => confirmDeleteMaterial(m._id) }, 'Remove'))
      : h(FileRow, { key: m._id, m, onRemove: isTeacher ? () => confirmDeleteMaterial(m._id) : null })));
  async function markDone() {
    try { await API.post(`/classwork/${cwId}/mark-done`, {}); notify('Marked as done'); reload(); } catch (ex) { notify(ex.message); }
  }
  async function undoDone() {
    if (!mySub) return;
    try { await API.post(`/submissions/${mySub._id}/unsubmit`, {}); notify('Marked as not done'); reload(); } catch (ex) { notify(ex.message); }
  }
  function startQuiz() {
    if (closed) {
      notify(closedByWindow ? 'Submissions are closed for this quiz.' : 'The due date has passed. This quiz can no longer be started.');
      return;
    }
    const limit = cw && cw.quiz && cw.quiz.timeLimitMinutes;
    openConfirm({
      title: 'Start this quiz?',
      lines: limit > 0
        ? [
            `The ${limit}-minute timer starts immediately and keeps running even if you close or refresh the page.`,
            'You will review and confirm before submitting your answers.',
          ]
        : [
            'This quiz has no time limit. Questions stay hidden until you start and cannot be changed after starting.',
            'You will review and confirm before submitting your answers.',
          ],
      confirmLabel: 'Start quiz',
      onConfirm: async () => {
        setQuizStarting(true);
        try {
          const r = await API.post(`/classwork/${cwId}/quiz-start`, {});
          setQuizLocked(false);
          setMySub(r.submission);
          setAnswers({});
          setQuizAutoSubmitted(false);
          setQuizRemainingMs(typeof r.quizRemainingMs === 'number' ? r.quizRemainingMs : null);
          state.activeQuiz = { classId, classworkId: cwId, title: cw.title || 'your quiz' };
          state.quizInProgress = true;
          if (state.aiOpen) { state.aiOpen = false; if (state.aiAbort) { state.aiAbort.abort(); state.aiAbort = null; } }
          notify('Quiz started - the AI assistant is paused until you submit');
          reload();
        } catch (ex) { notify(ex.message); } finally { setQuizStarting(false); }
      },
    });
  }
  function confirmSubmitQuiz() {
    const qs = (cw.quiz && cw.quiz.questions) || [];
    const answered = qs.filter((_, idx) => !!answers[idx]).length;
    const expired = typeof quizRemainingMs === 'number' && quizRemainingMs <= 0;
    openConfirm({
      title: 'Submit your quiz?',
      lines: [
        `You answered ${answered} of ${qs.length} questions.`,
        expired ? 'Time is up. Submitting now will grade the answers you selected.' : 'After submitting, your answers are auto-graded and cannot be changed.',
        'Are you sure you want to submit?',
      ],
      confirmLabel: 'Submit quiz',
      onConfirm: () => submitQuiz(),
    });
  }
  async function submitQuiz() {
    if (quizLocked || quizAutoSubmitted) return;
    setQuizAutoSubmitted(true);
    const qs = (cw.quiz && cw.quiz.questions) || [];
    const payload = { answers: qs.map((q, idx) => ({ questionId: q._id, selectedOptionIds: answers[idx] ? [answers[idx]] : [] })) };
    try {
      await API.post(`/classwork/${cwId}/quiz-attempts`, payload);
      if (state.activeQuiz && String(state.activeQuiz.classworkId) === String(cwId)) {
        state.activeQuiz = null; state.quizInProgress = false;
      }
      notify('Quiz submitted');
      reload();
    } catch (ex) { setQuizAutoSubmitted(false); notify(ex.message); }
  }

  const isMaterial = cw.type === 'material';
  const isQuiz = cw.type === 'quiz';
  const dueStr = cw.dueAt ? 'Due ' + fmtDate(cw.dueAt) : 'No due date';
  // A student's approved extension overrides the displayed due date.
  const effectiveDueStr = (!isTeacher && myExt && myExt.status === 'approved' && extDue) ? 'Due ' + fmtDate(extDue) + ' (extended)' : dueStr;
  const myGradeStr = mySub && mySub.grade && mySub.grade.points !== undefined ? 'Your grade: ' + mySub.grade.points + '/' + (cw.pointsPossible || 0) : '';
  const typeLabel = { assignment: 'Assignment', material: 'Material', quiz: 'Quiz', question: 'Question', announcement: 'Announcement' }[cw.type] || cw.type;
  const cwIcon = isQuiz ? ClipboardCheck : isMaterial ? BookOpen : FileText;
  const statusLabel = mySub ? (isMaterial && mySub.status === 'submitted' ? 'Done' : ({ assigned: 'Assigned', submitted: 'Turned in', returned: 'Graded', reclaimed: 'Reopened', excused: 'Excused', missing: 'Missing', complete: 'Done' }[mySub.status] || mySub.status)) : 'Assigned';
  // Extended due date (when approved) is the deadline that applies to this student.
  const effectiveDue = (!isTeacher && extDue) ? extDue : cw.dueAt;
  const pastDue = !isTeacher && !isMaterial && cw.type !== 'announcement' && effectiveDue && new Date(effectiveDue) < new Date();
  const closedByWindow = !!(cw.closeSubmissionsAt && new Date(cw.closeSubmissionsAt) < new Date());
  const closed = closedByWindow || pastDue;
  const isGraded = !!(mySub && (mySub.status === 'returned' || (mySub.grade && mySub.grade.points !== undefined)));
  const canEditSubmission = !!(mySub && !isGraded && !closed);
  // Work can be edited until graded and only until the effective due date / close time.
  const canEditWork = !isGraded && !closed;
  const canRemoveSubmittedFile = !!(canEditWork && mySub && mySub.status === 'assigned');
  const canRequestExt = !isTeacher && !isMaterial && cw.type !== 'announcement' && !isGraded;
  const statusTone = mySub && mySub.status === 'returned' ? 'pill-archived' : mySub && mySub.status === 'submitted' ? 'pill-active' : 'pill-inactive';

  const quizQuestions = (cw.quiz && cw.quiz.questions) || [];
  const quizGraded = isGraded;
  const quizAnswerFor = (qid) => ((mySub && mySub.quizAnswers) || []).find(a => String(a.questionId) === String(qid)) || null;
  const quizTimeStr = typeof quizRemainingMs === 'number'
    ? Math.floor(Math.max(0, quizRemainingMs) / 60000) + ':' + String(Math.floor((Math.max(0, quizRemainingMs) % 60000) / 1000)).padStart(2, '0')
    : '';
  const quizBlock = !isTeacher && isQuiz && h('div', {
    className: 'card cw-block quiz-block' + (quizLocked ? ' quiz-locked' : ''),
    onCopy: e => e.preventDefault(),
    onContextMenu: e => e.preventDefault(),
    onDragStart: e => e.preventDefault(),
  },
    !quizLocked && h('div', { className: 'quiz-watermark', 'aria-hidden': 'true' },
      (API.user && API.user.name) + ' · ' + String((API.user && API.user._id) || '').slice(-6)),
    h('div', { className: 'quiz-block-head' },
      h('strong', null, 'Quiz'),
      !quizLocked && quizQuestions.length > 0 && h('span', { className: 'quiz-pts' }, quizQuestions.length + ' questions · ' + quizQuestions.reduce((n, q) => n + (q.points || 0), 0) + ' pts'),
      typeof quizRemainingMs === 'number' && !quizGraded && h('span', { className: 'quiz-timer' + (quizRemainingMs < 60000 ? ' urgent' : '') }, quizTimeStr + ' left')),
    quizLocked
      ? closed
        ? h('div', { className: 'quiz-prestart' },
            h('div', { className: 'quiz-prestart-icon' }, h(ClipboardCheck, { size: 26 })),
            h('div', { className: 'quiz-prestart-body' },
              h('h3', null, 'Quiz unavailable'),
              h('p', { className: 'muted' }, closedByWindow ? 'Submissions are closed for this quiz.' : 'The due date has passed. This quiz can no longer be started.')))
        : h('div', { className: 'quiz-prestart' },
            h('div', { className: 'quiz-prestart-icon' }, h(ClipboardCheck, { size: 26 })),
            h('div', { className: 'quiz-prestart-body' },
              h('h3', null, 'Ready to start your quiz?'),
              h('p', { className: 'muted' }, 'Questions stay hidden until you start.'),
              h('div', { className: 'quiz-prestart-actions' },
                (cw.quiz && cw.quiz.timeLimitMinutes > 0) && h('div', { className: 'quiz-prestart-time' },
                  h(Clock3, { size: 14 }),
                  'Time limit: ' + cw.quiz.timeLimitMinutes + ' minute' + (cw.quiz.timeLimitMinutes === 1 ? '' : 's')),
                h('button', { type: 'button', className: 'btn btn-primary quiz-start-btn', onClick: startQuiz, disabled: quizStarting }, quizStarting ? 'Preparing...' : 'Start quiz'))))
      : quizQuestions.length === 0
        ? h('p', { className: 'muted' }, 'No quiz questions have been added yet.')
        : h('form', { onSubmit: e => { e.preventDefault(); confirmSubmitQuiz(); }, className: 'quiz-form' },
          typeof quizRemainingMs === 'number' && quizRemainingMs <= 0 && !quizGraded && h('div', { className: 'quiz-timeup' }, 'Time is up - review your answers and submit now.'),
          quizQuestions.map((q, idx) => h('div', { key: idx, className: 'quiz-question' },
            h('div', { className: 'quiz-q-head' },
              h('div', { className: 'quiz-q-title' }, h('span', { className: 'quiz-num' }, String(idx + 1)), h('span', null, q.prompt)),
              quizGraded
                ? (() => {
                    const ans = quizAnswerFor(q._id);
                    const tone = !ans ? 'bad' : ans.correct === true ? 'ok' : 'bad';
                    return h('span', { className: 'quiz-result ' + tone }, (!ans ? 'No answer' : (ans.correct === true ? 'Correct' : 'Incorrect')) + ' · ' + (ans.pointsAwarded || 0) + '/' + (q.points || 0));
                  })()
                : h('span', { className: 'quiz-pts' }, (q.points || 0) + ' pts')),
            h('div', { className: 'quiz-options' }, (q.options || []).map((opt, oi) => {
              const val = opt._id || opt.text;
              const ans = quizAnswerFor(q._id);
              const picked = quizGraded ? !!(ans && (ans.selectedOptionIds || []).map(String).includes(String(opt._id))) : String(answers[idx]) === String(val);
              const showCorrect = quizGraded && !!opt.correct;
              const wrongPick = quizGraded && picked && !opt.correct;
              return h('label', { key: oi, className: 'quiz-opt' + (picked ? ' checked' : '') + (showCorrect ? ' correct' : '') + (wrongPick ? ' wrong' : '') },
                h('input', { type: 'radio', name: 'q' + idx, checked: picked, disabled: quizGraded, onChange: () => setAnswers(a2 => ({ ...a2, [idx]: val })) }),
                h('span', { className: 'quiz-opt-text' }, opt.text),
                showCorrect && h('span', { className: 'quiz-opt-tag' }, 'Correct'),
                wrongPick && h('span', { className: 'quiz-opt-tag wrong' }, 'Your answer'));
            })))),
          h('div', { className: 'quiz-submit-row' },
            h('span', { className: 'muted' }, 'Select one option per question, then submit for confirmation.'),
            quizGraded
              ? h('span', { className: 'muted' }, 'Graded - ask your teacher to reopen this if you need to change it.')
              : closed
                ? h('span', { className: 'muted' }, closedByWindow ? 'Submissions are closed for this quiz.' : 'The due date has passed. This quiz can no longer be submitted.')
                : (mySub && mySub.status !== 'assigned')
                  ? h('button', { type: 'button', className: 'btn btn-secondary', onClick: confirmUnsubmit }, 'Unsubmit')
                  : h('button', { type: 'button', className: 'btn btn-primary', onClick: confirmSubmitQuiz }, 'Submit quiz'))));

  const teacherBlock = isTeacher && !isMaterial && h('div', { className: 'card cw-block' },
    h('strong', null, 'Submissions'),
    h('p', { className: 'muted' }, 'Grade and return work. Download everything.'),
    h('div', { className: 'zip-bar' },
      h('button', { className: 'dl-btn', onClick: () => API.download(`/classwork/${cwId}/submissions.pdf`, `${cw.title}-submissions.pdf`).catch(e => notify(e.message)) }, h(Download, { size: 14 }), ' Export PDF')),
    roster === null ? h(Loading, null) : roster.length === 0 ? h('p', { className: 'muted' }, 'No students in this class yet.') :
      h(Fragment, null, (() => {
        const onGraded = () => { reload(); API.get(`/classwork/${cwId}/submissions`).then(x => setRoster(x.items)).catch(() => {}); };
        const row = (r) => h(SubmissionRow, { key: (r.student && r.student._id) || r.student, r, cwId, pointsPossible: cw.pointsPossible, onGraded, commentBank, focus: String((r.student && r.student._id) || '') === String(focusRowId || '') });
        const toGrade = roster.filter(r => r.submission && r.status !== 'returned');
        const graded = roster.filter(r => r.status === 'returned');
        const notTurnedIn = roster.filter(r => !r.submission && r.status !== 'returned');
        return h(Fragment, null,
          h('div', { className: 'sub-section' },
            h('div', { className: 'sub-section-head' }, h('strong', null, 'To grade'), h('span', { className: 'pill pill-active' }, String(toGrade.length))),
            toGrade.length === 0 ? h('p', { className: 'muted' }, 'Nothing waiting - all turned-in work is graded.') : toGrade.map(row)),
          notTurnedIn.length > 0 && h('div', { className: 'sub-section' },
            h('div', { className: 'sub-section-head' }, h('strong', null, 'Not turned in'), h('span', { className: 'pill pill-inactive' }, String(notTurnedIn.length))),
            notTurnedIn.map(row)),
          graded.length > 0 && h('div', { className: 'sub-section' },
            h('div', { className: 'sub-section-head' }, h('strong', null, 'Graded'), h('span', { className: 'pill pill-archived' }, String(graded.length))),
            graded.map(row)));
      })()));

  const attachModal = pickerOpen && h('div', { className: 'attach-scrim', onClick: () => setPickerOpen(false) },
    h('div', { className: 'attach-modal', onClick: e => e.stopPropagation() },
      h('div', { className: 'attach-head' },
        h('div', { className: 'attach-title' }, h(Paperclip, { size: 17 }), h('strong', null, 'Add files to your work')),
        h('button', { className: 'icon-btn', title: 'Close', onClick: () => setPickerOpen(false) }, h(X, { size: 18 }))),
      h('div', { className: 'attach-tabs' },
        [['upload', 'Upload'], ['drive', 'Google Drive'], ['link', 'Link']].map(([tabId, label]) =>
          h('button', { key: tabId, type: 'button', className: pickerTab === tabId ? 'active' : '', onClick: () => setPickerTab(tabId) }, label))),
      h('div', { className: 'attach-body' },
        pickerTab === 'upload' && h('label', {
          className: 'attach-drop',
          onDragOver: e => e.preventDefault(),
          onDrop: e => { e.preventDefault(); [...((e.dataTransfer && e.dataTransfer.files) || [])].forEach(addPendingFile); finishAttach(); },
        },
          h(Upload, { size: 36 }),
          h('span', { className: 'attach-browse' }, 'Browse'),
          h('small', null, 'or drag files here'),
          h('input', { type: 'file', multiple: true, style: { display: 'none' }, onChange: e => { [...(e.target.files || [])].forEach(addPendingFile); e.target.value = ''; finishAttach(); } })),
        pickerTab === 'drive' && h('div', { className: 'attach-drive-empty' },
          h(GoogleG, { size: 42 }),
          h('p', null, googleCfg.googleClientId && googleCfg.googleApiKey
            ? 'Browse your Google Drive and pick a file to attach.'
            : 'Google Drive is not connected on this server. Open Drive and paste a share link in the Link tab.'),
          h('button', { className: 'btn btn-primary', type: 'button', disabled: driveBusy, onClick: openDrive },
            driveBusy ? 'Please wait\u2026' : 'Open Google Drive')),
        pickerTab === 'link' && h('div', { className: 'attach-link' },
          h('p', { className: 'muted' }, 'Attach a link - a Google Drive share link, a website or an online document.'),
          h('div', { className: 'yw-link-row' },
            h('input', { value: linkUrl, onChange: e => setLinkUrl(e.target.value), placeholder: 'https://...' }),
            h('button', { type: 'button', className: 'btn btn-secondary', onClick: addLink }, 'Attach')))),
      h('div', { className: 'attach-foot' },
        h('span', { className: 'muted' }, (files.length + links.length) + ' item(s) ready to turn in'),
        h('button', { className: 'btn btn-primary', type: 'button', onClick: () => setPickerOpen(false) }, 'Done'))));

  const yourWork = !isTeacher && h('div', { className: 'card yw-card' },
    h('div', { className: 'yw-head' }, h('h3', null, 'Your work'),
      h('div', { className: 'yw-head-pills' },
        mySub && mySub.late && h('span', { className: 'pill pill-late' }, 'Late'),
        h('span', { className: 'pill ' + statusTone }, statusLabel))),
    mySub && mySub.grade && mySub.grade.points !== undefined && h('p', { className: 'yw-score' }, mySub.grade.points + ' / ' + (cw.pointsPossible || 0)),
    mySub && mySub.grade && mySub.grade.feedback && h('p', { className: 'yw-feedback' }, 'Feedback: ' + mySub.grade.feedback),
    mySub && mySub.files && mySub.files.length > 0 && h('div', { className: 'yw-files' }, mySub.files.map(f => h(FileRow, {
      key: f._id || f.name,
      m: f,
      clean: !canRemoveSubmittedFile,
      onRemove: canRemoveSubmittedFile ? () => removeSubmittedFile(f._id) : null,
    }))),
    mySub && mySub.links && mySub.links.length > 0 && h('div', { className: 'yw-files' }, mySub.links.map((url, i) =>
      h('a', { key: i, className: 'attachment-chip', href: url, target: '_blank', rel: 'noopener' }, h(Paperclip, { size: 12 }), url))),
    isMaterial
      ? ((mySub && mySub.status === 'submitted')
        ? h('button', { className: 'btn btn-secondary wide', onClick: undoDone }, 'Undo - mark as not done')
        : h('button', { className: 'btn btn-primary wide', onClick: markDone }, 'Mark as done'))
      : cw.type === 'announcement' ? h('p', { className: 'yw-note' }, 'Announcement - nothing to turn in.')
        : h(Fragment, null,
          (files.length > 0 || links.length > 0) && h('div', { className: 'yw-pending' },
            files.map((f, i) => h(FileCard, {
              key: 'f' + i, compact: true,
              m: { localFile: f, name: f.name, mimeType: f.type, size: f.size },
              onRemove: () => setFiles(fs => fs.filter((_, j) => j !== i)),
            })),
            links.map((l, i) => h('div', { key: 'l' + i, className: 'yw-pending-item' },
              h('a', { className: 'yw-pending-open', href: l, target: '_blank', rel: 'noopener', title: 'Open link' },
                h(Paperclip, { size: 14 }), h('span', null, l)),
              h('button', { type: 'button', className: 'yw-pending-remove', title: 'Remove', onClick: () => setLinks(ls => ls.filter((_, j) => j !== i)) }, h(X, { size: 13 }))))),
          (canEditWork || (mySub && mySub.status !== 'assigned' && !isGraded))
            ? h(Fragment, null,
              canEditWork && h('button', { type: 'button', className: 'add-create-btn', onClick: () => openPicker('upload') }, h(Plus, { size: 15 }), ' Add or create'),
              (mySub && mySub.status !== 'assigned')
                ? h('button', {
                  className: 'btn btn-secondary wide', type: 'button',
                  disabled: !canEditWork,
                  onClick: canEditWork ? confirmUnsubmit : null,
                }, 'Unsubmit')
                : h('button', { className: 'btn btn-primary wide', type: 'button', onClick: confirmSubmit }, 'Turn in'),
              !canEditWork && h('p', { className: 'yw-note italic' },
                closedByWindow ? 'Submissions are closed for this assignment.'
                  : 'Work cannot be turned in after the due date'))
            : h('p', { className: 'yw-locked' },
              isGraded ? 'Graded - ask your teacher to reopen this if you need to make changes.'
                : 'The due date has passed. This work can no longer be turned in.'),
          canRequestExt && h('div', { className: 'yw-ext' },
            myExt
              ? h('div', { className: 'yw-ext-status ' + (myExt.status === 'approved' ? 'ok' : myExt.status === 'denied' ? 'bad' : 'pending') },
                h('strong', null, myExt.status === 'pending' ? 'Extension requested' : myExt.status === 'approved' ? 'Extension approved' : 'Extension denied'),
                h('span', null,
                  myExt.status === 'pending' ? 'Waiting for your teacher to respond.'
                    : myExt.status === 'approved' ? (extDue ? 'New due date: ' + fmtDate(extDue) : 'Your extra time was approved.')
                      : (myExt.teacherNote || 'Your teacher did not approve more time.')))
              : extOpen
                ? h('div', { className: 'yw-ext-panel' },
                  h('div', { className: 'yw-ext-head' },
                    h('strong', null, 'Request more time'),
                    h('span', null, 'Ask your teacher to extend the due date for this assignment.')),
                  h('label', { className: 'yw-field' },
                    h('span', null, 'Reason'),
                    h('textarea', { rows: 2, value: extReason, onChange: e => setExtReason(e.target.value), placeholder: 'e.g. Doctor appointment - I need two more days' })),
                  h('label', { className: 'yw-field' },
                    h('span', null, 'Requested due date (optional)'),
                    h('input', { type: 'date', value: extDate, onChange: e => setExtDate(e.target.value) })),
                  h('div', { className: 'yw-ext-actions' },
                    h('button', { className: 'btn btn-primary', type: 'button', onClick: requestExtension }, 'Send request'),
                    h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => { setExtOpen(false); setExtReason(''); setExtDate(''); } }, 'Cancel')))
                : h('button', { className: 'yw-ext-trigger', type: 'button', onClick: () => setExtOpen(true) },
                  h('span', null, h('strong', null, 'Need more time?'), ' Request an extension'),
                  h(ChevronRight, { size: 14 })))),
    h('p', { className: 'yw-note' },
      closed && !isGraded
        ? (closedByWindow ? 'Submissions are closed - work can no longer be turned in.' : 'The due date has passed - work can no longer be turned in.')
        : (myExt && myExt.status === 'approved' && extDue ? 'Extended due ' + fmtDate(extDue) : dueStr)));

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'cw-layout' },
      h('div', { className: 'cw-main' },
        h('div', { className: 'card cw-head' },
          h('div', { className: 'cw-icon' }, h(cwIcon, { size: 22 })),
          h('div', { className: 'grow' },
            h('h2', null, cw.title),
            h('p', { className: 'cw-meta' }, typeLabel + (cw.topic ? ' · ' + cw.topic : '')),
            h('p', { className: 'cw-meta strong' },
              isMaterial || cw.type === 'announcement'
                ? (cw.dueAt ? effectiveDueStr : 'No points · no due date')
                : (cw.pointsPossible || 0) + ' points | ' + effectiveDueStr + (myGradeStr ? ' | ' + myGradeStr : '')))),
        cw.description && h('div', { className: 'card cw-desc' }, h('p', null, cw.description)),
        materialsBlock,
        quizBlock,
        isTeacher && h(TeacherManageBlock, { cw, onChanged: reload }),
        teacherBlock,
        h('div', { className: isTeacher ? 'mobile-hide' : '' }, h(ClassComments, { classId, classwork: cwId, isTeacher }))),
      h('aside', { className: 'cw-rail' },
        yourWork,
        h('div', { className: 'mobile-hide' }, h(PrivateComments, { classworkId: cwId, isTeacher, roster })),
        isTeacher && !isMaterial && h(ExtensionRequests, { cwId, onDecided: reload })),
      attachModal));
}

// Class-wide comment thread (stream posts or a specific classwork).
function ClassComments({ classId, classwork, isTeacher, title = 'Class comments' }) {
  const [items, setItems] = useState(null);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [open, setOpen] = useState(false);
  function reload() {
    API.get(`/classes/${classId}/comments?` + (classwork ? 'classwork=' + classwork : 'stream=true'))
      .then(r => { setItems(r.items); schedule(true); }).catch(() => setItems([]));
  }
  useEffect(reload, [classId, classwork]);
  async function post(e) {
    e.preventDefault(); const input = e.currentTarget && e.currentTarget.querySelector('input'); const text = input ? input.value : body;
    if (!text.trim()) return;
    try { await API.post(`/classes/${classId}/comments`, { body: text.trim(), ...(classwork ? { classwork } : {}) }); setBody(''); if (input) input.value = ''; reload(); }
    catch (ex) { notify(ex.message); }
  }
  async function postReply(e, parentId) {
    e.preventDefault(); const input = e.currentTarget && e.currentTarget.querySelector('input'); const text = input ? input.value : replyBody;
    if (!text.trim()) return;
    try { await API.post(`/classes/${classId}/comments`, { body: text.trim(), parent: parentId, ...(classwork ? { classwork } : {}) }); setReplyBody(''); setReplyTo(''); reload(); }
    catch (ex) { notify(ex.message); }
  }
  function del(id) {
    openConfirm({
      title: 'Delete this comment?', lines: ['Replies stay, the comment text is removed.'], confirmLabel: 'Delete', danger: true,
      onConfirm: async () => { try { await API.del(`/comments/${id}`); notify('Comment deleted'); reload(); } catch (ex) { notify(ex.message); } },
    });
  }
  const me = API.user ? API.user._id.toString() : '';
  const count = (items || []).length;
  function commentRow(c) {
    return h('div', { className: 'comment' },
      h(Avatar, { name: (c.author && c.author.name) || 'A', size: 'sm' }),
      h('div', { className: 'comment-main' },
        h('div', { className: 'comment-head' },
          h('strong', null, (c.author && c.author.name) || 'Someone'),
          h('time', null, fmtDate(c.createdAt)),
          (String(c.author && c.author._id) === me || isTeacher) && h('button', { className: 'dl-btn', onClick: () => del(c._id) }, 'Delete')),
        h('p', null, c.deleted ? '(comment removed)' : c.body),
        c.editedAt && h('small', { className: 'muted' }, 'edited')));
  }
  const thread = h('div', { className: 'comment-thread-wrap' },
    items === null ? h(Loading, null) : items.length === 0 ? h('p', { className: 'muted' }, 'No class comments yet.')
      : h('div', { className: 'comment-thread' }, items.filter(c => !c.parent).map(c => h('div', { key: c._id, className: 'comment-block' },
        commentRow(c),
        items.filter(x => String(x.parent) === String(c._id)).map(rep => h('div', { key: rep._id, className: 'comment reply' }, commentRow(rep))),
        replyTo === c._id
          ? h('form', { className: 'comment-form reply-form', onSubmit: e => postReply(e, c._id) },
            h('input', { value: replyBody, onChange: e => setReplyBody(e.target.value), placeholder: 'Reply...' }),
            h('button', { className: 'btn btn-primary', type: 'submit' }, 'Reply'),
            h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => { setReplyTo(''); setReplyBody(''); } }, 'Cancel'))
          : h('button', { className: 'dl-btn reply-btn', onClick: () => { setReplyTo(c._id); setReplyBody(''); } }, 'Reply')))),
    h('form', { className: 'comment-form', onSubmit: post },
      h('input', { value: body, onChange: e => setBody(e.target.value), placeholder: 'Add class comment...' }),
      h('button', { className: 'btn btn-primary', type: 'submit' }, 'Post')));

  return h('div', { className: 'comments-launch card section-card' },
    h('button', { className: 'comments-trigger-row', onClick: () => setOpen(o => !o) },
      h('div', { className: 'comments-trigger-left' }, h(Users, { size: 18 }), h('span', { className: 'comments-trigger-label' }, count > 0 ? (count + ' class comment' + (count === 1 ? '' : 's')) : 'Class comments')),
      h(ChevronDown, { size: 16, style: { transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' } })),
    open && h('div', { className: 'comments-panel' }, thread));
}

// 1:1 student <-> teacher comments on an assignment.
function PrivateComments({ classworkId, isTeacher, roster }) {
  const meId = API.user ? API.user._id.toString() : '';
  const [items, setItems] = useState(null);
  const [body, setBody] = useState('');
  const [studentId, setStudentId] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const students = (roster || []).filter(r => r.student);
  function reload() {
    if (isTeacher && !studentId) { setItems([]); return; }
    const qs = isTeacher ? '?student=' + studentId : '';
    API.get(`/classwork/${classworkId}/private-comments${qs}`).then(r => setItems(r.items)).catch(() => setItems([]));
  }
  useEffect(reload, [classworkId, studentId]);
  async function post(e) {
    e.preventDefault(); const input = e.currentTarget && e.currentTarget.querySelector('input'); const text = input ? input.value : body;
    if (!text.trim()) return;
    try {
      await API.post(`/classwork/${classworkId}/private-comments`, { body: text.trim(), ...(isTeacher ? { student: studentId } : {}) });
      setBody(''); if (input) input.value = ''; reload();
    } catch (ex) { notify(ex.message); }
  }
  function deletePost(post) {
    openConfirm({
      title: 'Delete this comment?', lines: ['It disappears for everyone in the class.'], confirmLabel: 'Delete', danger: true,
      onConfirm: async () => { try { await API.del('/comments/' + post._id); notify('Comment deleted'); load(); } catch (err) { notify(err.message); } },
    });
  }
  const canDeletePost = p => isTeacher || String((p.author && p.author._id) || '') === String((API.user && API.user._id) || '');
  async function postReply(e, parentId) {
    e.preventDefault(); const input = e.currentTarget && e.currentTarget.querySelector('input'); const text = input ? input.value : replyBody;
    if (!text.trim()) return;
    try {
      await API.post(`/classwork/${classworkId}/private-comments`, { body: text.trim(), parent: parentId, ...(isTeacher ? { student: studentId } : {}) });
      setReplyBody(''); setReplyTo(''); reload();
    } catch (ex) { notify(ex.message); }
  }
  function deletePrivate(id) {
    openConfirm({
      title: 'Delete this comment?', lines: ['It disappears for both of you.'], confirmLabel: 'Delete', danger: true,
      onConfirm: async () => { try { await API.del('/comments/' + id); notify('Comment deleted'); reload(); } catch (ex) { notify(ex.message); } },
    });
  }
  function commentRow(c) {
    const canDelete = String((c.author && c.author._id) || '') === meId || isTeacher;
    return h('div', { className: 'comment' },
      h(Avatar, { name: (c.author && c.author.name) || 'A', size: 'sm' }),
      h('div', { className: 'comment-main' },
        h('div', { className: 'comment-head' },
          h('strong', null, (c.author && c.author.name) || 'Someone'),
          h('time', null, fmtDate(c.createdAt)),
          canDelete && h('button', { className: 'dl-btn', onClick: () => deletePrivate(c._id) }, 'Delete')),
        h('p', null, c.body)));
  }
  return h('div', { className: 'card section-card comments-card' },
    h('div', { className: 'comments-head' }, h(User, { size: 17 }), h('h2', null, 'Private comments')),
    isTeacher && h(MenuSelect, {
      value: studentId, className: 'pc-select', placeholder: 'Choose a student...', searchable: true, menuWidth: 260,
      onChange: v => setStudentId(v),
      options: students.map(r => ({ value: r.student._id, label: r.student.name })),
    }),
    isTeacher && !studentId
      ? h('p', { className: 'muted' }, 'Select a student to read or write private comments.')
      : items === null ? h(Loading, null) : items.length === 0 ? h('p', { className: 'muted' }, 'No private comments yet.')
        : h('div', { className: 'comment-thread' }, items.filter(c => !c.parent).map(c => h('div', { key: c._id, className: 'comment-block' },
          commentRow(c),
          items.filter(x => String(x.parent) === String(c._id)).map(rep => h('div', { key: rep._id, className: 'comment reply' }, commentRow(rep))),
          replyTo === c._id
            ? h('form', { className: 'comment-form reply-form', onSubmit: e => postReply(e, c._id) },
              h('input', { value: replyBody, onChange: e => setReplyBody(e.target.value), placeholder: 'Reply...' }),
              h('button', { className: 'btn btn-primary', type: 'submit' }, 'Reply'),
              h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => { setReplyTo(''); setReplyBody(''); } }, 'Cancel'))
            : h('button', { className: 'dl-btn reply-btn', onClick: () => { setReplyTo(c._id); setReplyBody(''); } }, 'Reply')))),
    (!isTeacher || studentId) && h('form', { className: 'comment-form', onSubmit: post },
      h('input', { value: body, onChange: e => setBody(e.target.value), placeholder: 'Add a private comment...' }),
      h('button', { className: 'btn btn-primary', type: 'submit' }, 'Post')));
}

function GroupsBlock({ klass, members, reload }) {
  const [groups, setGroups] = useState(null);
  const [name, setName] = useState('');
  const [checked, setChecked] = useState([]);
  const [q, setQ] = useState('');
  function load() {
    API.get(`/classes/${klass._id}/groups`).then(r => setGroups(r.items || [])).catch(() => setGroups([]));
  }
  useEffect(load, [klass._id]);
  const students = (members || []).filter(m => m.classRole === 'student');
  const shown = students.filter(m => !q.trim() || String(m.name || '').toLowerCase().includes(q.toLowerCase()));
  function toggleMember(id) { setChecked(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id])); }
  async function create(e) {
    e.preventDefault();
    if (!name.trim()) { notify('Give the group a name first'); return; }
    if (checked.length === 0) { notify('Select at least one student'); return; }
    try {
      await API.post(`/classes/${klass._id}/groups`, { name, members: checked });
      setName(''); setChecked([]); load(); notify('Group created');
      reload && reload();
    } catch (ex) { notify(ex.message); }
  }
  function remove(g) {
    openConfirm({
      title: 'Delete "' + g.name + '"?',
      lines: ['The students stay in the class - only the group is removed.'],
      confirmLabel: 'Delete group', danger: true,
      onConfirm: async () => {
        try { await API.del(`/classes/${klass._id}/groups/${g._id}`); load(); notify('Group removed'); } catch (ex) { notify(ex.message); }
      },
    });
  }
  return h('div', { className: 'card section-card groups-block' },
    h(SectionTitle, { title: 'Groups', action: 'Refresh', onAction: load }),
    h('p', { className: 'muted' }, 'Group students to organize projects, small groups, and group assignments.'),
    groups === null ? h(Loading, null) : groups.length === 0 ? h('p', { className: 'muted' }, 'No groups yet.')
      : h('div', { className: 'group-list' }, groups.map(g => h('div', { key: g._id, className: 'group-card' },
        h('div', { className: 'group-head' },
          h('strong', null, g.name),
          h('span', { className: 'pill pill-active' }, (g.members || []).length + ' members'),
          h('button', { className: 'dl-btn', onClick: () => remove(g) }, 'Delete')),
        h('div', { className: 'group-members' },
          (g.members || []).map(m => h('span', { key: String(m._id || m), className: 'attachment-chip' }, m.name || 'Student')),
          (!g.members || g.members.length === 0) && h('span', { className: 'muted' }, 'No members'))))),
    h('form', { onSubmit: create, className: 'group-create' },
      h('div', { className: 'group-create-top' },
        h('input', { value: name, onChange: e => setName(e.target.value), placeholder: 'Group name' }),
        h('button', { className: 'btn btn-primary', type: 'submit' }, 'Create group')),
      students.length > 0 && h(Fragment, null,
        h('div', { className: 'group-pick-head' },
          h('span', { className: 'muted' }, checked.length + ' selected'),
          h('div', { className: 'search-box' }, h(Search, { size: 14 }), h('input', { value: q, onChange: e => setQ(e.target.value), placeholder: 'Find students...' })),
          h('button', {
            type: 'button', className: 'dl-btn',
            onClick: () => setChecked(checked.length === shown.length ? [] : shown.map(m => String(m.userId))),
          }, checked.length === shown.length ? 'Clear' : 'Select all')),
        h('div', { className: 'group-pick-list' }, shown.map(m => h('label', { key: m.userId, className: 'group-pick-item' + (checked.includes(String(m.userId)) ? ' checked' : '') },
          h('input', { type: 'checkbox', checked: checked.includes(String(m.userId)), onChange: () => toggleMember(String(m.userId)) }),
          m.name))))));
}

function SubmissionRow({ r, cwId, pointsPossible = 0, onGraded, focus = false, commentBank = [] }) {
  const st = r.student || {};
  const sid = (r.submission && r.submission._id);
  const [points, setPoints] = useState(r.points !== undefined && r.points !== null ? String(r.points) : '');
  const [feedback, setFeedback] = useState((r.submission && r.submission.grade && r.submission.grade.feedback) || '');
  const [editing, setEditing] = useState(!!(focus && r.status === 'returned'));
  async function ret() {
    if (!sid) { notify('No submission yet'); return; }
    try {
      await API.post(`/submissions/${sid}/return`, { points: points === '' ? undefined : Number(points), feedback });
      notify('Returned'); onGraded();
    } catch (e) { notify(e.message); }
  }
  async function markMissing() { if (!sid) { notify('No submission record yet.'); return; } try { await API.post(`/submissions/${sid}/missing`, {}); notify('Marked missing'); onGraded(); } catch (e) { notify(e.message); } }
  async function markExcused() { if (!sid) { notify('No submission record yet.'); return; } try { await API.post(`/submissions/${sid}/excused`, {}); notify('Marked excused'); onGraded(); } catch (e) { notify(e.message); } }

  const statusTone = r.status === 'returned' ? 'pill-archived' : r.status === 'submitted' ? 'pill-active' : r.status === 'missing' ? 'pill-trashed' : 'pill-inactive';
  const statusNames = { assigned: 'Not turned in', submitted: 'Turned in', returned: 'Graded', missing: 'Missing', excused: 'Excused', reclaimed: 'Reopened', complete: 'Done' };
  const graded = r.status === 'returned';
  const savedGrade = (r.submission && r.submission.grade) || {};
  return h('div', { className: 'sub-row' + (graded ? ' sub-row-graded' : '') + (focus ? ' sub-row-focus' : ''), id: 'sub-' + String(st._id || '') },
    h('div', { className: 'sub-head' },
      h(Avatar, { name: st.name || 'Student', size: 'sm' }),
      h('div', { className: 'grow' },
        h('strong', null, st.name || 'Student'),
        h('span', null, r.submission && r.submission.submittedAt ? 'Submitted ' + fmtDate(r.submission.submittedAt) : 'No submission yet')),
      h('div', { className: 'sub-pills' },
        graded && savedGrade.points !== undefined && h('span', { className: 'pill pill-active' }, savedGrade.points + ' / ' + (pointsPossible || savedGrade.pointsPossible || 0)),
        h('span', { className: 'pill ' + statusTone }, statusNames[r.status] || r.status),
        r.late && h('span', { className: 'pill pill-late' }, 'Late'))),
    r.submission && r.submission.text && h('p', { className: 'sub-text' }, r.submission.text.slice(0, 300)),
    r.submission && r.submission.files && r.submission.files.length > 0 && h('div', { className: 'sub-files' }, r.submission.files.map(f => h(FileRow, { key: f._id, m: { ...f, upload: f.upload } }))),
    sid && graded && !editing
      ? h('div', { className: 'sub-returned' },
        h('span', { className: 'muted' }, savedGrade.feedback || 'No feedback written'),
        h('button', { className: 'dl-btn', onClick: () => setEditing(true) }, 'Edit grade'))
      : sid
        ? h('div', { className: 'sub-grade' },
          h('div', { className: 'sub-grade-row' },
            h('label', { className: 'sub-points' },
              h('span', null, 'Points' + (pointsPossible ? ' / ' + pointsPossible : '')),
              h('input', { type: 'number', value: points, onChange: e => setPoints(e.target.value), placeholder: '0' })),
            h('div', { className: 'sub-actions' },
              h('button', { className: 'btn btn-primary', onClick: ret }, graded ? 'Save & return again' : 'Grade & return'),
              h('button', { className: 'dl-btn', onClick: markMissing }, 'Missing'),
              h('button', { className: 'dl-btn', onClick: markExcused }, 'Excused'))),
          commentBank.length > 0 && h(MenuSelect, {
            value: '', className: 'saved-comment-pick', placeholder: 'Insert a saved comment...', menuWidth: 280, searchable: commentBank.length > 5,
            onChange: v => { const c = commentBank[Number(v)]; if (c && c.text) setFeedback(f => (f ? f + ' ' : '') + c.text); },
            options: commentBank.map((c, idx) => ({ value: idx, label: (c.label ? c.label + ': ' : '') + String(c.text || '').slice(0, 70) })),
          }),
          h('textarea', { className: 'sub-feedback', value: feedback, onChange: e => setFeedback(e.target.value), rows: 2, placeholder: 'Feedback for the student...' }),
          editing && h('button', { className: 'dl-btn', onClick: () => setEditing(false) }, 'Close editor'))
        : h('p', { className: 'muted' }, 'No submission yet.'));
}


// ---------- file row ----------
// Friendly file-type label instead of a raw MIME string.
function fileKindLabel(mime, name) {
  const m = String(mime || '');
  const ext = (String(name || '').split('.').pop() || '').toLowerCase();
  if (m.includes('wordprocessingml') || ext === 'doc' || ext === 'docx') return 'Word document';
  if (m.includes('spreadsheetml') || ext === 'xls' || ext === 'xlsx') return 'Spreadsheet';
  if (m.includes('presentationml') || ext === 'ppt' || ext === 'pptx') return 'Presentation';
  if (m === 'application/pdf' || ext === 'pdf') return 'PDF';
  if (m.startsWith('image/')) return 'Image';
  if (m.startsWith('video/')) return 'Video';
  if (m.startsWith('audio/')) return 'Audio';
  if (m === 'text/plain' || ext === 'txt') return 'Text file';
  if (m === 'text/csv' || ext === 'csv') return 'CSV file';
  if (m.includes('zip') || ext === 'zip') return 'ZIP archive';
  if (m === 'application/json' || ext === 'json') return 'JSON file';
  return ext ? ext.toUpperCase() + ' file' : 'File';
}

// Google-Classroom-style file card: filename + type on the left, live page
// thumbnail on the right, with inline Open, Download and offline copy actions.
function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function saveOfflineFile(uploadId, meta = {}) {
  if (typeof OfflineFiles === 'undefined') throw new Error('Offline storage is not supported in this browser.');
  await OfflineFiles.saveFromServer(uploadId, meta);
  state.offlineFiles = { ...state.offlineFiles, [String(uploadId)]: { uploadId: String(uploadId), name: meta.name || 'File', savedAt: Date.now() } };
  schedule(true);
}
async function removeOfflineFile(uploadId) {
  if (typeof OfflineFiles !== 'undefined') await OfflineFiles.remove(uploadId);
  const next = { ...state.offlineFiles };
  delete next[String(uploadId)];
  state.offlineFiles = next;
  schedule(true);
}
function downloadFile(uploadId, meta = {}) {
  API.download('/files/' + uploadId + '/download', meta.name || 'File')
    .then(() => saveOfflineFile(uploadId, meta).catch(() => {}))
    .catch(e => notify(e.message));
}
function toggleOfflineFile(uploadId, meta = {}) {
  if (state.offlineFiles[String(uploadId)]) {
    removeOfflineFile(uploadId).then(() => notify('Removed offline copy')).catch(e => notify(e.message));
  } else {
    saveOfflineFile(uploadId, meta)
      .then(() => notify('Available offline - you can open it without internet'))
      .catch(e => notify(e.message));
  }
}

// Best-effort DOCX text extraction in the browser (for files not uploaded yet).
async function extractLocalDocxText(file) {
  try {
    const u8 = new Uint8Array(await file.arrayBuffer());
    const needle = new TextEncoder().encode('word/document.xml');
    for (let i = 0; i <= u8.length - needle.length; i++) {
      let hit = true;
      for (let k = 0; k < needle.length; k++) if (u8[i + k] !== needle[k]) { hit = false; break; }
      if (!hit) continue;
      let header = -1;
      for (let j = i; j >= Math.max(0, i - 65535); j--) {
        if (u8[j] === 0x50 && u8[j + 1] === 0x4b && u8[j + 2] === 0x03 && u8[j + 3] === 0x04) { header = j; break; }
      }
      if (header < 0 || header + 30 > u8.length) continue;
      const dv = new DataView(u8.buffer, u8.byteOffset + header);
      const method = dv.getUint16(8, true);
      const compSize = dv.getUint32(18, true);
      const nameLen = dv.getUint16(26, true);
      const extraLen = dv.getUint16(28, true);
      const start = header + 30 + nameLen + extraLen;
      if (start >= u8.length) continue;
      const raw = u8.subarray(start, compSize > 0 ? start + compSize : u8.length);
      let xml = '';
      if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        xml = await new Response(new Blob([raw]).stream().pipeThrough(ds)).text();
      } else if (method === 0) {
        xml = new TextDecoder().decode(raw);
      }
      if (xml) {
        return xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ' ')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
          .replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
      }
    }
  } catch {}
  return '';
}

async function localFileText(file) {
  const ext = (String(file.name || '').split('.').pop() || '').toLowerCase();
  if (ext === 'docx') return extractLocalDocxText(file);
  if (String(file.type || '').startsWith('text/') || ['txt', 'md', 'csv', 'json', 'js', 'py', 'html', 'css', 'xml', 'log', 'yaml', 'yml', 'sql'].includes(ext)) {
    return file.text();
  }
  return '';
}

function writeTextToWindow(w, name, text) {
  if (!w) return;
  w.document.open();
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + escHtml(name) + '</title>'
    + '<style>body{font-family:Arial,sans-serif;max-width:880px;margin:36px auto;padding:0 24px;color:#1e2b2b;line-height:1.7}'
    + 'h2{font-size:17px;margin:0 0 18px;padding-bottom:10px;border-bottom:1px solid #dbe4e2}'
    + 'pre{white-space:pre-wrap;font:inherit;margin:0}</style></head><body><h2>' + escHtml(name) + '</h2><pre>'
    + escHtml(text || 'No text could be extracted from this file. Download it to open on your device.') + '</pre></body></html>');
  w.document.close();
}

async function openFileInNewTab(fp, preloadedText = '') {
  const isImage = String(fp.mimeType || '').startsWith('image/');
  const isPdf = String(fp.mimeType || '').includes('pdf') || /\.pdf$/i.test(fp.name || '');
  if (fp.localFile) {
    if (isImage || isPdf) { window.open(URL.createObjectURL(fp.localFile), '_blank', 'noopener'); return; }
    const text = preloadedText || await localFileText(fp.localFile);
    const w = window.open('', '_blank');
    writeTextToWindow(w, fp.name, text);
    return;
  }
  let rec = null;
  try { rec = typeof OfflineFiles !== 'undefined' ? await OfflineFiles.get(fp.uploadId) : null; } catch {}
  if (rec && rec.blob) {
    if (isImage || isPdf) { window.open(URL.createObjectURL(rec.blob), '_blank', 'noopener'); return; }
    const text = preloadedText || rec.text || (String(rec.mimeType || '').startsWith('text/') ? await rec.blob.text().catch(() => '') : '');
    const w = window.open('', '_blank');
    writeTextToWindow(w, fp.name, text);
    return;
  }
  if (!navigator.onLine) { notify('Save this file for offline use while connected first.'); return; }
  if (isImage || isPdf) { window.open('/api/files/' + fp.uploadId + '/view', '_blank', 'noopener'); return; }
  if (preloadedText) { const w = window.open('', '_blank'); writeTextToWindow(w, fp.name, preloadedText); return; }
  const w = window.open('', '_blank');
  try {
    const r = await API.get('/files/' + fp.uploadId + '/text');
    writeTextToWindow(w, fp.name, r.text || '');
  } catch {
    if (w) w.location.href = '/api/files/' + fp.uploadId + '/download';
  }
}

function downloadLocalFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = file.name || 'File';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const pendingThumbCache = new Map();
function localThumbDataUrl(file) {
  const key = file.name + ':' + file.size + ':' + (file.lastModified || 0);
  if (pendingThumbCache.has(key)) return pendingThumbCache.get(key);
  if (String(file.type || '').startsWith('image/')) {
    const url = URL.createObjectURL(file);
    pendingThumbCache.set(key, url);
    return url;
  }
  const ext = (String(file.name || '').split('.').pop() || 'FILE').toUpperCase().slice(0, 6);
  const color = ext === 'PDF' ? '#d94736' : (ext === 'DOC' || ext === 'DOCX') ? '#2f6fb0'
    : String(file.type || '').startsWith('image/') ? '#338f83' : '#3a8677';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="200" viewBox="0 0 160 200">`
    + `<rect x="5" y="5" width="150" height="190" rx="9" fill="#fff" stroke="#dbe4e2"/>`
    + `<path d="M14 5h132a9 9 0 0 1 9 9v15H5v-15a9 9 0 0 1 9-9Z" fill="${color}"/>`
    + `<text x="16" y="24" font-family="Arial,sans-serif" font-size="9" font-weight="700" fill="#fff">${escHtml(ext)}</text>`
    + Array.from({ length: 6 }, (_, i) => `<rect x="16" y="${43 + i * 17}" width="${i % 2 ? 94 : 126}" height="6" rx="3" fill="#e4ebe9"/>`).join('')
    + `</svg>`;
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  pendingThumbCache.set(key, url);
  return url;
}

function FileCard({ m, subtitle, onRemove, compact, clean }) {
  const uploadedId = m.upload && (m.upload._id || m.upload);
  const localFile = m.localFile || null;
  const uploadId = uploadedId || '';
  const name = m.name || (localFile && localFile.name) || 'File';
  const mimeType = m.mimeType || (localFile && localFile.type) || '';
  const size = m.size || (localFile && localFile.size) || 0;
  const isImage = String(mimeType).startsWith('image/');
  const thumbSrc = localFile
    ? localThumbDataUrl(localFile)
    : (uploadId ? '/api/files/' + uploadId + (isImage ? '/view' : '/thumb') : '');
  const offlineReady = !!(uploadId && state.offlineFiles[String(uploadId)]);
  const openViewer = () => localFile ? openLocalFilePreview(localFile) : (uploadId ? openFilePreview(uploadId, m) : (m.url && window.open(m.url, '_blank', 'noopener')));
  return h('div', { className: 'file-card' + (compact ? ' compact' : '') + (clean ? ' clean' : '') },
    h('button', { type: 'button', className: 'file-card-main', onClick: openViewer },
      h('div', { className: 'file-card-info' },
        h('span', { className: 'file-card-name' }, name),
        h('span', { className: 'file-card-meta' }, [subtitle, fileKindLabel(mimeType, name), size ? fmtBytes(size) : '', offlineReady ? 'Offline ready' : ''].filter(Boolean).join(' · '))),
      h('div', { className: 'file-card-thumb' },
        thumbSrc ? h('img', { src: thumbSrc, alt: '' }) : h(FileText, { size: 28 }))),
    !clean && h('div', { className: 'file-card-actions' },
      (uploadId || localFile) && h('button', {
        type: 'button', className: 'fc-btn', title: 'Download to your device',
        onClick: () => localFile ? downloadLocalFile(localFile) : downloadFile(uploadId, m),
      }, h(Download, { size: 13 }), compact ? 'Save' : 'Download'),
      uploadId && h('button', {
        type: 'button', className: 'fc-btn' + (offlineReady ? ' offline-ready' : ''),
        title: offlineReady ? 'Available offline - click to remove offline copy' : 'Keep this file available offline inside the app',
        onClick: () => toggleOfflineFile(uploadId, m),
      }, offlineReady ? h(Check, { size: 13 }) : h(ShieldCheck, { size: 13 }), offlineReady ? 'Offline ready' : (compact ? 'Offline' : 'Keep offline')),
      onRemove && h('button', { type: 'button', className: 'fc-btn fc-remove', title: 'Remove', onClick: onRemove }, h(X, { size: 13 }), ' Remove')));
}
function FileRow(props) { return h(FileCard, props); }

function openFilePreview(uploadId, meta = {}) {
  state.filePreview = { uploadId, name: meta.name || 'File', mimeType: meta.mimeType || '', size: meta.size || 0 };
  schedule(true);
}
function openLocalFilePreview(file) {
  state.filePreview = { localFile: file, name: file.name || 'File', mimeType: file.type || '', size: file.size || 0 };
  schedule(true);
}

// Full-screen Google-Drive-style viewer; uses the offline copy when available.
function FilePreviewModal() {
  const fp = state.filePreview;
  if (!fp) return null;
  const [blobUrl, setBlobUrl] = useState('');
  const [docText, setDocText] = useState('');
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [missingOffline, setMissingOffline] = useState(false);
  const [zoom, setZoom] = useState(100);
  const isImage = String(fp.mimeType || '').startsWith('image/');
  const isPdf = String(fp.mimeType || '').includes('pdf') || /\.pdf$/i.test(fp.name || '');
  const ext = (String(fp.name).split('.').pop() || 'FILE').toUpperCase().slice(0, 6);
  const badgeClass = ext === 'PDF' ? ' pdf' : (ext === 'DOC' || ext === 'DOCX') ? ' docx' : '';

  useEffect(() => {
    let createdUrl = '';
    let alive = true;
    setBlobUrl(''); setDocText(''); setLoading(true); setMissingOffline(false); setZoom(100);
    (async () => {
      if (fp.localFile) {
        createdUrl = URL.createObjectURL(fp.localFile);
        if (!alive) return;
        setOffline(false);
        if (isImage || isPdf) setBlobUrl(createdUrl);
        else setDocText(await localFileText(fp.localFile));
        setLoading(false);
        return;
      }
      let rec = null;
      try { rec = typeof OfflineFiles !== 'undefined' ? await OfflineFiles.get(fp.uploadId) : null; } catch {}
      if (rec && rec.blob) {
        if (!alive) return;
        createdUrl = URL.createObjectURL(rec.blob);
        setBlobUrl(createdUrl); setOffline(true);
        if (!isImage && !isPdf) {
          setDocText(rec.text || (String(rec.mimeType || '').startsWith('text/') ? await rec.blob.text().catch(() => '') : ''));
        }
        setLoading(false);
        return;
      }
      if (!alive) return;
      setOffline(false);
      if (!navigator.onLine) { setMissingOffline(true); setLoading(false); return; }
      if (!isImage && !isPdf) {
        try { const r = await API.get('/files/' + fp.uploadId + '/text'); if (alive) setDocText(r.text || ''); } catch {}
      }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; if (createdUrl) URL.revokeObjectURL(createdUrl); };
  }, [fp.uploadId, fp.localFile]);

  const close = () => { state.filePreview = null; schedule(true); };
  const srcUrl = blobUrl || (fp.uploadId ? '/api/files/' + fp.uploadId + '/view' : '');
  const thumbUrl = blobUrl || (fp.uploadId ? '/api/files/' + fp.uploadId + '/thumb' : localThumbDataUrl(fp.localFile));
  const offlineReady = offline || !!(fp.uploadId && state.offlineFiles[String(fp.uploadId)]);
  return h('div', { className: 'fp-scrim', onClick: close },
    h('div', { className: 'fp-modal', onClick: e => e.stopPropagation() },
      h('div', { className: 'fp-topbar' },
        h('span', { className: 'fp-ext-badge' + badgeClass }, ext),
        h('div', { className: 'grow' },
          h('strong', null, fp.name),
          h('span', { className: 'muted' }, [fileKindLabel(fp.mimeType, fp.name), fp.size ? fmtBytes(fp.size) : '', offlineReady ? 'Offline ready' : ''].filter(Boolean).join(' · '))),
        h('button', { className: 'fp-btn', onClick: () => openFileInNewTab(fp, docText) }, h(Eye, { size: 14 }), ' Open in new tab'),
        h('button', { className: 'fp-btn', onClick: () => fp.localFile ? downloadLocalFile(fp.localFile) : downloadFile(fp.uploadId, fp) }, h(Download, { size: 14 }), ' Download'),
        !fp.localFile && h('button', {
          className: 'fp-btn' + (offlineReady ? ' active' : ''),
          onClick: () => toggleOfflineFile(fp.uploadId, fp),
        }, offlineReady ? h(Check, { size: 14 }) : h(ShieldCheck, { size: 14 }), offlineReady ? 'Offline ready' : 'Keep offline'),
        h('button', { className: 'fp-close', title: 'Close', onClick: close }, h(X, { size: 18 }))),
      !isPdf && h('div', { className: 'fp-toolbar' },
        h('span', { className: 'fp-page-info' }, 'Page', h('b', null, '1'), '/ 1'),
        h('button', { className: 'fp-tool-btn', title: 'Print', onClick: () => window.print() }, 'Print'),
        h('span', { className: 'fp-spacer' }),
        h('button', { className: 'fp-tool-btn', title: 'Zoom out', onClick: () => setZoom(z => Math.max(60, z - 10)) }, '−'),
        h('span', { className: 'fp-zoom-label' }, zoom + '%'),
        h('button', { className: 'fp-tool-btn', title: 'Zoom in', onClick: () => setZoom(z => Math.min(160, z + 10)) }, '+')),
      h('div', { className: 'fp-viewer' },
        h('aside', { className: 'fp-sidebar' },
          h('div', { className: 'fp-side-thumb' }, h('img', { src: thumbUrl, alt: '' })),
          h('span', { className: 'fp-side-label' }, '1')),
        h('div', { className: 'fp-stage' },
          missingOffline
            ? h('div', { className: 'fp-fallback' },
                h(ShieldCheck, { size: 34 }),
                h('h3', null, 'Not available offline'),
                h('p', { className: 'muted' }, 'This file was not saved for offline use. Connect to the internet and click "Keep offline" on the file card, then you can open it anytime.'),
                h('button', { className: 'btn btn-primary', onClick: close }, 'Close'))
            : isImage ? h('img', { className: 'fp-img', src: srcUrl, alt: fp.name, style: { maxWidth: (90 * zoom / 100) + '%' } })
              : isPdf ? h('iframe', { className: 'fp-frame', src: srcUrl, title: fp.name })
                : loading ? h(Loading, null)
                  : docText ? h('div', { className: 'fp-page', style: { width: Math.round(820 * zoom / 100) + 'px', fontSize: (14 * zoom / 100) + 'px' } },
                      h('div', { className: 'fp-page-text' }, docText))
                    : h('div', { className: 'fp-fallback' },
                        h('img', { className: 'fp-thumb-big', src: thumbUrl, alt: '' }),
                        h('p', { className: 'muted' }, 'Inline preview is not available for this format. Download it to open on your device.'),
                        h('button', { className: 'btn btn-primary', onClick: () => fp.localFile ? downloadLocalFile(fp.localFile) : downloadFile(fp.uploadId, fp) }, h(Download, { size: 14 }), ' Download'))))));
}

// ---------- Gradebook ----------
function GradebookScreen(opts = {}) {
  const isTeacher = API.user && API.user.role !== 'student';
  const [classId, setClassId] = useState(opts.classId || null);
  const [classes, setClasses] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { if (!opts.embedded) API.get('/classes').then(r => setClasses(r.items || [])).catch(() => setClasses([])); }, []);
  // Auto-select the first class so the page never sits on a spinner.
  useEffect(() => { if (!opts.embedded && !classId && classes && classes.length > 0) setClassId(classes[0]._id); }, [classes]);
  useEffect(() => {
    if (!classId) return;
    setLoading(true); setErr('');
    API.get(`/classes/${classId}/gradebook`)
      .then(setData)
      .catch(e => { setErr(e.message); setData(null); })
      .finally(() => setLoading(false));
  }, [classId]);
  const cid = opts.embedded ? opts.classId : classId;

  const toolbar = !opts.embedded && h('div', { className: 'gradebook-toolbar' },
    h(MenuSelect, {
      value: classId || '', className: 'gradebook-select', menuWidth: 240,
      placeholder: classes === null ? 'Loading classes...' : classes.length === 0 ? 'No classes' : 'Choose a class',
      onChange: v => setClassId(v),
      options: (classes || []).map(c => ({ value: c._id, label: c.title })),
    }),
    cid && isTeacher && h('div', { className: 'search-box' }, h(Search, { size: 15 }), h('input', { autocomplete: 'off', 'data-no-autofill': 'true', name: 'search', value: q, onChange: e => setQ(e.target.value), placeholder: 'Find a student...' })),
    cid && isTeacher && h('button', { className: 'dl-btn', onClick: () => API.download(`/classes/${cid}/gradebook.pdf`, 'gradebook.pdf').catch(e => notify(e.message)) }, h(Download, { size: 14 }), ' Download PDF'));

  let body;
  if (!cid) {
    body = classes === null ? h(Loading, null)
      : classes.length === 0 ? h(Empty, { title: 'No classes yet', body: 'Join or create a class to see grades here.', onClick: () => go('classes'), label: 'Go to classes' })
      : h(Loading, null);
  } else if (loading) body = h(Loading, null);
  else if (err) body = h(Err, { msg: err });
  else if (!data) body = h(Loading, null);
  else body = GradebookTable({ ...data, rows: (data.rows || []).filter(r => !q || (r.student.name || '').toLowerCase().includes(q.toLowerCase())) }, isTeacher, cid);

  return h('div', { className: 'screen-stack' }, toolbar, body);
}

function GradebookTable(data, isTeacher = true, classId = null) {
  const cws = data.classwork || [];
  const allRows = data.rows || [];
  const [sortBy, setSortBy] = useState('name');
  const [filterBy, setFilterBy] = useState('all');
  if (cws.length === 0) return h('div', { className: 'card section-card' }, h('p', { className: 'muted' }, 'No graded work in this class yet. Assignments appear here once posted.'));

  // Students get a friendly per-assignment list instead of the teacher matrix.
  if (!isTeacher) {
    const row = allRows[0];
    const missingCount = row ? row.cells.filter(c => c.status === 'missing' && !c.excused).length : 0;
    return h('div', { className: 'screen-stack my-grades' },
      h('div', { className: 'gb-stats' },
        h('div', { className: 'gb-stat' }, h('strong', null, row && row.percent !== null ? row.percent + '%' : '·'), h('span', null, 'Overall')),
        h('div', { className: 'gb-stat' }, h('strong', null, row ? row.earned + '/' + row.possibleCounted : '·'), h('span', null, 'Points')),
        h('div', { className: 'gb-stat' }, h('strong', null, missingCount), h('span', null, 'Missing'))),
      !row ? h('p', { className: 'muted' }, 'No grades yet.')
        : h('div', { className: 'card my-grades-list' }, cws.map((cw, i) => {
          const c = row.cells[i] || {};
          const graded = typeof c.points === 'number';
          const status = c.excused ? 'Excused' : c.status === 'missing' ? 'Missing' : graded ? 'Graded' : c.status === 'submitted' ? 'Turned in' : 'Not turned in';
          return h('button', { key: cw._id, type: 'button', className: 'my-grade-row', onClick: () => openClasswork(classId, cw._id) },
            h('div', { className: 'grow' },
              h('strong', null, cw.title),
              h('span', { className: 'muted' }, status)),
            h('div', { className: 'my-grade-score' },
              graded
                ? h(Fragment, null,
                  h('strong', null, c.points + ' / ' + c.pointsPossible),
                  c.pointsPossible > 0 && h('span', { className: 'grade-pill ' + (c.points / c.pointsPossible >= 0.9 ? 'good' : c.points / c.pointsPossible >= 0.7 ? 'ok' : 'low') }, Math.round((c.points / c.pointsPossible) * 100) + '%'))
                : h('span', { className: 'grade-pill ' + (c.status === 'missing' ? 'missing' : 'excused') }, status)));
        })));
  }

  const missingOf = r => r.cells.filter(c => c.status === 'missing' && !c.excused).length;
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
  else rows.sort((a, b) => (a.student.name || '').localeCompare(b.student.name || ''));

  const percents = allRows.map(r => r.percent).filter(p => p !== null && p !== undefined);
  const avg = percents.length ? Math.round((percents.reduce((a, b) => a + b, 0) / percents.length) * 10) / 10 : null;
  const missing = allRows.reduce((n, r) => n + missingOf(r), 0);
  const statusLabels = {
    assigned: 'Not turned in', draft: 'Draft', reclaimed: 'Reopened',
    submitted: 'Turned in', returned: 'Graded', missing: 'Missing',
    excused: 'Excused', complete: 'Done',
  };
  // Per-assignment average, so a hard test stands out from an easy one.
  const cellTone = c => (c.excused ? 'excused' : c.status === 'missing' ? 'missing' : typeof c.points === 'number' ? 'graded' : c.status === 'submitted' ? 'submitted' : '');

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'gb-stats' },
      isTeacher && h('div', { className: 'gb-stat' }, h('strong', null, avg !== null ? avg + '%' : '·'), h('span', null, 'Class average')),
      isTeacher && h('div', { className: 'gb-stat' }, h('strong', null, allRows.length), h('span', null, 'Students')),
      h('div', { className: 'gb-stat' }, h('strong', null, cws.length), h('span', null, 'Assignments')),
      h('div', { className: 'gb-stat' }, h('strong', null, missing), h('span', null, 'Missing'))),
    isTeacher && h('p', { className: 'gb-note muted' }, 'Total and % include graded work and past-due missing work. Turned-in and not-yet-due work is excluded until graded or marked missing.'),
    isTeacher && h('div', { className: 'gb-controls' },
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
      h('span', { className: 'muted' }, rows.length + ' of ' + allRows.length + ' students')),
    h('div', { className: 'card table-card' },
      h('div', { className: 'table-scroll gb-scroll' },
        h('table', { className: 'gradebook-table' },
          h('thead', null, h('tr', null,
            h('th', { className: 'gb-sticky' }, 'Student'),
            cws.map(c => h('th', { key: c._id, className: classId ? 'gb-cw-head' : '', title: classId ? 'Open ' + c.title : '', onClick: classId ? () => openClasswork(classId, c._id) : undefined }, c.title)),
            h('th', { title: 'Graded + past-due missing points' }, 'Total'),
            h('th', { title: 'Percent of graded + past-due missing points' }, '%'))),
          h('tbody', null, rows.map(r => h('tr', { key: r.student._id },
            h('td', { className: 'gb-sticky' }, h('strong', null, r.student.name)),
            r.cells.map((c, i) => {
              const label = statusLabels[c.status] || 'Not turned in';
              const detail = [
                classId ? 'Open ' + cws[i].title : null,
                c.dueAt ? 'Due ' + fmtDate(c.dueAt) : 'No due date',
                typeof c.points === 'number' ? `${c.points}/${c.pointsPossible}` : (c.status === 'submitted' ? 'Turned in - needs grading' : label),
              ].filter(Boolean).join(' · ');
              return h('td', {
                key: i,
                className: 'gb-cell gb-cell-' + (cellTone(c) || 'none') + (classId ? ' clickable' : ''),
                title: detail,
                onClick: classId ? () => { state.focusStudentId = String(r.student._id); openClasswork(classId, c.classworkId); } : undefined,
              },
                c.excused ? h('span', { className: 'grade-pill excused' }, 'Excused')
                  : typeof c.points === 'number' ? h('span', { className: 'gb-points' }, `${c.points}/${c.pointsPossible}`)
                    : c.status === 'missing' ? h('span', { className: 'grade-pill missing' }, 'Missing')
                      : c.status === 'submitted' ? h('span', { className: 'grade-pill ok' }, 'Turned in')
                        : c.status === 'returned' ? h('span', { className: 'grade-pill good' }, 'Graded')
                          : h('span', { className: 'grade-pill neutral' }, label),
                c.late && h('small', { className: 'gb-late' }, 'late'));
            }),
            h('td', null, `${r.earned}/${r.possibleCounted}`),
            h('td', null, h('span', { className: 'grade-pill ' + (r.percent === null ? '' : r.percent >= 90 ? 'good' : r.percent >= 70 ? 'ok' : 'low') }, r.percent !== null ? `${r.percent}%` : '·'), r.scaleLabel && h('span', { className: 'scale-label' }, r.scaleLabel)))))))));
}

// ---------- Attendance ----------
// Attendance status picker: a styled pill + menu.
// Read a natural-language prompt for requested question types/count, e.g.
// "generate 1 mcq and 1 true false question" -> total 2, both types.
function promptQuestionInfo(text) {
  const t = String(text || '');
  let mcq = 0, tf = 0;
  let remainder = t
    .replace(/\b(\d{1,2})\s*(?:x\s*)?(?:mcqs?|multiple[-\s]*(?:choice|select))(?:\s+questions?)?\b/gi, (_, n) => { mcq += Number(n) || 0; return ' '; })
    .replace(/\b(\d{1,2})\s*(?:x\s*)?(?:true\b[\s\/,&-]*(?:or|and)?[\s\/,&-]*\bfalse\b|t\s*\/\s*f|tf)(?:\s+questions?)?\b/gi, (_, n) => { tf += Number(n) || 0; return ' '; });
  const generic = remainder.match(/\b(\d{1,2})\s+(?:[a-z]+\s+){0,4}questions?\b/i);
  const genericTotal = generic ? Number(generic[1]) : 0;
  const typeTotal = mcq + tf;
  const total = Math.max(typeTotal, genericTotal) || 0;
  const hasMcq = /\bmcqs?\b|\bmultiple[-\s]*(?:choice|select)\b/i.test(t);
  const hasTf = /\btrue\b[\s\/,&-]*(?:or|and)?[\s\/,&-]*\bfalse\b|\bt\s*\/\s*f\b|\btf\b/i.test(t);
  const types = [];
  if (hasMcq) types.push('multiple_choice');
  if (hasTf) types.push('true_false');
  return { total, types, mcq, tf };
}

// Shared quiz question editor (used when creating a quiz and when editing one).
function QuizBuilder({ quiz, onChange }) {
  const q = quiz || { questions: [] };
  const questions = q.questions || [];
  const [genTopic, setGenTopic] = useState('');
  const [genText, setGenText] = useState('');
  const [genCount, setGenCount] = useState(0);
  const [genCountTouched, setGenCountTouched] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [genFile, setGenFile] = useState('');
  function set(patch) { onChange({ ...q, ...patch }); }
  function setQ(i, patch) { onChange({ ...q, questions: questions.map((x, j) => j === i ? { ...x, ...patch } : x) }); }
  function addQuestion() {
    onChange({ ...q, questions: [...questions, { prompt: '', type: 'multiple_choice', points: Number(q.defaultPoints) || 1, options: [{ text: '', correct: true }, { text: '', correct: false }] }] });
  }
  function removeQuestion(i) { onChange({ ...q, questions: questions.filter((_, j) => j !== i) }); }
  function setType(i, type) {
    if (type === 'true_false') {
      setQ(i, { type, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] });
    } else {
      const opts = questions[i].options || [];
      setQ(i, { type, options: opts.length >= 2 ? opts : [{ text: '', correct: true }, { text: '', correct: false }] });
    }
  }
  const addOption = (i) => setQ(i, { options: [...(questions[i].options || []), { text: '', correct: false }] });
  const removeOption = (i, oi) => setQ(i, { options: questions[i].options.filter((_, j) => j !== oi) });
  const setOption = (i, oi, patch) => setQ(i, { options: questions[i].options.map((o, j) => j === oi ? { ...o, ...patch } : o) });
  const setCorrect = (i, oi) => setQ(i, { options: questions[i].options.map((o, j) => ({ ...o, correct: j === oi })) });

  async function readFile(e) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { notify('Use a text/markdown file under 2 MB'); return; }
    try { setGenText(await f.text()); setGenFile(f.name); } catch { notify('Could not read that file'); }
  }
  async function generate() {
    if (!genTopic.trim() && !genText.trim()) { notify('Enter a topic or upload study text'); return; }
    setGenBusy(true);
    try {
      const r = await API.post('/quiz/generate', { topic: genTopic, text: genText, count: Number(genCount) || 0, points: 1 });
      const generated = (r.questions || []).map(x => {
        const type = x.type === 'true_false' ? 'true_false' : 'multiple_choice';
        let options = (x.options || []).map(o => ({ text: String(o.text || ''), correct: !!o.correct }));
        if (type === 'true_false') {
          const pick = options.find(o => o.correct);
          const isTrue = pick ? !/^false$/i.test(pick.text.trim()) : true;
          options = [{ text: 'True', correct: isTrue }, { text: 'False', correct: !isTrue }];
        }
        return { prompt: String(x.prompt || ''), type, points: Number(x.points) || 1, options };
      });
      if (!generated.length) throw new Error('No questions could be generated');
      onChange({ ...q, questions: [...questions, ...generated] });
      notify(r.warning || ('AI generated ' + generated.length + ' questions - review & edit answers'));
      schedule(true);
      setGenText(''); setGenFile('');
    } catch (ex) { notify(ex.message); } finally { setGenBusy(false); }
  }

  return h('div', { className: 'quiz-builder' },
    h('div', { className: 'qb-generator' },
      h('div', { className: 'qb-generator-head' },
        h('strong', null, 'Generate questions from a topic or file'),
        h('span', { className: 'muted' }, 'AI-powered - every question and correct answer is editable')),
      h('div', { className: 'qb-generator-row' },
        h('input', { value: genTopic, onInput: e => {
            const v = e.target.value; setGenTopic(v);
            if (!genCountTouched) {
              const info = promptQuestionInfo(v);
              setGenCount(info.total ? Math.max(1, Math.min(30, info.total)) : 0);
            }
          }, placeholder: 'Topic or prompt' }),
        h('input', { type: 'number', min: 0, max: 30, value: genCount, onInput: e => {
            const n = Math.max(0, Math.min(30, Math.floor(Number(e.target.value) || 0)));
            setGenCount(n); setGenCountTouched(n > 0);
          }, className: 'qb-gen-count', title: 'Number of questions (0 = auto from prompt)', 'aria-label': 'Number of questions (0 = auto from prompt)' }),
        h('label', { className: 'btn btn-secondary attach-btn' }, h(Upload, { size: 14 }), ' Upload notes',
          h('input', { type: 'file', accept: '.txt,.md,.csv', style: { display: 'none' }, onChange: readFile })),
        h('button', { type: 'button', className: 'btn btn-primary', onClick: generate, disabled: genBusy }, genBusy ? 'Generating...' : 'Generate')),
      genFile && h('div', { className: 'qb-gen-file' }, h(Paperclip, { size: 12 }), genFile,
        h('button', { type: 'button', className: 'dl-btn', onClick: () => { setGenFile(''); setGenText(''); } }, 'Clear'))),
    h('div', { className: 'quiz-builder-settings' },
      h('label', null, h('span', null, 'Time limit (minutes, 0 = none)'),
        h('input', { type: 'number', min: 0, value: q.timeLimitMinutes || 0, onInput: e => set({ timeLimitMinutes: Number(e.target.value) || 0 }) })),
      h('label', null, h('span', null, 'Questions per student (0 = all)'),
        h('input', { type: 'number', min: 0, value: q.questionCount || 0, onInput: e => set({ questionCount: Number(e.target.value) || 0 }) })),
      h('label', { className: 'check-row' }, h('input', { type: 'checkbox', checked: q.shuffleQuestions !== false, onChange: e => set({ shuffleQuestions: e.target.checked }) }), 'Different questions per student'),
      h('label', { className: 'check-row' }, h('input', { type: 'checkbox', checked: q.shuffleOptions !== false, onChange: e => set({ shuffleOptions: e.target.checked }) }), 'Shuffle answer options')),
    questions.map((question, qi) => h('div', { key: qi, className: 'qb-question' },
      h('div', { className: 'qb-head' },
        h('span', { className: 'quiz-num' }, String(qi + 1)),
        h('input', { className: 'qb-prompt', value: question.prompt || '', onInput: e => setQ(qi, { prompt: e.target.value }), placeholder: 'Question prompt' }),
        h(MenuSelect, {
          value: question.type === 'true_false' ? 'true_false' : 'multiple_choice', className: 'qb-type', menuWidth: 160, onChange: v => setType(qi, v),
          options: [{ value: 'multiple_choice', label: 'Multiple choice' }, { value: 'true_false', label: 'True/False' }],
        }),
        h('label', { className: 'qb-points' }, h('span', null, 'pts'),
          h('input', { type: 'number', min: 0, value: question.points || 0, onInput: e => setQ(qi, { points: Number(e.target.value) || 0 }) })),
        h('button', { type: 'button', className: 'dl-btn', onClick: () => removeQuestion(qi) }, 'Remove')),
      h('div', { className: 'qb-options' },
        (question.options || []).map((opt, oi) => h('div', { key: oi, className: 'qb-option' + (opt.correct ? ' correct' : '') },
          h('input', { className: 'grow', value: opt.text || '', onInput: e => setOption(qi, oi, { text: e.target.value }), placeholder: question.type === 'true_false' ? 'True / False' : 'Option text', disabled: question.type === 'true_false' }),
          h('button', {
            type: 'button', className: 'qb-correct-btn' + (opt.correct ? ' active' : ''),
            onClick: () => setCorrect(qi, oi), title: 'Mark this as the correct answer',
          }, opt.correct ? h(Check, { size: 13 }) : null, opt.correct ? ' Correct' : 'Mark correct'),
          (question.options || []).length > 2 && question.type !== 'true_false' && h('button', { type: 'button', className: 'dl-btn', onClick: () => removeOption(qi, oi) }, h(X, { size: 12 })))),
        question.type !== 'true_false' && h('button', { type: 'button', className: 'dl-btn qb-add-opt', onClick: () => addOption(qi) }, '+ Add option')))),
    h('button', { type: 'button', className: 'btn btn-secondary', onClick: addQuestion }, '+ Add question'));
}

function AttendanceStatus({ value, onChange }) {
  const dots = { present: '#287b69', absent: '#a54a35', late: '#987318', excused: '#8a8f98' };
  const options = [['present', 'Present'], ['absent', 'Absent'], ['late', 'Late'], ['excused', 'Excused']]
    .map(([v, label]) => ({ value: v, label, dot: dots[v] }));
  return h('div', { className: 'att-status-wrap att-' + value },
    h(MenuSelect, { value, options, onChange, className: 'att-select', menuWidth: 160 }));
}

function AttendanceTab({ k, isTeacher }) { return h(AttendanceScreen, { classId: k._id, isTeacher, embedded: true }); }
function AttendanceScreen(opts = {}) {
  const [classes, setClasses] = useState(null);
  const [classId, setClassId] = useState(opts.classId || null);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().slice(0, 10));
  const isTeacher = opts.isTeacher;
  useEffect(() => { if (!opts.embedded) API.get('/classes').then(r => setClasses(r.items || [])).catch(() => setClasses([])); }, []);
  // Auto-select the first class so the page never sits on a spinner.
  useEffect(() => { if (!opts.embedded && !classId && classes && classes.length > 0) setClassId(classes[0]._id); }, [classes]);
  const cid = opts.embedded ? opts.classId : classId;
  function loadSummary() {
    if (!cid) return;
    setLoading(true); setError('');
    API.get(`/attendance/classes/${cid}/summary`).then(r => { setSummary(r); setError(''); }).catch(e => { setSummary(null); setError(e.message || 'Could not load attendance.'); }).finally(() => setLoading(false));
  }
  useEffect(loadSummary, [cid]);

  let body = null;
  if (!cid) {
    body = classes === null ? h(Loading, null)
      : classes.length === 0 ? h(Empty, { title: 'No classes yet', body: 'Join or create a class to track attendance.', onClick: () => go('classes'), label: 'Go to classes' })
        : h(Loading, null);
  } else if (loading) body = h(Loading, null);
  else if (error) body = h(Err, { msg: error, onRetry: loadSummary });
  else if (!summary) body = h('p', { className: 'muted' }, 'Could not load attendance for this class.');
  else if (!isTeacher) {
    // Students see their own record only.
    const me = (summary.items || [])[0];
    body = h('div', { className: 'screen-stack' },
      me && h('div', { className: 'gb-stats attendance-stats' },
        h('div', { className: 'gb-stat' }, h('strong', null, me.present), h('span', null, 'Present')),
        h('div', { className: 'gb-stat' }, h('strong', null, me.absent), h('span', null, 'Absent')),
        h('div', { className: 'gb-stat' }, h('strong', null, me.late), h('span', null, 'Late')),
        h('div', { className: 'gb-stat' }, h('strong', null, me.excused), h('span', null, 'Excused')),
        h('div', { className: 'gb-stat attendance-rate-stat' }, h('strong', null, me.attendanceRate !== null ? me.attendanceRate + '%' : '—'), h('span', null, 'Your attendance rate'))),
      h('div', { className: 'card table-card' }, h('div', { className: 'table-scroll' },
        h('table', { className: 'attendance-summary-table' },
          h('thead', null, h('tr', null, h('th', null, 'Student'), h('th', null, 'Present'), h('th', null, 'Absent'), h('th', null, 'Late'), h('th', null, 'Excused'), h('th', null, 'Rate'))),
          h('tbody', null, (summary.items || []).map(s => h('tr', { key: s.student._id },
            h('td', { 'data-label': 'Student' }, h('strong', null, s.student.name)),
            h('td', { 'data-label': 'Present' }, s.present), h('td', { 'data-label': 'Absent' }, s.absent), h('td', { 'data-label': 'Late' }, s.late), h('td', { 'data-label': 'Excused' }, s.excused),
            h('td', { 'data-label': 'Rate' }, h('span', { className: 'grade-pill ' + (s.attendanceRate === null ? '' : s.attendanceRate >= 90 ? 'good' : s.attendanceRate >= 75 ? 'ok' : 'low') },
              s.attendanceRate !== null ? s.attendanceRate + '%' : '—')))))))));
  }

  return h('div', { className: 'screen-stack' },
    !opts.embedded && h('div', { className: 'gradebook-toolbar' },
      h(MenuSelect, {
        value: classId || '', className: 'gradebook-select', menuWidth: 240,
        placeholder: classes === null ? 'Loading classes...' : classes.length === 0 ? 'No classes' : 'Choose a class',
        onChange: v => setClassId(v),
        options: (classes || []).map(c => ({ value: c._id, label: c.title })),
      }),
      cid && h('button', { className: 'dl-btn', onClick: () => API.download(`/attendance/classes/${cid}/attendance.pdf`, 'attendance.pdf').catch(e => notify(e.message)) }, h(Download, { size: 14 }), ' Download PDF')),
    cid && isTeacher && h(AttendanceMarker, { classId: cid, onSaved: loadSummary, date: sessionDate, onDateChange: setSessionDate }),
    body);
}

function AttendanceMarker({ classId, onSaved, date, onDateChange }) {
  const [roster, setRoster] = useState([]);
  const [saving, setSaving] = useState(false);
  function load() { API.get(`/attendance/classes/${classId}/session?date=${date}`).then(r => setRoster(r.roster || [])).catch(() => setRoster([])); }
  useEffect(load, [classId, date]);
  function setStatus(studentId, status) { setRoster(rs => rs.map(r => (r.student._id === studentId ? { ...r, status } : r))); }
  function markAll(status) { setRoster(rs => rs.map(r => ({ ...r, status }))); }
  async function save() {
    setSaving(true);
    try {
      await API.post(`/attendance/classes/${classId}`, { sessionDate: date, records: roster.map(r => ({ student: r.student._id, status: r.status })) });
      notify('Attendance saved');
      onSaved && onSaved();
    } catch (e) { notify(e.message); } finally { setSaving(false); }
  }
  const counts = roster.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {});
  return h('div', { className: 'card section-card attendance-marker' },
    h('div', { className: 'att-head' },
      h('div', null, h('h2', null, 'Take attendance'), h('p', null, 'Mark each student for the selected day.')),
      h('input', { type: 'date', value: date, onChange: e => onDateChange(e.target.value) })),
    h('div', { className: 'att-quick' },
      h('span', { className: 'muted' }, `${counts.present || 0} present · ${counts.absent || 0} absent · ${counts.late || 0} late · ${counts.excused || 0} excused`),
      h('button', { className: 'dl-btn', onClick: () => markAll('present') }, 'Mark all present')),
    roster.length === 0 ? h('p', { className: 'muted' }, 'No students in this class yet.')
      : h('div', { className: 'att-list' }, roster.map(r => h('div', { className: 'att-row', key: r.student._id },
        h(Avatar, { name: r.student.name, size: 'sm' }),
        h('span', { className: 'grow' }, r.student.name),
        h(AttendanceStatus, { value: r.status, onChange: v => setStatus(r.student._id, v) })))),
    h('button', { className: 'btn btn-primary', style: { marginTop: '10px' }, onClick: save, disabled: saving || roster.length === 0 },
      saving ? 'Saving...' : 'Save attendance'));
}

// ---------- Analytics ----------
function AnalyticsTab({ id }) {
  const a = useAsync(() => API.get(`/classes/${id}/analytics`), [id]);
  const att = useAsync(() => API.get(`/attendance/classes/${id}/summary`), [id]);
  if (a.loading) return h(Loading, null);
  if (!a.data) return h(Err, { msg: a.error || 'No data', onRetry: a.reload });
  const s = a.data.summary || {};
  const per = a.data.perAssignment || [];
  const avg = s.classAveragePercent !== null && s.classAveragePercent !== undefined ? s.classAveragePercent : null;
  const subRate = s.submissionRate !== null && s.submissionRate !== undefined ? s.submissionRate : null;
  function meter(label, value, tone, note) {
    const pct = Math.max(0, Math.min(100, Number(value) || 0));
    return h('div', { className: 'an-meter' },
      h('div', { className: 'an-meter-top' }, h('span', null, label), h('strong', null, value !== null && value !== undefined ? value + '%' : '?')),
      h('div', { className: 'an-meter-track' }, h('div', { className: 'an-meter-fill ' + (tone || ''), style: { width: pct + '%' } })),
      note ? h('small', null, note) : null);
  }
  return h('div', { className: 'screen-stack analytics-screen' },
    h('div', { className: 'an-hero card' },
      h('div', { className: 'an-hero-copy' },
        h('span', { className: 'kicker' }, 'Class analytics'),
        h('h2', null, 'Performance overview'),
        h('p', null, 'Track grades, submissions, and attendance at a glance.')),
      h('div', { className: 'an-hero-stats' },
        h('div', { className: 'an-kpi' }, h('strong', null, avg !== null ? avg + '%' : '?'), h('span', null, 'Class average')),
        h('div', { className: 'an-kpi' }, h('strong', null, subRate !== null ? subRate + '%' : '?'), h('span', null, 'Submission rate')),
        h('div', { className: 'an-kpi' }, h('strong', null, String(s.students || 0)), h('span', null, 'Students')))),
    h('div', { className: 'an-grid' },
      h('div', { className: 'card section-card an-card' },
        h('div', { className: 'an-card-head' }, h('h3', null, 'Key rates'), h('span', { className: 'muted' }, per.length + ' assignments')),
        meter('Class average', avg, avg >= 75 ? 'good' : avg >= 50 ? 'ok' : 'low', 'Based on graded work'),
        meter('Submission rate', subRate, subRate >= 80 ? 'good' : subRate >= 50 ? 'ok' : 'low', 'Turned in vs assigned')),
      h('div', { className: 'card section-card an-card' },
        h('div', { className: 'an-card-head' }, h('h3', null, 'Assignment breakdown'), h('span', { className: 'muted' }, 'Latest work')),
        per.length === 0 ? h('p', { className: 'muted' }, 'No assignments yet.')
          : h('div', { className: 'an-bars' }, per.slice(0, 6).map(p => {
              const pct = p.assigned ? Math.round((p.turnedIn / p.assigned) * 100) : 0;
              return h('div', { className: 'an-bar-row', key: p.classworkId },
                h('div', { className: 'an-bar-label' }, h('strong', null, p.title), h('span', null, p.turnedIn + '/' + p.assigned + ' turned in')),
                h('div', { className: 'an-meter-track' }, h('div', { className: 'an-meter-fill ' + (pct >= 80 ? 'good' : pct >= 50 ? 'ok' : 'low'), style: { width: pct + '%' } })));
            })))),
    h('div', { className: 'card table-card an-table-card' },
      h('div', { className: 'an-card-head' }, h('h3', null, 'Assignments'), h('span', { className: 'muted' }, 'Detailed performance')),
      h('div', { className: 'table-scroll' },
        h('table', null, h('thead', null, h('tr', null, h('th', null, 'Assignment'), h('th', null, 'Turned in'), h('th', null, 'Missing'), h('th', null, 'Late'), h('th', null, 'Avg %'))),
          h('tbody', null, per.length ? per.map(p => h('tr', { key: p.classworkId },
            h('td', null, h('strong', null, p.title)),
            h('td', null, `${p.turnedIn}/${p.assigned}`),
            h('td', null, p.missing > 0 ? h('span', { className: 'grade-pill low' }, String(p.missing)) : '0'),
            h('td', null, p.late > 0 ? h('span', { className: 'grade-pill ok' }, String(p.late)) : '0'),
            h('td', null, p.averagePercent !== null ? h('span', { className: 'grade-pill ' + (p.averagePercent >= 75 ? 'good' : p.averagePercent >= 50 ? 'ok' : 'low') }, p.averagePercent + '%') : '?'))) : h('tr', null, h('td', { colspan: 5, className: 'muted' }, 'No assignments yet.')))))),
    att.data && (() => {
      const items = att.data.items || [];
      const t = items.reduce((acc, st) => { acc.present += st.present || 0; acc.absent += st.absent || 0; acc.late += st.late || 0; acc.excused += st.excused || 0; return acc; }, { present: 0, absent: 0, late: 0, excused: 0 });
      const all = t.present + t.absent + t.late + t.excused;
      const pct = n => (all ? Math.round((n / all) * 100) : 0);
      const counted = t.present + t.absent + t.late;
      const overall = counted ? Math.round(((t.present + t.late) / counted) * 100) : null;
      return h('div', { className: 'card section-card an-card' },
        h('div', { className: 'an-card-head' }, h('h3', null, 'Attendance'), h('span', { className: 'muted' }, (att.data.sessions || 0) + ' sessions')),
        h('div', { className: 'an-att-grid' },
          [['Overall rate', overall !== null ? overall + '%' : '?'], ['Students', items.length], ['Present', t.present + ' ('+pct(t.present)+'%)'], ['Absent', t.absent + ' ('+pct(t.absent)+'%)'], ['Late', t.late + ' ('+pct(t.late)+'%)'], ['Excused', t.excused + ' ('+pct(t.excused)+'%)']].map(([k,v]) =>
            h('div', { className: 'an-att-stat', key: k }, h('strong', null, String(v)), h('span', null, k)))),
        h('div', { className: 'table-card', style: { marginTop: '12px' } }, h('div', { className: 'table-scroll' },
          h('table', null,
            h('thead', null, h('tr', null, h('th', null, 'Student'), h('th', null, 'Present'), h('th', null, 'Absent'), h('th', null, 'Late'), h('th', null, 'Excused'), h('th', null, 'Rate'))),
            h('tbody', null, items.length ? items.map(st => h('tr', { key: st.student._id },
              h('td', null, h('strong', null, st.student.name)),
              h('td', null, st.present), h('td', null, st.absent), h('td', null, st.late), h('td', null, st.excused),
              h('td', null, h('span', { className: 'grade-pill ' + (st.attendanceRate === null ? '' : st.attendanceRate >= 90 ? 'good' : st.attendanceRate >= 75 ? 'ok' : 'low') },
                st.attendanceRate !== null ? st.attendanceRate + '%' : '?')))) : h('tr', null, h('td', { colspan: 6, className: 'muted' }, 'No attendance records yet.')))))));
    })());
}
function StatCard({ label, value }) { return h('div', { className: 'card stat-card' }, h('p', { className: 'eyebrow' }, label), h('h2', null, value)); }

// ---------- Messages ----------
function fmtTime(d) { if (!d) return ''; const x = new Date(d); return isNaN(x) ? '' : x.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
function dayLabel(d) {
  const x = new Date(d); const today = new Date(); const yest = new Date(Date.now() - 864e5);
  if (x.toDateString() === today.toDateString()) return 'Today';
  if (x.toDateString() === yest.toDateString()) return 'Yesterday';
  return x.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: x.getFullYear() !== today.getFullYear() ? 'numeric' : undefined });
}
function shortWhen(d) {
  if (!d) return '';
  const x = new Date(d);
  return x.toDateString() === new Date().toDateString() ? fmtTime(x) : x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
let lastTypingAt = 0;
let pendingScrollAdjust = null;

function MessagesScreen() {
  const me = API.user ? API.user._id : '';
  const [convs, setConvs] = useState(null);
  const [convsError, setConvsError] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [autoPicked, setAutoPicked] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [msgsError, setMsgsError] = useState('');
  const [hasOlder, setHasOlder] = useState(false);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [editText, setEditText] = useState('');
  const [attached, setAttached] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [people, setPeople] = useState(null);
  const [newQuery, setNewQuery] = useState('');
  const [peopleFilter, setPeopleFilter] = useState('all');
  const [selectedPeople, setSelectedPeople] = useState([]);
  const [newTitle, setNewTitle] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  function reloadConvs() {
    setConvsError('');
    API.get('/messages/conversations').then(r => { setConvs(r.items || []); setConvsError(''); }).catch(e => { setConvsError(e.message || 'Could not load conversations.'); });
  }
  function loadMsgs(id) {
    setMsgsError('');
    API.get(`/messages/conversations/${id}/messages`).then(r => { setMsgs(r.items || []); setHasOlder((r.items || []).length >= 100); setMsgsError(''); }).catch(e => { setMsgsError(e.message || 'Could not load messages.'); });
    API.post(`/messages/conversations/${id}/read`).then(() => reloadConvs()).catch(() => {});
  }
  useEffect(reloadConvs, [state.dataVersion]);
  useEffect(() => { if (activeId) loadMsgs(activeId); }, [activeId, state.messageVersion]);
  // Open a requested conversation (e.g. from People → Message), else the most recent one.
  useEffect(() => {
    if (!convs) return;
    const wanted = state.openConversationId;
    if (wanted) {
      // Wait for the refreshed list instead of opening the previous chat.
      if (convs.some(c => c._id === wanted)) { state.openConversationId = null; setAutoPicked(true); setActiveId(wanted); }
      return;
    }
    if (!autoPicked && convs.length > 0 && !activeId) { setAutoPicked(true); setActiveId(convs[0]._id); }
  }, [convs]);
  // Restore the draft for this conversation and reset per-thread controls.
  useEffect(() => {
    try { setText(activeId ? (CSStorage.get('cs.draft.' + activeId) || '') : ''); } catch { setText(''); }
    setMsgSearch(''); setSearchOpen(false); setEditing(null);
  }, [activeId]);
  // Keep the newest message in view, or hold position when older ones are prepended.
  useEffect(() => {
    const el = document.getElementById('msg-scroll');
    if (!el) return;
    if (pendingScrollAdjust) { el.scrollTop = el.scrollHeight - pendingScrollAdjust; pendingScrollAdjust = null; }
    else el.scrollTop = el.scrollHeight;
  }, [msgs.length, activeId]);
  useEffect(() => { if (showNew && !people) API.get('/users?limit=200').then(r => setPeople(r.items || [])).catch(() => setPeople([])); }, [showNew]);

  const activeConv = (convs || []).find(c => c._id === activeId);
  function otherName(c) {
    if (!c) return '';
    const others = (c.participants || []).filter(p => p && p._id !== me);
    if (c.title) return c.title;
    if (others.length === 0) return 'Conversation';
    return others.map(o => o.name).join(', ');
  }
  function signalTyping() {
    if (!activeId) return;
    const now = Date.now();
    if (now - lastTypingAt < 2500) return;
    lastTypingAt = now;
    API.post(`/messages/conversations/${activeId}/typing`, {}).catch(() => {});
  }
  function changeText(v) {
    setText(v);
    if (activeId) {
      try { if (v) CSStorage.set('cs.draft.' + activeId, v); else CSStorage.remove('cs.draft.' + activeId); } catch { /* private mode */ }
    }
    signalTyping();
  }
  async function send(textOverride) {
    const liveText = typeof textOverride === 'string' ? textOverride : (document.querySelector('.msg-input') ? document.querySelector('.msg-input').value : text);
    if (!activeId || (!liveText.trim() && !attached)) return;
    const body = liveText.trim(); const file = attached;
    setText(''); setAttached(null);
    const inputEl = document.querySelector('.msg-input');
    if (inputEl) inputEl.value = '';
    try {
      const fd = new FormData();
      if (body) fd.append('body', body);
      if (file) fd.append('files', file);
      await API.upload(`/messages/conversations/${activeId}/messages`, fd);
      try { CSStorage.remove('cs.draft.' + activeId); } catch { /* ignore */ }
      loadMsgs(activeId); reloadConvs();
    } catch (ex) { setText(body); setAttached(file); if (inputEl) inputEl.value = body; notify(ex.message); }
  }
  async function delMsg(id) { try { await API.del(`/messages/messages/${id}`); loadMsgs(activeId); } catch (e) { notify(e.message); } }
  function editMsg(m) { setEditing(m._id); setEditText(m.body); }
  async function saveEdit(id) {
    if (!editText.trim()) return;
    try { await API.patch(`/messages/messages/${id}`, { body: editText }); setEditing(null); loadMsgs(activeId); } catch (e) { notify(e.message); }
  }
  async function loadOlder() {
    if (!msgs.length) return;
    const el = document.getElementById('msg-scroll');
    if (el) pendingScrollAdjust = el.scrollHeight;
    try {
      const r = await API.get(`/messages/conversations/${activeId}/messages?before=${encodeURIComponent(msgs[0].createdAt)}&limit=100`);
      if (!r.items || r.items.length === 0) { pendingScrollAdjust = null; setHasOlder(false); notify('No earlier messages'); return; }
      setMsgs(m => [...r.items, ...m]);
      if (r.items.length < 100) setHasOlder(false);
    } catch (e) { pendingScrollAdjust = null; notify(e.message); }
  }
  function togglePerson(p) { setSelectedPeople(s => (s.some(x => x._id === p._id) ? s.filter(x => x._id !== p._id) : [...s, p])); }
  async function createConvo() {
    if (selectedPeople.length === 0) return;
    try {
      const r = await API.post('/messages/conversations', { participantIds: selectedPeople.map(p => p._id), title: newTitle.trim() });
      setShowNew(false); setSelectedPeople([]); setNewTitle(''); setNewQuery(''); setAutoPicked(true);
      reloadConvs(); setActiveId(r.conversation._id);
    } catch (e) { notify(e.message); }
  }
  async function saveTitle() {
    if (!activeConv) return;
    try { await API.patch('/messages/conversations/' + activeConv._id, { title: titleDraft }); notify('Conversation renamed'); setInfoOpen(false); reloadConvs(); } catch (e) { notify(e.message); }
  }

  const filtered = (convs || []).filter(c => !query || (otherName(c) + ' ' + (c.lastMessagePreview || '')).toLowerCase().includes(query.toLowerCase()));
  const sidebar = h('aside', { className: 'messenger-side' },
    h('div', { className: 'messenger-side-head' },
      h('h2', null, 'Messages'),
      h('button', { className: 'compose-btn', title: 'New message', onClick: () => setShowNew(true) }, h(Pencil, { size: 16 }))),
    h('div', { className: 'messenger-search' },
      h('div', { className: 'search-box' }, h(Search, { size: 16 }), h('input', { autocomplete: 'off', 'data-no-autofill': 'true', name: 'search', value: query, onChange: e => setQuery(e.target.value), placeholder: 'Search messages...' }))),
    h('div', { className: 'convo-list' },
      convsError ? h(Err, { msg: convsError, onRetry: reloadConvs })
        : convs === null ? h(Loading, null)
        : filtered.length === 0 ? h('p', { className: 'messenger-empty-text' }, convs.length === 0 ? 'No conversations yet. Start one!' : 'No matches.')
        : filtered.map(c => {
            const typing = state.typing && state.typing.conversationId === c._id && state.typing.userId !== me;
            return h('button', { key: c._id, className: 'convo-item' + (activeId === c._id ? ' active' : ''), onClick: () => setActiveId(c._id) },
              h(Avatar, { name: otherName(c), size: 'sm', src: avatarSrc((c.participants || []).find(p => p && p._id !== me)) }),
              h('div', { className: 'convo-body' },
                h('div', { className: 'convo-line' }, h('strong', null, otherName(c)), h('time', null, shortWhen(c.lastMessageAt))),
                h('div', { className: 'convo-line' },
                  typing ? h('span', { className: 'typing-preview' }, 'typing...')
                    : h('span', null, (c.lastSenderId === me ? 'You: ' : '') + (c.lastMessagePreview || 'No messages yet')),
                  c.unread > 0 && h('b', { className: 'convo-unread' }, c.unread))));
          })));

  let thread;
  if (!activeConv) {
    thread = h('section', { className: 'messenger-thread messenger-empty' },
      h('div', { className: 'messenger-empty-icon' }, h(MessageSquare, { size: 26 })),
      h('h3', null, 'Your messages'),
      h('p', { className: 'muted' }, 'Pick a conversation on the left, or start a new one.'),
      h('button', { className: 'btn btn-primary', onClick: () => setShowNew(true) }, h(Plus, { size: 15 }), ' New message'));
  } else {
    const others = (activeConv.participants || []).filter(p => p && p._id !== me);
    const subtitle = activeConv.class && activeConv.class.title
      ? activeConv.class.title
      : others.length === 1 ? (others[0].role ? others[0].role.charAt(0).toUpperCase() + others[0].role.slice(1) : 'Direct message')
      : others.length + ' participants';
    const visible = msgs.filter(m => !msgSearch || (((m.body || '') + ' ' + ((m.sender && m.sender.name) || '')).toLowerCase().includes(msgSearch.toLowerCase())));
    let prev = null;
    const bubbles = visible.map(m => {
      const own = m.sender && m.sender._id === me;
      const prevSender = prev && prev.sender && prev.sender._id;
      const grouped = prev && prevSender === (m.sender && m.sender._id) && (new Date(m.createdAt) - new Date(prev.createdAt) < 5 * 60 * 1000);
      const dayChange = !prev || new Date(m.createdAt).toDateString() !== new Date(prev.createdAt).toDateString();
      prev = m;
      const readByOther = own && (m.readBy || []).some(id => id !== me);
      return h(Fragment, { key: m._id },
        dayChange && h('div', { className: 'msg-day' }, dayLabel(m.createdAt)),
        h('div', { className: 'msg-row ' + (own ? 'me' : 'them') + (grouped ? ' grouped' : '') },
          !own && !grouped && h(Avatar, { name: (m.sender && m.sender.name) || '?', size: 'sm', src: avatarSrc(m.sender) }),
          h('div', { className: 'msg-bubble-wrap' },
            !own && !grouped && h('span', { className: 'msg-sender' }, m.sender && m.sender.name),
            h('div', { className: 'msg-bubble ' + (own ? 'me' : 'them') },
              editing === m._id
                ? h('div', null,
                    h('textarea', { className: 'inline-edit', value: editText, onChange: e => setEditText(e.target.value) }),
                    h('div', { className: 'msg-actions' }, h('button', { onClick: () => saveEdit(m._id) }, 'Save'), h('button', { onClick: () => setEditing(null) }, 'Cancel')))
                : (m.deleted ? h('em', null, '(message deleted)') : m.body),
              m.attachments && m.attachments.map(a => h('button', { className: 'attachment-chip', key: a.upload || a.name, onClick: () => API.download(`/files/${a.upload}/download`, a.name).catch(e => notify(e.message)) }, h(Paperclip, { size: 13 }), a.name + (a.size ? ' · ' + fmtBytes(a.size) : ''))),
              h('small', null, fmtTime(m.createdAt) + (m.editedAt ? ' · edited' : '') + (readByOther ? ' · Read' : ''))),
            own && !m.deleted && editing !== m._id && h('div', { className: 'msg-actions' },
              h('button', { onClick: () => editMsg(m) }, 'Edit'),
              h('button', { onClick: () => delMsg(m._id) }, 'Delete')))));
    });
    const typingName = state.typing && state.typing.conversationId === activeId ? state.typing.name : '';

    thread = h('section', { className: 'messenger-thread' },
      h('header', { className: 'messenger-thread-head' },
        h('button', { className: 'thread-back', title: 'Back', onClick: () => setActiveId(null) }, h(ArrowLeft, { size: 18 })),
        h('button', { className: 'thread-identity', onClick: () => { setInfoOpen(true); setTitleDraft(activeConv.title || ''); } },
          h(Avatar, { name: otherName(activeConv), size: 'sm', src: avatarSrc(others[0]) }),
          h('div', { className: 'grow' },
            h('strong', null, otherName(activeConv)),
            h('span', null, subtitle))),
        h('button', { className: 'compose-btn', title: 'Search in conversation', onClick: () => { setSearchOpen(!searchOpen); setMsgSearch(''); } }, h(Search, { size: 16 }))),
      searchOpen && h('div', { className: 'thread-search' },
        h('input', { autocomplete: 'off', 'data-no-autofill': 'true', name: 'search', value: msgSearch, onChange: e => setMsgSearch(e.target.value), placeholder: 'Search in this conversation...' }),
        h('button', { onClick: () => { setSearchOpen(false); setMsgSearch(''); } }, h(X, { size: 14 }))),
      h('div', { className: 'msg-scroll', id: 'msg-scroll' },
        hasOlder && !msgSearch && h('div', { className: 'load-older' }, h('button', { className: 'dl-btn', onClick: loadOlder }, 'Load earlier messages')),
        msgsError ? h(Err, { msg: msgsError, onRetry: () => loadMsgs(activeId) })
          : msgs.length === 0 ? h('p', { className: 'messenger-empty-text' }, 'No messages yet - say hello!')
          : visible.length === 0 ? h('p', { className: 'messenger-empty-text' }, 'No messages match your search.')
          : bubbles),
      h('div', { className: 'typing-line' }, typingName ? typingName + ' is typing...' : ''),
      h('div', { className: 'msg-composer' },
        attached && h('div', { className: 'attached-file' }, h(Paperclip, { size: 13 }), attached.name, h('button', { onClick: () => setAttached(null) }, h(X, { size: 13 }))),
        h('textarea', {
          className: 'msg-input', value: text, rows: 1,
          placeholder: 'Message...',
          onChange: e => changeText(e.target.value),
          onKeyDown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } },
        }),
        h('label', { className: 'msg-attach', title: 'Attach a file' }, h(Paperclip, { size: 17 }),
          h('input', { type: 'file', style: { display: 'none' }, onChange: e => setAttached((e.target.files && e.target.files[0]) || null) })),
        h('button', { className: 'msg-send' + ((!text.trim() && !attached) ? ' is-empty' : ''), title: 'Send', onClick: send }, h(Send, { size: 17 }))));
  }

  const candidates = (people || []).filter(p =>
    p._id !== me && p.role !== 'admin' &&
    (peopleFilter === 'all' || p.role === peopleFilter) &&
    (!newQuery || (p.name + ' ' + p.email).toLowerCase().includes(newQuery.toLowerCase())));
  const peopleGroups = [['teacher', 'Teachers'], ['student', 'Students']]
    .map(([key, label]) => [label, candidates.filter(p => p.role === key)])
    .filter(([, list]) => list.length > 0);

  const newModal = showNew && h('div', { className: 'modal-scrim', onClick: () => setShowNew(false) },
    h('div', { className: 'modal-card new-msg-modal', onClick: e => e.stopPropagation() },
      h('div', { className: 'modal-head' },
        h('h3', null, 'New message'),
        h('button', { className: 'modal-close', onClick: () => setShowNew(false) }, h(X, { size: 18 }))),
      h('input', { autocomplete: 'off', 'data-no-autofill': 'true', name: 'search', className: 'new-search', value: newQuery, onChange: e => setNewQuery(e.target.value), placeholder: 'Search people...' }),
      h('div', { className: 'people-filter' },
        [['all', 'Everyone'], ['teacher', 'Teachers'], ['student', 'Students']].map(([val, label]) =>
          h('button', { key: val, type: 'button', className: 'topic-chip' + (peopleFilter === val ? ' active' : ''), onClick: () => setPeopleFilter(val) }, label))),
      selectedPeople.length > 0 && h('div', { className: 'selected-chips' },
        selectedPeople.map(p => h('span', { key: p._id, className: 'chip' }, p.name, h('button', { type: 'button', onClick: () => togglePerson(p) }, h(X, { size: 12 }))))),
      h('div', { className: 'people-picker' },
        people === null ? h(Loading, null)
          : peopleGroups.length === 0 ? h('p', { className: 'messenger-empty-text' }, 'No people found.')
          : peopleGroups.map(([label, list]) => h('div', { key: label, className: 'people-group' },
              h('div', { className: 'people-group-head' }, label, h('span', null, list.length)),
              list.map(p => h('label', { key: p._id, className: 'person-option' + (selectedPeople.some(x => x._id === p._id) ? ' selected' : '') },
                h('input', { type: 'checkbox', checked: selectedPeople.some(x => x._id === p._id), onChange: () => togglePerson(p) }),
                h(Avatar, { name: p.name, size: 'sm', color: p.avatarColor }),
                h('div', { className: 'grow' }, h('strong', null, p.name), h('span', null, p.email)),
                h('span', { className: 'person-role' }, p.role)))))),
      h('input', { className: 'new-search', value: newTitle, onChange: e => setNewTitle(e.target.value), placeholder: 'Subject (optional)' }),
      h('div', { className: 'modal-actions' },
        h('button', { className: 'btn btn-secondary', onClick: () => setShowNew(false) }, 'Cancel'),
        h('button', { className: 'btn btn-primary', disabled: selectedPeople.length === 0, onClick: createConvo }, 'Start chat'))));

  const infoModal = infoOpen && activeConv && h('div', { className: 'modal-scrim', onClick: () => setInfoOpen(false) },
    h('div', { className: 'modal-card info-modal', onClick: e => e.stopPropagation() },
      h('div', { className: 'modal-head' }, h('h3', null, 'Conversation details'), h('button', { onClick: () => setInfoOpen(false) }, h(X, { size: 18 }))),
      h('div', { className: 'info-participants' }, (activeConv.participants || []).map(p =>
        h('div', { key: p._id, className: 'info-person' },
          h(Avatar, { name: p.name, size: 'sm' }),
          h('div', null, h('strong', null, p.name + (p._id === me ? ' (you)' : '')), h('span', null, p.role || ''))))),
      h('label', null, 'Conversation name',
        h('input', { value: titleDraft, onInput: e => setTitleDraft(e.target.value), placeholder: otherName(activeConv) })),
      h('div', { className: 'modal-actions' },
        h('button', { className: 'btn btn-secondary', onClick: () => setInfoOpen(false) }, 'Cancel'),
        h('button', { className: 'btn btn-primary', onClick: saveTitle }, 'Save name'))));

  return h(Fragment, null,
    h('div', { className: 'messenger' + (activeId ? ' thread-open' : '') }, sidebar, thread),
    newModal, infoModal);
}

// ---------- Notifications ----------
function timeAgo(d) {
  if (!d) return '';
  const diff = Date.now() - new Date(d).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + 'm ago';
  const hours = Math.round(mins / 60);
  if (hours < 24) return hours + 'h ago';
  const days = Math.round(hours / 24);
  if (days < 7) return days + 'd ago';
  return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function dayGroup(d) {
  const x = new Date(d); const today = new Date(); const yest = new Date(Date.now() - 864e5);
  if (x.toDateString() === today.toDateString()) return 'Today';
  if (x.toDateString() === yest.toDateString()) return 'Yesterday';
  return x.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: x.getFullYear() !== today.getFullYear() ? 'numeric' : undefined });
}

function notificationIcon(type) {
  return ({ grade: TrendingUp, submission: FileText, comment: MessageSquare, message: MessageSquare, attendance: UserCheck, classwork: ClipboardCheck, enrollment: Users, system: Bell })[type] || Bell;
}
function notificationTone(type) {
  return ({ grade: 'grade', comment: 'comment', message: 'message', attendance: 'attendance', system: 'system', enrollment: 'system' })[type] || '';
}

function NotificationsScreen() {
  const [items, setItems] = useState(null);
  const [unread, setUnread] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const limit = 50;

  function reload(p = 1, append = false) {
    setError('');
    API.get(`/notifications?limit=${limit}&page=${p}`).then(r => {
      setItems(prev => (append && Array.isArray(prev) ? [...prev, ...r.items] : r.items));
      setUnread(r.unread); setTotal(r.total); state.notifUnread = r.unread; setPage(p);
    }).catch(e => { setError(e.message || 'Could not load notifications.'); if (!append) setItems(null); });
  }
  useEffect(() => { reload(1); }, [state.dataVersion]);

  async function read(id) { try { await API.post('/notifications/' + id + '/read'); reload(1); } catch (e) { notify(e.message); } }
  async function markUnread(id) { try { await API.post('/notifications/' + id + '/unread'); reload(1); } catch (e) { notify(e.message); } }
  async function readAll() { try { await API.post('/notifications/read-all'); reload(1); notify('All notifications marked as read'); } catch (e) { notify(e.message); } }
  async function clearRead() {
    if (!items || !items.some(i => i.read)) { notify('No read notifications to clear'); return; }
    setBusy(true);
    try { const r = await API.del('/notifications'); reload(1); notify(`Cleared ${r.deleted || 0} read notification(s)`); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function del(id) { try { await API.del('/notifications/' + id); reload(1); } catch (e) { notify(e.message); } }
  function openNotification(n) {
    if (!n.read) read(n._id);
    if (n.link) navigateLink(n.link);
  }

  const shown = (items || []).filter(n => filter === 'all' || !n.read);
  const groups = [];
  const byDay = {};
  for (const n of shown) {
    const key = dayGroup(n.createdAt);
    if (!byDay[key]) { byDay[key] = []; groups.push(key); }
    byDay[key].push(n);
  }
  const hasMore = items && items.length < total;

  return h('div', { className: 'screen-stack notif-screen' },
    h('div', { className: 'card notif-head-card' },
      h('div', { className: 'notif-head' },
        h('div', { className: 'notif-title' },
          h('span', { className: 'psh-icon' }, h(Bell, { size: 18 })),
          h('div', null, h('h2', null, 'Notifications'), h('p', null, 'Recent activity across your classes and account.'))),
        h('span', { className: 'pill ' + (unread > 0 ? 'pill-active' : 'pill-inactive') }, unread + ' unread')),
      h('div', { className: 'notif-toolbar' },
        h('div', { className: 'filter-tabs' },
          h('button', { className: filter === 'all' ? 'active' : '', onClick: () => setFilter('all') }, 'All'),
          h('button', { className: filter === 'unread' ? 'active' : '', onClick: () => setFilter('unread') }, 'Unread' + (unread ? ' (' + unread + ')' : ''))),
        h('div', { className: 'notif-actions' },
          h('button', { className: 'dl-btn', disabled: unread === 0, onClick: readAll }, h(CheckCircle2, { size: 14 }), ' Mark all read'),
          h('button', { className: 'dl-btn', disabled: busy, onClick: clearRead }, h(Archive, { size: 14 }), ' Clear read')))),
    h('div', { className: 'card notif-list-card' },
      error ? h(Err, { msg: error, onRetry: () => reload(1) })
        : items === null ? h(Loading, null)
        : shown.length === 0 ? h('div', { className: 'notif-empty' },
            h('div', { className: 'notif-empty-icon' }, h(Bell, { size: 24 })),
            h('strong', null, filter === 'unread' ? 'Nothing unread' : 'You are all caught up'),
            h('span', null, filter === 'unread' ? 'Every notification has been read.' : 'New activity from your classes and account will appear here.'))
        : h(Fragment, null,
            groups.map(day => h('div', { key: day, className: 'notif-day-group' },
              h('div', { className: 'notif-day' }, day),
              byDay[day].map(n => h('div', { key: n._id, className: 'notif-item' + (n.read ? ' read' : ' unread') },
                h('button', { className: 'notif-main', onClick: () => openNotification(n) },
                  h('span', { className: 'notif-icon ' + notificationTone(n.type) }, h(notificationIcon(n.type), { size: 17 })),
                  h('div', { className: 'notif-copy' }, h('strong', null, n.title), n.body && h('span', null, n.body)),
                  h('time', { title: fmtDate(n.createdAt) }, timeAgo(n.createdAt))),
                h('div', { className: 'notif-item-actions' },
                  h('button', { title: n.read ? 'Mark as unread' : 'Mark as read', onClick: () => (n.read ? markUnread(n._id) : read(n._id)) },
                    n.read ? h(Bell, { size: 14 }) : h(CheckCircle2, { size: 14 })),
                  h('button', { title: 'Delete', onClick: () => del(n._id) }, h(X, { size: 14 })))))),
            hasMore && h('div', { className: 'notif-more' },
              h('button', { className: 'btn btn-secondary', onClick: () => reload(page + 1, true) }, 'Load older notifications'))))));
}

// ---------- Profile ----------
const AVATAR_COLORS = ['#338F83', '#4C6FFF', '#B45309', '#A0522D', '#7C3AED', '#DB2777', '#0F766E', '#B91C1C'];

function ProfileScreen() {
  const u = API.user || {};
  const [name, setName] = useState(u.name || '');
  const [school, setSchool] = useState(u.school || '');
  const [bio, setBio] = useState(u.bio || '');
  const [avatarColor, setAvatarColor] = useState(u.avatarColor || '#338F83');
  const [photoSrc, setPhotoSrc] = useState(u.avatarUpload ? '/api/avatars/' + u._id : '');
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState({ cur: false, next: false, confirm: false });
  const [saving, setSaving] = useState(false);
  const [hasLocalPw, setHasLocalPw] = useState(u.hasLocalPassword !== false);

  async function saveProfile(e) {
    e.preventDefault(); setSaving(true);
    try {
      const r = await API.patch('/auth/me', { name, school, bio, avatarColor });
      if (r.user) { API.user = { ...API.user, ...r.user }; CSStorage.set('cs.user', JSON.stringify(API.user)); schedule(true); }
      notify('Profile updated');
    } catch (err) { notify(err.message); } finally { setSaving(false); }
  }
  function deviceLabel() {
    const ua = navigator.userAgent;
    const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
    return browser + (os ? ' on ' + os : '');
  }
  function signOutEverywhere() {
    openConfirm({
      title: 'Sign out of all devices?',
      lines: ['Every session of this account, including this one, will be signed out.'],
      confirmLabel: 'Sign out everywhere', danger: true,
      onConfirm: async () => {
        try { await API.post('/auth/logout-all', {}); } catch { /* the token is invalid either way */ }
        API.clearSession(); go('dashboard');
      },
    });
  }
  async function changePassword(e) {
    e.preventDefault();
    if (next !== confirmPw) { notify('New passwords do not match'); return; }
    try {
      const body = { newPassword: next };
      if (hasLocalPw) body.currentPassword = cur;
      await API.post('/auth/change-password', body);
      setCur(''); setNext(''); setConfirmPw('');
      // After setting a password for the first time, the account now has one.
      if (!hasLocalPw) {
        API.user = { ...API.user, hasLocalPassword: true };
        CSStorage.set('cs.user', JSON.stringify(API.user));
        setHasLocalPw(true);
      }
      notify(hasLocalPw ? 'Password changed' : 'Password set. You can now sign in with email and password too.');
    } catch (err) { notify(err.message); }
  }
  async function uploadPhoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const done = e.target;
    const fd = new FormData();
    fd.append('files', file);
    try {
      const r = await API.upload('/auth/me/avatar', fd);
      API.user = { ...API.user, ...r.user };
      CSStorage.set('cs.user', JSON.stringify(API.user));
      setPhotoSrc('/api/avatars/' + u._id + '?t=' + Date.now());
      notify('Profile photo updated');
    } catch (ex) { notify(ex.message); } finally { done.value = ''; }
  }
  async function removePhoto() {
    try {
      const r = await API.del('/auth/me/avatar');
      // Mongoose omits unset fields, so clear the stale id explicitly.
      API.user = { ...API.user, ...r.user, avatarUpload: undefined };
      CSStorage.set('cs.user', JSON.stringify(API.user));
      setPhotoSrc('');
      notify('Profile photo removed');
    } catch (ex) { notify(ex.message); }
  }

  // Password input with an eye toggle to show/hide the value.
  function passwordField(label, key, value, setValue, minLength) {
    const shown = !!showPw[key];
    return h('label', null, label,
      h('div', { className: 'password-field' },
        h('input', {
          type: shown ? 'text' : 'password', value, onInput: e => setValue(e.target.value), required: true, minLength,
          autocomplete: 'new-password', name: 'cs-' + key + '-password', 'data-no-autofill': 'true',
        }),
        h('button', {
          type: 'button', className: 'pw-toggle', title: shown ? 'Hide password' : 'Show password',
          onClick: () => setShowPw(s => ({ ...s, [key]: !s[key] })),
        }, h(shown ? EyeOff : Eye, { size: 16 }))));
  }

  const roleLabel = u.role === 'admin' ? 'Administrator' : u.role === 'teacher' ? 'Teacher' : 'Student';
  const joined = u.createdAt ? new Date(u.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
  const lastLogin = u.lastLoginAt ? fmtDate(u.lastLoginAt) : 'Never';

  return h('div', { className: 'screen-stack profile-screen' },
    h('div', { className: 'card profile-hero' },
      h('div', { className: 'profile-cover' }),
      h('div', { className: 'profile-hero-body' },
        h('div', { className: 'profile-avatar-ring' }, h(Avatar, { name: name || u.name, size: 'lg', color: avatarColor, src: photoSrc })),
        h('div', { className: 'profile-hero-main' },
          h('h2', null, name || u.name),
          h('p', null, u.email),
          h('span', { className: 'pill profile-role-pill' }, roleLabel)),
        h('div', { className: 'profile-hero-actions' },
          h('button', { className: 'btn btn-secondary', onClick: () => go('dashboard') }, h(Home, { size: 15 }), ' Home'),
          h('button', { className: 'btn btn-secondary', onClick: () => { API.clearSession(); go('dashboard'); } }, h(LogOut, { size: 15 }), ' Sign out')))),
    h('div', { className: 'profile-columns' },
      h('div', { className: 'profile-col' },
        h('form', { className: 'card section-card profile-content', onSubmit: saveProfile },
          h('div', { className: 'profile-section-head' },
            h('span', { className: 'psh-icon' }, h(User, { size: 17 })),
            h('div', null, h('h2', null, 'Personal information'), h('p', null, 'How you appear across classes, comments and messages.'))),
          h('div', { className: u.role === 'admin' ? undefined : 'profile-field-grid' },
            h('label', null, 'Full name', h('input', { value: name, onInput: e => setName(e.target.value) })),
            // Institution belongs to student/teacher profiles; admins manage the workspace instead.
            u.role !== 'admin' && h('label', null, 'Institution', h('input', { value: school, onInput: e => setSchool(e.target.value), placeholder: 'School or organization' }))),
          // Only teachers have a bio field on their profile.
          u.role === 'teacher' && h('label', null, 'Bio', h('textarea', { rows: 3, value: bio, onInput: e => setBio(e.target.value), placeholder: 'A few words about you', maxLength: 500 }),
            h('span', { className: 'profile-hint' }, bio.length + '/500 characters')),
          h('label', null, 'Avatar color',
            h('div', { className: 'swatches' }, AVATAR_COLORS.map(col =>
              h('button', { key: col, type: 'button', title: col, className: 'swatch' + (avatarColor === col ? ' selected' : ''), style: { background: col }, onClick: () => setAvatarColor(col) })))),
          h('div', { className: 'photo-field' },
            h('span', { className: 'photo-label' }, 'Profile photo'),
            h('div', { className: 'photo-row' },
              h('label', { className: 'btn btn-secondary photo-pick' }, h(Upload, { size: 14 }), ' Upload photo',
                h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onChange: uploadPhoto })),
              photoSrc && h('button', { className: 'dl-btn', type: 'button', onClick: removePhoto }, 'Remove photo'),
              h('span', { className: 'profile-hint', style: { margin: 0 } }, 'PNG, JPG or WebP · max 2 MB'))),
          h('div', { className: 'profile-save-row' },
            h('button', { className: 'btn btn-primary', type: 'submit', disabled: saving }, saving ? 'Saving...' : 'Save changes'))),
        h('form', { className: 'card section-card profile-content', onSubmit: changePassword },
          h('div', { className: 'profile-section-head' },
            h('span', { className: 'psh-icon' }, h(LockKeyhole, { size: 17 })),
            h('div', null,
              h('h2', null, 'Password & security'),
              h('p', null, hasLocalPw
                ? 'Use a strong password you do not use anywhere else.'
                : 'This account uses Google sign-in. You can set a password here if you also want to sign in with email.'))),
          hasLocalPw ? passwordField('Current password', 'cur', cur, setCur) : null,
          passwordField(hasLocalPw ? 'New password' : 'Create password', 'next', next, setNext, 8),
          passwordField(hasLocalPw ? 'Confirm new password' : 'Confirm password', 'confirm', confirmPw, setConfirmPw),
          h('span', { className: 'profile-hint' }, 'At least 8 characters. You will stay signed in on this device.'),
          h('div', { className: 'profile-save-row' },
            h('button', { className: 'btn btn-primary', type: 'submit' }, hasLocalPw ? 'Update password' : 'Set password')))),
      h('div', { className: 'profile-col' },
        h('div', { className: 'card section-card profile-content' },
          h('div', { className: 'profile-section-head' },
            h('span', { className: 'psh-icon' }, h(ShieldCheck, { size: 17 })),
            h('div', null, h('h2', null, 'Account'), h('p', null, 'Your identity and access details.'))),
          [['Email', u.email], ['Role', roleLabel], ['Member since', joined], ['Last login', lastLogin], ['Status', u.active === false ? 'Inactive' : 'Active']].map(([k, v]) =>
            h('div', { className: 'profile-account-row', key: k }, h('span', null, k), h('strong', null, v || '·')))),
        h('div', { className: 'card section-card profile-content' },
          h('div', { className: 'profile-section-head' },
            h('span', { className: 'psh-icon' }, h(ShieldCheck, { size: 17 })),
            h('div', null, h('h2', null, 'Sessions & devices'), h('p', null, 'Where this account is signed in.'))),
          h('div', { className: 'profile-account-row' }, h('span', null, 'This device'), h('strong', null, deviceLabel())),
          h('div', { className: 'profile-account-row' }, h('span', null, 'Last login'), h('strong', null, lastLogin)),
          h('p', { className: 'muted', style: { fontSize: '12px' } }, 'Signing out everywhere ends every session, including this one.'),
          h('div', { className: 'profile-save-row' },
            h('button', { className: 'btn btn-secondary danger-text', type: 'button', onClick: signOutEverywhere }, 'Sign out of all devices'))),
        h(NotificationPrefsCard, null))));
}

function NotificationPrefsCard() {
  const [prefs, setPrefs] = useState(null);
  const role = (API.user && API.user.role) || 'student';
  // Only show what this role can actually receive.
  const typeCatalog = {
    grade: ['Grades & feedback', 'Scores, returned work and teacher feedback', ['student']],
    assignment: [
      role === 'teacher' ? 'Student submissions & classwork' : 'New assignments',
      role === 'teacher' ? 'Work turned in or posted in your classes' : 'When a teacher posts assignments, quizzes or materials',
      ['student', 'teacher'],
    ],
    comment: ['Comments', 'Replies on class and private comment threads', ['student', 'teacher', 'admin']],
    message: ['Messages', 'New direct messages', ['student', 'teacher', 'admin']],
    attendance: ['Attendance', 'When you are marked absent or late', ['student']],
    support: ['Support requests', 'New requests and replies in the support inbox', ['admin']],
    system: ['System announcements', 'Enrollment changes and workspace notices', ['student', 'teacher', 'admin']],
  };
  const types = Object.entries(typeCatalog)
    .filter(([, meta]) => meta[2].includes(role))
    .map(([key, meta]) => [key, meta[0], meta[1]]);

  // Everything is enabled until a user explicitly turns a category off.
  const defaults = { grade: true, assignment: true, comment: true, message: true, attendance: true, support: true, system: true };
  useEffect(() => {
    API.get('/me/notification-preferences')
      .then(r => setPrefs({ ...(r.preferences || {}), types: { ...defaults, ...((r.preferences || {}).types || {}) } }))
      .catch(() => setPrefs({ types: defaults }));
  }, []);
  function toggle(k) {
    const next = { ...((prefs && prefs.types) || {}), [k]: !((prefs && prefs.types) || {})[k] };
    setPrefs({ ...(prefs || {}), types: next });
    API.patch('/me/notification-preferences', { types: next }).catch(e => notify(e.message));
  }
  function toggleRoot(k) {
    const next = { ...(prefs || {}), [k]: !(prefs && prefs[k]) };
    setPrefs(next);
    API.patch('/me/notification-preferences', { [k]: next[k] }).catch(e => notify(e.message));
  }
  const SwitchRow = ({ on, onToggle, title, desc, disabled }) => h('div', { className: 'pref-row' },
    h('div', { className: 'pref-copy' }, h('strong', null, title), desc && h('span', null, desc)),
    h('button', {
      type: 'button', role: 'switch', className: 'pref-switch' + (on ? ' on' : ''), disabled,
      title: on ? 'On' : 'Off', onClick: onToggle,
    }, h('i', null)));

  if (!prefs) return h('div', { className: 'card section-card' }, h(Loading, null));
  const typeOn = k => !!(prefs.types && prefs.types[k]);
  return h('div', { className: 'card section-card pref-card' },
    h('div', { className: 'profile-section-head' },
      h('span', { className: 'psh-icon' }, h(Bell, { size: 17 })),
      h('div', null,
        h('h2', null, 'Notification preferences'),
        h('p', null, 'Choose what you want to hear about. Changes save automatically.'))),
    h('div', { className: 'pref-group' },
      h('small', { className: 'pref-group-title' }, 'IN-APP NOTIFICATIONS'),
      types.map(([k, label, desc]) => h(SwitchRow, { key: k, on: typeOn(k), onToggle: () => toggle(k), title: label, desc }))),
    h('div', { className: 'pref-group' },
      h('small', { className: 'pref-group-title' }, 'DELIVERY'),
      h(SwitchRow, { on: !!prefs.email, onToggle: () => toggleRoot('email'), title: 'Email notifications', desc: 'Send each notification to your account email' }),
      h(SwitchRow, { on: prefs.digest !== false, onToggle: () => toggleRoot('digest'), title: 'Daily digest', desc: 'One summary email a day instead of individual alerts' })));
}

// Colour family for an audit action (user.role, class.transfer, grade.return...).
function auditFamily(action) {
  const a = String(action || '');
  if (a.startsWith('user')) return 'user';
  if (a.startsWith('class') || a.startsWith('enrollment')) return 'class';
  if (a.startsWith('grade') || a.startsWith('submission')) return 'grade';
  if (a.startsWith('settings')) return 'settings';
  if (a.startsWith('support')) return 'support';
    return '';
}

function AdminAuditScreen() {
  const [items, setItems] = useState(null);
  const [actions, setActions] = useState([]);
  const [action, setAction] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [limit, setLimit] = useState('100');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState(null);

  function load() {
    const qs = new URLSearchParams({ action, q, limit, from, to, page: String(page) });
    API.get('/admin/audit?' + qs.toString()).then(r => { setItems(r.items || []); setActions(r.actions || []); setTotal(r.total || 0); }).catch(e => { notify(e.message); setItems([]); });
  }
  useEffect(load, [action, from, to, limit, page]);
  const pages = Math.max(1, Math.ceil(total / (parseInt(limit, 10) || 100)));

  function exportPdf() {
    const qs = new URLSearchParams({ action, q, from, to });
    API.download('/admin/audit/export.pdf?' + qs.toString(), 'audit-log.pdf').catch(e => notify(e.message));
  }

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'card section-card' },
      h(SectionTitle, { title: 'Audit log' }),
      h('p', { className: 'muted' }, 'A record of important actions across the workspace, newest first. Click a row for details.'),
      h('div', { className: 'audit-toolbar' },
        h('input', { className: 'audit-search', autocomplete: 'off', 'data-no-autofill': 'true', name: 'search', value: q, onInput: e => setQ(e.target.value), onKeyDown: e => { if (e.key === 'Enter') { setPage(1); load(); } }, placeholder: 'Search actor, action, or summary...' }),
        h('select', { className: 'audit-select audit-action-select', value: action, onChange: e => { setAction(e.target.value); setPage(1); } },
          h('option', { value: '' }, 'All actions'), actions.map(a => h('option', { key: a, value: a }, a))),
        h('select', { className: 'audit-select audit-limit-select', value: limit, onChange: e => { setLimit(e.target.value); setPage(1); } },
          h('option', { value: '50' }, '50 / page'), h('option', { value: '100' }, '100 / page'), h('option', { value: '200' }, '200 / page'), h('option', { value: '500' }, '500 / page')),
        h('label', { className: 'audit-date-label muted' }, 'From',
          h('input', { className: 'audit-date-input', type: 'date', value: from, onChange: e => { setFrom(e.target.value); setPage(1); } })),
        h('label', { className: 'audit-date-label muted' }, 'To',
          h('input', { className: 'audit-date-input', type: 'date', value: to, onChange: e => { setTo(e.target.value); setPage(1); } })),
        [['Today', 0], ['7 days', 7], ['30 days', 30]].map(([label, days]) =>
          h('button', { key: label, className: 'topic-chip audit-date-chip', onClick: () => { const d = new Date(Date.now() - days * 864e5); setFrom(d.toISOString().slice(0, 10)); setTo(new Date().toISOString().slice(0, 10)); setPage(1); } }, label)),
        (from || to) && h('button', { className: 'topic-chip audit-date-chip', onClick: () => { setFrom(''); setTo(''); setPage(1); } }, 'Clear dates'),
        h('button', { className: 'btn btn-secondary audit-search-btn', onClick: () => { setPage(1); load(); } }, 'Search'),
        h('button', { className: 'dl-btn audit-export-btn', onClick: exportPdf }, h(Download, { size: 14 }), ' Export PDF'))),
    h('div', { className: 'card table-card' },
      h('div', { className: 'table-scroll audit-table-scroll' },
        items === null ? h(Loading, null) : items.length === 0 ? h('p', { className: 'muted', style: { padding: '14px' } }, 'No matching activity.') :
          h('table', { className: 'admin-audit-table' },
            h('thead', null, h('tr', null, h('th', null, 'When'), h('th', null, 'Actor'), h('th', null, 'Action'), h('th', null, 'Target'), h('th', null, 'Summary'))),
            h('tbody', null, items.map(i => h('tr', { key: i._id, className: 'admin-audit-row', onClick: () => setSelected(selected && selected._id === i._id ? null : i), style: { cursor: 'pointer', background: selected && selected._id === i._id ? 'var(--line)' : '' } },
              h('td', null, fmtDate(i.createdAt)),
              h('td', null, h('div', { className: 'audit-actor' }, h(Avatar, { name: i.actorName || 'System', size: 'sm' }), h('span', null, i.actorName || 'System'))),
              h('td', null, h('span', { className: 'audit-badge ' + auditFamily(i.action) }, i.action)),
              h('td', null, i.targetType || '·'), h('td', null, i.summary || '')))))),
      h(AdminPager, { page, pages, onPage: setPage })),
    selected && h('div', { className: 'drawer-scrim', onClick: () => setSelected(null) },
      h('aside', { className: 'user-drawer', onClick: e => e.stopPropagation() },
        h('div', { className: 'drawer-head' },
          h('div', { className: 'drawer-id' },
            h('span', { className: 'audit-badge ' + auditFamily(selected.action) }, selected.action),
            h('div', null, h('strong', null, selected.summary || selected.action), h('span', null, fmtDate(selected.createdAt)))),
          h('button', { className: 'icon-btn', title: 'Close', onClick: () => setSelected(null) }, h(X, { size: 18 }))),
        h('div', { className: 'drawer-body' },
          [['Actor', selected.actorName || 'System'], ['Action', selected.action], ['Target', selected.targetType || '·'], ['When', fmtDate(selected.createdAt)]].map(([k, v]) =>
            h('div', { className: 'profile-account-row', key: k }, h('span', null, k), h('strong', null, v))),
          selected.summary && h('p', { style: { marginTop: '10px' } }, selected.summary),
          selected.meta && Object.keys(selected.meta).length > 0 && h('pre', { className: 'audit-meta' }, JSON.stringify(selected.meta, null, 2))))));
}
// ---------- shell ----------
let sseConnected = false;
let lastUnreadAt = 0;
function AppShell() {
  const role = (API.user && API.user.role) || 'student';
  const nav = ROLE_NAV[role] || ROLE_NAV.student;
  const screen = state.screen;
  const [bellOpen, setBellOpen] = useState(false);
  const [bellItems, setBellItems] = useState(null);
  const mobileNav = role === 'admin'
    ? ['dashboard', 'users', 'classes', 'support']
    : role === 'teacher'
      ? ['dashboard', 'classes', 'gradebook', 'attendance']
      : ['dashboard', 'classes', 'todo', 'messages'];
  const mobileItems = mobileNav.map(id => nav.find(n => n.id === id)).filter(Boolean);
  const navIsActive = id => screen === id || (id === 'classes' && (screen === 'class' || screen === 'classwork'));
  const mobileMoreActive = !mobileItems.some(item => navIsActive(item.id));
  useEffect(() => {
    if (!state.sidebar) return undefined;
    const openedScreen = state.screen;
    const before = document.activeElement;
    const body = document.body;
    const html = document.documentElement;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    };
    const scrollbarWidth = window.innerWidth - html.clientWidth;
    body.style.position = 'fixed';
    body.style.top = '-' + scrollY + 'px';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = scrollbarWidth + 'px';
    const keydown = e => {
      if (e.key === 'Escape') { state.sidebar = false; schedule(true); }
    };
    document.addEventListener('keydown', keydown);
    requestAnimationFrame(() => document.querySelector('.mobile-close')?.focus());
    return () => {
      document.removeEventListener('keydown', keydown);
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      body.style.paddingRight = previous.paddingRight;
      if (before && before.focus) before.focus();
      // Only restore the previous scroll if we stayed on the same screen;
      // navigating from the sidebar must land at the top of the new screen.
      if (state.screen === openedScreen) requestAnimationFrame(() => window.scrollTo(0, scrollY));
    };
  }, [state.sidebar]);
  // refresh unread badge (re-render only when a count actually changed)
  function refreshUnread() {
    if (!API.token) return;
    lastUnreadAt = Date.now();
    API.get('/notifications/unread-count').then(r => { const n = r.unread || 0; if (n !== state.notifUnread) { state.notifUnread = n; schedule(); } }).catch(() => {});
    API.get('/messages/unread-count').then(r => { const n = r.unread || 0; if (n !== state.msgUnread) { state.msgUnread = n; schedule(); } }).catch(() => {});
  }
  useEffect(() => {
    if (typeof OfflineFiles === 'undefined') return;
    OfflineFiles.list().then(items => {
      const map = {};
      for (const it of items) map[String(it.uploadId)] = it;
      state.offlineFiles = map;
      schedule();
    }).catch(() => {});
  }, []);
  useEffect(() => { if (Date.now() - lastUnreadAt > 5000) refreshUnread(); }, [screen]);
  useEffect(() => { const t = setInterval(() => { if (!sseConnected) refreshUnread(); }, 20000); return () => clearInterval(t); }, []);
  // Keep the quiz-in-progress AI lock in sync with the server (survives refresh).
  useEffect(() => {
    if (!API.token) return;
    API.get('/assistant/quiz-status').then(r => {
      const aq = r.activeQuiz || null;
      const wasOpen = !!state.aiOpen;
      const changed = JSON.stringify(aq) !== JSON.stringify(state.activeQuiz || null);
      state.activeQuiz = aq;
      state.quizInProgress = !!aq;
      if (aq && state.aiOpen) {
        state.aiOpen = false;
        if (state.aiAbort) { state.aiAbort.abort(); state.aiAbort = null; }
      }
      if (changed || (aq && wasOpen)) schedule();
    }).catch(() => {});
  }, [screen, state.dataVersion]);

  // Bell dropdown: latest notifications without leaving the page.
  function toggleBell() {
    if (bellOpen) { setBellOpen(false); state.menuCloser = null; return; }
    closeOpenMenu();
    setBellOpen(true);
    state.menuCloser = () => setBellOpen(false);
    setBellItems(null);
    // Only unread items live in the dropdown.
    API.get('/notifications?read=false&limit=4').then(r => setBellItems(r.items || [])).catch(() => setBellItems([]));
  }
  async function markBellRead() {
    try {
      await API.post('/notifications/read-all');
      setBellItems([]);
      state.notifUnread = 0;
      schedule();
    } catch (e) { notify(e.message); }
  }
  async function openBellItem(n) {
    try { if (!n.read) await API.post('/notifications/' + n._id + '/read'); } catch { /* ignore */ }
    setBellOpen(false); state.menuCloser = null;
    // Read notifications leave the dropdown immediately.
    setBellItems(items => (items || []).filter(i => i._id !== n._id));
    if (!n.read) state.notifUnread = Math.max(0, (state.notifUnread || 0) - 1);
    schedule();
    if (n.link) navigateLink(n.link); else go('notifications');
  }

  // Real-time push: Server-Sent Events. Polling above remains as a fallback.
  useEffect(() => {
    if (!API.token || typeof EventSource === 'undefined') return undefined;
    let es;
    try { es = new EventSource('/api/events?token=' + encodeURIComponent(API.token)); } catch { return undefined; }
    es.onopen = () => { sseConnected = true; };
    es.onerror = () => { sseConnected = false; };
    es.onmessage = (e) => {
      let ev;
      try { ev = JSON.parse(e.data); } catch { return; }
      if (!ev || ev.type === 'connected') return;
      state.dataVersion = (state.dataVersion || 0) + 1;
      if (ev.type === 'message') state.messageVersion = (state.messageVersion || 0) + 1;
      if (ev.type === 'typing') {
        state.typing = ev;
        setTimeout(() => { state.typing = null; schedule(); }, 4000);
      }
      refreshUnread();
      schedule();
    };
    return () => es.close();
  }, []);

  // Public workspace settings: brand name and announcement banner.
  useEffect(() => { if (state.ws) return; API.get('/public-settings').then(r => { state.ws = r.settings || {}; schedule(); }).catch(() => { state.ws = {}; }); }, []);
  const ws = state.ws;

  // Admins see operator-oriented labels ("Overview", "Classes") rather than the
  // student/teacher wording.
  const pageTitle = role === 'admin' && screen === 'dashboard' ? 'Overview'
    : role === 'admin' && screen === 'classes' ? 'Classes'
    : (TITLES[screen] || screen);

  let content;
  if (screen === 'dashboard') content = role === 'admin' ? h(AdminDashboard, null) : h(Dashboard, null);
  else if (screen === 'classes') content = role === 'admin' ? h(AdminClassesScreen, null) : h(ClassesScreen, null);
  else if (screen === 'settings') content = role === 'admin' ? h(AdminSettingsScreen, null) : h(ProfileScreen, null);
  else if (screen === 'class') content = h(ClassView, null);
  else if (screen === 'classwork') content = h(ClassworkDetail, null);
  else if (screen === 'todo') content = h(ClassworkListScreen, null);
  else if (screen === 'missing') content = h(MissingScreen, null);
  else if (screen === 'grades' || screen === 'gradebook') content = h(GradebookScreen, null);
  else if (screen === 'attendance') content = h(AttendanceScreen, { isTeacher: role === 'teacher' || role === 'admin' });
  else if (screen === 'messages') content = h(MessagesScreen, null);
  else if (screen === 'notifications') content = h(NotificationsScreen, null);
  else if (screen === 'calendar') content = h(CalendarScreen, null);
  else if (screen === 'users') content = h(AdminUsersScreen, null);
  else if (screen === 'audit') content = h(AdminAuditScreen, null);
  else if (screen === 'support') content = role === 'admin' ? h(AdminSupportScreen, null) : h(HelpScreen, null);
  else if (screen === 'help') content = h(HelpScreen, null);
  else if (screen === 'profile') content = h(ProfileScreen, null);
  else content = h(NotFoundScreen, null);

  return h('div', { className: 'app-shell' },
    h('aside', { className: `sidebar ${state.sidebar ? 'open' : ''}` },
      h('div', { className: 'brand' },
        h('button', { className: 'brand-home', title: 'Go to Home', 'aria-label': 'Go to Home', onClick: () => { go('dashboard'); state.sidebar = false; schedule(); } },
          h('span', null, h(GraduationCap, null)), h('b', null, (ws && ws.workspaceName) || 'Classroom Studio')),
        h('button', { className: 'mobile-close', onClick: () => { state.sidebar = false; schedule(); } }, h(X, null))),
      h('nav', { 'aria-label': 'Workspace navigation' }, h('small', null, 'WORKSPACE'),
        nav.map(n => h('button', { className: navIsActive(n.id) ? 'active' : '', 'aria-current': navIsActive(n.id) ? 'page' : null, onClick: () => { go(n.id); state.sidebar = false; schedule(); }, key: n.id }, h(n.icon, null), h('span', null, n.label), n.id === 'messages' && state.msgUnread > 0 && h('span', { className: 'count' }, state.msgUnread), navIsActive(n.id) && h('i', null)))),
      h('div', { className: 'sidebar-bottom' },
        h('div', { className: 'user-switch' },
          h('button', {
            type: 'button',
            className: 'user-avatar-btn',
            title: 'Open profile',
            'aria-label': 'Open profile',
            'aria-current': screen === 'profile' ? 'page' : null,
            onClick: () => { go('profile'); state.sidebar = false; schedule(); },
          }, h(Avatar, {
            name: API.user ? API.user.name : 'A',
            size: 'sm',
            color: API.user && API.user.avatarColor,
            src: avatarSrc(API.user),
          })),
          h('div', null, h('strong', null, API.user ? API.user.name : ''), h('span', null, `${role} portal`)),
          h('button', { title: 'Sign out', onClick: () => { API.clearSession(); } }, h(LogOut, null))))),
    state.sidebar && h('button', { className: 'scrim', onClick: () => { state.sidebar = false; schedule(); } }),
    h('div', { className: 'main-area' },
      h('header', { className: 'topbar' },
        h('button', { className: 'mobile-menu', 'aria-label': 'Open navigation menu', 'aria-expanded': !!state.sidebar, onClick: () => { state.sidebar = true; schedule(); } }, h(Menu, null)),
        h('div', { className: 'breadcrumb' },
          h('button', { className: 'crumb-link', onClick: () => go('dashboard') }, 'Workspace'),
          h(ChevronRight, null),
          h('strong', null, pageTitle)),
        h('div', { className: 'top-actions' },
          h('button', {
            className: 'icon-btn ai-assistant-btn', title: 'Ask AI assistant', 'aria-label': 'Ask AI assistant',
            onClick: openAiAssistant,
          }, h(Sparkles, { size: 18 })),
          h('button', {
            className: 'icon-btn', title: state.dim ? 'Normal theme' : 'Dim theme',
            onClick: () => { state.dim = !state.dim; CSStorage.set('cs.dim', state.dim ? '1' : '0'); document.documentElement.classList.toggle('dim', state.dim); schedule(); },
          }, state.dim ? h(Sun, null) : h(Moon, null)),
          h('div', { className: 'bell-wrap' },
            h('button', { className: 'icon-btn notification', title: 'Notifications', onClick: e => { e.stopPropagation(); toggleBell(); } }, h(Bell, null),
              state.notifUnread > 0 && h('b', { className: 'bell-count' }, state.notifUnread > 9 ? '9+' : String(state.notifUnread))),
            bellOpen && h('div', { className: 'bell-menu', onClick: e => e.stopPropagation() },
              h('div', { className: 'bell-head' }, h('strong', null, 'Notifications'), h('button', { onClick: markBellRead }, 'Mark all read')),
              bellItems === null ? h('p', { className: 'bell-empty' }, 'Loading...')
                : bellItems.length === 0 ? h('p', { className: 'bell-empty' }, 'No unread notifications.')
                : h('div', { className: 'bell-list' }, bellItems.map(n => h('button', { key: n._id, className: 'bell-item' + (n.read ? ' read' : ''), onClick: () => openBellItem(n) },
                    h('span', { className: 'notif-icon ' + notificationTone(n.type) }, h(notificationIcon(n.type), { size: 16 })),
                    h('div', { className: 'bell-item-copy' },
                      h('strong', null, n.title),
                      n.body && h('span', null, n.body),
                      h('time', null, timeAgo(n.createdAt)))))),
              h('button', { className: 'bell-viewall', onClick: () => { setBellOpen(false); go('notifications'); } }, 'View all notifications'))))),
      h('main', { className: 'content' },
        ws && ws.announcement && h('div', { className: 'announcement-banner', role: 'status' },
          h('span', { className: 'announcement-icon' }, h(Megaphone, { size: 30 })),
          h('div', { className: 'announcement-copy' },
            h('span', { className: 'announcement-label' }, 'ANNOUNCEMENT'),
            h('strong', { className: 'announcement-message' }, ws.announcement))),
        h('div', { className: 'page-heading' }, h('h1', null, pageTitle)), content)),
    h('nav', { className: 'bottom-nav', 'aria-label': 'Mobile navigation' }, mobileItems.map(n => h('button', { className: navIsActive(n.id) ? 'active' : '', 'aria-current': navIsActive(n.id) ? 'page' : null, onClick: () => go(n.id), key: n.id }, h(n.icon, null), h('span', null, n.label.split(' ')[0]))),
      h('button', { className: mobileMoreActive ? 'active' : '', 'aria-current': mobileMoreActive ? 'page' : null, 'aria-label': 'Open more navigation options', 'aria-expanded': !!state.sidebar, onClick: () => { state.sidebar = true; schedule(); } }, h(Menu, null), h('span', null, 'More'))),
    state.aiOpen && h(AiAssistant, { onClose: () => { state.aiOpen = false; schedule(); } }),
    state.filePreview && h(FilePreviewModal, null),
    h(ConfirmModal, null));
}

// ---------- to-do ----------
function ClassworkListScreen() {
  const a = useAsync(() => API.get('/me/todo').then(r => r.items), [state.dataVersion]);
  const now = new Date();
  return h('div', { className: 'screen-stack' },
    h('div', { className: 'card section-card' },
      h(SectionTitle, { title: 'To-do' }),
      h('p', { className: 'muted' }, 'Assignments and quizzes across your classes, soonest first. Tap to open and submit.'),
      a.error ? h(Err, { msg: a.error, onRetry: a.reload })
        : a.loading ? h(Loading, null) : (a.data && a.data.length ? h('div', { className: 'list' }, a.data.map(cw => {
        const overdue = cw.dueAt && new Date(cw.dueAt) < now;
        return h('button', { className: 'assignment-row', key: cw._id, onClick: () => openClasswork(cw.class, cw._id) },
          h('div', { className: 'file-icon' }, h(cw.type === 'quiz' ? ClipboardCheck : FileText, { size: 18 })),
          h('div', { className: 'grow' },
            h('strong', null, cw.title),
            h('div', { className: 'todo-meta' },
              h('span', null, cw.className),
              h('span', { className: 'status-pill todo-status' }, cw.type),
              cw.topic && h('span', { className: 'muted' }, cw.topic))),
          h('div', { className: 'due' },
            h('strong', { style: overdue ? { color: '#b03a23' } : null }, cw.dueAt ? fmtDate(cw.dueAt) : 'No due date'),
            h('span', null, [(cw.pointsPossible || 0) > 0 ? cw.pointsPossible + ' pts' : '', overdue ? 'overdue' : ''].filter(Boolean).join(' · '))),
          h(ChevronRight, { size: 17 }));
      })) : h('p', { className: 'muted' }, "You're all caught up. No assignments to do."))));
}

// ---------- Missing work (Google Classroom parity; clear missing view) ----------
function MissingScreen() {
  const a = useAsync(() => API.get('/me/missing').then(r => r.items), []);
  return h('div', { className: 'card section-card' },
    h(SectionTitle, { title: 'Missing work' }),
    h('p', { className: 'muted' }, 'Past-due assignments and quizzes not yet turned in.'),
    a.error ? h(Err, { msg: a.error, onRetry: a.reload })
      : a.loading ? h(Loading, null) : (a.data && a.data.length ? h('div', { className: 'list' }, a.data.map(cw => h('button', { className: 'assignment-row', key: cw._id, onClick: () => openClasswork(cw.class && cw.class._id ? cw.class._id : cw.class, cw._id) },
      h(FileText, { size: 18 }), h('div', { className: 'grow' }, h('strong', null, cw.title), h('span', null, (cw.class && cw.class.title) || '')), h('span', { className: 'status-pill missing-status' }, 'missing'), h(ChevronRight, { size: 17 })))) : h('p', { className: 'muted' }, 'No missing work.')));
}

// ---------- Class comments (stream comments; Google Classroom parity) ----------
function ClassSettingsTab({ klass, onSaved }) {
  const [form, setForm] = useState({
    title: klass.title || '', code: klass.code || '', section: klass.section || '', room: klass.room || '',
    description: klass.description || '', meetingInfo: klass.meetingInfo || '', studentCommentsEnabled: klass.studentCommentsEnabled !== false,
    gradingScale: klass.gradingScale || 'points',
  });
  const [commentBank, setCommentBank] = useState((klass.commentBank || []).map(c => ({ label: c.label || '', text: c.text || '' })));
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [archived, setArchived] = useState(!!klass.archived);
  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }
  async function save(e) {
    if (e && e.preventDefault) e.preventDefault();
    setSaving(true);
    try {
      const r = await API.patch('/classes/' + klass._id, form);
      const nk = r.class || r;
      onSaved && onSaved(nk);
      notify('Class settings saved');
    } catch (err) { notify(err.message); } finally { setSaving(false); }
  }
  async function saveGrading() {
    setSaving(true);
    try {
      await API.patch('/classes/' + klass._id, {
        commentBank: commentBank.filter(c => c.label.trim() || c.text.trim()),
      });
      notify('Grading settings saved');
    } catch (err) { notify(err.message); } finally { setSaving(false); }
  }
  async function doToggleArchive() {
    setBusy(true);
    try {
      const r = await API.post('/classes/' + klass._id + (archived ? '/unarchive' : '/archive'));
      const nk = r.class || r;
      setArchived(!!nk.archived);
      onSaved && onSaved(nk);
      notify(archived ? 'Class restored' : 'Class archived');
    } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  function toggleArchive() {
    if (archived) { doToggleArchive(); return; }
    openConfirm({
      title: 'Archive "' + klass.title + '"?',
      lines: ['Archived classes are hidden from active lists but all classwork, grades and files stay saved.', 'You can restore the class at any time.'],
      confirmLabel: 'Archive class',
      onConfirm: doToggleArchive,
    });
  }
  function trashClass() {
    openConfirm({
      title: 'Delete "' + klass.title + '" permanently?',
      lines: ['This removes the class, its classwork, submissions and files.', 'This cannot be undone.'],
      confirmLabel: 'Delete permanently',
      danger: true,
      onConfirm: async () => {
        try { await API.del('/classes/' + klass._id + '?permanent=true'); notify('Class deleted'); go('classes'); } catch (e) { notify(e.message); }
      },
    });
  }
  return h('div', { className: 'screen-stack class-settings' },
    h('div', { className: 'card section-card' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(Settings, { size: 17 })),
        h('div', null, h('h2', null, 'Class details'), h('p', null, 'Name, section, description and meeting information.'))),
      h('form', { className: 'class-settings-form', onSubmit: save },
        h('div', { className: 'grid2' },
          h('label', null, 'Class name', h('input', { value: form.title, onInput: e => set('title', e.target.value), required: true })),
          h('label', null, 'Section', h('input', { value: form.section, onInput: e => set('section', e.target.value), placeholder: 'e.g. Period 2' }))),
        h('div', { className: 'grid2' },
          h('label', null, 'Subject / code', h('input', { value: form.code, onInput: e => set('code', e.target.value), placeholder: 'e.g. ENG 102' })),
          h('label', null, 'Room', h('input', { value: form.room, onInput: e => set('room', e.target.value), placeholder: 'e.g. Tech 110' }))),
        h('label', null, 'Description', h('textarea', { rows: 3, value: form.description, onInput: e => set('description', e.target.value), placeholder: 'What is this class about?' })),
        h('label', null, 'Meeting info', h('input', { value: form.meetingInfo, onInput: e => set('meetingInfo', e.target.value), placeholder: 'e.g. Mon/Wed 10:00-11:30 AM' })),
        h('label', null, 'Grading scale', h(MenuSelect, {
          value: form.gradingScale, className: 'settings-select', menuWidth: 220,
          onChange: v => set('gradingScale', v),
          options: [{ value: 'points', label: 'Points' }, { value: 'percent', label: 'Percent' }, { value: 'letter', label: 'Letter grades' }, { value: 'pass_fail', label: 'Pass / Fail' }],
        })),
        h('div', { className: 'profile-save-row' },
          h('button', { className: 'btn btn-primary', type: 'submit', disabled: saving }, saving ? 'Saving...' : 'Save changes')))),
    h('div', { className: 'card section-card' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(ClipboardCheck, { size: 17 })),
        h('div', null, h('h2', null, 'Grading'), h('p', null, 'Reusable comments you can insert while grading.'))),
      h('strong', { className: 'settings-sub' }, 'Comment bank'),
      h('p', { className: 'muted' }, 'Saved feedback you can drop into any submission.'),
      commentBank.map((c, i) => h('div', { key: i, className: 'cbank-row' },
        h('input', { value: c.label, onInput: e => setCommentBank(list => list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x))), placeholder: 'Short label' }),
        h('input', { className: 'grow', value: c.text, onInput: e => setCommentBank(list => list.map((x, j) => (j === i ? { ...x, text: e.target.value } : x))), placeholder: 'Feedback text' }),
        h('button', { className: 'dl-btn', type: 'button', onClick: () => setCommentBank(list => list.filter((_, j) => j !== i)) }, 'Remove'))),
      h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => setCommentBank(list => [...list, { label: '', text: '' }]) }, '+ Add comment'),

      h('div', { className: 'profile-save-row' },
        h('button', { className: 'btn btn-primary', type: 'button', disabled: saving, onClick: saveGrading }, 'Save grading settings'))),
    h('div', { className: 'card section-card' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(MessageSquare, { size: 17 })),
        h('div', null, h('h2', null, 'Stream'), h('p', null, 'Control who can post in the class stream.'))),
      h('label', { className: 'check-row' },
        h('input', { type: 'checkbox', checked: !!form.studentCommentsEnabled, onChange: e => set('studentCommentsEnabled', e.target.checked) }),
        'Allow students to post and comment in the stream'),
      h('div', { className: 'profile-save-row' },
        h('button', { className: 'btn btn-secondary', type: 'button', disabled: saving, onClick: () => save() }, 'Save stream settings'))),
    h('div', { className: 'card section-card danger-zone' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(Archive, { size: 17 })),
        h('div', null, h('h2', null, 'Archive & delete'), h('p', null, 'Archiving hides the class from active lists but keeps all its work. Deleting moves it to trash.'))),
      h('div', { className: 'danger-actions' },
        h('button', { className: 'btn btn-secondary', type: 'button', disabled: busy, onClick: toggleArchive },
          h(Archive, { size: 15 }), archived ? ' Restore class' : ' Archive class'),
        h('button', { className: 'btn btn-secondary danger-text', type: 'button', onClick: trashClass }, 'Delete class'))));
}

function SectionTitle({ title, action, onAction }) { return h('div', { className: 'section-title' }, h('h2', null, title), action && h('button', { onClick: onAction }, action, ' ', h(ChevronRight, { size: 15 }))); }
function Loading({ label = 'Loading...' } = {}) {
  return h('div', { className: 'loading' },
    h('div', { className: 'loading-mark' }, h(GraduationCap, { size: 26 })),
    h('span', { className: 'loading-bar' }, h('i', null)),
    h('span', { className: 'loading-label' }, label));
}
function NotFoundScreen() {
  return h('div', { className: 'card section-card empty-state' },
    h('h2', null, 'Page not found'),
    h('p', { className: 'muted' }, 'This link is invalid or the page no longer exists.'),
    h('button', { type: 'button', className: 'btn btn-primary', onClick: () => go('dashboard') }, 'Go to Home'));
}
function Err({ msg, onRetry }) {
  return h('div', { className: 'data-error', role: 'alert' },
    h('strong', null, 'Could not load data'),
    h('p', { className: 'muted' }, msg || 'A network or server error occurred.'),
    onRetry && h('button', { type: 'button', className: 'btn btn-secondary', onClick: onRetry }, 'Try again'));
}
function Empty({ title, body, onClick, label }) { return h('div', { className: 'empty-state' }, h('div', { className: 'empty-icon' }, h(Inbox, null)), h('h3', null, title), h('p', null, body), onClick && h('button', { className: 'btn btn-secondary', onClick }, label || 'Refresh')); }

// Centered confirmation dialog (Google Classroom-style "Unenroll from ...?").
function ConfirmModal() {
  const cfg = state.confirm;
  const close = () => { state.confirm = null; schedule(); };
  const confirm = () => { const fn = cfg.onConfirm; state.confirm = null; schedule(); if (fn) fn(); };
  useEffect(() => {
    if (!cfg) return undefined;
    const before = document.activeElement;
    const keydown = e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const modal = document.querySelector('.confirm-modal');
      const focusable = modal ? [...modal.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[href],[tabindex]:not([tabindex="-1"])')] : [];
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown);
    requestAnimationFrame(() => {
      const modal = document.querySelector('.confirm-modal');
      const first = modal && modal.querySelector('button:not([disabled])');
      if (first) first.focus();
    });
    return () => {
      document.removeEventListener('keydown', keydown);
      if (before && before.focus) before.focus();
    };
  }, [cfg]);
  if (!cfg) return null;
  return h('div', { className: 'modal-scrim', onClick: close },
    h('div', { className: 'modal-card confirm-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'confirm-modal-title', onClick: e => e.stopPropagation() },
      h('h3', { id: 'confirm-modal-title' }, cfg.title),
      (cfg.lines || []).map((line, i) => h('p', { key: i, className: 'muted' }, line)),
      h('div', { className: 'modal-actions' },
        !cfg.hideCancel && h('button', { className: 'btn btn-secondary', onClick: close }, cfg.cancelLabel || 'Cancel'),
        h('button', { className: 'btn btn-primary' + (cfg.danger ? ' danger' : ''), onClick: confirm }, cfg.confirmLabel || 'Confirm'))));
}

// AI assistant chat drawer (same configured AI provider as the quiz generator).
// Safe lightweight Markdown renderer for AI replies (no raw HTML injection).
function AiMarkdown({ text }) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  function inline(s) {
    const parts = [];
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
    let last = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > last) parts.push(s.slice(last, m.index));
      const t = m[0];
      if (t.startsWith('**')) parts.push(h('strong', null, t.slice(2, -2)));
      else if (t.startsWith('`')) parts.push(h('code', { className: 'ai-code-inline' }, t.slice(1, -1)));
      else parts.push(h('em', null, t.slice(1, -1)));
      last = m.index + t.length;
    }
    if (last < s.length) parts.push(s.slice(last));
    return parts;
  }
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++]);
      i++;
      blocks.push(h('pre', { className: 'ai-code-block' }, h('code', null, code.join('\n'))));
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) { blocks.push(h('h4', { className: 'ai-md-h' }, inline(heading[2]))); i++; continue; }
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    if (ul) {
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*•]\s+(.*)$/);
        if (!m) break;
        items.push(h('li', null, inline(m[1])));
        i++;
      }
      blocks.push(h('ul', { className: 'ai-md-list' }, items));
      continue;
    }
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ol) {
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*\d+[.)]\s+(.*)$/);
        if (!m) break;
        items.push(h('li', null, inline(m[1])));
        i++;
      }
      blocks.push(h('ol', { className: 'ai-md-list' }, items));
      continue;
    }
    const para = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\s*[-*•]\s|\s*\d+[.)]\s)/.test(lines[i])) para.push(lines[i++]);
    blocks.push(h('p', null, inline(para.join(' '))));
  }
  return h('div', { className: 'ai-md' }, blocks);
}

function AiAssistant({ onClose }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const messages = state.aiMessages || [];
  const threads = state.aiThreads || [];
  const files = state.aiFiles || [];
  const lastContent = messages.length ? (messages[messages.length - 1].content || '') : '';
  const isStaff = API.user && (API.user.role === 'teacher' || API.user.role === 'admin');
  function loadThreads() {
    API.get('/assistant/threads').then(r => { state.aiThreads = r.items || []; schedule(); }).catch(() => {});
  }
  useEffect(() => {
    const body = document.body;
    const html = document.documentElement;
    const openedScreen = state.screen;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    };
    const scrollbarWidth = window.innerWidth - html.clientWidth;
    body.style.position = 'fixed';
    body.style.top = '-' + scrollY + 'px';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = scrollbarWidth + 'px';
    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      body.style.paddingRight = previous.paddingRight;
      if (state.screen === openedScreen) requestAnimationFrame(() => window.scrollTo(0, scrollY));
    };
  }, []);
  useEffect(loadThreads, []);
  useEffect(() => {
    const el = document.getElementById('ai-chat-log');
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, lastContent, busy, state.aiHistoryOpen]);

  function newChat() {
    state.aiThreadId = null; state.aiMessages = []; state.aiFiles = []; state.aiHistoryOpen = false;
    setText(''); schedule(true);
  }
  async function openThread(id) {
    try {
      const r = await API.get(`/assistant/threads/${id}/messages`);
      state.aiThreadId = id;
      state.aiMessages = (r.items || []).map(m => ({ role: m.role, content: m.content, attachments: m.attachments || [], createdAt: m.createdAt }));
      state.aiHistoryOpen = false; state.aiFiles = [];
      schedule(true);
    } catch (e) { notify(e.message); }
  }
  async function deleteThread(id, e) {
    if (e) e.stopPropagation();
    try {
      await API.del(`/assistant/threads/${id}`);
      if (state.aiThreadId === id) newChat();
      loadThreads(); notify('Chat deleted');
    } catch (err) { notify(err.message); }
  }
  function addFiles(fileList) {
    const picked = [...(fileList || [])].slice(0, 3);
    if (!picked.length) return;
    state.aiFiles = [...files, ...picked].slice(0, 3);
    schedule();
  }
  function stop() { if (state.aiAbort) { state.aiAbort.abort(); state.aiAbort = null; } }
  async function runChat({ prompt, history = [], attachments = [], attachmentIds = [], replaceFrom = null }) {
    if (busy) return;
    if (state.quizInProgress && state.activeQuiz) { openAiAssistant(); return; }
    if (!prompt.trim() && !attachments.length && !attachmentIds.length) { notify('Type a message or attach a file first'); return; }
    const userMsg = {
      role: 'user',
      content: prompt.trim() || `Review attached file${(attachments.length + attachmentIds.length) > 1 ? 's' : ''}`,
      attachments: attachments.map(f => ({ filename: f.name, mimeType: f.type, size: f.size })),
    };
    const convo = [...history, { role: 'user', content: userMsg.content }];
    state.aiMessages = replaceFrom === null ? [...messages, userMsg] : [...messages.slice(0, replaceFrom), userMsg];
    state.aiFiles = [];
    setText(''); setBusy(true); schedule(true);
    const controller = new AbortController();
    state.aiAbort = controller;
    try {
      const fd = new FormData();
      fd.append('message', userMsg.content);
      fd.append('stream', '1');
      if (state.aiThreadId) fd.append('threadId', state.aiThreadId);
      fd.append('messages', JSON.stringify(convo.slice(-12).map(m => ({ role: m.role, content: m.content }))));
      if (attachmentIds.length) fd.append('attachmentIds', JSON.stringify(attachmentIds));
      for (const f of attachments) fd.append('files', f);
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: API.token ? { Authorization: 'Bearer ' + API.token } : {},
        body: fd, signal: controller.signal,
      });
      if (!res.ok) {
        let data = {};
        try { data = await res.json(); } catch {}
        if (res.status === 403 && data.activeQuiz) {
          state.activeQuiz = data.activeQuiz; state.quizInProgress = true; state.aiOpen = false;
          openAiAssistant(); return;
        }
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('text/event-stream')) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '', finalReply = '';
        while (true) {
          // eslint-disable-next-line no-await-in-loop
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (!line.startsWith('data:')) continue;
            let ev;
            try { ev = JSON.parse(line.slice(5).trim()); } catch { continue; }
            if (ev.threadId && !state.aiThreadId) state.aiThreadId = ev.threadId;
            if (ev.attachments && ev.attachments.length) {
              const li = state.aiMessages.length - 1;
              state.aiMessages[li] = { ...state.aiMessages[li], attachments: ev.attachments };
            }
            if (ev.delta) {
              finalReply += ev.delta;
              const li = state.aiMessages.length - 1;
              if (state.aiMessages[li] && state.aiMessages[li].role === 'assistant') {
                state.aiMessages[li] = { ...state.aiMessages[li], content: finalReply };
              } else {
                state.aiMessages = [...state.aiMessages, { role: 'assistant', content: finalReply }];
              }
              schedule();
            }
            if (ev.done) finalReply = ev.reply || finalReply;
            if (ev.error) throw new Error(ev.error);
          }
        }
        const li = state.aiMessages.length - 1;
        if (finalReply.trim()) {
          if (!(state.aiMessages[li] && state.aiMessages[li].role === 'assistant')) {
            state.aiMessages = [...state.aiMessages, { role: 'assistant', content: finalReply.trim() }];
          }
        } else if (state.aiMessages[li] && state.aiMessages[li].role === 'assistant') {
          state.aiMessages = state.aiMessages.slice(0, -1);
        }
      } else {
        const data = await res.json();
        state.aiThreadId = data.threadId || state.aiThreadId;
        const li = state.aiMessages.length - 1;
        state.aiMessages[li] = { ...state.aiMessages[li], attachments: data.attachments || [] };
        state.aiMessages = [...state.aiMessages, { role: 'assistant', content: data.reply || 'No reply received.' }];
      }
      loadThreads();
    } catch (e) {
      if (e.name === 'AbortError') notify('Generation stopped');
      else state.aiMessages = [...state.aiMessages, { role: 'assistant', content: 'Sorry - ' + (e.message || 'The assistant is unavailable right now.'), error: true }];
    } finally { state.aiAbort = null; setBusy(false); schedule(true); }
  }
  function send(raw) {
    if (busy || (state.quizInProgress && state.activeQuiz)) return;
    const inputEl = document.getElementById('ai-input');
    // Read the live textarea value: the micro-renderer may defer state-driven
    // re-renders while the field is focused, so `text` can lag behind typing.
    const content = String(raw == null ? (inputEl ? inputEl.value : text) : raw).trim();
    const attached = state.aiFiles || [];
    if (!content && !attached.length) { notify('Type a message or attach a file first'); return; }
    if (inputEl) inputEl.value = '';
    const history = messages.filter(m => !m.error).map(m => ({ role: m.role, content: m.content }));
    runChat({ prompt: content, history, attachments: attached });
  }
  const suggestions = isStaff
    ? ['What needs grading?', 'What is due soon?', 'Explain a topic for me', 'Draft a message']
    : ['What is due soon?', 'What am I missing?', 'Explain a topic for me', 'Help me make a study plan'];
  return h('div', { className: 'ai-scrim', onClick: onClose },
    h('div', {
      className: 'ai-panel', onClick: e => e.stopPropagation(),
      onDragOver: e => e.preventDefault(),
      onDrop: e => { e.preventDefault(); addFiles(e.dataTransfer && e.dataTransfer.files); },
    },
      h('div', { className: 'ai-head' },
        h('div', { className: 'ai-orb-sm' }, h(Sparkles, { size: 18 })),
        h('div', { className: 'grow' }, h('strong', null, 'AI assistant'), h('span', null, 'Ask anything, attach files, or check your classes')),
        h('button', {
          className: 'icon-btn ai-head-btn', title: 'Chat history', 'aria-label': 'Chat history',
          onClick: () => { state.aiHistoryOpen = !state.aiHistoryOpen; if (state.aiHistoryOpen) loadThreads(); schedule(); },
        }, h(Clock3, { size: 15 })),
        h('button', { className: 'icon-btn ai-head-btn', title: 'New chat', 'aria-label': 'New chat', onClick: newChat }, h(Plus, { size: 16 })),
        h('button', { className: 'modal-close', title: 'Close', onClick: onClose }, h(X, { size: 18 }))),
      state.aiHistoryOpen
        ? h('div', { className: 'ai-history' },
            h('div', { className: 'ai-history-head' },
              h('strong', null, 'Chat history'),
              h('button', { className: 'dl-btn', onClick: () => {
                API.del('/assistant/history').then(() => { newChat(); loadThreads(); notify('History cleared'); }).catch(e => notify(e.message));
              } }, 'Clear all')),
            threads.length === 0
              ? h('p', { className: 'muted' }, 'No saved chats yet. Your conversations appear here so you can revisit them.')
              : h('div', { className: 'ai-thread-list' }, threads.map(t => h('div', {
                  key: t._id, className: 'ai-thread' + (String(state.aiThreadId) === String(t._id) ? ' active' : ''),
                  onClick: () => openThread(t._id),
                },
                  h('div', { className: 'grow' },
                    h('strong', null, t.title || 'New chat'),
                    h('span', null, (t.preview ? t.preview.slice(0, 90) : 'No messages') + ' · ' + (t.messageCount || 0) + ' messages · ' + timeAgo(t.updatedAt))),
                  h('button', { className: 'dl-btn', title: 'Delete chat', onClick: e => deleteThread(t._id, e) }, h(X, { size: 14 }))))))
        : h('div', { className: 'ai-log', id: 'ai-chat-log' },
            messages.length === 0
              ? h('div', { className: 'ai-welcome' },
                  h('div', { className: 'ai-welcome-icon' }, h(Sparkles, { size: 24 })),
                  h('h3', null, 'Hi! I’m your Classroom Studio assistant.'),
                  h('p', { className: 'muted' }, 'Ask any question, attach or drop files, or check your dashboard. Answers appear here as they’re written.'),
                  h('div', { className: 'ai-suggestions' }, suggestions.map(s => h('button', { key: s, type: 'button', className: 'ai-suggestion', onClick: () => send(s) }, s))))
              : [
                  ...messages.map((m, i) => h('div', { key: i, className: 'ai-msg ai-msg-' + m.role },
                    h('div', { className: 'ai-bubble' + (m.error ? ' ai-error' : '') },
                      m.role === 'assistant' && !m.error ? h(AiMarkdown, { text: m.content }) : m.content,
                      m.attachments && m.attachments.length > 0 && h('div', { className: 'ai-attach-chips' }, m.attachments.map((a, j) => a.upload
                        ? h(FileCard, { key: j, compact: true, m: { upload: a.upload, name: a.filename || 'File', mimeType: a.mimeType, size: a.size } })
                        : h('span', { key: j, className: 'ai-attach-chip' }, h(Paperclip, { size: 11 }), a.filename || 'File'))),
                      m.role === 'assistant' && !m.error && h('div', { className: 'ai-msg-actions' },
                        h('button', { className: 'ai-action-btn', title: 'Copy reply', onClick: () => copyText(m.content, 'AI reply') }, h(Copy, { size: 12 })))
                    )
                  )),
                  busy && h('div', { className: 'ai-msg ai-msg-assistant' },
                    h('div', { className: 'ai-bubble ai-typing' },
                      h('span', { className: 'ai-typing-dots' }, h('i', null), h('i', null), h('i', null))
                    )
                  ),
                ]),
      h('form', { className: 'ai-composer', onSubmit: e => { e.preventDefault(); send(); } },
        files.length > 0 && h('div', { className: 'ai-file-row' }, files.map((f, i) => h('span', { key: i, className: 'ai-file-chip' },
          h(Paperclip, { size: 11 }), ' ' + f.name,
          h('button', { type: 'button', className: 'dl-btn', title: 'Remove', onClick: () => { state.aiFiles = files.filter((_, j) => j !== i); schedule(); } }, h(X, { size: 11 }))))),
        h('div', { className: 'ai-composer-row' },
          h('label', { className: 'ai-file-btn', title: 'Attach or drop files (up to 3)' },
            h(Paperclip, { size: 16 }),
            h('input', {
              type: 'file', multiple: true,
              accept: '.txt,.md,.markdown,.csv,.json,.log,.js,.py,.html,.css,.xml,.yaml,.yml,.pdf',
              style: { display: 'none' },
              onChange: e => { addFiles(e.target.files); e.target.value = ''; },
            })),
          h('textarea', {
            id: 'ai-input', rows: 1, value: text,
            onInput: e => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(120, e.target.scrollHeight) + 'px'; },
            onKeyDown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } },
            placeholder: 'Message AI assistant...', maxLength: 3000,
          }),
          busy
            ? h('button', { className: 'ai-stop-btn', type: 'button', title: 'Stop generating', onClick: stop }, h(Square, { size: 12 }))
            : h('button', { className: 'ai-send-btn', type: 'button', title: 'Send message', 'aria-label': 'Send message', onClick: () => send() }, h(ArrowUp, { size: 18 }))))));
}

function fmtDate(d) { if (!d) return ''; const x = new Date(d); if (isNaN(x)) return ''; return x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + (x.getHours() || x.getMinutes() ? ', ' + x.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''); }
// Hides most of an email address: flashing679@gmail.com -> fl-------9@gmail.com
function maskEmail(email) {
  const str = String(email || '');
  const at = str.indexOf('@');
  if (at < 1) return str;
  const local = str.slice(0, at);
  const head = local.slice(0, Math.min(2, local.length));
  const tail = local.length > 3 ? local.slice(-1) : '';
  const hidden = '-'.repeat(Math.max(3, local.length - head.length - tail.length));
  return head + hidden + tail + str.slice(at);
}
function fmtBytes(n) { n = Number(n || 0); if (n < 1024) return n + ' B'; if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB'; return (n / 1024 / 1024).toFixed(1) + ' MB'; }
// Plain-language explanation of the late penalty (DailyPenalty in src/domain/grading).
function latePenaltyHint(percent, pointsPossible, unit = 'day') {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  if (!p) return 'No penalty - late work keeps its points.';
  const pts = Number(pointsPossible) > 0 ? Number(pointsPossible) : 100;
  const u = ['hour', 'day', 'week'].includes(unit) ? unit : 'day';
  const cut = Math.min(100, p * 3);
  const result = Math.max(0, Math.round(pts * (1 - cut / 100) * 10) / 10);
  return `${p}% off per ${u} late (max 100%). Example: ${pts} pts turned in 3 ${u}s late -> -${cut}% -> ${result} pts.`;
}

// ---------- Admin dashboard ----------
function AdminStat({ label, value, sub, icon }) {
  return h('div', { className: 'card admin-kpi' },
    h('div', { className: 'kpi-top' },
      h('span', { className: 'kpi-icon' }, h(icon, { size: 18 })),
      h('p', { className: 'eyebrow' }, label)),
    h('div', null,
      h('h2', null, String(value === undefined || value === null ? '·' : value)),
      sub && h('span', { className: 'kpi-sub' }, sub)));
}

function AdminBar({ label, value, total, color }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return h('div', { style: { marginBottom: '10px' } },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' } },
      h('span', null, label), h('strong', null, value + ' · ' + pct + '%')),
    h('div', { style: { height: '8px', borderRadius: '99px', background: 'var(--soft)', overflow: 'hidden' } },
      h('div', { style: { height: '100%', width: pct + '%', background: color || 'var(--mint)', borderRadius: '99px' } })));
}

function AdminDashboard() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  function load() {
    setErr('');
    API.get('/admin/overview').then(setData).catch(e => { setErr(e.message); setData({}); });
  }
  useEffect(load, []);
  const d = data;

  let body = h(Loading, null);
  if (d) {
    const uptime = Math.floor(d.system.uptimeSeconds / 3600) + 'h ' + Math.floor((d.system.uptimeSeconds % 3600) / 60) + 'm';
    const attention = [
      d.needsAttention.inactiveUsers > 0 && [d.needsAttention.inactiveUsers + ' inactive account' + (d.needsAttention.inactiveUsers === 1 ? '' : 's'), 'users', { status: 'inactive' }],
      d.needsAttention.neverLoggedIn > 0 && [d.needsAttention.neverLoggedIn + ' never signed in', 'users', { status: 'never' }],
      d.needsAttention.trashedClasses > 0 && [d.needsAttention.trashedClasses + ' class' + (d.needsAttention.trashedClasses === 1 ? '' : 'es') + ' in trash', 'classes', { state: 'trashed' }],
      d.needsAttention.archivedClasses > 0 && [d.needsAttention.archivedClasses + ' archived class' + (d.needsAttention.archivedClasses === 1 ? '' : 'es'), 'classes', { state: 'archived' }],
      d.needsAttention.openSupport > 0 && [d.needsAttention.openSupport + ' open support request' + (d.needsAttention.openSupport === 1 ? '' : 's'), 'support', { status: 'open' }],
    ].filter(Boolean);

    const attentionStrip = attention.length > 0 && h('div', { className: 'attention-strip' },
      h('strong', null, 'Needs attention'),
      attention.map(([label, target, patch]) => h('button', {
        key: label, className: 'attention-chip',
        onClick: () => { state.adminIntent = { screen: target, patch }; go(target); },
      }, label, h(ChevronRight, { size: 13 }))));

    const kpis = h('div', { className: 'admin-kpis' },
      h(AdminStat, { label: 'TOTAL USERS', value: d.users.total, sub: d.users.activeLast7Days + ' active this week', icon: Users }),
      h(AdminStat, { label: 'STUDENTS', value: d.users.student, sub: d.users.newLast30Days + ' joined in 30 days', icon: GraduationCap }),
      h(AdminStat, { label: 'TEACHERS', value: d.users.teacher, sub: d.classes.active + ' active classes', icon: BookOpen }),
      h(AdminStat, { label: 'ADMINS', value: d.users.admin, sub: d.users.inactive + ' inactive accounts', icon: ShieldCheck }),
      h(AdminStat, { label: 'ACTIVE CLASSES', value: d.classes.active, sub: d.classes.archived + ' archived · ' + d.classes.trashed + ' trashed', icon: LayoutGrid }),
      h(AdminStat, { label: 'ENROLLMENTS', value: d.enrollments, sub: d.classes.total + ' classes total', icon: UserCheck }),
      h(AdminStat, { label: 'CLASSWORK', value: d.classwork, sub: d.submissions.total + ' submissions · ' + d.submissions.graded + ' graded', icon: ClipboardCheck }),
      h(AdminStat, { label: 'STORAGE', value: fmtBytes(d.storage.bytes), sub: d.storage.files + ' files uploaded', icon: Archive }));

    const auditItems = d.recentAudit || [];
    const activityCard = h('div', { className: 'card section-card' },
      h('div', { className: 'section-title' },
        h('h2', null, 'Recent activity'),
        h('button', { onClick: () => go('audit') }, 'Open audit log')),
      auditItems.length === 0
        ? h('p', { className: 'muted' }, 'No activity recorded yet.')
        : h('div', { className: 'admin-timeline' }, auditItems.slice(0, 9).map(a =>
            h('div', { key: a._id },
              h('i', { className: /user|settings/.test(a.action) ? 'gold' : /class|enrollment/.test(a.action) ? 'orange' : '' }),
              h('section', null,
                h('strong', null, a.summary || a.action),
                h('span', null, (a.actorName || 'System') + ' · ' + fmtDate(a.createdAt)))))));

    const quickCard = h('div', { className: 'card section-card' },
      h(SectionTitle, { title: 'Quick actions' }),
      h('div', { className: 'quick-tiles' },
        [['users', Users, 'Users & roles'], ['classes', BookOpen, 'Classes'], ['support', Inbox, 'Support'],
         ['audit', Activity, 'Audit log'], ['settings', Settings, 'Settings'], ['notifications', Bell, 'Notifications']].map(([id, icon, label]) =>
          h('button', { key: id, className: 'quick-tile', onClick: () => go(id) }, h(icon, { size: 18 }), h('span', null, label)))));

    const healthCard = h('div', { className: 'card section-card' },
      h(SectionTitle, { title: 'System health' }),
      h('div', { className: 'health-grid' },
        [['Database', d.system.dbState === 1 ? 'Connected' : 'Disconnected', d.system.dbState === 1],
         ['Uptime', uptime, true],
         ['Node', d.system.node, true],
         ['Memory', d.system.memoryMb + ' MB', true]].map(([k, v, good]) =>
          h('div', { key: k, className: 'health-item' },
            h('span', { className: 'health-dot' + (good ? ' ok' : ' bad') }),
            h('div', null, h('strong', null, v), h('span', null, k))))),
      h('p', { className: 'muted', style: { margin: '10px 0 0', fontSize: '11.5px' } },
        'Live values from the running server. Uptime resets when the service restarts (the free tier sleeps after inactivity), so a short uptime is normal.'));

    const maxSignup = Math.max(1, ...((d.signupsByMonth || []).map(m => m.count)));
    const communityCard = h('div', { className: 'card section-card' },
      h(SectionTitle, { title: 'Community' }),
      h(AdminBar, { label: 'Students', value: d.users.student, total: d.users.total, color: '#338F83' }),
      h(AdminBar, { label: 'Teachers', value: d.users.teacher, total: d.users.total, color: '#4C6FFF' }),
      h(AdminBar, { label: 'Admins', value: d.users.admin, total: d.users.total, color: '#B45309' }),
      h('div', { className: 'meta-row' },
        h('span', null, d.conversations + ' conversations'),
        h('span', null, d.messages + ' messages'),
        h('span', null, d.users.inactive + ' inactive')),
      h('div', { className: 'sub-breakdown' },
        [['Submitted', (d.submissions.byStatus || {}).submitted || 0], ['Graded', (d.submissions.byStatus || {}).returned || 0], ['Missing', (d.submissions.byStatus || {}).missing || 0]].map(([label, n]) =>
          h('span', { key: label, className: 'sub-chip' }, h('strong', null, String(n)), label))),
      h('div', { className: 'signup-chart-wrap' },
        h('strong', null, 'New users (last 6 months)'),
        h('div', { className: 'signup-chart' }, (d.signupsByMonth || []).map(m =>
          h('div', { key: m.month, className: 'signup-bar' },
            h('strong', null, String(m.count)),
            h('div', { className: 'signup-bar-track' }, h('div', { className: 'signup-bar-fill', style: { height: Math.max(4, Math.round((m.count / maxSignup) * 100)) + '%' } })),
            h('span', null, m.month))))),
      d.storage.byContext && d.storage.byContext.length > 0 && h('div', { className: 'storage-list' },
        h('strong', null, 'Storage by type'),
        d.storage.byContext.slice(0, 4).map(s => h('div', { key: s.context, className: 'storage-row' },
          h('span', null, s.context), h('span', null, s.files + ' files · ' + fmtBytes(s.bytes))))));
    const signups = d.recentSignups || [];
    const newestCard = h('div', { className: 'card section-card' },
      h(SectionTitle, { title: 'Newest accounts' }),
      signups.length === 0
        ? h('p', { className: 'muted' }, 'No accounts yet.')
        : h('div', { className: 'list' }, signups.map(u =>
            h('div', { className: 'assignment-row', key: u._id, style: { cursor: 'default' } },
              h(Avatar, { name: u.name, size: 'sm' }),
              h('div', { className: 'grow' }, h('strong', null, u.name), h('span', null, u.email)),
              h(Badge, { tone: u.role === 'admin' ? 'orange' : u.role === 'teacher' ? 'yellow' : 'green' }, u.role)))));

    const topClassesCard = h('div', { className: 'card section-card' },
      h('div', { className: 'section-title' }, h('h2', null, 'Largest classes'), h('button', { onClick: () => go('classes') }, 'All classes')),
      (d.topClasses || []).length === 0 ? h('p', { className: 'muted' }, 'No classes yet.')
        : h('div', { className: 'list' }, d.topClasses.map(c => h('button', { key: c._id, className: 'assignment-row', onClick: () => openClass(c._id) },
            h('div', { className: 'file-icon' }, h(BookOpen, { size: 18 })),
            h('div', { className: 'grow' }, h('strong', null, c.title), h('span', null, (c.ownerName || 'No owner') + (c.archived ? ' · archived' : ''))),
            h('span', { className: 'admin-count' }, c.students + ' students'),
            h(ChevronRight, { size: 16 })))));

    const supportCard = h('div', { className: 'card section-card' },
      h('div', { className: 'section-title' }, h('h2', null, 'Support'), h('button', { onClick: () => go('support') }, 'Open inbox')),
      h('div', { className: 'support-summary' }, h('strong', null, String(d.support.open)), h('span', null, 'open request' + (d.support.open === 1 ? '' : 's'))),
      (d.support.recent || []).length === 0 ? h('p', { className: 'muted' }, 'No requests yet.')
        : h('div', { className: 'list' }, d.support.recent.slice(0, 4).map(t => h('div', { key: t._id, className: 'assignment-row', style: { cursor: 'default' } },
            h('div', { className: 'grow' }, h('strong', null, t.subject), h('span', null, t.name + ' · ' + t.role)),
            h('span', { className: 'pill ' + (t.status === 'resolved' ? 'pill-active' : 'pill-archived') }, t.status)))));

    body = h(Fragment, null,
      attentionStrip,
      kpis,
      h('div', { className: 'admin-split' }, activityCard, h('div', { className: 'stack-col' }, quickCard, healthCard)),
      h('div', { className: 'admin-split' }, communityCard, newestCard),
      h('div', { className: 'admin-split' }, topClassesCard, supportCard));
  }

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'hero compact admin-hero' },
      h('div', null,
        h(Badge, null, 'Admin console'),
        h('h1', null, 'Welcome back, ' + ((API.user && API.user.name) || 'Admin').split(' ')[0]),
        h('p', null, 'Everything in your workspace: users, classes, activity, storage and health.')),
      h('div', { className: 'hero-actions' },
        h('button', { className: 'btn btn-ghost', onClick: () => { load(); notify('Refreshed'); } }, 'Refresh'),
        h('button', { className: 'btn btn-primary', onClick: () => { state.openCreateUser = true; go('users'); } }, h(Plus, { size: 16 }), ' Add user'))),
    err && h('p', { className: 'muted' }, 'Could not load overview: ' + err),
    body);
}
// ---------- Calendar (Google Classroom-style due-date calendar; here it's interactive) ----------
function CalendarScreen() {
  const [ref, setRef] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState(null);
  const ev = useAsync(() => API.get('/calendar').then(r => r.items), []);
  const year = ref.getFullYear(), month = ref.getMonth();
  const first = new Date(year, month, 1), startDay = first.getDay(), daysIn = new Date(year, month + 1, 0).getDate();
  const cells = []; for (let i = 0; i < startDay; i++) cells.push(null); for (let d = 1; d <= daysIn; d++) cells.push(new Date(year, month, d)); while (cells.length % 7) cells.push(null);
  const events = ev.data || [];
  const keyOf = d => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
  const evOn = d => events.filter(e => keyOf(new Date(e.start)) === keyOf(d));
  const today = new Date(); const isToday = d => d && keyOf(d) === keyOf(today);
  const monthName = ref.toLocaleString(undefined, { month: 'long', year: 'numeric' });
  const upcoming = events.filter(e => new Date(e.start).getTime() >= Date.now()).sort((a, b) => new Date(a.start) - new Date(b.start)).slice(0, 8);
  const displayed = selectedDay ? evOn(selectedDay) : upcoming;

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'card calendar-card' },
      h('div', { className: 'calendar-head' },
        h('button', { className: 'icon-btn', onClick: () => setRef(new Date(year, month - 1, 1)) }, h(ArrowLeft, { size: 18 })),
        h('h2', null, monthName),
        h('button', { className: 'icon-btn', onClick: () => setRef(new Date(year, month + 1, 1)) }, h(ArrowRight, { size: 18 })),
        h('button', { className: 'btn btn-secondary', onClick: () => setRef(new Date()) }, 'Today'),
        h('button', { className: 'btn btn-secondary', onClick: () => API.download('/calendar.ics', 'calendar.ics').catch(e=>notify(e.message)) }, 'Export .ics')),
      h('div', { className: 'weekdays' }, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => h('span', { key: d }, d))),
      h('div', { className: 'month-grid' }, cells.map((d, i) => h('div', { key: i, className: `${d ? '' : 'muted'} ${isToday(d) ? 'today' : ''} ${d && selectedDay && keyOf(d) === keyOf(selectedDay) ? 'day-selected' : ''}`.trim(), onClick: d ? () => setSelectedDay(d) : undefined, style: d ? { cursor: 'pointer' } : null },
        d ? h('b', null, d.getDate()) : h('b', null, ''),
        d ? evOn(d).slice(0, 3).map((e, j) => h('span', { className: `event e${j % 3}`, key: e.id, title: e.title, onClick: ev => { ev.stopPropagation(); openClasswork(e.classId, e.id); } }, e.title)) : null)))),
    h('div', { className: 'card section-card' },
      h(SectionTitle, { title: selectedDay ? 'On ' + selectedDay.toLocaleDateString() : 'Upcoming' }),
      ev.error ? h(Err, { msg: ev.error, onRetry: ev.reload })
        : ev.loading ? h(Loading, null) : displayed.length === 0 ? h('p', { className: 'muted' }, 'No due dates.') :
        h('div', { className: 'list' }, displayed.map(e => h('button', { className: 'assignment-row', key: e.id, onClick: () => openClasswork(e.classId, e.id) },
          h('div', { className: 'file-icon' }, h(CalendarDays, { size: 18 })),
          h('div', { className: 'grow' }, h('strong', null, e.title), h('span', null, e.className || '')),
          h('div', { className: 'due' }, h('strong', null, fmtDate(e.start)), h('span', null, `${e.pointsPossible || 0} pts`)), h(ChevronRight, { size: 17 }))))));
}

// ---------- Admin: shared pager ----------
function AdminPager({ page, pages, onPage }) {
  if (!pages || pages <= 1) return null;
  return h('div', { className: 'admin-pager' },
    h('button', { className: 'pager-btn', disabled: page <= 1, onClick: () => onPage(page - 1) }, '← Prev'),
    h('span', { className: 'pager-info' }, `Page ${page} of ${pages}`),
    h('button', { className: 'pager-btn', disabled: page >= pages, onClick: () => onPage(page + 1) }, 'Next →'));
}

// ---------- Admin: user directory ----------
let usersSearchTimer = null;
let usersLoadSeq = 0;
let usersDetailSeq = 0;
let usersCache = {};

function AdminUsersScreen() {
  const me = API.user ? API.user._id.toString() : '';
  const [filters, setFilters] = useState({ q: '', role: '', status: '', sort: 'recent', page: 1 });
  // Deep link from the overview "Needs attention" strip.
  if (state.adminIntent && state.adminIntent.screen === 'users') {
    const patch = state.adminIntent.patch || {};
    state.adminIntent = null;
    setFilters(f => ({ ...f, ...patch, page: 1 }));
  }
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  // The Overview "Add user" shortcut asks this screen to open the create form.
  const createOpen = showCreate || !!state.openCreateUser;
  const [nf, setNf] = useState({ name: '', email: '', password: '', role: 'student', school: '' });
  const [detailId, setDetailId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [resetPw, setResetPw] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showResetPw, setShowResetPw] = useState(false);
  const [qInput, setQInput] = useState('');
  const [selected, setSelected] = useState([]);
  const [bulkRole, setBulkRole] = useState('teacher');

  function onSearchInput(e) {
    const v = e.target.value;
    setQInput(v);
    clearTimeout(usersSearchTimer);
    usersSearchTimer = setTimeout(() => setFilter({ q: v }), 250);
  }

  function toggleSelect(x) { setSelected(s => (s.includes(x._id) ? s.filter(id => id !== x._id) : [...s, x._id])); }

  // Latest response wins: slow, older requests can no longer overwrite newer ones.
  function load(overrides) {
    const f = { ...filters, ...(overrides || {}) };
    const key = [f.q, f.role, f.status, f.sort, f.page].join('|');
    if (usersCache[key]) setData(usersCache[key]); // instant paint of the last known result
    const seq = ++usersLoadSeq;
    setLoading(true);
    const qs = new URLSearchParams({ q: f.q, role: f.role, status: f.status, sort: f.sort, page: String(f.page), limit: '25' });
    API.get('/admin/users?' + qs.toString())
      .then(r => { if (seq !== usersLoadSeq) return; usersCache[key] = r; setData(r); })
      .catch(e => { if (seq !== usersLoadSeq) return; notify(e.message); setData({ items: [], total: 0, pages: 1, page: 1, counts: null }); })
      .then(() => { if (seq === usersLoadSeq) setLoading(false); });
  }
  useEffect(() => { load(); }, [filters]);
  function setFilter(patch) { setFilters(f => ({ ...f, page: 1, ...patch })); }
  function clearFilters() { setQInput(''); clearTimeout(usersSearchTimer); setFilters({ q: '', role: '', status: '', sort: 'recent', page: 1 }); }

  // Patch the table row and the open drawer at once (optimistic updates).
  function patchUser(id, patch) {
    setData(d => d && ({ ...d, items: d.items.map(x => (String(x._id) === String(id) ? { ...x, ...patch } : x)) }));
    setDetail(d => (d && d.user && String(d.user._id) === String(id) ? { ...d, user: { ...d.user, ...patch } } : d));
  }

  async function applyBulk(action) {
    try {
      const body = action === 'role' ? { ids: selected, action, role: bulkRole } : { ids: selected, action };
      const r = await API.post('/admin/users/bulk', body);
      notify(`Updated ${r.updated} account(s)`);
      setSelected([]); usersCache = {}; load();
    } catch (e) { notify(e.message); }
  }

  function openDetail(u) {
    setDetailId(u._id); setDetailError(''); setResetPw(''); setConfirmDelete(false);
    // Show the row we already have immediately; richer details stream in.
    setDetail({ user: u, classes: [], recentAudit: [], ownedClasses: 0, loading: true });
    const seq = ++usersDetailSeq;
    API.get('/admin/users/' + u._id)
      .then(d => { if (seq === usersDetailSeq) setDetail(d); })
      .catch(e => { if (seq !== usersDetailSeq) return; setDetailError(e.message); setDetail(d => d && { ...d, loading: false }); });
  }
  function closeDetail() { usersDetailSeq++; setDetailId(null); setDetail(null); setDetailError(''); setConfirmDelete(false); }

  async function createUser(e) {
    e.preventDefault();
    if (!nf.name || !nf.email || !nf.password) return;
    setBusy(true);
    try {
      await API.post('/users', nf);
      notify('User created');
      setNf({ name: '', email: '', password: '', role: 'student', school: '' });
      state.openCreateUser = false; setShowCreate(false); usersCache = {}; load();
    } catch (ex) { notify(ex.message); } finally { setBusy(false); }
  }
  async function toggleActive(u) {
    const next = u.active === false; // activating an inactive account, or the reverse
    patchUser(u._id, { active: next });
    try { await API.patch('/users/' + u._id, { active: next }); notify(next ? 'Account activated' : 'Account deactivated'); usersCache = {}; }
    catch (e) { patchUser(u._id, { active: !next }); notify(e.message); }
  }
  async function changeRole(u, role) {
    if (String(u._id) === me) { notify('You cannot change your own role'); return; }
    const prev = u.role;
    patchUser(u._id, { role });
    try { await API.patch('/users/' + u._id, { role }); notify('Role updated'); usersCache = {}; }
    catch (e) { patchUser(u._id, { role: prev }); notify(e.message); }
  }
  async function resetPassword() {
    if (resetPw.length < 8) { notify('Password must be at least 8 characters'); return; }
    setBusy(true);
    try { await API.post('/admin/users/' + detailId + '/reset-password', { password: resetPw }); notify('Password reset'); setResetPw(''); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function deleteUser() {
    setBusy(true);
    try { await API.del('/admin/users/' + detailId); notify('Account deleted'); closeDetail(); usersCache = {}; load(); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }

  const cCounts = (data && data.counts) || null;
  const roleChips = [['', 'All', cCounts && cCounts.total], ['student', 'Students', cCounts && cCounts.student], ['teacher', 'Teachers', cCounts && cCounts.teacher], ['admin', 'Admins', cCounts && cCounts.admin]];
  const u = detail ? detail.user : null;

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'card', style: { padding: '14px' } },
      h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'center' } },
        h('div', null, h('strong', null, 'User directory'),
          h('p', { className: 'muted' }, data ? `${data.total} accounts · filter, reset passwords or export` : 'Loading...')),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          h('button', { className: 'btn btn-secondary', onClick: () => { state.openCreateUser = false; setShowCreate(!createOpen); } }, createOpen ? 'Cancel' : '+ Add user'),
          h('button', { className: 'btn btn-secondary', onClick: () => API.download('/admin/users/export.pdf', 'users.pdf').catch(e => notify(e.message)) }, 'Export PDF'))),
      createOpen && h('form', { className: 'user-create-form', onSubmit: createUser },
        h('div', { className: 'user-create-grid' },
          h('label', null, 'Full name', h('input', { value: nf.name, onChange: e => setNf(f => ({ ...f, name: e.target.value })), placeholder: 'Ayesha Khan', required: true })),
          h('label', null, 'Email', h('input', { value: nf.email, onChange: e => setNf(f => ({ ...f, email: e.target.value })), placeholder: 'ayesha@school.pk', type: 'email', required: true })),
          h('label', null,
            h('span', { className: 'label-row' }, 'Temporary password',
              h('button', { type: 'button', className: 'text-button', onClick: () => setNf(f => ({ ...f, password: 'Cs' + Math.random().toString(36).slice(2, 8) + '9!' })) }, 'Generate')),
            h('div', { className: 'password-field' },
              h('input', { value: nf.password, onChange: e => setNf(f => ({ ...f, password: e.target.value })), placeholder: 'At least 8 characters', type: showNewPw ? 'text' : 'password', required: true, minLength: 8 }),
              h('button', { type: 'button', className: 'pw-toggle', title: showNewPw ? 'Hide password' : 'Show password', onClick: () => setShowNewPw(v => !v) }, h(showNewPw ? EyeOff : Eye, { size: 16 })))),
          h('label', null, 'Role', h('select', { value: nf.role, onChange: e => setNf(f => ({ ...f, role: e.target.value })) },
            h('option', { value: 'student' }, 'Student'), h('option', { value: 'teacher' }, 'Teacher'), h('option', { value: 'admin' }, 'Admin'))),
          h('label', null, 'Institution (optional)', h('input', { value: nf.school, onChange: e => setNf(f => ({ ...f, school: e.target.value })), placeholder: 'School or organization' }))),
        h('div', { className: 'user-create-actions' },
          h('button', { className: 'btn btn-primary', type: 'submit', disabled: busy }, 'Create user'),
          h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => { state.openCreateUser = false; setShowCreate(false); } }, 'Cancel')))),
    h('div', { className: 'users-toolbar' },
      h('div', { className: 'search-box search-box-lg', style: { flex: '1 1 260px' } }, h(Search, { size: 17 }),
        h('input', { type: 'search', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', 'data-lpignore': 'true', 'data-1p-ignore': 'true', 'data-bwignore': 'true', 'aria-autocomplete': 'none', name: 'user-filter', spellcheck: 'false', value: qInput, onInput: onSearchInput, onKeyDown: e => { if (e.key === 'Enter') { clearTimeout(usersSearchTimer); setFilter({ q: qInput }); } }, placeholder: 'Search by name, email, or institution...' }),
        qInput && h('button', { type: 'button', className: 'search-clear', title: 'Clear search', onClick: () => { setQInput(''); clearTimeout(usersSearchTimer); setFilter({ q: '' }); } }, h(X, { size: 14 }))),
      roleChips.map(([val, label, n]) => h('button', { key: val || 'all', className: filters.role === val ? 'btn btn-primary' : 'btn btn-secondary', onClick: () => setFilter({ role: val }) }, label + (n !== null && n !== undefined ? ' · ' + n : ''))),
      h('button', { className: filters.status === 'inactive' ? 'btn btn-primary' : 'btn btn-secondary', onClick: () => setFilter({ status: filters.status === 'inactive' ? '' : 'inactive' }) }, 'Inactive' + (cCounts ? ' · ' + cCounts.inactive : '')),
      h('button', { className: filters.status === 'never' ? 'btn btn-primary' : 'btn btn-secondary', onClick: () => setFilter({ status: filters.status === 'never' ? '' : 'never' }) }, 'Never signed in'),
      h(MenuSelect, {
        value: filters.sort, className: 'admin-sort', menuWidth: 180, onChange: v => setFilter({ sort: v }),
        options: [{ value: 'recent', label: 'Newest' }, { value: 'name', label: 'Name' }, { value: 'lastLogin', label: 'Last login' }, { value: 'role', label: 'Role' }],
      })),
    data === null ? h(Loading, null)
      : data.items.length === 0 ? h('div', { className: 'card empty-state' },
          h('h3', null, 'No users match these filters'),
          h('p', null, 'Try another search term, or clear the filters to see everyone.'),
          h('div', { className: 'users-empty-actions' },
            h('button', { className: 'btn btn-secondary', onClick: clearFilters }, 'Clear filters'),
            h('button', { className: 'btn btn-secondary', onClick: () => { state.openCreateUser = false; setShowCreate(!createOpen); } }, '+ Add user')))
      : h('div', { className: 'card table-card' },
        loading && h('div', { className: 'table-loading-bar' }),
        selected.length > 0 && h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', padding: '10px 12px', borderBottom: '1px solid var(--line)' } },
          h('strong', null, selected.length + ' selected'),
          h('button', { className: 'dl-btn', onClick: () => applyBulk('activate') }, 'Activate'),
          h('button', { className: 'dl-btn', onClick: () => applyBulk('deactivate') }, 'Deactivate'),
          h('select', { value: bulkRole, onChange: e => setBulkRole(e.target.value), style: { padding: '5px', borderRadius: '7px', border: '1px solid var(--line)' } },
            h('option', { value: 'student' }, 'Student'), h('option', { value: 'teacher' }, 'Teacher'), h('option', { value: 'admin' }, 'Admin')),
          h('button', { className: 'dl-btn', onClick: () => applyBulk('role') }, 'Set role'),
          h('button', { className: 'dl-btn', onClick: () => setSelected([]) }, 'Clear')),
        h('div', { className: 'table-scroll' },
          h('table', { className: 'admin-users-table' },
            h('thead', null, h('tr', null, h('th', null,
              h('input', { type: 'checkbox', title: 'Select all on this page', checked: data.items.length > 0 && data.items.every(x => selected.includes(x._id)), onChange: e => setSelected(e.target.checked ? data.items.map(x => x._id) : []) })),
              h('th', null, 'User'), h('th', null, 'Role'), h('th', null, 'Status'), h('th', null, 'Classes'), h('th', null, 'Last login'), h('th', null, 'Actions'))),
            h('tbody', null, data.items.map(x => h('tr', { key: x._id, className: 'clickable-row', onClick: () => openDetail(x) },
              h('td', null, h('input', { type: 'checkbox', checked: selected.includes(x._id), onClick: e => e.stopPropagation(), onChange: () => toggleSelect(x) })),
              h('td', null, h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
                h(Avatar, { name: x.name, size: 'sm', src: avatarSrc(x) }),
                h('div', null, h('strong', null, x.name), h('div', { className: 'muted', style: { fontSize: '12px' } }, x.email)))),
              h('td', null, h('span', { className: 'pill pill-' + (x.role === 'admin' ? 'archived' : x.role === 'teacher' ? 'active' : 'inactive') }, x.role)),
              h('td', null, h('button', { className: 'pill ' + (x.active === false ? 'pill-inactive' : 'pill-active'), onClick: e => { e.stopPropagation(); toggleActive(x); }, disabled: String(x._id) === me }, x.active === false ? 'Inactive' : 'Active')),
              h('td', null, h('div', { className: 'class-counts' },
                h('span', { className: 'mini-pill', title: 'Classes this user is a member of' }, (x.classCount || 0) + ' member' + (x.classCount === 1 ? '' : 's')),
                x.ownedClassCount > 0 && h('span', { className: 'mini-pill mini-pill-owner', title: 'Classes this user owns (teacher)' }, x.ownedClassCount + ' owner'))),
              h('td', null, x.lastLoginAt ? fmtDate(x.lastLoginAt) : 'Never'),
              h('td', null, h('button', { className: 'dl-btn', onClick: e => { e.stopPropagation(); openDetail(x); } }, 'Manage')))))),
        h(AdminPager, { page: data.page, pages: data.pages, onPage: p => setFilters(f => ({ ...f, page: p })) })),
    detailId && h('div', { className: 'drawer-scrim', onClick: closeDetail },
      h('aside', { className: 'user-drawer', onClick: e => e.stopPropagation() },
        h('div', { className: 'drawer-head' },
          h('div', { className: 'drawer-id' },
            u && h(Avatar, { name: u.name, src: avatarSrc(u) }),
            h('div', null,
              h('strong', null, u ? u.name : 'Loading...'),
              u && h('span', null, u.email),
              u && h('div', { className: 'drawer-pills' },
                h('span', { className: 'pill pill-' + (u.role === 'admin' ? 'archived' : u.role === 'teacher' ? 'active' : 'inactive') }, u.role),
                h('span', { className: 'pill ' + (u.active === false ? 'pill-trashed' : 'pill-active') }, u.active === false ? 'inactive' : 'active')))),
          h('button', { className: 'icon-btn', title: 'Close', onClick: closeDetail }, h(X, { size: 18 }))),
        h('div', { className: 'drawer-body' },
          !detail ? h(Loading, null)
            : h(Fragment, null,
              detailError && h('div', { className: 'drawer-error' }, detailError),
              detail.loading && h('div', { className: 'drawer-note' }, 'Loading details...'),
              h('div', { className: 'drawer-meta' },
                [['Member since', u && u.createdAt ? fmtDate(u.createdAt) : '·'], ['Last login', u && u.lastLoginAt ? fmtDate(u.lastLoginAt) : 'never'], ['Institution', (u && u.school) || '·'], ['Owned classes', detail.loading ? '...' : String(detail.ownedClasses || 0)]].map(([k, v]) =>
                  h('div', { key: k, className: 'drawer-meta-row' }, h('span', null, k), h('strong', null, v)))),
              !detail.loading && h('div', { className: 'drawer-section' },
                h('strong', null, 'Classes (' + detail.classes.length + ')'),
                detail.classes.length === 0 ? h('p', { className: 'muted' }, 'Not enrolled in any class.') :
                  h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' } },
                    detail.classes.map(c => h('button', { key: c._id, className: 'dl-btn', onClick: () => { closeDetail(); openClass(c._id); } }, c.title + ' · ' + c.role)))),
              h('div', { className: 'drawer-section' },
                h('strong', null, 'Access'),
                h('div', { className: 'drawer-access' },
                  h('label', null, 'Role', h(MenuSelect, {
                    value: u ? u.role : '', className: 'drawer-role', menuWidth: 170,
                    onChange: v => changeRole(u, v),
                    options: [{ value: 'student', label: 'Student' }, { value: 'teacher', label: 'Teacher' }, { value: 'admin', label: 'Admin' }],
                  })),
                  h('button', { className: 'btn btn-secondary', disabled: !u || String(u._id) === me, onClick: () => toggleActive(u) }, u && u.active === false ? 'Activate account' : 'Deactivate account'))),
              h('div', { className: 'drawer-section' },
                h('strong', null, 'Account actions'),
                h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px', alignItems: 'center' } },
                  h('div', { className: 'password-field', style: { flex: '1 1 180px' } },
                    h('input', { type: showResetPw ? 'text' : 'password', value: resetPw, onChange: e => setResetPw(e.target.value), placeholder: 'New temporary password', autocomplete: 'new-password', 'data-no-autofill': 'true', name: 'new-temp-password' }),
                    h('button', { type: 'button', className: 'pw-toggle', title: showResetPw ? 'Hide password' : 'Show password', onClick: () => setShowResetPw(v => !v) }, h(showResetPw ? EyeOff : Eye, { size: 15 }))),
                  h('button', { className: 'btn btn-secondary', disabled: busy || resetPw.length < 8, onClick: resetPassword }, 'Reset password')),
                h('div', { style: { marginTop: '10px' } },
                  confirmDelete
                    ? h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
                        h('span', { className: 'muted' }, 'Delete this account permanently?'),
                        h('button', { className: 'btn btn-primary', disabled: busy, onClick: deleteUser, style: { background: '#b03a23' } }, 'Yes, delete'),
                        h('button', { className: 'btn btn-secondary', onClick: () => setConfirmDelete(false) }, 'Cancel'))
                    : h('button', { className: 'btn btn-secondary', onClick: () => setConfirmDelete(true) }, 'Delete account'))),
              !detail.loading && detail.recentAudit && detail.recentAudit.length > 0 && h('div', { className: 'drawer-section' },
                h('strong', null, 'Recent activity'),
                h('div', { className: 'list' }, detail.recentAudit.map(a => h('div', { key: a._id, className: 'assignment-row', style: { cursor: 'default' } },
                  h('div', { className: 'grow' }, h('strong', null, a.summary || a.action), h('span', null, fmtDate(a.createdAt))), h(Badge, null, a.action)))))))))));
}

// ---------- Admin: class oversight ----------
function AdminClassesScreen() {
  const [filters, setFilters] = useState({ q: '', state: 'all', sort: 'recent', owner: '', ownerName: '', page: 1 });
  // Deep link from the overview "Needs attention" strip.
  if (state.adminIntent && state.adminIntent.screen === 'classes') {
    const patch = state.adminIntent.patch || {};
    state.adminIntent = null;
    setFilters(f => ({ ...f, ...patch, page: 1 }));
  }
  const [data, setData] = useState(null);
  const [manageFor, setManageFor] = useState(null);
  const [members, setMembers] = useState(null);
  const [people, setPeople] = useState(null);
  const [newOwner, setNewOwner] = useState('');

  function load(overrides) {
    const f = { ...filters, ...(overrides || {}) };
    const qs = new URLSearchParams({ q: f.q, state: f.state, sort: f.sort, owner: f.owner || '', page: String(f.page), limit: '20' });
    API.get('/admin/classes?' + qs.toString()).then(setData).catch(e => { notify(e.message); setData({ items: [], total: 0, pages: 1, page: 1 }); });
  }
  useEffect(() => { load(); }, [filters]);
  function setFilter(patch) { setFilters(f => ({ ...f, page: 1, ...patch })); }
  function ensurePeople() {
    if (people) return;
    Promise.all([API.get('/users?limit=200&role=teacher'), API.get('/users?limit=200&role=admin')])
      .then(([t, a]) => setPeople([...(t.items || []), ...(a.items || [])]))
      .catch(() => setPeople([]));
  }
  function openManage(c) {
    if (manageFor === c._id) { setManageFor(null); return; }
    setManageFor(c._id); setMembers(null); setNewOwner(''); ensurePeople();
    API.get('/classes/' + c._id + '/members').then(r => setMembers(r.items || [])).catch(() => setMembers([]));
  }
  async function doToggleArchive(c) {
    try { await API.post('/classes/' + c._id + (c.archived ? '/unarchive' : '/archive')); notify(c.archived ? 'Class restored' : 'Class archived'); load(); } catch (e) { notify(e.message); }
  }
  function toggleArchive(c) {
    if (c.archived) { doToggleArchive(c); return; }
    openConfirm({
      title: 'Archive "' + c.title + '"?',
      lines: ['Archived classes are hidden from active lists but all classwork, grades and files stay saved.', 'You can restore the class at any time.'],
      confirmLabel: 'Archive class',
      onConfirm: () => doToggleArchive(c),
    });
  }
  async function toggleTrash(c) {
    try {
      if (c.trashed) await API.post('/classes/' + c._id + '/restore');
      else await API.del('/classes/' + c._id);
      notify(c.trashed ? 'Class restored' : 'Class moved to trash');
      load();
    } catch (e) { notify(e.message); }
  }
  async function transfer(c) {
    if (!newOwner) { notify('Choose a new owner'); return; }
    try { await API.post('/admin/classes/' + c._id + '/transfer', { newOwnerId: newOwner }); notify('Ownership transferred'); setNewOwner(''); load(); } catch (e) { notify(e.message); }
  }
  const stateOf = c => (c.trashed ? 'trashed' : c.archived ? 'archived' : 'active');

  return h('div', { className: 'screen-stack' },
    h('div', { className: 'admin-toolbar' },
      h('div', { className: 'search-box', style: { flex: '1 1 240px' } }, h(Search, { size: 17 }),
        h('input', { autocomplete: 'off', 'data-no-autofill': 'true', name: 'search', value: filters.q, onChange: e => setFilter({ q: e.target.value }), placeholder: 'Search class title...' })),
      h(MenuSelect, {
        value: filters.sort, className: 'sort-select', menuWidth: 200, onChange: v => setFilter({ sort: v }),
        options: [{ value: 'recent', label: 'Recently updated' }, { value: 'name', label: 'Name (A-Z)' }, { value: 'oldest', label: 'Oldest first' }],
      }),
      filters.owner && h('span', { className: 'owner-filter' },
        h('span', null, 'Owner: ' + (filters.ownerName || 'selected')),
        h('button', { className: 'dl-btn', onClick: () => setFilter({ owner: '', ownerName: '' }) }, 'Show all classes')),
      h('button', { className: 'btn btn-secondary', onClick: () => API.download('/admin/classes/export.pdf', 'classes.pdf').catch(e => notify(e.message)) }, h(Download, { size: 14 }), ' Export PDF')),
    h('div', { className: 'topic-chips' },
      [['all', 'All', data && data.counts && data.counts.total], ['active', 'Active', data && data.counts && data.counts.active], ['archived', 'Archived', data && data.counts && data.counts.archived], ['trashed', 'Trashed', data && data.counts && data.counts.trashed]].map(([val, label, n]) =>
        h('button', { key: val, className: 'topic-chip' + (filters.state === val ? ' active' : ''), onClick: () => setFilter({ state: val }) }, label + (n !== undefined && n !== null ? ' · ' + n : '')))),
    data === null ? h(Loading, null)
      : data.items.length === 0 ? h('p', { className: 'muted' }, 'No classes match these filters.')
      : h('div', { className: 'card table-card' },
        h('div', { className: 'table-scroll' },
          h('table', { className: 'admin-classes-table' },
            h('thead', null, h('tr', null, h('th', null, 'Class'), h('th', null, 'Owner'), h('th', null, 'Members'), h('th', null, 'State'), h('th', null, 'Actions'))),
            h('tbody', null, data.items.map(c => h(Fragment, { key: c._id },
              h('tr', null,
                h('td', null, h('div', { className: 'class-cell' },
                  h('span', { className: 'class-dot', style: { background: c.color || '#338F83' } }),
                  h('div', null, h('strong', null, c.title),
                    h('div', { className: 'muted' }, [c.section, c.code, 'Code ' + (c.joinCode || '·')].filter(Boolean).join(' · '))))),
                h('td', null, h('button', { className: 'owner-cell owner-link', title: 'Show all classes of this person', onClick: () => setFilter({ owner: c.owner ? c.owner._id : '', ownerName: c.owner ? c.owner.name : '' }) }, h(Avatar, { name: (c.owner && c.owner.name) || '?', size: 'sm' }), h('span', null, c.owner ? c.owner.name : 'Unknown'))),
                h('td', null, h('div', { className: 'member-counts' },
                  h('span', { className: 'mini-pill' }, c.counts.students + ' students'),
                  h('span', { className: 'mini-pill mini-pill-owner' }, c.counts.teachers + ' teachers'))),
                h('td', null, h('span', { className: 'pill pill-' + stateOf(c) }, stateOf(c))),
                h('td', null, h('div', { className: 'row-actions' },
                  h('button', { className: 'dl-btn', onClick: () => openClass(c._id) }, 'Open'),
                  h('button', { className: 'dl-btn', onClick: () => openManage(c) }, manageFor === c._id ? 'Close' : 'Manage')))),
              manageFor === c._id && h('tr', { className: 'manage-row' },
                h('td', { colSpan: 6 },
                  h('div', { className: 'class-manage' },
                    h('div', { className: 'manage-col' },
                      h('strong', null, 'Members'),
                      members === null ? h(Loading, null)
                        : members.length === 0 ? h('p', { className: 'muted' }, 'No members.')
                        : h('div', { className: 'manage-members' }, members.map(m => h('div', { key: String(m.userId), className: 'manage-member' },
                            h(Avatar, { name: m.name, size: 'sm' }),
                            h('div', { className: 'grow' }, h('strong', null, m.name), h('span', null, m.email)),
                            h('span', { className: 'pill ' + (m.classRole === 'teacher' ? 'pill-active' : 'pill-inactive') }, m.classRole))))),
                    h('div', { className: 'manage-col' },
                      h('strong', null, 'Class code'),
                      h('p', { className: 'muted', style: { marginTop: '4px' } }, c.classworkCount + ' classwork item' + (c.classworkCount === 1 ? '' : 's')),
                      h('p', { className: 'upcoming-code' }, c.joinCode || '·'),
                      h('button', { className: 'dl-btn', onClick: () => copyText(c.joinCode, 'Class code') }, 'Copy code'),
                      h('hr', { className: 'manage-sep' }),
                      h('strong', null, 'Transfer ownership'),
                      h('div', { className: 'transfer-row' },
                        h(MenuSelect, {
                          value: newOwner, className: 'owner-pick', menuWidth: 260, searchable: (people || []).length > 6,
                          placeholder: 'Choose teacher or admin...', onChange: v => setNewOwner(v),
                          options: (people || []).map(p => ({ value: p._id, label: `${p.name} (${p.role})` })),
                        }),
                        h('button', { className: 'btn btn-primary', onClick: () => transfer(c) }, 'Transfer')),
                      h('hr', { className: 'manage-sep' }),
                      h('strong', null, 'Class actions'),
                      h('div', { className: 'row-actions', style: { marginTop: '8px' } },
                        !c.trashed && h('button', { className: 'dl-btn', onClick: () => toggleArchive(c) }, c.archived ? 'Restore class' : 'Archive class'),
                        h('button', { className: 'dl-btn', onClick: () => toggleTrash(c) }, c.trashed ? 'Undelete' : 'Move to trash'))))))))),
        h(AdminPager, { page: data.page, pages: data.pages, onPage: p => setFilters(f => ({ ...f, page: p })) }))))); 
}

function AdminSettingsScreen() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  useEffect(() => { API.get('/admin/settings').then(r => setSettings(r.settings)).catch(e => notify(e.message)); }, []);
  async function sendTest() {
    setTesting(true);
    try {
      const r = await API.post('/admin/test-email', { to: testTo.trim() || undefined });
      notify('Test email sent to ' + r.to);
    } catch (e) { notify(e.message); } finally { setTesting(false); }
  }
  function set(k, v) { setSettings(s => ({ ...s, [k]: v })); }
  async function save(e) {
    if (e && e.preventDefault) e.preventDefault();
    setSaving(true);
    try {
      const r = await API.patch('/admin/settings', settings);
      setSettings(r.settings);
      // Refresh the shell's cached public settings so the brand/banner update live.
      API.get('/public-settings').then(p => { state.ws = p.settings || {}; schedule(); }).catch(() => {});
      notify('Settings saved');
    } catch (ex) { notify(ex.message); } finally { setSaving(false); }
  }
  if (!settings) return h(Loading, null);

  const switchRow = (key, title, desc) => h('div', { className: 'pref-row', key },
    h('div', { className: 'pref-copy' }, h('strong', null, title), h('span', null, desc)),
    h('button', {
      type: 'button', role: 'switch', className: 'pref-switch' + (settings[key] !== false ? ' on' : ''),
      title: settings[key] !== false ? 'On' : 'Off', onClick: () => set(key, settings[key] === false),
    }, h('i', null)));

  return h('div', { className: 'screen-stack admin-settings' },
    h('div', { className: 'card section-card' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(Settings, { size: 17 })),
        h('div', null, h('h2', null, 'Branding'), h('p', null, 'How the workspace is identified to everyone.'))),
      h('div', { className: 'grid2' },
        h('label', null, 'Workspace name', h('input', { value: settings.workspaceName || '', onInput: e => set('workspaceName', e.target.value) })),
        h('label', null, 'Support email', h('input', { type: 'email', value: settings.supportEmail || '', onInput: e => set('supportEmail', e.target.value), placeholder: 'help@school.edu' })))),

    h('div', { className: 'card section-card' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(Sparkles, { size: 17 })),
        h('div', null, h('h2', null, 'Announcement'), h('p', null, 'Shown as a banner to everyone signed in. Leave empty to hide.'))),
      h('textarea', { rows: 2, value: settings.announcement || '', onInput: e => set('announcement', e.target.value), placeholder: 'e.g. Winter break starts Dec 22.' }),
      h('div', { className: 'announcement-preview' },
        h('span', { className: 'announcement-icon' }, h(Megaphone, { size: 24 })),
        h('div', { className: 'announcement-copy' },
          h('span', { className: 'announcement-label' }, 'ANNOUNCEMENT'),
          h('strong', { className: 'announcement-message' }, settings.announcement || 'Preview: nothing will be shown while this is empty.')))),

    h('div', { className: 'card section-card' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(ShieldCheck, { size: 17 })),
        h('div', null, h('h2', null, 'Registration & access'), h('p', null, 'Control how people create accounts and join classes.'))),
      switchRow('allowStudentRegistration', 'Student self-registration', 'Students can create their own accounts'),
      switchRow('allowTeacherRegistration', 'Teacher self-registration', 'Teachers can create their own accounts'),
      switchRow('allowClassJoining', 'Join classes by code', 'People can join classes with a join code'),
      h('label', null, 'Allowed email domains',
        h('input', { value: settings.allowedEmailDomains || '', onInput: e => set('allowedEmailDomains', e.target.value), placeholder: 'school.edu, district.org - empty allows any domain' }),
        h('small', { className: 'muted' }, 'Restricts self-registration only; admins can still create accounts for any email.'))),

    h('div', { className: 'card section-card' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(Sparkles, { size: 17 })),
        h('div', null, h('h2', null, 'Quiz question generator (AI)'), h('p', null, 'OpenAI-compatible API key required for AI-generated quiz questions (e.g. Groq, OpenAI). Groq keys (gsk_) are detected automatically.'))),
      h('div', { className: 'grid2' },
        h('label', null, 'API key (kept private)',
          h('input', { type: 'password', value: settings.quizAiApiKey || '', onInput: e => set('quizAiApiKey', e.target.value), placeholder: 'sk-... (optional)', autoComplete: 'off' })),
        h('label', null, 'Model (optional)',
          h('input', { value: settings.quizAiModel || '', onInput: e => set('quizAiModel', e.target.value), placeholder: 'gpt-4o-mini' }))),
      h('label', null, 'API base URL (optional)',
        h('input', { value: settings.quizAiBaseUrl || '', onInput: e => set('quizAiBaseUrl', e.target.value), placeholder: 'https://api.openai.com/v1' }))),

    h('div', { className: 'card section-card' },
      h('div', { className: 'profile-section-head' },
        h('span', { className: 'psh-icon' }, h(Mail, { size: 17 })),
        h('div', null, h('h2', null, 'Mail delivery'), h('p', null, 'Verification codes and notifications are emailed through the configured SMTP account.'))),
      h('div', { className: 'manage-link-row' },
        h('input', { value: testTo, onInput: e => setTestTo(e.target.value), placeholder: (API.user && API.user.email) || 'you@gmail.com' }),
        h('button', { className: 'btn btn-secondary', type: 'button', disabled: testing, onClick: sendTest }, testing ? 'Sending...' : 'Send test email'))),

    h('div', { className: 'settings-savebar' },
      h('span', { className: 'muted' }, 'Changes apply to everyone in the workspace.'),
      h('button', { className: 'btn btn-primary', disabled: saving, onClick: save }, saving ? 'Saving...' : 'Save changes')));
}

// ---------- Help & support (responsive, real-world) ----------
function HelpScreen() {
  const role = (API.user && API.user.role) || 'student';
  const [supportEmail, setSupportEmail] = useState('');
  useEffect(() => { fetch('/api/public-settings').then(r => r.json()).then(d => setSupportEmail((d.settings || {}).supportEmail || '')).catch(() => {}); }, []);
  const [open, setOpen] = useState('');
  const [showSupport, setShowSupport] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('question');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [mine, setMine] = useState([]);
  const [files, setFiles] = useState([]);

  const roleHelp = {
    student: [
      { title: 'Getting started', icon: BookOpen, items: [
        ['How do I join a class?', 'Open My classes, choose Join a class, and enter the code your instructor shared (for example BIO-7K2).'],
        ['Where do I find my work?', 'Home shows what is due soon, To-do lists everything outstanding, and Missing shows past-due work.'],
      ] },
      { title: 'Assignments & grades', icon: ClipboardCheck, items: [
        ['How do I turn in an assignment?', 'Open the assignment, add your response or attach files, then select Turn in. You can resubmit until your teacher grades it.'],
        ['How do I read feedback?', 'Grades lists every score. Open an assignment to read your teacher\'s comments and feedback.'],
        ['What happens if I miss a deadline?', 'Past-due work moves to Missing. Some assignments still accept late submissions - open one to check.'],
      ] },
      { title: 'Account & access', icon: LockKeyhole, items: [
        ['How do I change my password?', 'Open Profile, then Password & security.'],
        ['How do I message my teacher?', 'Use Messages, or open a class, go to People, and choose Message next to your teacher.'],
      ] },
    ],
    teacher: [
      { title: 'Classes & students', icon: BookOpen, items: [
        ['How do I create a class?', 'Open My classes and choose Create a class. Share the join code or add students from the People tab.'],
        ['How do I add a co-teacher?', 'Open the class, go to People, and select Make co-teacher next to a member.'],
      ] },
      { title: 'Classwork & grading', icon: ClipboardCheck, items: [
        ['How do I post an assignment?', 'Open a class, go to Classwork, and choose Create. Set a due date and points, then publish.'],
        ['How do I grade submissions?', 'Open the assignment and use the Submissions panel to grade and return work, or download everything as a ZIP or CSV.'],
              ] },
      { title: 'Attendance & reports', icon: UserCheck, items: [
        ['How do I take attendance?', 'Open a class, go to Attendance, mark each student, and save.'],
        ['How do I export grades?', 'Open the Gradebook and choose Export CSV, or export from an individual assignment.'],
      ] },
      { title: 'Account & access', icon: LockKeyhole, items: [
        ['How do I update my profile?', 'Open Profile to edit your name, institution, bio and avatar color, or to change your password.'],
      ] },
    ],
    admin: [
      { title: 'Workspace management', icon: Settings, items: [
        ['What can I manage as an admin?', 'Users and roles, every class, workspace settings, the audit log, and support requests.'],
        ['How do I change a user\'s role?', 'Open Users, change the Role dropdown, and it applies immediately.'],
        ['How do I deactivate an account?', 'Open Users, choose Manage, then Deactivate. You can reactivate it any time.'],
        ['How do I create a user?', 'Open Users and choose Add user with a name, email, temporary password, and role.'],
      ] },
      { title: 'Support & oversight', icon: Inbox, items: [
        ['Where do support requests go?', 'Every request sent from Help & Support appears under Support in the admin console. Replies reach the requester through Notifications.'],
        ['How do I review activity?', 'Open Audit log to filter by action, person, or date range, and export the results as CSV.'],
      ] },
    ],
  };
  // Shown to every role (student, teacher, admin).
  const commonHelp = [
    { title: 'Announcements & updates', icon: Bell, items: [
      ['What is new on my dashboard?', 'New features appear on your Home screen first. Anything new for your role is also posted as a class or workspace announcement.'],
      ['How do I hear about important platform updates?', 'Workspace announcements are shown at the top of the app, and notifications keep a history of what changed.'],
      ['How do I know if the service is unavailable?', 'If pages stop loading, wait a moment and retry. Planned maintenance is announced in advance; persistent problems can be reported here.'],
    ] },
    { title: 'Policies & guidelines', icon: LockKeyhole, items: [
      ['Where is the teacher user guide?', 'The teacher topics on this page cover classes, classwork, grading, attendance and messages. Admin-only tools are covered under the admin topics.'],
      ['What are the platform usage guidelines?', 'Use your own account, keep your password private, upload only content you have the right to share, and be respectful in comments and messages.'],
      ['Where is the privacy policy?', 'Read it at ' + location.origin + '/privacy.html - it explains what data is stored and how Google sign-in and Drive access work.'],
      ['How is my data protected?', 'Passwords are hashed, sessions use signed tokens, and files are stored with your workspace data. Do not share your login or class files with people outside your class.'],
      ['What are the terms and conditions?', 'Using Classroom Studio means following your school rules and the privacy policy. Accounts that misuse the platform can be deactivated by an administrator.'],
      ['Which academic policies apply?', 'Your institution\'s policies apply - late work, extensions, attendance and grading follow the rules your teacher sets in each class.'],
    ] },
  ];
  const groups = [...(roleHelp[role] || roleHelp.student), ...commonHelp];
  const categoryLabel = c => ({ question: 'General question', bug: 'Bug or error', account: 'Account & access', class: 'Class or assignment', other: 'Other' }[c] || 'Other');

  function loadMine() { API.get('/support/mine').then(r => setMine(r.items || [])).catch(() => setMine([])); }
  useEffect(loadMine, []);

  async function sendSupport(e) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSending(true);
    try {
      if (files.length > 0) {
        const fd = new FormData();
        fd.append('subject', subject); fd.append('message', message); fd.append('category', category);
        for (const f of files) fd.append('files', f);
        await API.upload('/support', fd);
      } else {
        await API.post('/support', { subject, message, category });
      }
      setSubject(''); setMessage(''); setCategory('question'); setFiles([]); setShowSupport(false);
      notify('Sent to your admin');
      loadMine();
    } catch (ex) { notify(ex.message); } finally { setSending(false); }
  }

  const requestsCard = h('div', { className: 'card section-card requests-card' },
    h('div', { className: 'help-group-head' },
      h('span', { className: 'psh-icon' }, h(Inbox, { size: 17 })),
      h('h2', null, 'Your requests')),
    h('p', { className: 'requests-guide' }, 'Requests you send to the admins appear here with their status. Replies also arrive as notifications.'),
    mine.length === 0
      ? h('div', { className: 'requests-empty' },
        h('strong', null, 'No requests yet'),
        h('span', null, 'Need help with your account, a class, or anything not covered above? Use Send a request and an admin will reply.'))
      : h('div', { className: 'support-list big' }, mine.map(t => h('div', { key: t._id, className: 'support-item' },
          h('div', { className: 'support-top' },
            h('div', null,
              h('strong', null, t.subject),
              h('span', { className: 'muted' }, `${categoryLabel(t.category)} · ${fmtDate(t.createdAt)}`)),
            h('span', { className: 'pill request-pill ' + (t.status === 'resolved' ? 'pill-active' : 'pill-archived') }, t.status === 'resolved' ? 'Resolved' : 'Pending')),
          h('p', { className: 'support-message' }, t.message),
          t.attachments && t.attachments.length > 0 && h('div', { className: 'stream-attachments' }, t.attachments.map(a =>
            h('button', { key: String(a.upload), className: 'attachment-chip', onClick: () => API.download(`/files/${a.upload}/download`, a.name).catch(e => notify(e.message)) }, h(Paperclip, { size: 13 }), a.name))),
          t.reply && h('div', { className: 'support-reply' }, h('strong', null, 'Admin reply'), h('p', null, t.reply))))));

  return h('div', { className: 'screen-stack help-screen' },
    h('div', { className: 'help-hero' },
      h('div', { className: 'help-hero-icon' }, h(HelpCircle, { size: 26 })),
      h('h2', null, 'Help & Support'),
      h('p', { className: 'help-sub' }, 'Browse answers by topic or send a request directly to your workspace admins.'),
      h('button', { className: 'btn btn-primary', onClick: () => setShowSupport(true) }, h(Inbox, { size: 15 }), ' Contact support')),

    h('div', { className: 'help-layout' },
      h('div', { className: 'help-main' },
        groups.map(group => h('div', { className: 'card section-card help-group', key: group.title },
          h('div', { className: 'help-group-head' },
            h('span', { className: 'psh-icon' }, h(group.icon, { size: 17 })),
            h('h2', null, group.title)),
          h('div', { className: 'help-list' }, group.items.map(([a, b], i) => {
            const key = group.title + ':' + i;
            return h('div', { key: a, className: 'help-item' + (open === key ? ' open' : '') },
              h('button', { onClick: () => setOpen(open === key ? '' : key) }, h('span', null, a), h(ChevronDown, { size: 16 })),
              open === key && h('p', null, b));
          }))))),

      h('div', { className: 'help-side' },
        h('div', { className: 'card section-card help-support-card' },
          h('div', { className: 'comments-head' }, h(Inbox, { size: 17 }), h('h2', null, 'Contact support')),
          h('p', null, 'Reach your workspace admins for account issues, class problems, or anything that is not covered here.'),
          h('button', { className: 'btn btn-primary wide', onClick: () => setShowSupport(true) }, 'Send a request'),
          h('p', { className: 'help-sla' }, h(Clock3, { size: 13 }), ' Replies usually arrive within a day.')),
        requestsCard,
        supportEmail && h('div', { className: 'card section-card help-email-card' },
          h('div', { className: 'comments-head' }, h(Mail, { size: 17 }), h('h2', null, 'Email support')),
          h('p', null, 'Prefer email? Write to the workspace admins directly.'),
          h('div', { className: 'support-email-row' },
            h('span', { className: 'support-email' }, supportEmail),
            h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => copyText(supportEmail, 'Email') }, h(ClipboardCheck, { size: 14 }), ' Copy'))))),

    showSupport && h('div', { className: 'modal-scrim', onClick: () => setShowSupport(false) },
      h('form', { className: 'modal-card support-modal', onClick: e => e.stopPropagation(), onSubmit: sendSupport },
        h('div', { className: 'modal-head support-head' },
          h('div', { className: 'support-head-title' },
            h('span', { className: 'psh-icon' }, h(Inbox, { size: 18 })),
            h('div', null,
              h('h3', null, 'Contact support'),
              h('p', null, 'Your message goes directly to the workspace admins.'))),
          h('button', { type: 'button', className: 'modal-close', title: 'Close', onClick: () => setShowSupport(false) }, h(X, { size: 18 }))),
        h('div', { className: 'support-fields' },
          h('label', null, h('span', null, 'Topic'), h('select', { value: category, onChange: e => setCategory(e.target.value) },
            h('option', { value: 'question' }, 'General question'),
            h('option', { value: 'bug' }, 'Something is broken'),
            h('option', { value: 'account' }, 'Account & access'),
            h('option', { value: 'class' }, 'Class or assignment'),
            h('option', { value: 'other' }, 'Other'))),
          h('label', null, h('span', null, 'Subject'), h('input', { value: subject, onInput: e => setSubject(e.target.value), placeholder: 'Short summary', required: true, maxLength: 200 })),
          h('label', null, h('span', null, 'Message'), h('textarea', { rows: 4, value: message, onInput: e => setMessage(e.target.value), placeholder: 'Describe what you need help with...', required: true, maxLength: 5000 }),
            h('small', { className: 'field-hint' }, message.length + ' / 5000'))),
        h('label', { className: 'support-attach' }, h(Paperclip, { size: 15 }), ' Attach screenshots or files (optional)',
          h('input', { type: 'file', multiple: true, onChange: e => setFiles([...(e.target.files || [])]) })),
        files.length > 0 && h('div', { className: 'composer-attachments' }, files.map((f, i) =>
          h('span', { key: i, className: 'attachment-chip' }, h(Paperclip, { size: 12 }), f.name,
            h('button', { type: 'button', onClick: () => setFiles(fs => fs.filter((_, j) => j !== i)) }, h(X, { size: 12 }))))),
        h('div', { className: 'modal-actions support-actions' },
          h('button', { className: 'btn btn-secondary', type: 'button', onClick: () => setShowSupport(false) }, 'Cancel'),
          h('button', { className: 'btn btn-primary', type: 'submit', disabled: sending }, h(Send, { size: 15 }), sending ? ' Sending...' : ' Send request')))));
}

// Admin support inbox: every request from Help & support.
function AdminSupportScreen() {
  const [status, setStatus] = useState('');
  // Deep link from the overview "Needs attention" strip.
  if (state.adminIntent && state.adminIntent.screen === 'support') {
    const patch = state.adminIntent.patch || {};
    state.adminIntent = null;
    if (patch.status !== undefined) setStatus(patch.status);
  }
  const [data, setData] = useState(null);
  const [replies, setReplies] = useState({});
  const [busy, setBusy] = useState('');
  const [q, setQ] = useState('');
  function load() {
    API.get('/admin/support' + (status ? '?status=' + status : ''))
      .then(setData)
      .catch(e => { notify(e.message); setData({ items: [], counts: {} }); });
  }
  useEffect(load, [status]);
  async function update(id, patch) {
    setBusy(id);
    try { await API.patch('/admin/support/' + id, patch); notify('Ticket updated'); load(); } catch (e) { notify(e.message); } finally { setBusy(''); }
  }
  const shown = ((data && data.items) || []).filter(t => !q || (t.subject + ' ' + t.name + ' ' + t.email + ' ' + (t.message || '')).toLowerCase().includes(q.toLowerCase()));
  return h('div', { className: 'screen-stack' },
    h('div', { className: 'topic-chips' },
      [['', 'All'], ['open', 'Open'], ['resolved', 'Resolved']].map(([val, label]) =>
        h('button', { key: val || 'all', className: 'topic-chip' + (status === val ? ' active' : ''), onClick: () => setStatus(val) },
          label + (val && data && data.counts ? ' · ' + (data.counts[val] || 0) : '')))),
    h('div', { className: 'search-box support-search' }, h(Search, { size: 15 }),
      h('input', { autocomplete: 'off', 'data-no-autofill': 'true', name: 'search', value: q, onChange: e => setQ(e.target.value), placeholder: 'Search requests...' })),
    !data ? h(Loading, null)
      : shown.length === 0 ? h('div', { className: 'card section-card' }, h('p', { className: 'muted' }, q ? 'No requests match your search.' : 'No support requests yet.'))
      : h('div', { className: 'support-admin-list' }, shown.map(t => h('div', { key: t._id, className: 'card section-card support-ticket' },
          h('div', { className: 'support-top' },
            h('div', null, h('strong', null, t.subject), h('span', { className: 'muted' }, `${t.name} · ${t.email} · ${t.role} · ${t.category || 'other'} · ${fmtDate(t.createdAt)}`)),
            h('span', { className: 'pill ' + (t.status === 'resolved' ? 'pill-active' : 'pill-archived') }, t.status)),
          h('p', { className: 'support-message' }, t.message),
          t.reply && h('div', { className: 'support-reply' }, h('strong', null, 'Admin reply'), h('p', null, t.reply)),
          h('div', { className: 'support-actions' },
            h('input', { value: replies[t._id] || '', onInput: e => setReplies(r => ({ ...r, [t._id]: e.target.value })), placeholder: 'Reply to the requester...' }),
            h('button', {
              className: 'btn btn-primary', disabled: busy === t._id,
              onClick: () => { if (!(replies[t._id] || '').trim()) { notify('Type a reply first'); return; } update(t._id, { reply: replies[t._id], status: 'resolved' }); },
            }, 'Reply & resolve'),
            h('button', { className: 'btn btn-secondary', disabled: busy === t._id, onClick: () => update(t._id, { status: t.status === 'resolved' ? 'open' : 'resolved' }) },
              t.status === 'resolved' ? 'Reopen' : 'Mark resolved'))))));
}

// ---------- root ----------
function App() {
  const [authed, setAuthed] = useState(!!API.token);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle('dim', state.dim);
    // Returning from the Google sign-in redirect (?code=...): exchange it once.
    const googleParams = new URLSearchParams(location.search);
    const googleCode = googleParams.get('code');
    const googleRole = googleParams.get('state') || '';
    if (googleCode && googleRole === 'drive' && API.token) {
      // Returning from the Drive consent redirect: swap the code for a Drive token.
      history.replaceState({}, '', location.pathname + (location.hash || ''));
      API.post('/auth/google-drive-token', { code: googleCode, redirectUri: location.origin + '/' })
        .then(r => {
          try { sessionStorage.setItem('cs.driveToken', r.access_token); sessionStorage.setItem('cs.driveResume', '1'); } catch { /* private mode */ }
          let back = '#dashboard';
          try { back = sessionStorage.getItem('cs.driveReturn') || back; } catch { /* private mode */ }
          location.hash = back;
          schedule();
        })
        .catch(e => notify(e.message))
        .finally(() => setReady(true));
    } else if (googleCode && googleRole === 'drive') {
      history.replaceState({}, '', location.pathname + (location.hash || ''));
      notify('Please log in again to connect Google Drive');
      setAuthed(false); setReady(true);
    } else if (googleCode && !API.token) {
      history.replaceState({}, '', location.pathname + (location.hash || ''));
      API.post('/auth/google', { code: googleCode, redirectUri: location.origin + '/', role: googleRole })
        .then(r => { API.setSession(r.token, r.user); setAuthed(true); })
        .catch(e => {
          if (e.data && e.data.needsSignup) {
            state.googleSignup = { email: e.data.email, name: e.data.name };
            state.authMode = 'signup';
            notify('No account for that Google email yet - choose a role and continue');
            schedule();
          } else notify(e.message);
        })
        .finally(() => setReady(true));
    } else if (API.token) {
      API.get('/auth/me').then(r => { API.setSession(API.token, r.user); setAuthed(true); }).catch(e => {
        if (e.status === 401 || e.status === 403) { API.clearSession(); setAuthed(false); }
        else { setAuthed(true); notify('Could not verify your session. Using your saved login until the server responds.'); }
      }).finally(() => setReady(true));
    } else { setAuthed(false); setReady(true); }
    const unsub = API.onChange(() => { setAuthed(!!API.token); });
    const onHash = () => {
      const t = hashTarget();
      state.screen = t.screen; if (t.screen !== 'users') state.openCreateUser = false;
      state.viewClassId = t.a || null;
      state.viewClassworkId = t.b || null;
      resetScroll();
      schedule();
    };
    window.addEventListener('hashchange', onHash);
    return () => { unsub(); window.removeEventListener('hashchange', onHash); };
  }, []);
  if (!ready) return h(Loading, null);
  if (!authed) return h(AuthScreen, null);
  return h(AppShell, null);
}

// Browsers and password managers can autofill text into inputs without the
// user typing anything. Because this renderer recreates fields on every
// update, that autofill can retrigger endlessly and stick a remembered value
// (e.g. a login email) into component state. For search fields, ignore input
// events that arrive while the field is not focused - real typing always
// keeps focus - and drop the injected text.
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el || el.tagName !== 'INPUT') return;
  if (el.type !== 'search' && el.getAttribute('data-no-autofill') !== 'true') return;
  if (document.activeElement === el) return;
  el.value = '';
  e.stopImmediatePropagation();
  e.preventDefault();
}, true);

start(App);









