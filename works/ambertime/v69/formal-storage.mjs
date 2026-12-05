// The cache is published only after an atomic transaction or an exact readback.
export function createFormalStorage({scope, main, previous, legacy, onChange}) {
  const name = 'sukimastock.ambertime:' + scope;
  const records = 'records', revisionKey = '@revision';
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(name) : null;
  let db, cache = null, revision = 0, queued = 0, tail = Promise.resolve();
  const conflict = () => Object.assign(new Error('別の画面で保存が変わりました。再読み込みしてください。'), {code:'conflict'});
  const requireReady = () => {
    if (!cache) throw new Error('保存領域を確認できません。');
  };
  // WebKit can lose both terminal callbacks while the page is suspended.
  const deadlineMs = 5000;
  const timedOut = () => new DOMException('保存領域から応答がありません。','TimeoutError');
  const transient = error => ['AbortError','InvalidStateError','UnknownError','TransactionInactiveError','TimeoutError'].includes(error?.name);
  function enqueue(work) {
    queued++;
    const result = tail.then(work).finally(() => {queued--;});
    tail = result.catch(() => {});
    return result;
  }
  channel?.addEventListener('message', event => {
    if (cache && Number.isSafeInteger(event.data) && event.data > revision) onChange();
  });
  function disconnect() {
    db?.close();
    db = null;
  }
  async function connect() {
    if (db) return db;
    db = await new Promise((resolve,reject) => {
      const request = indexedDB.open(name, 1);
      let expired = false;
      const cancel = error => {
        expired = true;
        clearTimeout(timer);
        try {request.transaction?.abort();} catch {/* An open request cannot otherwise be cancelled. */}
        reject(error);
      };
      const timer = setTimeout(() => cancel(timedOut()),deadlineMs);
      request.onblocked = () => cancel(Error('他の画面の保存領域を閉じて再確認してください。'));
      request.onupgradeneeded = () => {
        if (expired) request.transaction.abort();
        else request.result.createObjectStore(records);
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        if (expired) request.result.close(); else resolve(request.result);
      };
      request.onerror = () => {clearTimeout(timer); reject(request.error);};
    });
    const connection = db;
    connection.onclose = () => {if (connection === db) db = null;};
    connection.onversionchange = () => {
      if (connection === db) {disconnect(); onChange();}
    };
    return connection;
  }
  async function transaction(mode, perform) {
    const connection = await connect();
    return new Promise((resolve,reject) => {
      const tx = connection.transaction(records, mode), store = tx.objectStore(records);
      let reason, finished = false;
      const finish = error => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        if (error) reject(error); else resolve();
      };
      const abort = error => {reason = error; try {tx.abort();} catch {/* Already ended. */}};
      const timer = setTimeout(() => {
        const error = timedOut();
        // If the transaction is still live it cannot subsequently commit.
        // If it already completed, the caller reconciles its exact disk result.
        abort(error);
        finish(error);
      },deadlineMs);
      tx.onerror = event => {reason ??= event.target?.error;};
      tx.onabort = () => finish(reason ?? tx.error ?? new DOMException('保存を中断しました。','AbortError'));
      tx.oncomplete = () => finish();
      try {perform(store, abort);} catch (error) {abort(error);}
    });
  }
  async function readWithRetry(read) {
    try {return await read();} catch (error) {
      if (!transient(error)) throw error;
      disconnect();
      return read();
    }
  }
  async function refresh() {
    // Only the historical Staging directory owns the pre-scope localStorage.
    const migrate = scope === '/yumaniwa-town-staging/works/ambertime/';
    const next = new Map();
    await transaction('readwrite', (store, abort) => {
      const cursor = store.openCursor();
      cursor.onsuccess = () => {
        try {
          const row = cursor.result;
          if (row) {next.set(row.key,row.value); row.continue(); return;}
          if (!next.has(revisionKey)) {
            const add = (key,value) => {if (value != null) {store.add(value,key); next.set(key,value);}};
            if (migrate) {
              add(main,localStorage.getItem(main) ?? localStorage.getItem(previous));
              for (let i=0; i<localStorage.length; i++) {
                const key=localStorage.key(i);
                if (legacy.includes(key) || key?.startsWith(main+'.before-')) add(key,localStorage.getItem(key));
              }
            }
            add(revisionKey,0);
          }
        } catch (error) {abort(error);}
      };
    });
    revision = next.get(revisionKey);
    next.delete(revisionKey);
    cache = next;
  }
  async function readKeys(keys) {
    const values = new Map();
    await transaction('readonly', store => {
      for (const key of keys) {
        const request = store.get(key);
        request.onsuccess = () => values.set(key,request.result);
      }
    });
    return values;
  }
  async function verify(expected) {
    requireReady();
    const values = await readWithRetry(() => readKeys([revisionKey,main]));
    if (values.get(revisionKey) !== revision || (values.get(main) ?? null) !== expected) throw conflict();
  }
  async function commit(expected, write) {
    requireReady();
    if ((cache.get(main) ?? null) !== expected) throw conflict();
    const updates = new Map(), current = revision;
    write({
      getItem: key => updates.has(key) ? updates.get(key) : cache.get(key) ?? null,
      setItem: (key,value) => updates.set(key,value)
    });
    const persist = () => transaction('readwrite', (store, abort) => {
      const check = store.get(revisionKey);
      check.onsuccess = () => {
        if (check.result !== current) {abort(conflict()); return;}
        try {
          for (const [key,value] of updates) {
            store.put(value,key);
            const readback = store.get(key);
            readback.onsuccess = () => {
              if (readback.result !== value) abort(Error('書き込んだ記録が一致しません。'));
            };
          }
          store.put(current+1,revisionKey);
        } catch (error) {abort(error);}
      };
    });
    for (let attempt=0; ; attempt++) {
      try {await persist(); break;} catch (error) {
        if (!transient(error)) throw error;
        disconnect();
        const actual = await readWithRetry(() => readKeys(new Set([revisionKey,main,...updates.keys()])));
        const rev = actual.get(revisionKey);
        const resultingMain = updates.has(main) ? updates.get(main) : expected;
        if (rev === current+1 && (actual.get(main) ?? null) === resultingMain &&
            [...updates].every(([key,value]) => actual.get(key) === value)) break;
        if (rev !== current || (actual.get(main) ?? null) !== expected) throw conflict();
        // One retry only. The previous record was just verified on disk.
        if (attempt === 1) throw Object.assign(Error('最後に保存した記録から再開します'), {code:'previous-confirmed', cause:error});
      }
    }
    for (const [key,value] of updates) cache.set(key,value);
    revision = current+1;
    try {channel?.postMessage(revision);} catch {/* The database revision remains authoritative. */}
  }
  return {refresh:() => enqueue(() => readWithRetry(refresh)),
    commit:(expected,write) => enqueue(() => commit(expected,write)),
    verify:expected => enqueue(() => verify(expected)),
    whenIdle:() => tail, get pending(){return queued > 0;},
    getItem(key){requireReady();return cache.get(key) ?? null;},
    get length(){requireReady();return cache.size;},
    key(i){requireReady();return [...cache.keys()][i] ?? null;}
  };
}
