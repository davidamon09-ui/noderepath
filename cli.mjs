import fs from 'node:fs';
import path from 'node:path';
import { inventory, inspect, patch, report } from './core.mjs';
function walk(folder, prefix = '') {
  const paths = [];
  for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
    if (item.name.startsWith('.') || item.isSymbolicLink()) continue;
    if (item.isDirectory()) paths.push(...walk(path.join(folder, item.name), prefix + item.name + '/'));
    if (item.isFile()) paths.push(prefix + item.name);
  }
  return paths;
}
try {
  const args = process.argv.slice(2);
  const win = args[0] === '--windows';
  if (win) args.shift();
  const [cmd, folder, ...files] = args;
  if (
    !['scan', 'fix', 'list'].includes(cmd) ||
    !folder ||
    (cmd !== 'list' && files.length < (cmd === 'fix' ? 2 : 1))
  )
    throw Error(
      'node cli.mjs [--windows] list MODELS | scan MODELS workflows... | fix MODELS NEW_DIR workflows...',
    );
  const lines = fs.statSync(folder).isDirectory()
    ? walk(folder)
    : fs.readFileSync(folder, 'utf8').split(/\r?\n/);
  const bank = inventory(lines);
  if (!bank.size) throw Error('No model paths in the inventory.');
  if (cmd === 'list') {
    for (const [k, v] of bank.idx) for (const p of v) console.log(k.split('/')[0] + '/' + p);
  } else {
    const out = cmd === 'fix' ? files.shift() : null;
    const batch = files.map((p) => {
      if (!/\.json$/i.test(p) || fs.statSync(p).size > 12e6)
        throw Error('Choose JSON files up to 12 MB.');
      const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(p));
      const d = inspect(raw, bank, win ? '\\' : '/');
      const selected = d.refs.map((r) => (out && r.state === 'fix' ? r.match : null));
      return { name: path.basename(p), d, selected };
    });
    if (out) {
      if (new Set(batch.map((b) => b.name.toLowerCase())).size !== batch.length)
        throw Error('Duplicate file names.');
      fs.mkdirSync(out);
      for (const { name, d, selected } of batch)
        fs.writeFileSync(path.join(out, name), patch(d, selected), { flag: 'wx' });
    }
    console.log(
      JSON.stringify(
        batch.map(({ name, d, selected }) => ({ name, ...report(d, selected) })),
        null,
        2,
      ),
    );
    if (
      batch.some(
        ({ d, selected }) =>
          d.skipped.length || !d.refs.length || d.refs.some((r, i) => r.state !== 'ok' && !selected[i]),
      )
    )
      process.exitCode = 1;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
