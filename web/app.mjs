import {defaults, feed, presets} from './config.mjs';
import {affordable, catalogue, hundredths, ingredient, observation, portionCount, receipt} from './model.mjs';

const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-CA',{maximumFractionDigits:2});
const currency = new Intl.NumberFormat('en-CA',{style:'currency', currency:'CAD'});
const money = value => value == null ? '—' : currency.format(value/100);
const amount = (qty,unit) => number.format(qty/100)+(unit==='each' ? '' : ' '+unit);
const date = m => new Date(m+'-01T00:00Z').toLocaleDateString('en-CA',{month:'long',year:'numeric',timeZone:'UTC'});
const plural = (n,label) => n+' '+label+(n === 1 ? '' : 's');
const text = (id,value) => { $(id).textContent=value; };
function node(tag, value, cls) {
  const el = document.createElement(tag);
  if (value !== undefined) el.textContent = value;
  if (cls) el.className = cls;
  return el;
}
function row(target,label,value,cls='item') {
  const div = node('div',undefined,cls);
  div.append(node('span',label),node('b',value));
  target.append(div);
  return div;
}
function button(label,action,cls) {
  const btn = node('button',label,cls);
  btn.addEventListener('click',action);
  return btn;
}
function select(el, options, value) {
  el.replaceChildren(...options.map(([k,name]) => new Option(name,k)));
  el.value = value;
}
function mark(el,ok) { el.setAttribute('aria-invalid',String(!ok)); return ok; }
function field(container,title,value,type='decimal') {
  const label = node('label',title), input = node('input');
  input.type = 'text';
  input.inputMode = type;
  input.autocomplete = 'off';
  input.maxLength = type === 'text' ? 70 : 15;
  input.value = value;
  label.append(input);
  container.append(label);
  return input;
}

let info, rows = [], downloadText = '';
const query = new URLSearchParams(location.search);
const preset = () => presets.find(p => p.id === $('meal').value);
function updatePicker() {
  const options = [...info.collection].filter(([id]) => !rows.some(r => r.product?.id === id))
    .map(([id,p]) => [id,p.description]);
  select($('product'),[['custom','My own item'],...options],'custom');
}
function add(product,quantity) {
  const entry = node('fieldset'), name = product?.name || 'Custom ingredient';
  const legend = node('legend',name);
  const controls = node('div',undefined,'inputs');
  const obj = {product,entry};
  const remove = button('Remove',() => {
    rows = rows.filter(r => r !== obj);
    entry.remove();
    updatePicker();
    recalculate();
    $('product').focus();
  },'remove');
  remove.setAttribute('aria-label','Remove '+name);
  entry.append(legend,remove);
  if (!product) {
    const details = node('div',undefined,'inputs');
    obj.name = field(details,'Name','','text');
    const unit = node('label','Unit');
    obj.unit = node('select');
    select(obj.unit,['g','mL','each'].map(u => [u,u]),'g');
    unit.append(obj.unit);
    details.append(unit);
    obj.size = field(details,'Pack size','500');
    entry.append(details);
  }
  const unit = product ? ' ('+product.unit+')' : '';
  obj.quantity = field(controls,'Per portion'+unit,quantity);
  obj.stock = field(controls,'In pantry'+unit,'0');
  obj.price = field(controls,product?.loose?'$/kg':'Pack ($)','');
  obj.note = node('small');
  entry.append(controls,obj.note);
  $('rows').append(entry);
  rows.push(obj);
  return obj;
}
function loadPreset() {
  const meal = preset();
  $('portions').value = meal.portions;
  $('rows').replaceChildren();
  rows = [];
  for (const [id,qty] of meal.ingredients) add(info.collection.get(id),qty);
  updatePicker();
  recalculate();
}
function addSelected() {
  const product = info.collection.get($('product').value);
  const added = add(product,product?.unit==='each' ? 1 : 100);
  updatePicker();
  recalculate();
  (added.name || added.quantity).focus();
}

function locationFor(prefix) {
  const code = $(prefix?'otherArea':'area').value;
  const month = $(prefix?'otherMonth':'month').value;
  return {code,month,index:info.months.indexOf(month),label:info.areas.get(code)+' · '+date(month)};
}
function read(r,here,there) {
  const p = r.product || {name:r.name.value.trim(), unit:r.unit.value};
  const size = r.product ? p.size : r.size.value;
  const sourcePrice = observation(p,here.code,here.index);
  const override = !r.product || r.price.value !== '';
  const price = override ? hundredths(r.price.value) : sourcePrice;
  const otherPrice = r.product ? observation(p,there.code,there.index) : price;
  const stock = r.stock.value, qty = r.quantity.value;
  r.price.placeholder = sourcePrice===null ? 'Enter' : (sourcePrice/100).toFixed(2);
  mark(r.quantity,hundredths(qty,false)!==null);
  mark(r.stock,hundredths(stock)!==null);
  mark(r.price,price!==null);
  if (!r.product) {
    mark(r.name,Boolean(p.name));
    mark(r.size,hundredths(size,false)!==null);
    r.note.textContent = 'Custom price applies to both receipts. Use '+p.unit+' for all quantities.';
  } else {
    const pack = p.loose ? 'Loose, priced per kg' : number.format(p.size)+' '+p.unit+' per pack';
    const quote = sourcePrice===null ? 'No average here. Enter a price.' : money(sourcePrice)+' average';
    r.note.textContent = pack+' · '+quote+(override && price!==null?' · Using local price':'');
  }
  const material = cents => p.name ? ingredient(p,qty,stock,cents,size) : null;
  return {p,local:material(price),remote:material(otherPrice),override};
}

function comparisonTable(id,caption,labels) {
  const table = node('table'), head = node('thead'), heading = node('tr'), body = node('tbody');
  table.append(node('caption',caption,'visually-hidden'),head,body);
  for (const label of labels) {
    const cell = node('th',label);
    cell.scope='col';
    heading.append(cell);
  }
  head.append(heading);
  $(id).replaceChildren(table);
  return (title,...values)=>{
    const tr=node('tr'), label=node('th',title);
    label.scope='row';
    tr.append(label);
    for (const value of values) {
      const td=node('td');
      td.append(value);
      tr.append(td);
    }
    body.append(tr);
  };
}
function prices(items,here,there) {
  text('scope',here.label+' compared with '+there.label+'. Average prices in Canadian dollars per published size.');
  const addPrice = comparisonTable('references','Monthly prices and Statistics Canada vectors',
    ['Published size','Your area','Comparison']);
  for (const {p} of items) {
    if (!p.id) continue;
    const cells = [];
    for (const {code,month,index} of [here,there]) {
      const value = observation(p,code,index);
      const a = node(value === null ? 'span':'a',code+' '+month+' · '+money(value));
      if (value !== null) a.href = '/priceatlas/?'+new URLSearchParams({
        product:p.id, areas:code, from:month, through:month, month
      })+'#plot';
      a.append(node('small',p.vectors[code]||'No series'));
      cells.push(a);
    }
    addPrice(p.description,...cells);
  }
  if (!$('references').querySelector('tbody tr')) text('references','No published items selected.');
}

function compare(bill,other,here,there) {
  $('compareRows').replaceChildren();
  if (!bill || !other) {
    text('change',!bill ? 'Complete the first receipt to compare.' :
      'Missing average in '+there.label+' for '+rows.filter(r=>r.product && observation(r.product,there.code,there.index)===null)
        .map(r=>r.product.name).join(', ')+'. Choose a different area or month.');
    return;
  }
  const delta = other.checkout-bill.checkout;
  text('change',money(other.checkout)+' at checkout · '+(delta===0 ? 'same total' :
    money(Math.abs(delta))+(delta>0?' more':' less'))+' in '+there.label+'.');
  const addCost = comparisonTable('compareRows','Checkout lines and portion estimates',
    ['Shopping list',here.code+' '+here.month,there.code+' '+there.month]);
  other.lines.forEach((line,i) => addCost(line.name,money(bill.lines[i].linePrice),money(line.linePrice)));
  addCost('Per serving',money(bill.perServing),money(other.perServing));
  const dollars=hundredths($('budget').value);
  if (dollars!==null) {
    const count = lines => {
      const max = affordable(lines,dollars);
      return String(max)+(max === defaults.maxPortions ? '+' : '');
    };
    addCost('Portions for '+money(dollars),count(bill.lines),count(other.lines));
  }
}

function changePortions(n) {
  if (portionCount(n)) { $('portions').value=n; recalculate(); }
}
function budget(ingredients,n) {
  const dollars = hundredths($('budget').value);
  mark($('budget'),dollars!==null);
  const maximum = affordable(ingredients,dollars);
  $('fit').disabled = !maximum;
  $('fit').onclick = () => changePortions(maximum);
  const msg = dollars===null ? 'Enter a non-negative budget with up to two decimals.' :
    maximum===null ? 'Finish the receipt to test your budget.' :
    maximum===0 ? 'One serving is already over budget.' :
    (maximum===defaults.maxPortions?'At least ':'')+plural(maximum,'portion')+' for '+money(receipt(ingredients,maximum).checkout)+'.';
  text('affordable',msg);
  $('chart').replaceChildren();
  if (!n || !receipt(ingredients,n)) return;
  const start = Math.max(1,Math.min(n-4,defaults.maxPortions-9));
  const samples = Array.from({length:10},(_,i)=>receipt(ingredients,start+i));
  if (samples.includes(null)) return;
  const peak = Math.max(samples.at(-1).checkout,1);
  for (const item of samples) {
    const label = plural(item.portions,'portion')+', '+money(item.checkout);
    const bar = button('',()=>{
      changePortions(item.portions);
      $('chart').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    });
    bar.title=label;
    bar.setAttribute('aria-label',label);
    bar.setAttribute('aria-pressed',String(n===item.portions));
    const fill = node('span');
    fill.style.height = (item.checkout/peak*72)+'px';
    bar.append(fill,node('b',item.portions));
    $('chart').append(bar);
  }
}
function buyLabel(l) {
  if (!l.buy) return 'Pantry only';
  return l.loose ? amount(l.buy,l.unit) : plural(l.packs,'pack')+' × '+money(l.price);
}

function recalculate() {
  const here=locationFor(false), there=locationFor(true);
  const n=portionCount($('portions').value);
  mark($('portions'),n!==null);
  $('minus').disabled = n===null || n<=1;
  $('plus').disabled = n===null || n>=defaults.maxPortions;
  const entries = rows.map(r=>read(r,here,there));
  const materials = entries.map(x=>x.local);
  const bill = receipt(materials,n), other = receipt(entries.map(x=>x.remote),n);
  const hasOwn = entries.some(x=>x.override);
  text('place',here.label+' · '+(n?plural(n,'portion'):'check portions')+(hasOwn?' · Includes your prices':''));
  text('checkout',money(bill?.checkout));
  text('used',money(bill?.used));
  text('per',money(bill?.perServing));
  $('warning').hidden=Boolean(bill);
  $('save').disabled=$('print').disabled=!bill;
  text('warning',bill ? '' : !rows.length ? 'Add your first ingredient to get started.' :
    !n ? 'Choose 1 to '+defaults.maxPortions+' whole portions.' :
    'Check highlighted fields. Enter missing prices and positive quantities. Stock and prices can be zero. Use up to two decimals and values no higher than '+number.format(defaults.maxInput)+'.');
  $('lines').replaceChildren();
  text('next','');
  if (bill) {
    const summary = ['Meal Receipt · '+$('place').textContent,'Estimated checkout in CAD'];
    bill.lines.forEach((l,i)=>{
      const line = row($('lines'),l.name,money(l.linePrice));
      const note = buyLabel(l)+' · '+amount(l.left,l.unit)+' left';
      line.append(node('small',note));
      const p = entries[i].p;
      summary.push(l.name+' — '+money(l.linePrice),note,
        'Need '+amount(l.need,l.unit)+', pantry '+amount(l.stock,l.unit)+', '+money(l.price)+' / '+amount(l.pack,l.unit),
        entries[i].override ? 'Your price' : 'Statistics Canada '+p.vectors[here.code],'');
    });
    summary.push('Checkout '+money(bill.checkout),'Food used '+money(bill.used),'Per serving '+money(bill.perServing),
      $('method-title').parentElement.innerText,'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501');
    downloadText=summary.join('\n');
    const next=n<defaults.maxPortions ? receipt(materials,n+1) : null;
    if (next) {
      const extra=next.checkout-bill.checkout;
      const more=next.lines.flatMap((l,i)=>l.linePrice>bill.lines[i].linePrice ?
        [entries[i].p.id ? l.name.toLowerCase() : l.name] : []);
      text('next',extra ? 'Portion '+(n+1)+' adds '+money(extra)+' at checkout for '+more.join(', ')+'.' :
        'You can make one more portion at the same checkout cost.');
    }
  }
  budget(materials,n);
  compare(bill, other, here, there);
  prices(entries,here,there);
}
function save() {
  const a = node('a');
  a.href = URL.createObjectURL(new Blob([downloadText],{type:'text/plain;charset=utf-8'}));
  a.download='meal-receipt.txt';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}

function edition(data,backup) {
  text('range',date(data.months[0])+' to '+date(data.months.at(-1)));
  text('edition',(backup?'Using saved prices':'Price Atlas')+' through '+date(data.months.at(-1))+
    ' · Snapshot '+data.built.slice(0,10));
}

function offerRefresh(fresh) {
  // A slow feed must never silently reprice a meal while the visitor edits it.
  if (fresh.months.at(-1)<info.months.at(-1)) return;
  if (fresh.integrity.csvSha256===info.integrity.csvSha256) {
    edition(fresh,false);
    return;
  }
  $('edition').append(' ',button('Use updated prices through '+date(fresh.months.at(-1)),()=>{
    const compatible = rows.every(({product:p})=>{
      if (!p) return true;
      const replacement=fresh.collection.get(p.id);
      return replacement && replacement.description===p.description && replacement.size===p.size &&
        replacement.unit===p.unit && replacement.loose===p.loose;
    });
    if (!compatible || !['area','otherArea'].every(id=>fresh.areas.has($(id).value)) ||
        !['month','otherMonth'].every(id=>fresh.months.includes($(id).value))) {
      text('edition','Saved prices through '+date(info.months.at(-1))+
        '. The new file has different coverage. Save your receipt and reload to start over.');
      return;
    }
    const options = [...fresh.months].reverse().map(m=>[m,date(m)]);
    const month = $('month').value;
    select($('month'),options,month===info.months.at(-1) ? fresh.months.at(-1) : month);
    select($('otherMonth'),options,$('otherMonth').value);
    for (const id of ['area','otherArea']) select($(id),[...fresh.areas],$(id).value);
    info=fresh;
    for (const item of rows) if (item.product) item.product=info.collection.get(item.product.id);
    edition(fresh,false);
    updatePicker();
    recalculate();
    $('month').focus();
  }));
}

function setup(data,backup) {
  info=data;
  const months = [...info.months].reverse().map(m=>[m,date(m)]);
  const areas=[...info.areas];
  const chosen = (key,values,fallback)=>{
    const value = query.get(key);
    if (values.includes(value)) return value;
    if (value!==null) $('badQuery').hidden=false;
    return fallback;
  };
  const area=chosen('area',[...info.areas.keys()],defaults.area);
  const month=chosen('month',info.months,info.months.at(-1));
  const meal=chosen('meal',presets.map(p=>p.id),presets[0].id);
  select($('area'),areas,area);
  select($('otherArea'),areas,area);
  select($('month'),months,month);
  const earlier = defaults.compareYear+month.slice(4);
  const comparison = info.months.includes(earlier) && earlier!==month ? earlier : info.months.at(-1);
  select($('otherMonth'),months,comparison);
  select($('meal'),presets.map(p=>[p.id,p.name]),meal);
  $('budget').value = defaults.budget;
  $('meal').addEventListener('change',loadPreset);
  $('reset').addEventListener('click',loadPreset);
  $('add').addEventListener('click',addSelected);
  $('save').addEventListener('click',save);
  $('print').addEventListener('click',()=>window.print());
  for (const id of ['portions','budget','rows','area','month','otherArea','otherMonth']) {
    $(id).addEventListener('input',recalculate);
  }
  $('minus').onclick=()=>changePortions(Number($('portions').value)-1);
  $('plus').onclick=()=>changePortions(Number($('portions').value)+1);
  edition(info,backup);
  $('loading').hidden=true;
  $('app').hidden=false;
  loadPreset();
  if (query.has('portions')) {
    const n = portionCount(query.get('portions'));
    if (n) changePortions(n); else $('badQuery').hidden=false;
  }
}

async function load(url) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),9000);
  try {
    const response = await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if (!response.ok) throw Error('Price file unavailable');
    return catalogue(await response.json());
  } finally {
    clearTimeout(timer);
  }
}
const primary = load(feed);
const saved = primary.then(()=>null,()=>true);
const useBackup = Promise.race([saved,new Promise(resolve=>setTimeout(()=>resolve(true),2000))])
  .then(needed=>needed ? load('./backup.json') : primary);
try {
  const {data,backup} = await Promise.any([
    primary.then(data=>({data,backup:false})),useBackup.then(data=>({data,backup:true}))
  ]);
  setup(data,backup);
  if (backup) primary.then(offerRefresh,()=>{});
} catch {
  text('loading','The price history could not load. Reload the page to try again, or use the source links below.');
}
