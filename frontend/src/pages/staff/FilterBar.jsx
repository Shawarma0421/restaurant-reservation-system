import { useEffect, useState } from 'react';
import { STATUS_LABEL } from '../../config/copy';
import { Field, Select } from '../../components/ui';

// Service date · Service · Status · Search (UI pages 8–9)
export default function FilterBar({ filters, set, services = [] }) {
  const [search, setSearch] = useState(filters.search);
  useEffect(() => {
    const t = setTimeout(() => search !== filters.search && set({ search: search.trim(), ref: '' }), 350);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="filters">
      <Field label="Service date">
        {(a) => <input className="input" type="date" {...a} value={filters.date} onChange={(e) => e.target.value && set({ date: e.target.value, ref: '' })} />}
      </Field>
      <Select label="Service" value={filters.service} onChange={(e) => set({ service: e.target.value || '', ref: '' })}
        options={[['', 'All services'], ...services.map((s) => [s.name, s.name])]} />
      <Select label="Status" value={filters.status} onChange={(e) => set({ status: e.target.value })}
        options={[['', 'All statuses'], ...Object.entries(STATUS_LABEL)]} />
      <Field label="Search">
        {(a) => <input className="input" type="search" {...a} placeholder="Guest or reference" value={search} onChange={(e) => setSearch(e.target.value)} />}
      </Field>
    </div>
  );
}