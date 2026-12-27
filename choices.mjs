// Compare the entire context, including all available alternatives, before reusing a decision.
const slash = (value) => value.replaceAll('\\', '/');
export const choiceKey = (r) => JSON.stringify([r.group, slash(r.v), r.options.map(slash).sort()]);
export function matchingRows(rows, edits, saved, source) {
  const matches = [];
  if (source && (!source.value || source.r.state !== 'choose')) return matches;
  const key = source && choiceKey(source.r);
  for (const row of rows) {
    if (row === source || row.r.state !== 'choose' || row.value || Object.hasOwn(edits, row.id))
      continue;
    const k = choiceKey(row.r);
    const target = source ? k === key && slash(source.value) : saved[k];
    const value = target && row.r.options.find((p) => slash(p) === target);
    if (value) matches.push({ ...row, value });
  }
  return matches;
}
export function remember(saved, row) {
  if (row.r.state !== 'choose' || !row.r.options.includes(row.value))
    throw Error('Select an available path.');
  return { ...saved, [choiceKey(row.r)]: slash(row.value) };
}
export function lookup(name) {
  const filename = slash(name).split('/').at(-1);
  const query = encodeURIComponent(filename.replace(/\.[^.]+$/, ''));
  return [
    { site: 'Hugging Face', url: 'https://huggingface.co/models?search=' + query },
    { site: 'Civitai', url: 'https://civitai.com/search/models?query=' + query },
  ];
}
