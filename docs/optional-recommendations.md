# Optional tools by task

Choose only the tasks you need. The offline [lookup](../src/lib/agent/optional-recommendations.ts)
accepts one task or an ordered list of exact task names. It returns up to three
distinct links in priority order and none for unrelated work. No account,
installation, execution, data transfer or tracking is involved in the lookup.
Some tools are already development dependencies. These references change no dependencies.

| Task | Source and license at the reviewed revision | When to use it |
| --- | --- | --- |
| `mobile-layout` / `browser-flow` | [Playwright](https://github.com/microsoft/playwright/blob/be480cb5adbb37990e8c7042025ae2dedfdc330a/README.md) · [Apache-2.0](https://github.com/microsoft/playwright/blob/be480cb5adbb37990e8c7042025ae2dedfdc330a/LICENSE) | Compare the real page at phone and desktop widths and exercise the primary action in a safe test environment. Local browser availability and browser binary redistribution terms require separate review. |
| `accessibility` | [axe-core](https://github.com/dequelabs/axe-core/blob/a2d21d2becd4d3c6fe391b5b54f48b71119e744d/README.md) · [MPL-2.0](https://github.com/dequelabs/axe-core/blob/a2d21d2becd4d3c6fe391b5b54f48b71119e744d/LICENSE) | Find automatically detectable accessibility issues in rendered HTML. Check keyboard use and reading order manually too. Automated coverage is incomplete. Review any redistribution or modification separately. |
| `diagram` | [Mermaid](https://github.com/mermaid-js/mermaid/blob/238386f47faf188f62b56c9808d8cd8a3aa6f7de/README.md) · [MIT](https://github.com/mermaid-js/mermaid/blob/238386f47faf188f62b56c9808d8cd8a3aa6f7de/LICENSE) | Describe a process as a text flowchart with a plain-language explanation. Renderer compatibility varies. Do not bundle a renderer or paste private text into a hosted editor. |
| `chart` | [Vega-Lite](https://github.com/vega/vega-lite/blob/9883c7756bc0c446325d2f81c4427a06fd25f39f/README.md) · [BSD-3-Clause](https://github.com/vega/vega-lite/blob/9883c7756bc0c446325d2f81c4427a06fd25f39f/LICENSE) | Draft a chart specification with explicit fields, units and a readable takeaway. Check scale and missing values manually. Avoid remote data references. |
| `document-conversion` | [Pandoc](https://github.com/jgm/pandoc/blob/79c267434a0b18ce16c5b232712f8c2fe34ad13a/README.md) · [GPL-2.0-or-later](https://github.com/jgm/pandoc/blob/79c267434a0b18ce16c5b232712f8c2fe34ad13a/COPYING.md) | Consult the standalone CLI for converting a document between formats. Check formatting on a local copy. No vendoring, filters or bundled binaries. |
| `data-cleanup` | [OpenRefine](https://github.com/OpenRefine/OpenRefine/blob/6b9044f2e86eb3f778728269b09336fb9e37a97c/README.md) · [BSD-3-Clause](https://github.com/OpenRefine/OpenRefine/blob/6b9044f2e86eb3f778728269b09336fb9e37a97c/LICENSE.txt) | Review inconsistent labels and duplicates on a local working copy. Review proposed merges manually. No uploads or remote reconciliation. |

Pandoc's README states version 2 or greater alongside the GPL v2 text.
License labels describe upstream source at the pinned revision. Check assets,
dependencies and distribution rights separately before any integration.

For maintenance, verify each repository, README and license at the exact
commit. Update the [manifest](../src/data/optional-recommendations.json),
date, limitations and links together. Recheck before release and omit
unverified entries.

## Creative references in MCP

Use `find_skills` with `{"references":{"lane":"games","task":"game-physics","max_bytes":1200},"limit":1}`.
In lean mode pass the same object as input to `use` with tool `find_skills`.
A client with an older schema can use `{"category":"references","query":"games","limit":1}`.
Omit task to browse a single lane. Ordinary searches and the original offline links stay separate.

| Lane | Exact task keys in priority order |
| --- | --- |
| web | timeline (GSAP), scroll (Lenis), browser-mcp (Playwright MCP) |
| games | game-scene (three.js), game-physics (Rapier), game-sound (Tone.js) |
| 3d | scene-review (Blender MCP), image-mesh (TRELLIS), textured-mesh (Hunyuan3D-2) |
| video | html-video (HyperFrames), react-video (Remotion), transcode (FFmpeg) |
| design | image-layout (OpenCV), object-mask (SAM 2), parametric-cad (CadQuery) |
| audio | transcript (WhisperX), speaker-turns (pyannote.audio), speech-spans (Silero VAD) |

Playwright MCP has its own repository and license pin separate from the existing Playwright library entry.
The GSAP reference retains the Studio and export hold. Its live custom terms can change.
The [manifest](../src/data/optional-recommendations.json) records reviewed source versions,
conditions and example model revisions. Pins identify the reviewed snapshot, not a recommendation to install that version.
Some licenses apply only to particular components. Discovery-only means no use recommendation.
Check local hardware, exact builds, license eligibility, external services and asset rights before considering any integration.

The lookup reads static metadata only. It never checks your installations, runs a tool, authorizes a purchase,
downloads weights or requests media or credentials. Use audio_consent only for an approved local edit with
explicit consent from every speaker. Never use these references for monitoring or identification.
Clients report consent and Tact cannot independently establish it. No consent flag means no audio references.

At most three entries are returned. The default budget is 3600 UTF-8 bytes, capped at 6000, for serialized
entries and commas inside the references array. The response envelope and host activity are outside that budget.
A budget_stop leaves the next item out. Narrow the task or explicitly choose a larger budget within the cap.
