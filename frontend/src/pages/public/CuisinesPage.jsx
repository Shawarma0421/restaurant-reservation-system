import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { photo } from '../../utils/format';
import { Alert, Empty, Loading } from '../../components/ui';

// Short descriptions for common cuisines; any other cuisine gets a plain fallback line
const DESCRIPTIONS = {
  malaysian: 'Nasi lemak, satay and rendang: rich spice pastes, coconut and charcoal grills.',
  'modern malaysian': 'Familiar Malaysian flavours like sambal, laksa and rendang, served as plated dishes.',
  chinese: 'Dim sum, wok-fried noodles and slow-braised meats, from Cantonese to Sichuan.',
  indian: 'Curries, breads from the clay oven and biryani, mild to very spicy.',
  japanese: 'Sushi, ramen and tempura, built on clean flavours and careful technique.',
  italian: 'Wood-fired pizza, fresh pasta and simple sauces made from good tomatoes and olive oil.',
  american: 'Burgers, fries and smoky barbecue, generous and comforting.',
  healthy: 'Salads, grain bowls and soups that are light but filling.',
  desserts: 'Cakes, ice cream and sweet treats for after dinner or a late night.',
  thai: 'Sweet, sour, salty and hot in one bite: curries, pad thai and fresh salads.',
  korean: 'Barbecue, sizzling stone bowls and kimchi with plenty of shared side dishes.',
  mexican: 'Tacos, quesadillas and salsas with lime, chilli and fresh herbs.',
  'middle eastern': 'Sharing plates, grilled meats, hummus and warm flatbread.',
  asian: 'Favourite dishes from across Asia, often on one menu.',
  'contemporary asian': 'Asian flavours and ingredients in modern, creative dishes.',
  grill: 'Meat, seafood and vegetables cooked over fire, with smoky, charred flavour.',
};

const describe = (c) => DESCRIPTIONS[c.toLowerCase()] || `Restaurants serving ${c} food.`;

// Customer · Cuisines: every cuisine with a photo, short description and its restaurants (design brief)
export default function CuisinesPage() {
  const [restaurants, setRestaurants] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/restaurants', { query: { limit: 50 } }).then((d) => setRestaurants(d.data)).catch((err) => setError(err.message));
  }, []);

  // Group restaurants by cuisine, alphabetically
  const cuisines = useMemo(() => {
    const map = new Map();
    for (const r of restaurants || []) {
      if (!map.has(r.cuisine)) map.set(r.cuisine, []);
      map.get(r.cuisine).push(r);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, list]) => ({
      name,
      list: list.sort((a, b) => a.name.localeCompare(b.name)),
      image: list.find((r) => r.imageUrl)?.imageUrl,
    }));
  }, [restaurants]);

  return (
    <div className="stack-lg">
      <div>
        <h1 className="display page-title">Cuisines</h1>
        <p className="lead">Every kind of food you can book a table for, and the restaurants that serve it.</p>
      </div>

      {error && <Alert type="error">{error}</Alert>}
      {!restaurants && !error && <Loading />}
      {restaurants && cuisines.length === 0 && <Empty>No restaurants are taking bookings yet.</Empty>}

      <div className="cuisine-grid">
        {cuisines.map((c) => (
          <article key={c.name} className="cuisine-card">
            <div className="cuisine-card-photo">
              {c.image ? <img src={photo(c.image, 700)} alt="" loading="lazy" /> : <span aria-hidden="true">{c.name[0]}</span>}
            </div>
            <div className="cuisine-card-body">
              <h2 className="tf-card-name" style={{ marginTop: 0 }}>{c.name}</h2>
              <p className="muted">{describe(c.name)}</p>
              <p className="small strong">{c.list.length} restaurant{c.list.length === 1 ? '' : 's'}</p>
              <ul>
                {c.list.map((r) => <li key={r.id}><Link to={`/restaurants/${r.id}`}>{r.name}</Link></li>)}
              </ul>
              <Link to={`/?cuisine=${encodeURIComponent(c.name)}`} className="btn btn-secondary">See {c.name} restaurants</Link>
            </div>
          </article>
        ))}
      </div>
      {restaurants && <p className="small muted">Sample restaurants for a student prototype.</p>}
    </div>
  );
}
