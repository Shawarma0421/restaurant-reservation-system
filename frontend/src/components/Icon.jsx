// Small inline icons for the operational sidebar
const PATHS = {
  list: <><rect x="2" y="3" width="12" height="2" /><rect x="2" y="7" width="12" height="2" /><rect x="2" y="11" width="12" height="2" /></>,
  grid: <><rect x="2" y="2" width="5" height="5" /><rect x="9" y="2" width="5" height="5" /><rect x="2" y="9" width="5" height="5" /><rect x="9" y="9" width="5" height="5" /></>,
  gear: <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm6 3.3V7.2l-1.6-.4a4.6 4.6 0 0 0-.5-1.2l.9-1.4-1.1-1.1-1.4.9a4.6 4.6 0 0 0-1.2-.5L8.8 2H7.2l-.4 1.6a4.6 4.6 0 0 0-1.2.5l-1.4-.9-1.1 1.1.9 1.4c-.2.4-.4.8-.5 1.2L2 7.2v1.6l1.6.4c.1.4.3.8.5 1.2l-.9 1.4 1.1 1.1 1.4-.9c.4.2.8.4 1.2.5l.4 1.6h1.6l.4-1.6c.4-.1.8-.3 1.2-.5l1.4.9 1.1-1.1-.9-1.4c.2-.4.4-.8.5-1.2L14 8.8Z" />,
  person: <><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" /><circle cx="8" cy="8" r="2" /></>,
  chart: <><rect x="2" y="9" width="3" height="5" /><rect x="6.5" y="5" width="3" height="9" /><rect x="11" y="2" width="3" height="12" /></>,
  out: <path d="M9 2H3v12h6v-2H5V4h4V2Zm2 3-1.4 1.4L10.2 7H6v2h4.2l-.6.6L11 11l3-3-3-3Z" />,
};

export default function Icon({ name }) {
  return <svg className="nav-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">{PATHS[name]}</svg>;
}
// Outline icons for the Tableful customer shell (24px grid, stroke follows text colour)
const GLYPHS = {
  home: <path d="M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z" />,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  bell: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  user: <><circle cx="12" cy="8.5" r="4" /><path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />,
  briefcase: <><rect x="3.5" y="7.5" width="17" height="12" rx="2.5" /><path d="M9 7.5V5.5h6v2M3.5 12.5h17" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>,
  plate: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /></>,
};

export function Glyph({ name, size = 22, filled = false, className = '' }) {
  return (
    <svg className={`glyph ${className}`} width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {GLYPHS[name]}
    </svg>
  );
}
