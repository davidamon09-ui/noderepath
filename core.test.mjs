import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect, inventory, patch, report } from './core.mjs';
const bank = inventory([
  'models/loras/neu/a.safetensors',
  'vae/a.safetensors',
  'clip/sub/T.pt',
  'unet/sub/model.gguf',
  'checkpoints/a.safetensors',
]);
const lo = { type: 'LoraLoader', id: 10, widgets_values: ['old/a.safetensors', 1, 0.6] };
const ui = (nodes) => JSON.stringify({ nodes });
const raw = ui([lo]),
  one = inspect(raw, bank);
test('changes only model strings and preserves seed beyond safe integer', () => {
  const s =
    '\uFEFF{\n "seed": 18446744073709551615, "nodes": ' +
    JSON.stringify([lo]) +
    ', "text": "old/a.safetensors" }\n';
  const d = inspect(s, bank);
  assert.equal(patch(d, [d.refs[0].match]), s.replace('old/', 'neu/'));
});
test('duplicate filenames require human choice', () => {
  const d = inspect(raw, inventory(['loras/F/a.safetensors', 'loras/G/a.safetensors']));
  assert.equal(d.refs[0].state, 'choose');
  assert.equal(patch(d, []), raw);
  assert.equal(patch(d, ['G/a.safetensors']), raw.replace('old/', 'G/'));
});
test('exact path beats sibling with same filename', () => {
  const d = inspect(raw, inventory(['loras/old/a.safetensors', 'loras/G/a.safetensors']));
  assert.equal(d.refs[0].state, 'ok');
});
test('wrong folder, different case and bad paths do not match', () => {
  const b = inventory([
    'vae/a.safetensors',
    'loras/../a.safetensors',
    'loras/A.safetensors',
    '/loras/a.safetensors',
  ]);
  assert.equal(inspect(raw, b).refs[0].state, 'missing');
  assert.equal(b.ignored.length, 2);
});
test('rejects unlisted destinations and duplicate JSON keys', () => {
  assert.throws(() => patch(one, ['other/a.safetensors']));
  assert.throws(() => inspect('{"nodes":[],"nodes":[]}', bank));
  assert.throws(() => inspect('{"data":1}', bank));
});
test('unknown nodes and linked values are never patched', () => {
  const s = ui([
    { type: 'FooLoader', widgets_values: ['a.safetensors'] },
    { type: 'VAELoader', widgets_values: [['8', 0]] },
  ]);
  const d = inspect(s, bank);
  assert.equal(d.refs.length, 0);
  assert.equal(d.skipped.length, 2);
  assert.equal(patch(d, []), s);
});
test('API and prompt wrapper, Windows separators', () => {
  const api = {
    9: { class_type: 'DualCLIPLoader', inputs: { clip_name1: 'T.pt', clip_name2: 'T2.pt' } },
  };
  for (const j of [api, { prompt: api }]) {
    const d = inspect(JSON.stringify(j), bank, '\\');
    assert.deepEqual(
      d.refs.map((r) => r.state),
      ['fix', 'missing'],
    );
    assert.equal(d.refs[0].match, 'sub\\T.pt');
    assert.ok(patch(d, [d.refs[0].match]).includes('sub\\\\T.pt'));
  }
});
test('UI subgraph, aliased folder, path separator only', () => {
  const s = JSON.stringify({
    nodes: [],
    definitions: {
      subgraphs: [{ nodes: [{ type: 'UNETLoader', widgets_values: ['sub\\model.gguf'] }] }],
    },
  });
  const d = inspect(s, bank);
  assert.equal(d.refs[0].match, 'sub/model.gguf');
  assert.equal(d.refs[0].state, 'fix');
});
test('multiple occurrences, independent changes and minimal report', () => {
  const d = inspect(ui([lo, lo]), bank);
  const c = ['', 'neu/a.safetensors'];
  const edited = JSON.parse(patch(d, c));
  assert.equal(edited.nodes[0].widgets_values[0], lo.widgets_values[0]);
  assert.equal(edited.nodes[1].widgets_values[0], c[1]);
  assert.ok(!('raw' in report(d, c)));
});
test('JSON escaping, non-ASCII and object widgets', () => {
  const s = ui([{ type: 'CLIPLoader', widgets_values: { clip_name: 'T.pt' } }]);
  const d = inspect(s, inventory(['text_encoders/Äß/T.pt']));
  assert.equal(
    JSON.parse(patch(d, [d.refs[0].match])).nodes[0].widgets_values.clip_name,
    'Äß/T.pt',
  );
});
import { matchingRows, remember, lookup } from './choices.mjs';
const amb = inspect(raw, inventory(['loras/F/a.safetensors', 'loras/G/a.safetensors'])).refs[0];
const entries = Array.from({ length: 20 }, (_, i) => ({
  r: amb,
  id: 'a' + i,
  value: i ? '' : amb.options[1],
}));
test('one choice offers exactly the other 19, protecting exceptions and explicit skips', () => {
  assert.equal(matchingRows(entries, {}, {}, entries[0]).length, 19);
  assert.equal(matchingRows(entries, { a3: '', a5: amb.options[0] }, {}, entries[0]).length, 17);
});
test('saved choices require same category, old path and complete set of candidates', () => {
  const saved = remember({}, entries[0]);
  const other = [
    { group: 'vae' },
    { v: 'else/a.safetensors' },
    { options: amb.options.slice(1) },
  ].map((p, i) => ({ r: { ...amb, ...p }, id: 'x' + i }));
  const rows = matchingRows([...entries, ...other], {}, saved);
  assert.equal(rows.length, 19);
  assert.ok(rows.every((x) => x.value === amb.options[1]));
  assert.throws(() => remember({}, { r: amb, value: 'alien' }));
});
test('online searches share the encoded stem only', () => {
  for (const { url } of lookup('my private\\dir\\one & two.pt')) {
    assert.equal(new URL(url).searchParams.values().next().value, 'one & two');
    assert.ok(!url.includes('private'));
  }
});
