import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {mkdir, readFile, stat, unlink, writeFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {isSha} from './classify.mjs';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const manifest = new URL('manifest.json', import.meta.url);
const reporter = fileURLToPath(new URL('reporter.mjs', import.meta.url));
const parallelism = {node: 4, chromium: 2, webkit: 1};
const active = new Set();

export function inventory(entries, tier) {
  assert.ok(Array.isArray(entries) && entries.length, 'mandatory inventory is empty');
  const ids = new Set();
  const groups = new Map();
  for (const entry of entries) {
    const {id, tier: minimum, engine, file, cases, purpose, fixtures, seconds, engineEnv, children = []} = entry;
    assert.match(id, /^[a-z0-9][a-z0-9-]*$/);
    assert.ok(!ids.has(id), 'duplicate id ' + id);
    ids.add(id);
    assert.ok([1, 2, 3].includes(minimum), 'invalid tier ' + id);
    assert.ok(Object.hasOwn(parallelism, engine), 'invalid engine ' + id);
    assert.match(file, /^works\/ambertime\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.test\.mjs$/);
    assert.ok(Array.isArray(cases) && cases.length && cases.every(name => typeof name === 'string' && name.trim()), 'empty case selection ' + id);
    assert.ok(purpose && Array.isArray(fixtures) && Number.isFinite(seconds) && seconds > 0, 'incomplete inventory metadata ' + id);
    if (engineEnv !== undefined || engine === 'webkit') assert.match(engineEnv, /^AMBER_[A-Z0-9_]+ENGINE$/);
    const key = engine + ':' + file;
    const group = groups.get(key) ?? {file, engine, engineEnv, expected:new Map(), all:new Set()};
    assert.equal(group.engineEnv, engineEnv, 'conflicting engine selectors for ' + key);
    assert.ok(Array.isArray(children) && children.every(name => typeof name === 'string' && name.trim()), 'invalid child cases ' + id);
    for (const name of [...cases,...children]) {
      assert.ok(!group.all.has(name), 'duplicate case in ' + key + ': ' + name);
      group.all.add(name);
      if (minimum <= tier) group.expected.set(name, {id,nesting:children.includes(name) ? 1 : 0});
    }
    groups.set(key, group);
  }
  for (const required of [1,2,3]) assert.ok(entries.some(entry=>entry.tier===required), 'missing Tier ' + required);
  assert.ok(entries.some(entry=>entry.tier===3 && entry.engine==='webkit'), 'missing Tier 3 WebKit coverage');
  const selected = [...groups.values()].filter(group => group.expected.size);
  assert.ok(selected.length, '0 mandatory groups selected');
  return selected;
}

function escaped(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stop(child) {
  if (child.pid && child.exitCode === null && child.signalCode === null) {
    try { process.kill(-child.pid, 'SIGKILL'); } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  }
}

async function execute(group, out, timeoutMs) {
  const {file, engine, engineEnv, expected} = group;
  const name = engine + '-' + file.replaceAll('/', '__') + '.jsonl';
  const logPath = join(out, name);
  const record = createWriteStream(logPath);
  const results = new Map();
  const issues = [];
  const add = message => { if (issues.length < 30) issues.push(message); };
  const start = performance.now();
  try {
    assert.ok((await stat(join(root,file))).isFile(), 'test path is not a file');
    const env = {...process.env};
    delete env.NODE_TEST_CONTEXT;
    if (engine === 'node') {
      delete env.AMBER_BROWSER_MODULE;
      delete env.AMBER_BROWSER_EXECUTABLE;
    } else {
      assert.ok(env.AMBER_BROWSER_MODULE, 'AMBER_BROWSER_MODULE is required for browser checks');
      if (engine === 'webkit') delete env.AMBER_BROWSER_EXECUTABLE;
      if (engineEnv) env[engineEnv] = engine;
    }
    const names = Array.from(expected.keys(), escaped).join('|');
    const child = spawn(process.execPath, [
      '--test', '--test-concurrency=1', '--test-reporter=' + reporter,
      '--test-name-pattern=^(?:' + names + ')$', file,
    ], {cwd:root,detached:true,stdio:['ignore','pipe','pipe'],env});
    active.add(child);
    const complete = new Promise(resolve => {
      child.on('error', error => add(error.message));
      child.once('close', (code, signal) => resolve({code,signal}));
    });
    child.stderr.on('data', text => record.write(text));
    const deadline = setTimeout(() => {add('outer deadline exceeded');stop(child);}, timeoutMs);
    try {
      for await (const line of createInterface({input:child.stdout})) {
        record.write(line + '\n');
        let item;
        try { item = JSON.parse(line); } catch {
          add('unreadable Node test reporter output');
          continue;
        }
        if (item.message?.startsWith('ROOM_PROBE ')) console.log(item.message);
        if (item.type !== 'test:pass' && item.type !== 'test:fail') continue;
        if (!expected.has(item.name)) {
          // Node may report a file wrapper when nothing matched or loading failed.
          add('unexpected test result ' + item.name);
          continue;
        }
        if (results.has(item.name)) add('duplicate result ' + item.name);
        if (item.nesting !== expected.get(item.name).nesting) add('unexpected nesting ' + item.name);
        results.set(item.name, item);
      }
      const {code,signal} = await complete;
      if (code !== 0) add('Node test process ' + (signal ?? 'exit ' + code));
    } finally {
      clearTimeout(deadline);
      active.delete(child);
    }
  } catch (error) {
    add(error.message);
  } finally {
    await new Promise((done, fail) => {record.on('error', fail);record.end(done);});
  }
  const cases = [...expected].map(([title,{id}]) => {
    const item = results.get(title);
    const status = !item ? 'missing' : item.skip || item.todo ? 'skipped' : item.type === 'test:fail' ? 'failed' : 'passed';
    return {id,title,status,...(item?.error ? {error:item.error} : {})};
  });
  const ok = !issues.length && cases.every(item => item.status === 'passed');
  if (ok) await unlink(logPath);
  return {file,engine,ok,cases,issues,seconds:Math.round((performance.now()-start)/100)/10,...(!ok ? {log:name} : {})};
}

async function pool(groups, max, run) {
  const remaining = groups.slice();
  await Promise.all(Array.from({length:Math.min(max,groups.length)}, async () => {
    while (remaining.length) await run(remaining.shift());
  }));
}

async function main() {
  const [command, requestedTier, ...args] = process.argv.slice(2);
  const tier = Number(requestedTier);
  assert.ok(['list','run'].includes(command) && [1,2,3].includes(tier), 'Usage: node run.mjs list|run 1|2|3 [--sha SHA] [--out DIR] [--timeout-ms N]');
  const entries = JSON.parse(await readFile(manifest,'utf8'));
  const groups = inventory(entries,tier);
  if (command === 'list') {
    console.table(entries.filter(item => item.tier <= tier).map(({id,tier,engine,file,cases,children,seconds}) => ({id,tier,engine,file,cases:cases.length+(children?.length??0),seconds})));
    console.log(groups.reduce((sum, group) => sum + group.expected.size,0) + ' expected cases');
    return;
  }
  assert.ok(args.length % 2 === 0);
  const options = new Map();
  for (let index=0; index<args.length; index+=2) {
    const key=args[index];
    assert.ok(['--sha','--out','--timeout-ms'].includes(key) && !options.has(key),'invalid option '+key);
    options.set(key,args[index+1]);
  }
  const sha = options.get('--sha') ?? execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  assert.ok(isSha(sha), 'expected a full commit SHA');
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(), sha, 'candidate SHA mismatch');
  if (options.has('--sha')) assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:root,encoding:'utf8'}), '', 'candidate checkout has tracked changes');
  const out = resolve(options.get('--out') ?? process.env.RUNNER_TEMP ?? process.cwd(),
    options.has('--out') ? '.' : 'ambertime-qa-results');
  const timeoutMs = Number(options.get('--timeout-ms') ?? 420000);
  assert.ok(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 720000,'invalid deadline');
  await mkdir(out,{recursive:true});

  const engines = [...new Set(groups.map(group => group.engine).filter(engine => engine !== 'node'))];
  const browsers = {};
  if (engines.length && process.env.AMBER_BROWSER_MODULE) {
    const mod = await import(pathToFileURL(resolve(process.env.AMBER_BROWSER_MODULE)).href);
    for (const engine of engines) {
      try {
        const browser = await mod[engine].launch({executablePath:engine === 'chromium' ? process.env.AMBER_BROWSER_EXECUTABLE : undefined, timeout:30000});
        try {browsers[engine] = {version:browser.version()};} finally {await browser.close();}
      } catch (error) {browsers[engine] = {error:error.message};}
    }
  }
  const results = [];
  const start = performance.now();
  // Keep WebKit serial and separate from Chromium to avoid renderer contention.
  await Promise.all([
    pool(groups.filter(group=>group.engine==='node'),parallelism.node,runGroup),
    (async()=>{
      for (const engine of ['chromium','webkit']) await pool(groups.filter(group=>group.engine===engine), parallelism[engine],runGroup);
    })(),
  ]);
  async function runGroup(group) {
    const result = await execute(group,out,timeoutMs);
    results.push(result);
    console.log((result.ok?'PASS':'FAIL')+' '+result.engine+' '+result.file+' ('+result.cases.length+' cases, '+result.seconds+'s)');
    for (const issue of result.issues) console.error(issue);
    for (const item of result.cases) if (item.status !== 'passed') console.error(item.status+': '+item.title+' '+(item.error??''));
  }
  const totals={passed:0,failed:0,skipped:0,missing:0};
  for (const result of results) for (const item of result.cases) totals[item.status]++;
  const seconds=Math.round((performance.now()-start)/100)/10;
  const browserFailures=engines.filter(engine=>!browsers[engine]?.version);
  const ok=totals.passed>0 && results.every(result=>result.ok) && !browserFailures.length;
  results.sort((a,b)=>(a.file+a.engine).localeCompare(b.file+b.engine));
  await writeFile(join(out,'result.json'), JSON.stringify({sha,tier,ok,totals,seconds,node:process.version,browsers,parallelism,results},null,2)+'\n');
  console.log(JSON.stringify({sha,tier,ok,totals,seconds,node:process.version,browsers,parallelism}));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const {appendFile} = await import('node:fs/promises');
    const rows=results.map(r=>'| '+r.engine+' | '+r.file+' | '+r.cases.length+' | '+r.seconds+' | '+(r.ok?'PASS':'FAIL')+' |');
    await appendFile(process.env.GITHUB_STEP_SUMMARY,[
      '## AmberTime Tier '+tier, '', 'SHA `'+sha+'` · Node '+process.version+' · '+seconds+' s',
      '', `成功 ${totals.passed} / 失敗 ${totals.failed} / スキップ ${totals.skipped} / 未判定 ${totals.missing}`,
      '', '| Engine | File | Cases | Seconds | Result |','| --- | --- | ---: | ---: | --- |',...rows,'',
    ].join('\n'));
  }
  if (!ok) process.exitCode=1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{
    for (const child of active) stop(child);
    process.exit(signal==='SIGINT'?130:143);
  });
  await main();
}
