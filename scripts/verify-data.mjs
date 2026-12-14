import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createContext, runInContext } from 'node:vm';
const root = fileURLToPath(new URL('../', import.meta.url));
const target = resolve(root, process.argv[2] || '.');
const manifest = JSON.parse(readFileSync(join(root,'split-manifest.json'),'utf8'));
const html = readFileSync(join(target,'index.html'),'utf8');
const hash = s => createHash('sha256').update(s).digest('hex');
const entries = manifest.entries.filter(e=>e.kind==='data');
const bootstrap = manifest.entries.find(e=>e.kind==='js' && e.id==='dept-bootstrap');
const depts = ['건강관리과','보건과','기획예산실','에너지정책과','지역경제과'];
const output = {'budget-data':'budget','page-data':'pages','vector-data':'vectors','phase-data':'phase','fiscal-band-data':'fiscal','funding-data':'funding','group-data':'groups','child-data':'children','execution-data':'execution','historical-data':'historical','budget-funding-data':'budgetFunding'};
for (const dept of depts) for(const [budget,exec] of (dept===depts[0]?[['initial','initial'],['latest','initial'],['initial','latest'],['latest','latest']]:[['initial','initial']])) {
 const nodes = new Map([...html.matchAll(/<script\b[^>]*type="application\/(?:json|pdf)"[^>]*id="([^"]+)"[^>]*>(.*?)<\/script>/gs)].map(m=>[m[1],{textContent:m[2]}]));
 const context = createContext({document:{getElementById:id=>nodes.get(id),addEventListener:()=>{}},localStorage:{getItem:k=>({'ulju-dept':dept,'ulju-demo-budget-stage-2026':budget,'ulju-demo-exec-stage-2026':exec})[k]??null},window:{}});
 for (const e of entries) {
   runInContext(readFileSync(join(target,e.file),'utf8'),context,{filename:e.file});
   if (hash(nodes.get(e.id).textContent)!==e.originalContentSha256) throw Error(`Original payload mismatch: ${e.id}`);
 }
 let bundle = JSON.parse(nodes.get('dept-bundle-'+dept).textContent);
 if(dept===depts[0]){
  if(budget!=='latest')bundle={...bundle,...JSON.parse(nodes.get('demo-initial-health').textContent),execution:bundle.execution,historical:bundle.historical};
  if(exec==='latest')bundle.execution=JSON.parse(nodes.get('demo-latest-execution').textContent);
 }
 runInContext(readFileSync(join(target,bootstrap.file),'utf8'),context);
 if(context.window.ULJU_DEPT!==dept) throw Error('Department mismatch');
 for (const [id,key] of Object.entries(output)) if(nodes.get(id).textContent!==JSON.stringify(bundle[key]??null)) throw Error(`Bootstrap output mismatch: ${dept} ${id}`);
 console.log(`${dept} ${budget}/${exec}: all 11 output data blocks match`);
}
console.log('PASS: original payload hashes and department bootstrap checks.');
