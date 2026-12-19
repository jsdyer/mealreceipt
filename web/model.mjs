import {countSizes, defaults, excluded, presets, source} from './config.mjs';

const check = value => {
  if (!value) throw new Error('Invalid price history');
};
const vector = /^v[0-9]+$/;
const month = /^\d{4}-(0[1-9]|1[012])$/;
function cents(value) {
  check(Number.isFinite(value) && value > 0 && value <= defaults.maxInput &&
        Math.abs(value*100 - Math.round(value*100)) < 1e-7);
  return Math.round(value*100);
}

function packageFor({name, unit}) {
  if (name.endsWith(', per kilogram')) {
    check(unit?.unit==='kg' && unit.quantity===1);
    return {size:1000, unit:'g', loose:true};
  }
  if (name.endsWith(', unit')) return {size:1, unit:'each'};
  if (Object.hasOwn(countSizes,name)) return {size:countSizes[name], unit:'each'};
  if (!unit || !['L','kg'].includes(unit.unit)) return null;
  const label = name.match(/, (\d+(?:\.\d+)?) (grams?|kilograms?|millilitres?|litres?)$/i);
  check(label);
  const base = label[2].startsWith('kilo') || label[2].startsWith('litre') ? 1000 : 1;
  const size = Math.round(unit.quantity*1000);
  check((label[2].includes('gram') ? 'kg' : 'L') === unit.unit &&
        Math.abs(Number(label[1])*base-size) < 1e-6);
  check(size > 0 && Math.abs(size - unit.quantity*1000) < 1e-6);
  return {size, unit:unit.unit === 'kg' ? 'g' : 'mL'};
}

// Match every priced series to a source vector before offering any of the file.
export function catalogue(raw) {
  const {months, groups, products, integrity, built} = raw;
  check(raw.source === source && Number.isFinite(Date.parse(built)));
  check(months.length && months.every((m,i) => month.test(m) &&
    (!i || Date.parse(m+'-01') - Date.parse(months[i-1]+'-01') >= 28*86400000 &&
            Date.parse(m+'-01') - Date.parse(months[i-1]+'-01') <= 31*86400000)));
  check(months.at(-1) === integrity.latestMonth && /^[a-f0-9]{64}$/.test(integrity.csvSha256));
  const collection = new Map(), seen = new Set(), ids = new Set(), areas = new Map();
  let observed = 0;
  for (const p of products) {
    check(typeof p.name === 'string' && vector.test(p.id) && p.id === p.vectors.CA && !ids.has(p.id));
    ids.add(p.id);
    for (const [key,vec] of Object.entries(p.vectors)) {
      check(/^[A-Z]{2}$/.test(key) && typeof groups[key] === 'string' && vector.test(vec) && !seen.has(vec));
      seen.add(vec);
      const series = p.regions[key];
      check(series.length === months.length);
      for (const v of series) if (v !== null) { cents(v); observed++; }
    }
    const name = p.name.split(',')[0];
    const pack = packageFor(p);
    if (!pack || excluded.includes(name)) continue;
    collection.set(p.id, {...pack, id:p.id, name, description:p.name, vectors:p.vectors, regions:p.regions});
  }
  check(observed === integrity.observedRows && seen.size === integrity.seriesCount &&
        observed + integrity.unavailableRows === integrity.sourceRows);
  for (const [code,label] of Object.entries(groups)) {
    if ([...collection.values()].some(p => p.vectors[code])) areas.set(code, label);
  }
  check(areas.has(defaults.area));
  for (const preset of presets) for (const [id] of preset.ingredients) check(collection.has(id));
  return {months, areas, collection, built, integrity};
}

export function observation(item, area, index) {
  if (!item.vectors?.[area]) return null;
  const value = item.regions[area][index];
  return value == null ? null : cents(value);
}

// Inputs in hundredths keep package boundaries exact at 0.1 + 0.2, for example.
export function hundredths(input, allowZero = true) {
  const text = String(input).trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
  const value = Number(text);
  if (value > defaults.maxInput || (!allowZero && !value)) return null;
  return Math.round(value*100);
}
export function portionCount(input) {
  if (!/^\d+$/.test(String(input))) return null;
  const value = Number(input);
  return value >= 1 && value <= defaults.maxPortions ? value : null;
}

export function ingredient(item, quantity, pantry, price, packSize=item.size) {
  const each = hundredths(quantity,false), stock = hundredths(pantry), pack = hundredths(packSize,false);
  if (each == null || stock == null || pack == null || price === null) return null;
  return {name:item.name, unit:item.unit, loose:Boolean(item.loose), each, stock, pack, price};
}

function rounded(n,d) { return Number((n*2n+d)/(2n*d)); }

// Preserve fractions of a cent until the full cost and unit cost are calculated.
// A variable-weight item, in contrast, is rounded at checkout on its line.
export function receipt(ingredients, portions) {
  if (!portions || !ingredients.length || ingredients.includes(null)) return null;
  let checkout = 0, numerator = 0n, denominator = 1n;
  const lines = ingredients.map(item => {
    const need = item.each*portions, short = Math.max(0,need-item.stock);
    const packs = item.loose ? null : Math.ceil(short/item.pack);
    const buy = item.loose ? short : packs*item.pack;
    const linePrice = rounded(BigInt(buy)*BigInt(item.price),BigInt(item.pack));
    checkout += linePrice;
    numerator = numerator * BigInt(item.pack) + BigInt(need)*BigInt(item.price)*denominator;
    denominator *= BigInt(item.pack);
    return {...item, need, packs, buy, left:item.stock+buy-need, linePrice};
  });
  const used = rounded(numerator,denominator);
  // Keep the final currency conversion well below one-cent precision loss.
  if (Math.max(used,checkout)>Number.MAX_SAFE_INTEGER/4) return null;
  return {lines, checkout, used,
    perServing:rounded(numerator,denominator*BigInt(portions)), portions};
}

export function affordable(ingredients, budget) {
  if (budget === null || !receipt(ingredients,1)) return null;
  let min = 0, max = defaults.maxPortions;
  while (min < max) {
    const mid = Math.ceil((min+max)/2);
    const bill = receipt(ingredients,mid);
    if (bill && bill.checkout <= budget) min = mid;
    else max = mid-1;
  }
  return min;
}
