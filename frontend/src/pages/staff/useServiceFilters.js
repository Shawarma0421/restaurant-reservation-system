import { useSearchParams } from 'react-router-dom';
import { isoDate } from '../../utils/format';

// Date / service / status / search filters kept in the URL
export function useServiceFilters() {
  const [params, setParams] = useSearchParams();
  const filters = {
    date: params.get('date') || isoDate(0),
    service: params.get('service') ?? '',
    status: params.get('status') || '',
    search: params.get('search') || '',
    ref: params.get('ref') || '',
    upcoming: params.get('upcoming') === '1', // all bookings from today onwards
  };
  function set(changes) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) { if (v === '' || v == null) next.delete(k); else next.set(k, v); }
    setParams(next, { replace: true });
  }
  return [filters, set, params.has('service')];
}