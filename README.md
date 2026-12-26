# NodeRepath

**Move a ComfyUI workflow to another machine without reselecting every model.**

A collaborator keeps a model in `old/wan-t2v.safetensors`. Your copy sits under `Wan/wan-t2v.safetensors`. NodeRepath compares one or more workflow JSON files against your library, proposes exact filename matches in the right model category, and lets you resolve duplicates before exporting copies.

**[Download NodeRepath and source (.zip)](https://github.com/davidamon09-ui/noderepath/archive/refs/heads/main.zip)** · [Quick start](#quick-start) · [Command line](#command-line) · [Agent Skill](#agent-skill) · [MIT license](LICENSE)

Unzip the download and open **[NodeRepath.html](NodeRepath.html)** from your computer in a desktop browser. The app runs offline in a single file. You can move it out of the folder. You only need Node.js for the optional command line, skill or build.

![NodeRepath showing two selected fixes, a duplicate LoRA, an existing VAE and a missing upscaler](overview.png)

## Quick start

1. Open the built-in **Dusk.json** sample. It has five model references and needs no GPU or ComfyUI installation.
2. Choose **Windows** under **Target system**. This resets selections and uses backslashes in the proposed paths.
3. Find the **LoraLoader** row. Two folders contain `dusk.safetensors`. Choose the copy under **Cinematic**.
4. Open **Selected (3)** to see the three edits below. The missing upscaler is still listed under **Open**.
5. Choose **Download JSON** to inspect the patched copy and **Download report** to keep the unresolved items.

![Windows path review after choosing one of two same-name LoRAs](selection.png)

The demo is a set of example nodes for path review. It is not a runnable generation graph.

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

The browser accepts up to 100 workflow files, 12 MB per file and 40 MB in total. Close the tab to clear the session.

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

The [10 tests](core.test.mjs) cover the shared [processing logic](core.mjs). The build writes the standalone app and skill to `release/`. The copies at the repository root are ready to use.

[Report an issue](https://github.com/davidamon09-ui/noderepath/issues/new) with your browser or Node version, a minimal synthetic example, and the expected and actual output. Please leave private files and access tokens out of reports. For changes to the processing logic, include a regression test.

[MIT](LICENSE) · Third-party notices are available under **How to use → Software licenses**.

