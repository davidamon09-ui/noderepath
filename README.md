# NodeRepath

**Move a ComfyUI workflow to another machine without reselecting every model.**

A collaborator keeps a model in `old/wan-t2v.safetensors`. Your copy sits under `Wan/wan-t2v.safetensors`. NodeRepath compares one or more workflow JSON files against your library, proposes exact filename matches in the right model category, and lets you resolve duplicates before exporting copies.

**[Try the live demo](https://davidamon09-ui.github.io/noderepath/)** · **[Download NodeRepath and source (.zip)](https://github.com/davidamon09-ui/noderepath/archive/refs/heads/main.zip)** · [Quick start](#quick-start) · [Command line](#command-line) · [Agent Skill](#agent-skill) · [MIT license](LICENSE)

Unzip the download and open **[NodeRepath.html](NodeRepath.html)** from your computer in a desktop browser. The app runs offline in a single file. You can move it out of the folder. You only need Node.js for the optional command line, skill or build.

![NodeRepath showing two selected fixes, a duplicate LoRA, an existing VAE and a missing upscaler](overview.png)

## New in 0.2.0

Pick one of two same-name LoRAs once. **Review batch** shows the other occurrences across the current files. Only references with the same model category, original path and full candidate list qualify. Manual decisions stay intact. **Undo batch** restores the last batch until you make another selection.

**Remember this choice** saves relative paths in this browser. In a later project, use **Review saved matches** to approve them again. **Clear saved paths** removes the saved list. Browser storage may be unavailable in private windows or for local files.

Missing files have **Find model online** links. Only clicking a provider opens a search on Hugging Face or Civitai with the filename stem. No workflow, folder or weights are attached. Check the source, license and version yourself.

## Quick start

1. Open the built-in **Dusk.json** sample. It has six model references and needs no GPU or ComfyUI installation.
2. Keep **macOS / Linux** to follow the screenshots. Choose **Windows** for backslashes. Switching resets selections.
3. Find the **LoraLoader** row. Two folders contain `dusk.safetensors`. Choose the copy under **Cinematic**.
4. Click **Review batch (1)** and **Apply 1 change** to update the second LoRA. Open **Selected (4)**. The missing upscaler is still listed under **Open**.
5. Choose **Download JSON** to inspect the patched copy and **Download report** to keep the unresolved items.

![Four path updates after resolving two LoRA references](selection.png)

The demo is a set of example nodes for path review. It is not a runnable generation graph.

## Use inside ComfyUI

1. Download [NodeRepath-ComfyUI.zip](https://github.com/davidamon09-ui/noderepath/raw/refs/heads/main/NodeRepath-ComfyUI.zip). Review the [Python entry point](comfy_init.py) and [frontend extension](comfy.js).
2. Extract the **NodeRepath** folder under `ComfyUI/custom_nodes/`. Check that `custom_nodes/NodeRepath/__init__.py` exists. Restart ComfyUI and refresh the browser.
3. Save a copy of your workflow. In **Extensions**, choose **NodeRepath – Review model paths** or search for the command. The extension asks your ComfyUI server for model names and reads the active graph.
4. Review the paths and click **Apply to ComfyUI**. Confirm and save the graph yourself. If the graph has changed, reopen the review. Use **Download JSON** for a separate copy.

Tested on a running ComfyUI 0.50.0 instance with frontend 1.62.3 and a checkpoint loader using placeholder files. No inference was run. The extension edits supported, unlinked widgets and verifies the new values. Use the original exported JSON for very large integer seeds, unsupported live widgets or subgraphs. The browser app can preserve the original numeric tokens even if the live editor has already rounded them. To uninstall, remove the extension folder and restart.

## Check a real project

Open one or more UI workflow exports or API prompt JSON files. Select **Choose folder** and point the browser at the entire `models` directory. Only relative paths from that directory are used. Model weights stay on disk.

For another workstation, use **Paste paths** or **Load TXT** with one path per line, relative to the model root.

```text
diffusion_models/Wan/wan-t2v.safetensors
loras/Cinematic/dusk.safetensors
loras/Test/dusk.safetensors
text_encoders/wan/umt5.safetensors
vae/wan_vae.safetensors
```

Choose the target system before reviewing. Loading another inventory or switching platforms resets your choices.

| Status | How to handle it |
| --- | --- |
| Found | The existing relative path resolves. Leave it alone. |
| Selected | A unique candidate or an explicit selection is ready to apply. Uncheck any unwanted suggestion. |
| Ambiguous | The same filename exists in multiple locations. Pick one or keep the original. |
| Missing | No exact filename in the expected category. The original path is preserved. |

Download one JSON file or a ZIP of all selected workflows. Unresolved fields stay unchanged. The separate report includes candidates, selected paths and skipped fields. Test a copy on the target machine before replacing a working graph.

## Why the JSON stays stable

NodeRepath replaces only the selected string tokens in the original document. It preserves formatting, prompt text, download metadata and numeric seeds beyond JavaScript’s safe integer range. The [loader map](core.mjs) defines which fields are eligible, including nested UI subgraphs and supported API loaders.

Matching is case-sensitive and checks file names, not model contents. Verify versions yourself. Custom nodes, dynamic fields and external search paths may need manual review. This tool never runs workflows or downloads missing models. Exported JSON can still include private prompts or credentials.

The browser accepts up to 100 workflow files, 12 MB per file and 40 MB in total. Closing the tab discards unsaved work. Remembered choices persist.

## Command line

Run directly with Node.js. Use a model folder or an inventory file. The optional `--windows` flag goes before the command.

```sh
node cli.mjs list /path/to/ComfyUI/models > inventory.txt
node cli.mjs scan inventory.txt scene.json
node cli.mjs --windows fix inventory.txt repaired scene.json shot.json
node cli.mjs --windows scan inventory.txt repaired/scene.json
```

`fix` requires a new output directory. It only applies unambiguous changes. Exit code 1 means something needs review, even if copies were written. Exit code 2 indicates a processing error. Directory inventory skips symbolic links.

## Agent Skill

The optional [NodeRepath Skill](https://github.com/davidamon09-ui/noderepath/raw/refs/heads/main/NodeRepath-Skill.zip) contains the [instructions](skill.md.txt), a license and a bundled Node.js script. Extract it and inspect the contents before adding the `noderepath` folder to a compatible agent’s skills directory. From that folder, substitute `node scripts/run.cjs` for `node cli.mjs` in the examples above. The bundle needs no npm install. Your agent’s data settings apply when you give it files.

## Build and contribute

Use Node.js 22.16 or later. Run these commands from the repository root.

```sh
npm ci --ignore-scripts --legacy-peer-deps
npm test
npm run build
```

The [tests](core.test.mjs) exercise the local processing logic. The build writes the app, Pages entry point and packaged skill to `release/`. Compare `release/NodeRepath.html` with `NodeRepath.html` using `cmp` after rebuilding with the locked dependencies. The hosted demo and standalone file contain the same app.

[Report an issue](https://github.com/davidamon09-ui/noderepath/issues/new) with your browser or Node version, a minimal synthetic example, and the expected and actual output. Please leave private files and access tokens out of reports. For changes to the processing logic, include a regression test.

[MIT](LICENSE) · Third-party notices are available under **How to use → Software licenses**.
