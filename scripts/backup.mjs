// Explicit maintenance operation. Validate before replacing the dated fallback.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {catalogue} from '../web/model.mjs';
import {feed} from '../web/config.mjs';

const path = new URL('../web/backup.json',import.meta.url);
const raw = process.argv[2] ? JSON.parse(await readFile(process.argv[2],'utf8')) :
  await (await fetch(new URL(feed,'https://coolcode.ca/'),{signal:AbortSignal.timeout(30000)})).json();
const data = catalogue(raw);
const prior = await readFile(path,'utf8').catch(e => {if (e.code !== 'ENOENT') throw e;});
if (prior) {
  const old = catalogue(JSON.parse(prior));
  if (old.months.at(-1) > data.months.at(-1) || old.months[0] < data.months[0] ||
      old.integrity.observedRows > data.integrity.observedRows ||
      [...old.areas.keys()].some(code => !data.areas.has(code))) throw Error('Review coverage loss before replacing backup');
}
const {source,built,months,groups,products,integrity} = raw;
const notice = 'Source: Statistics Canada, Monthly average retail prices for selected products, '+
  months[0]+' to '+months.at(-1)+'. Reproduced and distributed on an "as is" basis with the permission of Statistics Canada.';
const staged = new URL('backup.json.tmp',path);
await writeFile(staged,JSON.stringify({source,built,months,groups,products,integrity,notice})+'\n');
await rename(staged,path);
console.log(data.built, data.integrity, data.collection.size, 'ingredient options');
