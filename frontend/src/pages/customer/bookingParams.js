// The booking selection travels in the URL so it survives sign-in and the review step.
export function readSelection(params) {
  return {
    branch: Number(params.get('branch')) || null,
    date: params.get('date') || '',
    party: Number(params.get('party')) || 2,
    time: params.get('time') || '',
    edit: params.get('edit') || '', // booking reference when changing an existing request
    area: params.get('area') || '', // seating area, '' = no preference
  };
}

export function selectionQuery(sel) {
  const q = new URLSearchParams();
  if (sel.branch) q.set('branch', sel.branch);
  if (sel.date) q.set('date', sel.date);
  if (sel.party) q.set('party', sel.party);
  if (sel.time) q.set('time', sel.time);
  if (sel.edit) q.set('edit', sel.edit);
  if (sel.area) q.set('area', sel.area);
  return q.toString();
}