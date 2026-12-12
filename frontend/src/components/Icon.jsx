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