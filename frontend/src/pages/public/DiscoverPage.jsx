import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { COPY } from '../../config/copy';
import { photo } from '../../utils/format';
import { Alert, Button, Empty, Input, Loading, Select } from '../../components/ui';

// Customer · Discovery (UI page 2, FR-03)
export default function DiscoverPage() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState({ cuisines: [], cities: [] });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ search: params.get('search') || '', city: params.get('city') || '', cuisine: params.get('cuisine') || '' });

  useEffect(() => { api('/restaurants/filters').then(setFilters).catch(() => {}); }, []);

  useEffect(() => {
    setResult(null); setError('');
    api('/restaurants', { query: { search: params.get('search'), city: params.get('city'), cuisine: params.get('cuisine'), limit: 30 } })
      .then(setResult)
      .catch((err) => setError(err.message));
  }, [params]);

  function submit(e) {
    e.preventDefault();
    const next = {};
    for (const [k, v] of Object.entries(form)) if (v.trim()) next[k] = v.trim();
    setParams(next);
  }

  const city = params.get('city');

  return (
    <div className="stack-lg">
      <section className="hero" style={{ backgroundImage: `url(${COPY.heroImage})` }}>
        <div className="hero-content">
          <h1 className="display">{COPY.heroTitle}</h1>
          <p>{COPY.heroText}</p>
        </div>
      </section>

      <form className="card search-card" onSubmit={submit} role="search">
        <Input label="Restaurant or cuisine" placeholder="Search by name or cuisine" value={form.search} onChange={(e) => setForm({ ...form, search: e.target.value })} />
        <Select label="Location" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}
          options={[['', 'All locations'], ...filters.cities.map((c) => [c, c])]} />
        <Select label="Cuisine" value={form.cuisine} onChange={(e) => setForm({ ...form, cuisine: e.target.value })}
          options={[['', 'All cuisines'], ...filters.cuisines.map((c) => [c, c])]} />
        <Button type="submit">Search</Button>
      </form>

      <section className="stack">
        <div className="spread" style={{ alignItems: 'flex-end' }}>
          <h2 className="display" style={{ fontSize: 'var(--text-xl)' }}>{city ? `Restaurants in ${city}` : 'All restaurants'}</h2>
          {result && <span className="small muted">{result.pagination.total} result{result.pagination.total === 1 ? '' : 's'}</span>}
        </div>

        {error && <Alert type="error">{error}</Alert>}
        {!result && !error && <Loading />}
        {result && result.data.length === 0 && (
          <div className="card"><Empty>No restaurants match your search. Try another name or clear the filters.</Empty></div>
        )}

        {result && result.data.length > 0 && (
          <div className="grid-3">
            {result.data.map((r) => {
              const b = r.branches[0];
              return (
                <article key={r.id} className="card restaurant-card">
                  {r.imageUrl ? <img src={photo(r.imageUrl, 700)} alt="" loading="lazy" /> : <div style={{ height: 96, background: 'var(--color-sage)' }} />}
                  <div className="body">
                    <span className="small copper strong">{r.cuisine}</span>
                    <h3 className="name">{r.name}</h3>
                    <span className="small">{b ? `${b.name}, ${b.city}` : ''}{r.branches.length > 1 ? ` · ${r.branches.length} branches` : ''}</span>
                    <Link to={`/restaurants/${r.id}`} className="btn btn-secondary">View restaurant</Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}