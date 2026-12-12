import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Loading } from '../../components/ui';

// Restaurant search and filters (FR-03, US-03)
export default function HomePage() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState({ cuisines: [], cities: [] });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(params.get('search') || '');

  const cuisine = params.get('cuisine') || '';
  const city = params.get('city') || '';
  const page = Number(params.get('page') || 1);

  useEffect(() => {
    api('/restaurants/filters').then(setFilters).catch(() => {});
  }, []);

  useEffect(() => {
    setError('');
    api('/restaurants', { query: { search: params.get('search'), cuisine, city, page, limit: 9 } })
      .then(setResult)
      .catch((err) => setError(err.message));
  }, [params, cuisine, city, page]);

  function update(changes) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v); else next.delete(k);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  }

  return (
    <div className="stack">
      <div>
        <h1>Find a table</h1>
        <p className="muted">Search restaurants, check live availability and book in seconds.</p>
      </div>

      <form className="card row" onSubmit={(e) => { e.preventDefault(); update({ search: search.trim() }); }}>
        <div style={{ flex: 2, minWidth: 200 }}>
          <label htmlFor="search">Restaurant or cuisine</label>
          <input id="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. pasta, Malaysian" />
        </div>
        <div style={{ flex: 1, minWidth: 140 }}>
          <label htmlFor="cuisine">Cuisine</label>
          <select id="cuisine" value={cuisine} onChange={(e) => update({ cuisine: e.target.value })}>
            <option value="">All cuisines</option>
            {filters.cuisines.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div style={{ flex: 1, minWidth: 140 }}>
          <label htmlFor="city">City</label>
          <select id="city" value={city} onChange={(e) => update({ city: e.target.value })}>
            <option value="">All cities</option>
            {filters.cities.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <button className="btn">Search</button>
        {(params.get('search') || cuisine || city) && (
          <button type="button" className="btn btn-secondary" onClick={() => { setSearch(''); setParams({}); }}>Clear</button>
        )}
      </form>

      <Alert>{error}</Alert>
      {!result && !error && <Loading />}

      {result && result.data.length === 0 && (
        <div className="card muted">No restaurants match your search. Try a different name or clear the filters.</div>
      )}

      {result && result.data.length > 0 && (
        <>
          <p className="muted small">{result.pagination.total} restaurant(s) found</p>
          <div className="grid">
            {result.data.map((r) => (
              <Link key={r.id} to={`/restaurants/${r.id}`} className="card" style={{ color: 'inherit', textDecoration: 'none' }}>
                <h2 style={{ marginBottom: 4 }}>{r.name}</h2>
                <div className="muted small" style={{ marginBottom: 8 }}>{r.cuisine}</div>
                <p style={{ margin: '0 0 10px' }}>{r.description}</p>
                <div className="small muted">📍 {r.branches.map((b) => `${b.name}, ${b.city}`).join(' · ')}</div>
              </Link>
            ))}
          </div>
          {result.pagination.totalPages > 1 && (
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>← Previous</button>
              <span className="small">Page {page} of {result.pagination.totalPages}</span>
              <button className="btn btn-secondary btn-sm" disabled={page >= result.pagination.totalPages} onClick={() => update({ page: page + 1 })}>Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
