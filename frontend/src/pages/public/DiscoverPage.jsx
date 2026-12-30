import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { COPY } from '../../config/copy';
import { photo } from '../../utils/format';
import { getSaved, setSaved } from '../../utils/theme';
import { Glyph } from '../../components/Icon';
import { Alert, Empty, Loading } from '../../components/ui';

const SORTS = [
  ['az', 'Name A–Z'],
  ['za', 'Name Z–A'],
  ['branches', 'Most branches'],
];

// Sample offers shown on Discover (design brief). They are information only: nothing is charged or
// discounted by the app; the guest mentions the offer at the restaurant. Each one is attached to a real
// restaurant from the list so its button opens that restaurant's booking page.
const SAMPLE_OFFERS = [
  { tone: 'teal', title: '10% off weekday lunch', text: (r) => `At ${r.name}, Monday to Friday before 3 PM. Mention this offer when you arrive.` },
  { tone: 'sun', title: 'Free dessert for 4 or more', text: (r) => `Book a table for four or more at ${r.name} and the dessert is on the house.` },
  { tone: 'white', title: 'Early dinner, quieter tables', text: (r) => `Book before 6 PM at ${r.name} for the best choice of seating areas.` },
];

// First sentence of a description, for the one-line card summary
const firstSentence = (s = '') => (s.split(/(?<=\.)\s/)[0] || '').replace(/\.$/, '');

// Customer · Discovery (Tableful design, FR-03)
export default function DiscoverPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState({ cuisines: [], cities: [] });
  const [all, setAll] = useState([]);           // every restaurant, used for cuisine photos
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(params.get('search') || '');
  const [sort, setSort] = useState('az');
  const [saved, setSavedState] = useState(getSaved);
  const [onlySaved, setOnlySaved] = useState(false);

  const cuisine = params.get('cuisine') || '';
  const city = params.get('city') || '';

  useEffect(() => { api('/restaurants/filters').then(setFilters).catch(() => {}); }, []);
  useEffect(() => { api('/restaurants', { query: { limit: 30 } }).then((d) => setAll(d.data)).catch(() => {}); }, []);

  // Keep the current cards (dimmed) while the next filter loads, so the page does not jump
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let live = true;
    setError(''); setLoading(true);
    api('/restaurants', { query: { search: params.get('search'), city: params.get('city'), cuisine: params.get('cuisine'), limit: 30 } })
      .then((d) => { if (live) setResult(d); })
      .catch((err) => { if (live) setError(err.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [params]);

  // Change one URL filter and keep the others
  function setParam(key, value) {
    const next = Object.fromEntries(params.entries());
    if (value) next[key] = value; else delete next[key];
    setParams(next);
  }

  function submit(e) {
    e.preventDefault();
    setParam('search', search.trim());
  }

  function toggleSaved(id) {
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    setSavedState(next);
    setSaved(next);
  }

  // One photo per cuisine, taken from a restaurant that serves it
  const cuisinePhotos = useMemo(() => {
    const map = {};
    for (const r of all) if (r.imageUrl && !map[r.cuisine]) map[r.cuisine] = r.imageUrl;
    return map;
  }, [all]);

  const list = useMemo(() => {
    if (!result) return [];
    let rows = onlySaved ? result.data.filter((r) => saved.includes(r.id)) : [...result.data];
    if (sort === 'az') rows.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'za') rows.sort((a, b) => b.name.localeCompare(a.name));
    if (sort === 'branches') rows.sort((a, b) => b.branches.length - a.branches.length || a.name.localeCompare(b.name));
    return rows;
  }, [result, sort, onlySaved, saved]);

  function pickForMe() {
    if (!list.length) return;
    const r = list[Math.floor(Math.random() * list.length)];
    navigate(`/restaurants/${r.id}`);
  }

  const heading = cuisine && city ? `${cuisine} in ${city}` : cuisine ? `${cuisine} restaurants` : city ? `Restaurants in ${city}` : 'Restaurants near you';

  return (
    <div className="discover">
      <section className="tf-hero">
        <h1>{COPY.heroTitle}</h1>
        <p>{COPY.heroText}</p>
        <form className="tf-search" onSubmit={submit} role="search">
          <label htmlFor="tf-search-input" className="sr-only">Search restaurants or cuisines</label>
          <input id="tf-search-input" type="search" placeholder="Try ramen, satay or Italian" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button type="submit" className="btn btn-sun">Search</button>
        </form>
      </section>

      {filters.cuisines.length > 0 && (
        <section className="cuisine-strip" aria-label="Browse by cuisine">
          <div className="cuisine-row">
            {filters.cuisines.map((c) => (
              <button key={c} type="button" className={`cuisine ${cuisine === c ? 'active' : ''}`} aria-pressed={cuisine === c}
                onClick={() => setParam('cuisine', cuisine === c ? '' : c)}>
                <span className="cuisine-photo">
                  {cuisinePhotos[c] ? <img src={photo(cuisinePhotos[c], 300)} alt="" loading="lazy" /> : <span className="cuisine-letter">{c[0]}</span>}
                </span>
                <span className="cuisine-label">{c}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="tf-section stack">
        <div className="spread">
          <h2 className="tf-h2">{heading}</h2>
          <div className="row-center">
            <button type="button" className="btn btn-secondary" onClick={pickForMe} disabled={!list.length}>Pick for me</button>
            <label htmlFor="tf-sort" className="sr-only">Sort restaurants</label>
            <select id="tf-sort" className="select tf-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        </div>

        <div className="pill-row" role="group" aria-label="Cuisine">
          <button type="button" className={`pill ${!cuisine ? 'active' : ''}`} aria-pressed={!cuisine} onClick={() => setParam('cuisine', '')}>All</button>
          {filters.cuisines.map((c) => (
            <button key={c} type="button" className={`pill ${cuisine === c ? 'active' : ''}`} aria-pressed={cuisine === c} onClick={() => setParam('cuisine', c)}>{c}</button>
          ))}
        </div>

        <div className="chip-row" role="group" aria-label="More filters">
          {filters.cities.map((c) => (
            <button key={c} type="button" className={`filter-chip ${city === c ? 'active' : ''}`} aria-pressed={city === c}
              onClick={() => setParam('city', city === c ? '' : c)}>{c}</button>
          ))}
          <button type="button" className={`filter-chip ${onlySaved ? 'active' : ''}`} aria-pressed={onlySaved} onClick={() => setOnlySaved(!onlySaved)}>
            Saved{saved.length ? ` (${saved.length})` : ''}
          </button>
          {params.get('search') && (
            <button type="button" className="filter-chip active" onClick={() => { setSearch(''); setParam('search', ''); }}>
              “{params.get('search')}” ✕
            </button>
          )}
        </div>

        {error && <Alert type="error">{error}</Alert>}
        {!result && !error && <Loading />}
        {result && list.length === 0 && (
          <Empty>{onlySaved ? 'You have not saved any restaurants here yet. Tap the heart on a restaurant to save it.' : 'No restaurants match your search. Try another name or clear the filters.'}</Empty>
        )}

        {list.length > 0 && (
          <div className={`tf-grid ${loading ? 'is-refreshing' : ''}`}>
            {list.map((r) => {
              const b = r.branches[0];
              const isSaved = saved.includes(r.id);
              return (
                <article key={r.id} className="tf-card">
                  <div className="tf-card-photo">
                    <Link to={`/restaurants/${r.id}`} tabIndex={-1} aria-hidden="true">
                      {r.imageUrl ? <img src={photo(r.imageUrl, 800)} alt="" loading="lazy" /> : <span className="tf-card-blank">{r.name[0]}</span>}
                    </Link>
                    <button type="button" className={`heart ${isSaved ? 'on' : ''}`} aria-pressed={isSaved}
                      aria-label={isSaved ? `Remove ${r.name} from saved` : `Save ${r.name}`} onClick={() => toggleSaved(r.id)}>
                      <Glyph name="heart" size={20} filled={isSaved} />
                    </button>
                  </div>
                  <h3 className="tf-card-name"><Link to={`/restaurants/${r.id}`}>{r.name}</Link></h3>
                  <p className="tf-card-desc">{r.cuisine}{r.description ? `. ${firstSentence(r.description)}` : ''}</p>
                  <div className="tf-tags">
                    <span className="tf-tag tf-tag-sun">{r.cuisine}</span>
                    {b && <span className="tf-tag">{b.city}</span>}
                    <span className="tf-tag">{r.branches.length} branch{r.branches.length === 1 ? '' : 'es'}</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {result && <p className="small muted">{result.pagination.total} restaurant{result.pagination.total === 1 ? '' : 's'} found. Sample restaurants and photos for a student prototype.</p>}
      </section>

      {all.length > 0 && (
        <section className="offers" aria-labelledby="offers-title">
          <h2 id="offers-title" className="tf-h2">Offers this week</h2>
          <div className="offer-grid">
            {SAMPLE_OFFERS.map((o, i) => {
              const r = all.at(i % all.length);
              return (
                <article key={o.title} className={`offer offer-${o.tone}`}>
                  <div className="offer-body">
                    <h3>{o.title}</h3>
                    <p>{o.text(r)}</p>
                    <Link to={`/restaurants/${r.id}`} className="btn offer-btn">Book at {r.name}</Link>
                  </div>
                  <div className="offer-photo" aria-hidden="true">
                    {r.imageUrl ? <img src={photo(r.imageUrl, 300)} alt="" loading="lazy" /> : <span>{r.name[0]}</span>}
                  </div>
                </article>
              );
            })}
          </div>
          <p className="small muted">Sample offers for this prototype. The app does not apply discounts; restaurants honour them in person.</p>
        </section>
      )}
    </div>
  );
}
