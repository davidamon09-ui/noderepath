import { useMemo, useState } from 'react';
import {
  CubeIcon,
  DownloadIcon,
  CheckCircledIcon,
  ArrowRightIcon,
  FileTextIcon,
  StackIcon,
  ChevronDownIcon,
} from '@radix-ui/react-icons';
import {
  Modal,
  mount,
  Frame,
  Pick,
  Drop,
  Tabs,
  Empty,
  Pager,
  Download,
  save,
  read,
  zip,
  checkBatch,
  useTask,
} from './ui.jsx';
import { types, inventory, inspect, patch, report } from './core.mjs';
import { matchingRows, lookup, remember, choiceKey } from './choices.mjs';
const storeKey = 'noderepath.mappings.v1';
const bridge = window.frameElement?.nodeRepath;
function getSaved() {
  try {
    const obj = JSON.parse(localStorage.getItem(storeKey));
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch {
    return {};
  }
}
const seedPaths = [
  'diffusion_models/Wan/wan-t2v.safetensors',
  'loras/Cinematic/dusk.safetensors',
  'loras/Test/dusk.safetensors',
  'text_encoders/wan/umt5.safetensors',
  'vae/wan_vae.safetensors',
];
const seedDocs = [
  {
    name: 'Dusk.json',
    raw: JSON.stringify(
      {
        nodes: [
          { id: 12, type: 'UNETLoader', widgets_values: ['old/wan-t2v.safetensors', 'default'] },
          { id: 14, type: 'LoraLoader', widgets_values: ['dusk.safetensors', 0.8, 1] },
          { id: 18, type: 'LoraLoaderModelOnly', widgets_values: ['dusk.safetensors', 0.3] },
          { id: 20, type: 'VAELoader', widgets_values: ['wan_vae.safetensors'] },
          { id: 22, type: 'CLIPLoader', widgets_values: ['umt5.safetensors', 'wan', 'default'] },
          { id: 26, type: 'UpscaleModelLoader', widgets_values: ['detail-x2.pth'] },
          { id: 32, type: 'KSampler', widgets_values: [4876126, 'fixed'] },
        ],
        links: [],
        version: 0.4,
      },
      null,
      2,
    ),
  },
];
const status = { ok: 'Found', fix: 'Suggested', choose: 'Ambiguous', missing: 'Missing' };
function App() {
  const [saved, saveMap] = useState(getSaved),
    [review, preview] = useState(null),
    [undo, undoable] = useState(null),
    [last, setLast] = useState('');
  function persist(data) {
    task.run(() => {
      localStorage.setItem(storeKey, JSON.stringify(data));
      saveMap(data);
    });
  }
  const [work, setWork] = useState(
      bridge ? [{ name: 'Active ComfyUI graph.json', raw: bridge.raw }] : seedDocs,
    ),
    [paths, setPaths] = useState(bridge?.paths ?? seedPaths),
    [sep, platform] = useState('/');
  const [edits, setEdits] = useState({}),
    [filter, show] = useState('all'),
    [page, set] = useState(0);
  const [manual, setManual] = useState(false),
    [draft, setDraft] = useState('');
  const task = useTask(),
    demo = work === seedDocs;
  const bank = useMemo(() => inventory(paths), [paths]);
  const docs = useMemo(
    () => work.map(({ name, raw }) => ({ name, ...inspect(raw, bank, sep) })),
    [work, bank, sep],
  );
  const choices = docs.map((d, i) =>
    d.refs.map((r, j) => edits[i + ':' + j] ?? (r.state === 'fix' ? r.match : '')),
  );
  const all = docs.flatMap((d, i) =>
    d.refs.map((r, j) => ({ r, i, j, id: i + ':' + j, value: choices[i][j] })),
  );
  const source = all.find((x) => x.id === last);
  const similar = source ? matchingRows(all, edits, {}, source) : [];
  const recalled = matchingRows(all, edits, saved);
  function bulk() {
    undoable(edits);
    setEdits({ ...edits, ...Object.fromEntries(review.map(({ id, value }) => [id, value])) });
    preview(null);
    show('changes');
    set(0);
  }
  const skipped = docs.flatMap((d) => d.skipped.map((s) => ({ ...s, name: d.name })));
  const changed = all.filter((h) => h.value),
    open = all.filter((h) => h.r.state !== 'ok' && !h.value);
  const shown = filter === 'all' ? all : filter === 'open' ? open : changed;
  function refresh() {
    setEdits({});
    undoable(null);
    setLast('');
    preview(null);
    show('all');
    set(0);
  }
  function reset() {
    setWork(seedDocs);
    setPaths(seedPaths);
    platform('/');
    refresh();
    setManual(false);
    setDraft('');
  }
  function select(id, path) {
    undoable(null);
    setLast(path ? id : '');
    setEdits({ ...edits, [id]: path });
    if (filter !== 'all') set(0);
  }
  function importPaths(items) {
    const src = items.filter(Boolean);
    if (!inventory(src).size)
      throw Error(
        'No models found. Choose the models folder or enter paths like loras/Film/dusk.safetensors.',
      );
    setPaths(src);
    if (demo) setWork([]);
    setManual(false);
    setDraft('');
    refresh();
  }
  function files(files) {
    task.run(async () => {
      checkBatch(files);
      const next = await Promise.all(
        files.map(async (f) => {
          if (!/\.json$/i.test(f.name)) throw Error('Choose workflow JSON files.');
          const raw = await read(f, 12e6);
          try {
            inspect(raw, bank, sep);
          } catch (e) {
            throw Error(f.name + ' · ' + e.message);
          }
          return { name: f.name, raw };
        }),
      );
      if (demo) setPaths([]);
      setWork(next);
      refresh();
    });
  }
  function manifest() {
    save(
      'NodeRepath-report.json',
      JSON.stringify(
        docs.map((d, i) => ({ name: d.name, ...report(d, choices[i]) })),
        null,
        2,
      ),
      'application/json',
    );
  }
  function output() {
    task.run(() => {
      const files = docs.map((d, i) => [
        d.name.replace(/\.json$/i, '.relinked.json'),
        patch(d, choices[i]),
      ]);
      if (files.length === 1) save(...files[0], 'application/json');
      else zip('NodeRepath.zip', files);
    });
  }
  return (
    <Frame
      name="NodeRepath"
      tag="ComfyUI"
      icon={CubeIcon}
      title="Repair model paths"
      caption="Match workflows to a model library and choose which paths to update."
      demo={demo}
      onReset={reset}
      task={task}
      actions={
        <>
          <button disabled={!docs.length} onClick={manifest} className="btn">
            <FileTextIcon />
            Download report
          </button>
          {bridge && work[0]?.raw === bridge.raw && (
            <button
              className="btn"
              disabled={!changed.length || task.busy}
              onClick={() =>
                task.run(() =>
                  bridge.apply(
                    changed.map(({ r, value }) => ({
                      id: r.id,
                      input: r.input,
                      from: r.v,
                      to: value,
                    })),
                    (raw) => {
                      const check = inspect(raw, bank, sep);
                      return changed.every(({ r, value }) =>
                        check.refs.some(
                          (item) => item.id === r.id && item.input === r.input && item.v === value,
                        ),
                      );
                    },
                  ),
                )
              }
            >
              Apply to ComfyUI
            </button>
          )}
          <Download disabled={!changed.length} click={output}>
            Download {docs.length > 1 ? 'ZIP' : 'JSON'}
          </Download>
        </>
      }
      help={
        <>
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              Choose up to 100 UI or API JSON files. The sample is a small set of nodes for testing
              path selection.
            </li>
            <li>
              Choose the complete models folder, or enter one relative path per line, such as
              checkpoints/Film/base.safetensors. Only file names and paths are read from this
              folder.
            </li>
            <li>
              Select the target system. Review files with matching names in the same model category.
              Choose between duplicate names manually. Names alone cannot confirm the exact weights.
            </li>
            <li>
              Download updated copies of all selected workflows. Unresolved fields stay unchanged.
              The copies may still contain private prompts and credentials.
            </li>
          </ol>
          <p>
            Choose one duplicate and preview all identical references. Saved mappings stay in this
            browser until cleared. For a missing model, you can send its filename stem to an
            external search site.
          </p>
          <details className="text-sm">
            <summary>{types.length} supported node types</summary>
            <p className="mono pt-3">{types.join(', ')}</p>
          </details>
          <p className="text-sm muted">
            NodeRepath checks direct file paths in known fields. It does not execute graphs, install
            custom nodes, download models or validate weights.
          </p>
        </>
      }
    >
      <aside className="space-y-4">
        <Drop
          id="workflow"
          kind="model"
          accept=".json"
          onFiles={files}
          label="Open workflows"
          detail="Drop one or more ComfyUI files here. Both UI and API JSON are supported."
        />
        <section className="panel pads space-y-4">
          <div className="spread">
            <h2>Model library</h2>
            <span className="chip wash">{bank.size} paths</span>
          </div>
          <p className="text-sm muted">
            Only relative paths in <code>models</code> are compared. Model weights stay on your
            device.
          </p>
          <Pick
            folder
            id="models"
            styleName="btn w-full"
            onPick={(f) =>
              task.run(() =>
                importPaths(f.map((t) => t.webkitRelativePath.split('/').slice(1).join('/'))),
              )
            }
          >
            <StackIcon />
            Choose folder
          </Pick>
          <div className="spread">
            <button
              className="link"
              onClick={() => {
                setManual(!manual);
                if (!manual) setDraft(paths === seedPaths ? '' : paths.join('\n'));
              }}
            >
              Paste paths <ChevronDownIcon />
            </button>
            <Pick
              id="paths"
              styleName="link"
              accept=".txt"
              onPick={(f) =>
                task.run(async () =>
                  importPaths((await read(f[0])).replace(/^\uFEFF/, '').split(/\r?\n/)),
                )
              }
            >
              Load TXT
            </Pick>
          </div>
          {manual && (
            <div className="space-y-2">
              <label className="text-sm muted" htmlFor="pathsText">
                One relative path per line
              </label>
              <textarea
                id="pathsText"
                className="mono"
                rows="6"
                placeholder="loras/Film/dusk.safetensors"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button
                className="btn"
                onClick={() => task.run(() => importPaths(draft.split(/\r?\n/)))}
              >
                Use path list
              </button>
            </div>
          )}
          {bank.ignored.length > 0 && (
            <div className="muted text-sm">
              {bank.ignored.length} other files or invalid paths ignored
            </div>
          )}
          <div className="stripe pt-4 space-y-2">
            <h3>Target system</h3>
            <Tabs
              values={{ '/': 'macOS / Linux', '\\': 'Windows' }}
              value={sep}
              onChange={(v) => {
                if (v !== sep) {
                  platform(v);
                  refresh();
                }
              }}
            />
            <p className="muted text-[13px]">Switching systems resets your selections.</p>
          </div>
        </section>
        <section className="panel pads text-sm space-y-3">
          <div className="spread">
            <h2>Saved paths</h2>
            <span className="chip wash">{Object.keys(saved).length}</span>
          </div>
          <p className="muted">
            Remember a choice beside a duplicate. Saved paths stay in this browser. Review matches
            before applying them.
          </p>
          {!!recalled.length && (
            <button className="btn" onClick={() => preview(recalled)}>
              Review saved matches ({recalled.length})
            </button>
          )}
          {!!Object.keys(saved).length && (
            <button className="link" onClick={() => persist({})}>
              Clear saved paths
            </button>
          )}
        </section>
      </aside>
      <section className="panel overflow-hidden">
        <div className="pads space-y-4">
          <div className="spread">
            <h2>Path review</h2>
            <div className="line text-sm muted">
              {docs.length === 1
                ? docs[0].name + ' · ' + docs[0].format
                : docs.length + ' Workflows'}
            </div>
          </div>
          <div className="spread">
            <Tabs
              values={{
                all: 'All (' + all.length + ')',
                changes: 'Selected (' + changed.length + ')',
                open: 'Open (' + open.length + ')',
              }}
              value={filter}
              onChange={(v) => {
                show(v);
                set(0);
              }}
            />
            <button
              className="link"
              disabled={!all.some((x) => x.r.state === 'fix')}
              onClick={() => {
                const settings = { ...edits },
                  clear = all.some((h) => h.r.state === 'fix' && h.value);
                for (const h of all)
                  if (h.r.state === 'fix') settings[h.id] = clear ? '' : h.r.match;
                undoable(null);
                setEdits(settings);
                set(0);
              }}
            >
              {all.some((h) => h.r.state === 'fix' && h.value)
                ? 'Clear suggestions'
                : 'Accept suggestions'}
            </button>
          </div>
          {!!similar.length && (
            <div className="wash rounded-xl p-3 space-y-2 text-sm">
              <div className="mono">
                {source.r.v} → {source.value}
              </div>
              <button className="btn" onClick={() => preview(similar)}>
                Review {similar.length} identical{' '}
                {similar.length === 1 ? 'reference' : 'references'}
              </button>
            </div>
          )}
          {undo && (
            <div className="line">
              <button
                className="link"
                onClick={() => {
                  setEdits(undo);
                  undoable(null);
                  show('all');
                  set(0);
                }}
              >
                Undo batch
              </button>
            </div>
          )}
          {review && (
            <Modal title="Review path changes" close={() => preview(null)}>
              <div className="max-h-72 overflow-auto divide-y">
                {review.map(({ r, id, i, value }) => (
                  <div key={id} className="py-2 text-sm">
                    <b>
                      {docs[i].name} · #{r.id}
                    </b>
                    <div className="mono">
                      {r.v} → {value}
                    </div>
                  </div>
                ))}
              </div>
              <button className="btn primary" onClick={bulk}>
                Apply {review.length} {review.length === 1 ? 'change' : 'changes'}
              </button>
            </Modal>
          )}
          {!bank.size && <p className="msg">Choose your “models” folder or paste an inventory.</p>}
          {bank.size > 0 && !!open.length && (
            <p className="text-[13px] muted">
              Unresolved paths stay unchanged. Verify model versions even when names match.
            </p>
          )}
        </div>
        {bank.size > 0 &&
          shown.slice(page * 50, (page + 1) * 50).map(({ r, i, j, id, value }) => (
            <div key={id} className="stripe py-4 px-4 sm:px-6 space-y-2.5">
              <div className="spread">
                <div className="line text-sm">
                  <span className="mono muted">#{r.id}</span>
                  <b>{r.type}</b>
                  <span className="muted">{r.group}</span>
                  {docs.length > 1 && <span className="chip chipgray">{docs[i].name}</span>}
                </div>
                <span
                  className={'chip ' + (value ? 'wash' : r.state === 'ok' ? 'chipgray' : 'warn')}
                >
                  {r.state === 'ok' || value ? <CheckCircledIcon /> : null}
                  {value ? 'Selected' : status[r.state]}
                </span>
              </div>
              {r.state === 'fix' ? (
                <label className="line">
                  <input
                    aria-label={r.v}
                    type="checkbox"
                    checked={!!value}
                    onChange={(e) => select(id, e.target.checked ? r.match : '')}
                  />
                  <span className="mono muted">{r.v}</span>
                  <ArrowRightIcon className="muted" />
                  <mark className="mono">{r.match}</mark>
                </label>
              ) : (
                <div className="mono">{r.v}</div>
              )}
              {r.state === 'choose' && (
                <select
                  aria-label={'Path for ' + r.v}
                  value={value}
                  onChange={(e) => select(id, e.target.value)}
                >
                  <option value="">Keep original · {r.options.length} matches</option>
                  {r.options.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              )}
              {r.state === 'choose' && value && (
                <div className="spread">
                  <button
                    className="link"
                    disabled={saved[choiceKey(r)] === value.replaceAll('\\', '/')}
                    onClick={() => persist(remember(saved, { r, value }))}
                  >
                    {saved[choiceKey(r)] === value.replaceAll('\\', '/')
                      ? 'Saved in this browser'
                      : 'Remember this choice'}
                  </button>
                  {last === id && !!similar.length && (
                    <button className="link" onClick={() => preview(similar)}>
                      Review batch ({similar.length})
                    </button>
                  )}
                </div>
              )}
              {r.state === 'missing' && (
                <details className="text-sm">
                  <summary>Find model online</summary>
                  <p className="muted py-2">
                    Opening a search shares only the filename without folders or extension as the
                    query. Verify the publisher and version before using a model.
                  </p>
                  <div className="line">
                    {lookup(r.v).map(({ site, url }) => (
                      <a
                        key={site}
                        href={url}
                        rel="noreferrer noopener"
                        target="_blank"
                        className="link"
                      >
                        Search {site} ↗
                      </a>
                    ))}
                  </div>
                </details>
              )}
            </div>
          ))}
        {!docs.length ? (
          <Empty>Choose your workflow files.</Empty>
        ) : bank.size > 0 && !shown.length ? (
          <Empty>
            {!all.length ? 'No supported model fields found.' : 'No paths in this selection.'}
          </Empty>
        ) : null}
        <Pager page={page} count={shown.length} set={set} />
        {skipped.length > 0 && (
          <details className="stripe pads text-sm">
            <summary>{skipped.length} unverified fields or nodes</summary>
            {skipped.map((s, i) => (
              <p key={i} className="pt-2">
                {s.name} · #{s.id} {s.type} · {s.reason}
              </p>
            ))}
          </details>
        )}
        <p className="stripe py-3 px-5 muted text-[13px]">
          This report checks paths in supported nodes. Test the exported workflow in your target
          installation.
        </p>
      </section>
    </Frame>
  );
}
mount(App);
