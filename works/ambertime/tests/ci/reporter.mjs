// A small JSON-lines reporter keeps names and skip metadata intact.
export default async function* report(events) {
  for await (const {type, data} of events) {
    if (type === 'test:pass' || type === 'test:fail') {
      yield JSON.stringify({
        type,
        name: data.name,
        nesting: data.nesting,
        skip: data.skip !== undefined && data.skip !== false,
        todo: data.todo !== undefined && data.todo !== false,
        error: data.details?.error?.stack,
      }) + '\n';
    } else if (type === 'test:stdout' || type === 'test:stderr' || type === 'test:diagnostic') {
      yield JSON.stringify({type, message: data.message}) + '\n';
    }
  }
}
