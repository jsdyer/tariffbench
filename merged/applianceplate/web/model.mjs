export const fold = (s) =>
  String(s)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
export const litres = (r) => Number(r.capacityFt3) * 28.316846592;
export function comparable(a, b, tolerance) {
  return (
    a.type === b.type &&
    litres(a) > 0 &&
    litres(b) > 0 &&
    Math.abs(litres(a) - litres(b)) <= litres(a) * tolerance + 1e-8
  );
}
export function matches(r, q) {
  const key = fold(q),
    model = fold(r.model);
  if (
    !key ||
    model.includes(key) ||
    r.id === key ||
    q
      .trim()
      .split(/\s+/)
      .every((w) =>
        fold([r.brand, r.model, r.type, r.id].join(' ')).includes(fold(w)),
      )
  )
    return true;
  // A pattern is only a possible match. The original suffix stays visible.
  const pattern = r.model
    .toUpperCase()
    .replace(/[^A-Z0-9*#]/g, '')
    .replace(/[*#]+/g, '.*');
  return (
    key.length >= 4 &&
    /[*#]/.test(r.model) &&
    new RegExp('^' + pattern + '$').test(key)
  );
}
export function costs(a, b, cents, years, extra) {
  if (
    ![a, b, cents, years, extra].every(Number.isFinite) ||
    a <= 0 ||
    b <= 0 ||
    cents < 0 ||
    !Number.isInteger(years) ||
    years < 1 ||
    years > 40
  )
    throw Error('Check the price and years.');
  const annual = ((b - a) * cents) / 100;
  return {
    annual,
    cross: annual === 0 ? null : -extra / annual,
    series: Array.from({ length: years + 1 }, (_, i) => extra + i * annual),
  };
}

// Minimize capacity difference, then choose the lower rated use and a
// stable product number as tie-breakers. Never swap in an unrelated type.
export function nearest(rows, a, tolerance) {
  if (!a) return null;
  const distance = (r) => Math.abs(litres(r)-litres(a));
  return rows.filter((r)=>r.id!==a.id && comparable(a,r,tolerance))
    .sort((x,y)=>distance(x)-distance(y) || x.annualKwh-y.annualKwh || x.id.localeCompare(y.id))[0] || null;
}

export function tariffLink(a,b,region) {
  if (!a || !b || a.id===b.id || ![a.id,b.id].every(id=>/^\d{1,15}$/.test(id))
      || !['bc','mb','sk','ns'].includes(region))return null;
  return '/tariffbench/?region='+region+'#first='+a.id+'&second='+b.id;
}

// Deliberately whitelist the two public rating fields. A fragment stays out
// of the HTTP request and includes no price, region or search text.
export function repairLink(a,b) {
  if (![a,b].every(r=>r && typeof r.id==='string' && /^[1-9]\d{0,11}$/.test(r.id)
      && Number.isFinite(r.annualKwh) && r.annualKwh>0 && r.annualKwh<=1e6
      && /^\d+(?:\.\d{1,3})?$/.test(String(r.annualKwh))) || a.id===b.id) return null;
  return '/repairreceipt/#'+new URLSearchParams({
    a:a.id, b:b.id, oldKwh:a.annualKwh, newKwh:b.annualKwh
  });
}
