// The two sources are independent. Never treat a tariff as a missing bill.
const money = new Intl.NumberFormat('en-CA', {
  style: 'currency', currency: 'CAD', currencyDisplay: 'narrowSymbol'
});
export const cad = value => money.format(value);
export const cents = value => (value * 100).toLocaleString('en-CA', {maximumFractionDigits:4}) + '¢';
export const whole = value => value.toLocaleString('en-CA');
export const dateLabel = rate => new Date(rate.date + 'T12:00:00Z').toLocaleDateString('en-CA',
  {timeZone:'UTC', day:'numeric', month:'short', year:'numeric'}) + (rate.stage ? ' · ' + rate.stage : '');

export function difference(a, b) {
  // Work in hundred-millionths of a dollar (the most precise source row).
  const start = Math.round(a.amount * 1e8);
  const change = Math.round(b.amount * 1e8) - start;
  return {amount:change/1e8, percent:100*change/start, ratio:1+change/start};
}

export function marginalBlock(rate, unit) {
  if (!Number.isSafeInteger(unit) || unit < 1) return null;
  return rate.blocks.find(block => block.end === null || unit <= block.end);
}

export function selection(hash, {bills, rates}) {
  const args = new URLSearchParams(hash.replace(/^#/, ''));
  const bill = name => bills.find(b => String(b.year) === args.get(name));
  const rate = rates.find(r => r.key === args.get('rate')) ?? rates[0];
  const unit = Number(args.get('unit'));
  return {
    from:bill('from') ?? bills[0], to:bill('to') ?? bills.at(-1),
    rate, unit:marginalBlock(rate,unit) ? unit : 296,
    view:args.get('view') === 'rates' ? 'rates' : 'bills'
  };
}

export function fragment({from, to, rate, unit, view}) {
  const args = new URLSearchParams({from:from.year, to:to.year, rate:rate.key, unit});
  if (view === 'rates') args.set('view', 'rates');
  return '#' + args;
}
