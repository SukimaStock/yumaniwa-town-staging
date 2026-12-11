import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {cp, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {classify} from './classify.mjs';

test('AmberTime change routing fails closed', () => {
  assert.equal(classify(['works/unrelated/game.js']).tier,0);
  assert.equal(classify(['works/ambertime-flavor-lab-v02/REPORT.md']).tier,0);
  assert.equal(classify(['works/ambertime/fonts/character.ttf']).tier,1);
  for (const path of ['works/ambertime/v69/game.js','engine/runtime.js','unknown/new-path','w/ambertime/index.html','.github/workflows/ambertime-qa.yml',
    'works/ambertime-flavor-lab-v02/bridge.mjs','works/ambertime-flavor-lab-v02/model.mjs']) {
    assert.equal(classify([path]).tier,2,path);
  }
  assert.equal(classify(['works/unrelated/game.js','works/ambertime/index.html']).tier,2);
  assert.equal(classify([],true).tier,3);
});

const file='works/ambertime/tests/probe.test.mjs';
const ci='works/ambertime/tests/ci';
const mandatory='mandatory probe [exact]';
const testSource = (name, settings, body) => `import test from 'node:test';test(${JSON.stringify(name)},${settings},${body});\n`;

async function sandbox(t) {
  const cwd=await mkdtemp(join(tmpdir(),'ambertime-qa-'));
  t.after(()=>rm(cwd,{recursive:true,force:true}));
  await mkdir(join(cwd,ci),{recursive:true});
  for (const file of ['run.mjs','classify.mjs','reporter.mjs']) await cp(new URL(file,import.meta.url),join(cwd,ci,file));
  function entry(tier,engine,cases,id='probe-'+tier) {
    return {id,tier,engine,file,cases,purpose:'Runner control',fixtures:[],seconds:1,...(engine==='webkit'?{engineEnv:'AMBER_PROBE_ENGINE'}:{})};
  }
  const manifest=[entry(1,'node',[mandatory]),entry(2,'chromium',['chromium probe']),entry(3,'webkit',['webkit probe'])];
  const setManifest=data=>writeFile(join(cwd,ci,'manifest.json'),JSON.stringify(data));
  await setManifest(manifest);
  const put=source=>writeFile(join(cwd,file),source);
  await put(testSource(mandatory,'{}','()=>{}'));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q');
  git('add','.');
  git('-c','user.name=QA','-c','user.email=qa@example.invalid','commit','-qm','runner fixture');
  const sha=git('rev-parse','HEAD');
  let serial=0;
  async function run(tier=1,...args) {
    const out=join(cwd,'report-'+(++serial));
    const command=spawnSync(process.execPath,[join(ci,'run.mjs'),'run',String(tier),'--out',out,...args],{
      cwd,encoding:'utf8',timeout:15000,env:{...process.env,GITHUB_STEP_SUMMARY:'',AMBER_BROWSER_MODULE:''},
    });
    let report;
    try {report=JSON.parse(await readFile(join(out,'result.json'),'utf8'));} catch (error) {if (error.code!=='ENOENT') throw error;}
    return {code:command.status, message:command.stderr, report};
  }
  return {cwd,manifest,setManifest,put,run,sha};
}

test('AmberTime runner rejects incomplete and invalid execution', async t => {
  const {cwd,manifest,setManifest,put,run}=await sandbox(t);
  const control=await run();
  assert.equal(control.code,0,JSON.stringify(control));
  assert.equal(control.report.totals.passed,1);
  for (const [source, expected] of [
    [testSource(mandatory,'{}',"()=>{throw Error('sentinel')}") ,'failed'],
    [testSource(mandatory,"{skip:'sentinel'}",'()=>{}'),'skipped'],
    [testSource('unrelated fallback','{}','()=>{}'),'missing'],
    [testSource(mandatory,'{}','async()=>{await new Promise(resolve=>setTimeout(resolve,5000))}'),'missing'],
  ]) {
    await put(source);
    const timed=source.includes('5000');
    const outcome=await run(1,...(timed?['--timeout-ms','500']:[]));
    assert.equal(outcome.code,1);
    assert.equal(outcome.report.totals[expected],1);
    if (timed) assert.match(outcome.report.results[0].issues.join(' '),/deadline/);
  }
  await rm(join(cwd,file));
  const removed=await run();
  assert.equal(removed.code,1);
  assert.equal(removed.report.totals.missing,1);
  await setManifest([]);
  const empty=await run();
  assert.equal(empty.code,1);
  assert.match(empty.message,/inventory is empty/);
  await setManifest(manifest);
  await put(testSource(mandatory,'{}','()=>{}'));
  const browserUnavailable=await run(2);
  assert.equal(browserUnavailable.code,1);
  assert.ok(browserUnavailable.report.results.some(row=>row.issues.some(reason=>reason.includes('AMBER_BROWSER_MODULE'))));
});

test('AmberTime runner binds evidence to the exact commit', async t => {
  const {sha,put,run}=await sandbox(t);
  const correct=await run(1,'--sha',sha);
  assert.equal(correct.code,0,JSON.stringify(correct));
  assert.equal(correct.report.sha,sha);
  const mismatch=await run(1,'--sha','0'.repeat(40));
  assert.equal(mismatch.code,1);
  assert.match(mismatch.message,/SHA mismatch/);
  await put(testSource(mandatory,'{}','()=>{void 0}'));
  const dirty=await run(1,'--sha',sha);
  assert.equal(dirty.code,1);
  assert.match(dirty.message,/tracked changes/);
});
