import { app } from '../../scripts/app.js';
import { api } from '../../scripts/api.js';

async function readModels() {
  const list = async (path) => {
    const response = await api.fetchApi(path);
    if (!response.ok) throw Error('Could not list ' + path + ' (' + response.status + ')');
    const data = await response.json();
    if (!Array.isArray(data) || data.some((p) => typeof p !== 'string'))
      throw Error('Unexpected model list.');
    return data;
  };
  const supported = new Set([
    'checkpoints',
    'loras',
    'vae',
    'text_encoders',
    'diffusion_models',
    'clip_vision',
    'controlnet',
    'style_models',
    'upscale_models',
    'gligen',
    'clip',
    'unet',
    't2i_adapter',
  ]);
  const folders = (await list('/models')).filter((x) => supported.has(x));
  return (
    await Promise.all(
      folders.map(async (f) => (await list('/models/' + f)).map((p) => f + '/' + p)),
    )
  ).flat();
}

function snapshot() {
  const graph = app.rootGraph ?? app.graph;
  return JSON.stringify(graph.serialize(), (key, value) => {
    if (typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value))
      throw Error(
        'Large integer in the live graph. Open the original JSON in the offline app to keep its precision.',
      );
    return value;
  });
}
async function openReview() {
  if (document.getElementById('noderepath-review')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'noderepath-review';
  dialog.style.cssText =
    'width:96vw;height:94vh;max-width:1500px;background:#fff;color:#1d2526;padding:0;border:1px solid #ccd4d9;border-radius:16px;margin:auto';
  const close = document.createElement('button');
  close.style.cssText =
    'display:block;margin:6px 12px 6px auto;font:500 14px system-ui;padding:6px 12px;color:#2559b0;cursor:pointer';
  close.textContent = 'Close NodeRepath';
  close.onclick = () => dialog.close();
  const status = document.createElement('p');
  status.style.cssText = 'font:16px system-ui;margin:16px';
  status.textContent = 'Reading model names from this ComfyUI server…';
  dialog.append(close, status);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
  try {
    const paths = await readModels();
    const raw = snapshot();
    if (!dialog.open) return;
    if (!JSON.parse(raw).nodes?.length) throw Error('Open a workflow in ComfyUI first.');
    const frame = document.createElement('iframe');
    frame.title = 'NodeRepath';
    frame.style.cssText = 'width:100%;height:calc(100% - 46px);border:0';
    // The local iframe reads its own element. No global message listener or remote origin.
    frame.nodeRepath = {
      raw,
      paths,
      async apply(changes, verify) {
        if (!dialog.open || snapshot() !== raw)
          throw Error('The active graph changed. Reopen NodeRepath to refresh.');
        if (
          !window.confirm(
            'Load the reviewed paths in the current ComfyUI tab? Download a backup first if needed.',
          )
        )
          return;
        const root = app.rootGraph ?? app.graph;
        const batch = changes.map(({ id, input, from, to }) => {
          const parts = id.split('/');
          let scope = root,
            data = JSON.parse(raw);
          while (parts.length > 1) {
            const sub = data.definitions?.subgraphs?.[Number(parts.shift().slice(1)) - 1];
            scope = root.subgraphs?.get?.(sub?.id) ?? root.getSubgraph?.(sub?.id);
            if (!scope) throw Error('This subgraph needs a JSON export.');
            data = sub;
          }
          const node = scope.getNodeById(Number(parts[0])) ?? scope.getNodeById(parts[0]);
          const widget = node?.widgets?.find((w) => w.name === input);
          const port = node?.inputs?.find((p) => p.name === input);
          if (!widget || widget.value !== from || port?.link != null)
            throw Error('Field changed or linked. Download JSON for review.');
          return { widget, from, to };
        });
        root.beforeChange?.();
        try {
          for (const item of batch) item.widget.value = item.to;
          if (!verify(snapshot()))
            throw Error('Could not verify paths in this graph. Download JSON instead.');
        } catch (e) {
          for (const item of batch) item.widget.value = item.from;
          throw e;
        } finally {
          root.afterChange?.();
          root.setDirtyCanvas?.(true, true);
        }
        dialog.close();
      },
    };
    frame.src = new URL('./NodeRepath.html', import.meta.url).href;
    status.replaceWith(frame);
  } catch (error) {
    status.textContent = 'NodeRepath · ' + error.message;
  }
}
app.registerExtension({
  name: 'NodeRepath.PathReview',
  commands: [
    { id: 'NodeRepath.Review', label: 'NodeRepath – Review model paths', function: openReview },
  ],
  menuCommands: [{ path: ['Extensions'], commands: ['NodeRepath.Review'] }],
});
