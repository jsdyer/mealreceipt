import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogue, receipt, ingredient, observation, affordable, hundredths, portionCount} from '../web/model.mjs';
import {defaults, presets} from '../web/config.mjs';

const raw = JSON.parse(readFileSync(new URL('../web/backup.json',import.meta.url)));
const prices = catalogue(raw);
const rice = (area='CA',month='2026-10') => presets.find(p=>p.id==='rice').ingredients.map(([id,qty])=>{
  const p=prices.collection.get(id);
  return ingredient(p,qty,0,observation(p,area,prices.months.indexOf(month)));
});

test('October 2026 Canadian rice bowls cross a pack boundary after portion five',()=>{
  const five=receipt(rice(),5), six=receipt(rice(),6);
  assert.deepEqual([five.checkout,five.used,five.perServing],[1850,995,199]);
  assert.deepEqual([six.checkout,six.used,six.perServing],[2268,1194,199]);
  assert.deepEqual(six.lines.map(l=>l.packs),[1,1,2]);
  assert.deepEqual(six.lines.map(l=>l.left),[155000,0,60000]);
  assert.equal(receipt(rice(),7).checkout-six.checkout,478);
  assert.equal(receipt(rice('BC'),6).checkout,2267);
  assert.equal(receipt(rice('NS'),6).checkout,2390);
});

test('same budget and stock across dated reference months',()=>{
  const past = rice('CA','2020-10');
  assert.equal(affordable(past,5000),26);
  assert.equal(receipt(past,26).checkout,4591);
  assert.equal(affordable(rice(),5000),24);
  assert.equal(receipt(rice(),24).checkout,4956);
  assert.equal(affordable(rice(),2267),5);
  assert.equal(affordable(rice(),2268),6);
  assert.equal(affordable(rice(),1500),0);
  assert.equal(affordable(rice(),null),null);
});

test('missing published prices keep totals and budget unavailable',()=>{
  assert.equal(receipt(rice('NT'),5),null);
  assert.equal(receipt(rice('YT','2020-10'),5),null);
  assert.equal(affordable(rice('NT'),5000),null);
  assert.equal(receipt([],5),null);
  assert.ok(!prices.areas.has('NU'));
});

test('unlisted items, partial pantry and a free item',()=>{
  const spice = {name:'Caraway',unit:'g'};
  const blend = ingredient(spice,'0.1','0.3',149,'0.3');
  assert.equal(receipt([blend],3).checkout,0);
  assert.equal(receipt([blend],3).used,149);
  assert.equal(receipt([blend],4).checkout,149);
  assert.equal(receipt([blend],6).checkout,149);
  assert.equal(receipt([blend],7).checkout,298);
  assert.equal(affordable([blend],0),3);
  assert.equal(affordable([ingredient(spice,1,0,0,100)],0),defaults.maxPortions);
});

test('per kg purchases charge exact remaining grams and round each line half up',()=>{
  const item=prices.collection.get('v1353834294');
  const bill=receipt([ingredient(item,250,100,199)],1);
  assert.equal(bill.lines[0].buy,15000);
  assert.equal(bill.lines[0].left,0);
  assert.equal(bill.checkout,30);
  assert.equal(bill.used,50);
  assert.equal(receipt([ingredient(item,100,0,205)],1).checkout,21);
});

test('amounts kept exact until final rounding across packs',()=>{
  const items=[10,10,10].map(price=>ingredient({unit:'g',name:'Herbs'},1,0,price,3));
  assert.equal(receipt(items,1).used,10);
  const half=ingredient({unit:'g',name:'Herbs'},1,0,1,2);
  assert.equal(receipt([half],1).perServing,1);
});

test('invalid, out-of-range and overprecise amounts',()=>{
  for (const value of ['','  ','-2','2.001','1e3','0x30','1a','NaN','100000']) assert.equal(hundredths(value),null);
  assert.equal(hundredths('0',false),null);
  assert.equal(hundredths('.25'),25);
  assert.equal(ingredient({size:5},1,-1,10),null);
  for (const value of ['1.1',0,'',-2,defaults.maxPortions+1]) assert.equal(portionCount(value),null);
  assert.equal(portionCount(11),11);
});

test('recovers all priced products with a supported package and excludes household supplies',()=>{
  for (const meal of presets) for (const [id] of meal.ingredients) {
    const p = prices.collection.get(id);
    assert.ok(p && p.size>0);
  }
  assert.equal(prices.collection.get('v1353834290').size,12);
  assert.equal(prices.collection.get('v1353834285').size,4000);
  assert.equal(prices.collection.get('v1353834303').size,1360);
  assert.equal(prices.collection.get('v1458869937').size,2000);
  assert.ok(!prices.collection.has('v1458869920'));
});

test('an incomplete, inconsistent or duplicated source fails validation',()=>{
  for (const mutate of [
    data=>data.products.pop(),
    data=>data.months.reverse(),
    data=>data.products[0].regions.CA.pop(),
    data=>data.products[0].vectors.NS=data.products[0].vectors.CA,
    data=>data.products[0].regions.CA[0]=0,
    data=>data.products[0].regions.CA[0]=10.203,
    data=>data.integrity.latestMonth='2021-01',
    data=>data.integrity.observedRows++,
    data=>data.products[0].unit.quantity*=2,
    data=>data.source='https://example.org/'
  ]) {
    const copy=structuredClone(raw);
    mutate(copy);
    assert.throws(()=>catalogue(copy));
  }
});

test('reordering products preserves keyed results',()=>{
  const other=catalogue({...raw,products:[...raw.products].reverse()});
  assert.deepEqual(other.collection.get('v1353834290'),prices.collection.get('v1353834290'));
});
