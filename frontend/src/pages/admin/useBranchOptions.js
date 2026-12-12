import { useEffect, useState } from 'react';
import { api } from '../../api/client';

// All branches as { id, label } for scope pickers
export function useBranchOptions() {
  const [options, setOptions] = useState([]);
  useEffect(() => {
    api('/admin/restaurants').then((d) => {
      setOptions(d.data.flatMap((r) => r.branches.map((b) => ({ id: b.id, label: `${r.name} · ${b.name}` }))));
    }).catch(() => {});
  }, []);
  return options;
}