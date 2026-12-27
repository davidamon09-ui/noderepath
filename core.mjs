// Field order is explicit. Never infer a model from arbitrary prompt text.
const loaders = {
  CheckpointLoaderSimple: [['ckpt_name', 'checkpoints']],
  CheckpointLoader: [null, ['ckpt_name', 'checkpoints']],
  unCLIPCheckpointLoader: [['ckpt_name', 'checkpoints']],
  ImageOnlyCheckpointLoader: [['ckpt_name', 'checkpoints']],
  LoraLoader: [['lora_name', 'loras']],
  LoraLoaderModelOnly: [['lora_name', 'loras']],
  VAELoader: [['vae_name', 'vae']],
  CLIPLoader: [['clip_name', 'text_encoders']],
  DualCLIPLoader: [
    ['clip_name1', 'text_encoders'],
    ['clip_name2', 'text_encoders'],
  ],
  TripleCLIPLoader: [1, 2, 3].map((n) => ['clip_name' + n, 'text_encoders']),
  QuadrupleCLIPLoader: [1, 2, 3, 4].map((n) => ['clip_name' + n, 'text_encoders']),
  UNETLoader: [['unet_name', 'diffusion_models']],
  CLIPVisionLoader: [['clip_name', 'clip_vision']],
  ControlNetLoader: [['control_net_name', 'controlnet']],
  DiffControlNetLoader: [['control_net_name', 'controlnet']],
  StyleModelLoader: [['style_model_name', 'style_models']],
  UpscaleModelLoader: [['model_name', 'upscale_models']],
  GLIGENLoader: [['gligen_name', 'gligen']],
};
export const types = Object.keys(loaders);
const aliases = new Map([
  ['unet', 'diffusion_models'],
  ['clip', 'text_encoders'],
  ['t2i_adapter', 'controlnet'],
]);
const groups = new Set(
  Object.values(loaders)
    .flat()
    .filter(Boolean)
    .map((f) => f[1]),
);
const ext = /\.(safetensors|ckpt|pt|pth|bin|pt2|sft|gguf|pkl)$/i;
const clean = (p) => p.replaceAll('\\', '/');
function valid(p) {
  return (
    typeof p === 'string' &&
    !/[:\0-\x1f]/.test(p) &&
    clean(p)
      .split('/')
      .every((bit) => bit && bit !== '.' && bit !== '..')
  );
}
export function inventory(lines) {
  const idx = new Map(),
    ignored = [];
  let size = 0;
  for (let p of lines) {
    if (!p) continue;
    if (!valid(p)) {
      ignored.push(p);
      continue;
    }
    const bits = clean(p).split('/');
    if (bits[0] === 'models') bits.shift();
    const folder = bits.shift(),
      group = aliases.get(folder) || folder;
    if (!groups.has(group) || !ext.test(bits.at(-1))) {
      ignored.push(p);
      continue;
    }
    const k = group + '/' + bits.at(-1);
    if (!idx.has(k)) idx.set(k, new Set());
    const set = idx.get(k);
    if (!set.has(bits.join('/'))) {
      set.add(bits.join('/'));
      size++;
    }
  }
  return { idx, ignored, size };
}
// Build a path→source span map in parallel with JSON.parse. Patch only string tokens.
// Re-serializing the whole graph would round large seeds and lose formatting.
function sourceMap(raw) {
  if (typeof raw !== 'string' || raw.length > 12_000_000)
    throw Error('Choose JSON files up to 12 MB.');
  const bom = raw.startsWith('\uFEFF') ? 1 : 0;
  const data = JSON.parse(raw.slice(bom));
  const spans = new Map();
  const token = /"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/gy;
  let p = bom;
  function next() {
    while (p < raw.length && /\s/.test(raw[p])) p++;
    token.lastIndex = p;
    const t = token.exec(raw);
    if (!t) throw Error('Invalid JSON value at ' + p);
    p = token.lastIndex;
    return t;
  }
  function visit(path, t) {
    if (path.length > 120) throw Error('JSON nesting is too deep.');
    if (t[0] === '{') {
      const keys = new Set();
      let key = next();
      while (key[0] !== '}') {
        const k = JSON.parse(key[0]);
        if (keys.has(k)) throw Error('Duplicate JSON key – ' + k);
        keys.add(k);
        next();
        visit([...path, k], next());
        key = next();
        if (key[0] === ',') key = next();
      }
    } else if (t[0] === '[') {
      let elem = next(),
        i = 0;
      while (elem[0] !== ']') {
        visit([...path, i++], elem);
        elem = next();
        if (elem[0] === ',') elem = next();
      }
    } else if (t[0][0] === '"') spans.set(JSON.stringify(path), [t.index, p]);
  }
  visit([], next());
  return { data, spans };
}
export function inspect(raw, bank, separator = '/') {
  if (!['/', '\\'].includes(separator)) throw Error('Invalid path separator.');
  const { data, spans } = sourceMap(raw),
    refs = [],
    skipped = [];
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw Error('Expected a ComfyUI object.');
  function node(n, id, base, api) {
    const type = api ? n?.class_type : n?.type;
    const values = api ? n?.inputs : n?.widgets_values;
    if (!Object.hasOwn(loaders, type)) {
      if (
        /loader/i.test(type) ||
        Object.values(values || {}).some((v) => typeof v === 'string' && ext.test(v))
      )
        skipped.push({ id, type, reason: 'Unknown node type' });
      return;
    }
    for (const [pos, spec] of loaders[type].entries()) {
      if (!spec) continue;
      const [input, group] = spec,
        key = Array.isArray(values) ? pos : input;
      const path = [...base, api ? 'inputs' : 'widgets_values', key];
      const v = values?.[key],
        span = spans.get(JSON.stringify(path));
      if (!span || !valid(v) || !ext.test(v)) {
        skipped.push({ id, type, input, reason: 'Linked, missing or unsupported field' });
        continue;
      }
      const filename = clean(v).split('/').at(-1);
      const options = [...(bank.idx.get(group + '/' + filename) || [])]
        .sort()
        .map((p) => p.replaceAll('/', separator));
      const canonical = clean(v).replaceAll('/', separator);
      const match = options.includes(canonical)
        ? canonical
        : options.length === 1
          ? options[0]
          : null;
      const state =
        match === v ? 'ok' : match !== null ? 'fix' : options.length ? 'choose' : 'missing';
      refs.push({ id, type, input, group, v, options, state, match, span });
    }
  }
  function graph(g, base, label) {
    if (!Array.isArray(g?.nodes)) return;
    g.nodes.forEach((n, i) => node(n, label + (n?.id ?? i), [...base, 'nodes', i], false));
    const nested = g.definitions?.subgraphs;
    if (Array.isArray(nested))
      nested.forEach((sub, i) =>
        graph(sub, [...base, 'definitions', 'subgraphs', i], label + 'G' + (i + 1) + '/'),
      );
  }
  let format = 'UI';
  if (Array.isArray(data.nodes)) graph(data, [], '');
  else {
    format = 'API';
    const wrap = data.prompt && typeof data.prompt === 'object' && !data.prompt.class_type;
    const entries = Object.entries(wrap ? data.prompt : data).filter(
      ([, n]) => typeof n?.class_type === 'string',
    );
    if (!entries.length) throw Error('No UI workflow or API prompt found.');
    for (const [id, n] of entries) node(n, id, wrap ? ['prompt', id] : [id], true);
  }
  return { raw, refs, skipped, format };
}
export function patch(doc, choices) {
  const replacements = [];
  doc.refs.forEach((ref, i) => {
    const dest = choices[i];
    if (!dest || dest === ref.v) return;
    const [from, to] = ref.span;
    if (
      !ref.options.includes(dest) ||
      !valid(dest) ||
      JSON.parse(doc.raw.slice(from, to)) !== ref.v
    )
      throw Error('Invalid path selection.');
    replacements.push({ from, to, dest });
  });
  const result = [];
  let p = 0;
  for (const { from, to, dest } of replacements.sort((a, b) => a.from - b.from)) {
    result.push(doc.raw.slice(p, from), JSON.stringify(dest));
    p = to;
  }
  return result.join('') + doc.raw.slice(p);
}
export function report(doc, choices) {
  return {
    format: doc.format,
    skipped: doc.skipped,
    models: doc.refs.map(({ span, ...r }, i) => ({
      ...r,
      selected: choices[i] || r.v,
      changed: !!choices[i] && choices[i] !== r.v,
    })),
  };
}
