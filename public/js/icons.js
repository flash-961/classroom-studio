// Local inline SVG icons; no external icon library required.
function iconPath(d,size=24){return h("svg",{width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},h("path",{d}));}
function iconMulti(children,size=24){return h("svg",{width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},...children);}
function Archive({size=24}={}){return iconPath("M3 3h18v5H3Zm2 5v13h14V8m-10 4h6",size);}
function ArrowLeft({size=24}={}){return iconPath("M20 12H4m7-7-7 7 7 7",size);}
function ArrowRight({size=24}={}){return iconPath("M4 12h16m-7-7 7 7-7 7",size);}
function BarChart3({size=24}={}){return iconPath("M3 3v18h18M7 17v-5m5 5V8m5 9V4",size);}
function Bell({size=24}={}){return iconPath("M5 17h14l-2-4V8a5 5 0 0 0-10 0v5ZM10 21h4",size);}
function BookOpen({size=24}={}){return iconPath("M12 7v14M3 4q5-2 9 3 4-5 9-3v15q-5-2-9 2-4-4-9-2Z",size);}
function CalendarDays({size=24}={}){return iconPath("M3 5h18v16H3ZM3 10h18M7 2v6m10-6v6M7 14h2m4 0h2m-8 4h2",size);}
function Check({size=24}={}){return iconPath("m4 12 5 5L20 6",size);}
function CheckCircle2({size=24}={}){return iconPath("M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M7 12l3 3 7-7",size);}
function ChevronDown({size=24}={}){return iconPath("m5 9 7 7 7-7",size);}
function ChevronRight({size=24}={}){return iconPath("m9 5 7 7-7 7",size);}
function ClipboardCheck({size=24}={}){return iconPath("M8 4H4v17h16V4h-4M8 2h8v5H8Zm0 12 3 3 5-6",size);}
function Clock3({size=24}={}){return iconPath("M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6h5",size);}
function Download({size=24}={}){return iconPath("M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3",size);}
// Named FileIcon (not File) so it never shadows the browser's File constructor.
function FileIcon({size=24}={}){return iconPath("M5 3h10l4 4v14H5ZM14 3v5h5M8 12h8m-8 4h8",size);}
function FileText({size=24}={}){return iconPath("M5 3h10l4 4v14H5ZM14 3v5h5M8 12h8m-8 4h8",size);}
function GraduationCap({size=24}={}){return iconPath("M2 9l10-5 10 5-10 5Z M6 11v6q6 5 12 0v-6 M22 9v7",size);}
function HelpCircle({size=24}={}){return iconPath("M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 8q3-5 6 0 1 3-3 4v2m0 3h.1",size);}
function Home({size=24}={}){return iconPath("M3 10 12 3l9 7v11h-6v-7H9v7H3Z",size);}
function Inbox({size=24}={}){return iconPath("M3 4h18v16H3Zm0 9h5l2 3h4l2-3h5",size);}
function LayoutGrid({size=24}={}){return iconPath("M3 3h7v7H3Zm11 0h7v7h-7Zm0 11h7v7h-7Zm-11 0h7v7H3Z",size);}
function Library({size=24}={}){return iconPath("M4 19V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14M4 19h16M8 7h8M8 11h8",size);}
function ListTodo({size=24}={}){return iconPath("M9 5h12M9 12h12M9 19h12M3 5l1 1 2-3M3 12h3v3H3ZM3 19h3",size);}
function LockKeyhole({size=24}={}){return iconPath("M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5Zm7 4v2",size);}
function LogOut({size=24}={}){return iconPath("M10 3H3v18h7m-1-9h12m-5-5 5 5-5 5",size);}
function Mail({size=24}={}){return iconPath("M3 5h18v14H3ZM3 5l9 8 9-8",size);}
function Menu({size=24}={}){return iconPath("M3 6h18M3 12h18M3 18h18",size);}
function Megaphone({size=24}={}){return iconPath("M3 11v3h4l10 5V6L7 11Zm14-3 3-2v11l-3-2M7 14l2 6h3l-2-5",size);}
function MessageSquare({size=24}={}){return iconPath("M3 3h18v14H8l-5 5Z",size);}
function Moon({size=24}={}){return iconPath("M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",size);}
function MoreHorizontal({size=24}={}){return iconPath("M4 12h1m6 0h1m6 0h1",size);}
function Paperclip({size=24}={}){return iconPath("M8 15l8-8q4-4 6 0 1 2-2 5L9 22q-7 1-7-5L14 4",size);}
function Pencil({size=24}={}){return iconPath("m4 16 12-12 4 4L8 20H4Z",size);}
function Plus({size=24}={}){return iconPath("M12 4v16M4 12h16",size);}
function Search({size=24}={}){return iconPath("M15 15l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",size);}
function Send({size=24}={}){return iconPath("M3 3l19 9-19 9 4-9ZM7 12h15",size);}
function Settings({size=24}={}){return iconPath("M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2",size);}
function ShieldCheck({size=24}={}){return iconPath("M12 2l9 4v6q0 6-9 10-9-4-9-10V6ZM8 12l3 3 5-6",size);}
function Sparkles({size=24}={}){return iconPath("M12 2l2 7 7 3-7 2-2 8-2-8-8-2 8-3Z",size);}
function Sun({size=24}={}){return iconPath("M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2",size);}
function TrendingUp({size=24}={}){return iconPath("m3 17 7-7 4 4 7-8m-6 0h6v6",size);}
function Upload({size=24}={}){return iconPath("M12 16V3m-5 5 5-5 5 5M3 16v5h18v-5",size);}
function User({size=24}={}){return iconPath("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2q0-5 8-5t8 5v2",size);}
function UserCheck({size=24}={}){return iconPath("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2q0-5 8-5t8 5v2M16 11l2 2 4-4",size);}
function Users({size=24}={}){return iconPath("M16 21v-3a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v3M13 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 3q7 3 0 7m2 4q4 1 3 7",size);}
function X({size=24}={}){return iconPath("M6 6l12 12M18 6 6 18",size);}
function Eye({size=24}={}){return iconPath("M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",size);}
// Official-style multicolour "G" for the Google sign-in button.
function GoogleG({size=18}={}){return h('svg',{width:size,height:size,viewBox:'0 0 48 48','aria-hidden':'true'},
  h('path',{fill:'#EA4335',d:'M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.4 5.4 2.5 13.2l7.9 6.2C12.3 13.5 17.6 9.5 24 9.5z'}),
  h('path',{fill:'#4285F4',d:'M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44 38.1 46.5 31.9 46.5 24.5z'}),
  h('path',{fill:'#FBBC05',d:'M10.4 28.6A14.5 14.5 0 0 1 9.6 24c0-1.6.3-3.1.8-4.6l-7.9-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.5 10.8l7.9-6.2z'}),
  h('path',{fill:'#34A853',d:'M24 48c6.4 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.4 0-11.7-4-13.6-9.9l-7.9 6.2C6.4 42.6 14.6 48 24 48z'}));}
function EyeOff({size=24}={}){return iconPath("M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 4M6.6 6.6C3.6 8.4 2 12 2 12s4 7 10 7a10 10 0 0 0 4.2-.9M9.9 9.9a3 3 0 0 0 4.2 4.2",size);}
function Zap({size=24}={}){return iconPath("M13 2 3 14h8l-1 8 11-12h-8Z",size);}
// Activity icon (was referenced but missing in the original export).
function Activity({size=24}={}){return iconPath("M22 12h-4l-3 9L9 3l-3 9H2",size);}
function Copy({size=24}={}){return iconPath("M9 9h12v12H9ZM5 15H3V3h12v2",size);}
function ArrowUp({size=24}={}){return iconPath("M12 19V5m-7 7 7-7 7 7",size);}
function Square({size=24}={}){return iconPath("M5 5h14v14H5Z",size);}
