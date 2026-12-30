import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { COPY } from '../../config/copy';
import { photo } from '../../utils/format';
import { Alert, Loading } from '../../components/ui';

// Where a photo comes from, worked out from its address
function sourceOf(url) {
  try {
    const host = new URL(url).hostname;
    if (host.endsWith('unsplash.com')) {
      return { site: 'Unsplash', licence: 'Unsplash License (free to use)', licenceUrl: 'https://unsplash.com/license', note: 'The photographer is named on the photo’s Unsplash page.' };
    }
    if (host.endsWith('pexels.com')) {
      return { site: 'Pexels', licence: 'Pexels License (free to use)', licenceUrl: 'https://www.pexels.com/license/', note: 'The photographer is named on the photo’s Pexels page.' };
    }
    if (host.endsWith('wikimedia.org') || host.endsWith('wikipedia.org')) {
      return { site: 'Wikimedia Commons', licence: 'See the file page (usually Creative Commons)', licenceUrl: null, note: 'The author and exact licence are listed on the file page.' };
    }
    return { site: host, licence: 'Added by the restaurant or an administrator', licenceUrl: null, note: 'Ask the restaurant to confirm it may use this photo.' };
  } catch {
    return { site: 'Unknown', licence: 'Unknown', licenceUrl: null, note: '' };
  }
}

// Original, full-size address of the photo (without the resizing added for the page)
const original = (url) => url.split('?')[0];

// Public · Photo credits for every photo shown in the app (design brief)
export default function CreditsPage() {
  const [restaurants, setRestaurants] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/restaurants', { query: { limit: 50 } }).then((d) => setRestaurants(d.data)).catch((err) => setError(err.message));
  }, []);

  const photos = [
    { use: 'Sign-in page background', url: COPY.heroImage },
    ...(restaurants || []).filter((r) => r.imageUrl).map((r) => ({ use: `${r.name} (restaurant and ${r.cuisine} cuisine photo)`, url: r.imageUrl, to: `/restaurants/${r.id}` })),
  ];
  // The same photo can be used twice: list it once
  const unique = photos.filter((p, i) => photos.findIndex((q) => original(q.url) === original(p.url)) === i);

  return (
    <div className="narrow-page stack-lg">
      <div>
        <h1 className="display page-title">Photo credits</h1>
        <p className="lead">Where each photo in this prototype comes from, and the licence it is used under.</p>
      </div>
      {error && <Alert type="error">{error}</Alert>}
      {!restaurants && !error && <Loading />}
      <div className="credit-list">
        {unique.map((p) => {
          const s = sourceOf(p.url);
          return (
            <div className="credit-row" key={p.url}>
              <img src={photo(p.url, 200)} alt="" loading="lazy" />
              <div>
                <p className="strong">{p.to ? <Link to={p.to}>{p.use}</Link> : p.use}</p>
                <p className="small">Source: {s.site} · Licence: {s.licenceUrl ? <a href={s.licenceUrl} target="_blank" rel="noreferrer">{s.licence}</a> : s.licence}</p>
                <p className="small muted">{s.note} <a href={original(p.url)} target="_blank" rel="noreferrer">Open the original photo</a></p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="small muted">Restaurant photos are added by administrators in the Restaurants page. When you add one, use a free-licence photo, for example from Unsplash, Pexels or Wikimedia Commons, and it is listed here automatically.</p>
    </div>
  );
}
