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

## Checks without installation

On matching tasks, read `start.done_when` before choosing a tool. Use an already authorized workspace capability.
Check the requested dependency version against one official section and cite it. For a web build,
exercise the safe primary action at phone and desktop widths in an isolated browser. For an image
or document edit, keep the original and reopen a separate export from a bounded working folder.
Report missing checks and preserve access limits. These prompts cannot observe the host or grant access.
A tablet user does not need a local editor or a new account for this guidance.

## Optional references in MCP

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
| ui-motion | state-transition (Motion), timeline-ui (Anime.js), timing (LottieFiles Motion Design Skill) |
| explainer | html-video (HyperFrames), math-animation (Manim Community), scene-timing (Motion Canvas) |
| spatial | game-scene (three.js), splat-view (Spark), image-to-3d (TRELLIS.2) |
| development | library-docs (Context7), browser-performance (Chrome DevTools MCP), test-first (Superpowers) |
| authoring | interface-design (Anthropic Frontend Design), layer-edit (PhotoCraft), docx-edit (WordCraft) |

For example, use `{"references":{"lane":"authoring","task":"docx-edit"}}`.
These two lanes also accept the exact task aliases `context7`, `chrome-devtools-mcp`,
`superpowers`, `frontend-design`, `photocraft` and `wordcraft` in their respective lanes.
The links are optional. Any installation, connection or configuration requires separate explicit approval.
Existing skill records and client inventory stay separate.

- Keep private code out of hosted documentation queries. Review plugin behavior and telemetry before use.
- DevTools can expose browser contents and control the browser. Only consider a disposable isolated test profile with no signed-in accounts. Review usage reporting and trace URL sharing first.
- Frontend Design links to the specific Apache-2.0 skill folder. Its license does not cover the entire collection.
- The [PhotoCraft](https://github.com/storytold/photocraft/blob/8884ac8b5b4a7707bfa1c045930f826aa8847917/docs/mcp.md) and [WordCraft](https://github.com/storytold/wordcraft/blob/8edd3f0ab674fb7fdb51c5b3a73d3677ceaaa3cb/docs/mcp.md) MCP interfaces are alpha-stage options. Restrict both read and write roots to disposable copies in dedicated folders. Reopen exports in the intended reader to check layer or document fidelity. Bundled assets and marks have separate terms.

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

## Preview project guidance from Claude Code in Codex

In a connected chat, ask for a project migration preview. Provide up to twelve
sanitized labels in order. Do not paste configuration, rule text, secrets,
commands or file contents. For example, item one could be a style rule that
differs in Codex and item two a missing testing skill description.

Send only this object to MCP `setup` in a client with the updated schema.

```json
{"migration":{"items":[
  {"kind":"project-rule","topic":"style","destination":"different"},
  {"kind":"skill-description","topic":"tests","destination":"absent"}
]}}
```

Item one keeps the existing Codex rule. Item two is a review candidate only.
Use `same` for duplicates or `unchecked` if the destination is unknown.
The caller supplies the comparison. Tact reads neither workspace. Unsupported
items, hooks, executable scripts, MCP credentials, permission grants and global
settings cannot become candidates. The preview neither saves nor applies
changes. The rollback text is a proposal for future work only.

[Migration inspiration](https://github.com/Carm1ne6/delete-claude-code).
No upstream executable or skill is included.


## Motion review, 2026-12-21

For a motion build, inspect start.delivery.motion. Check the actual rendered
artifact, reduced-motion behavior, static alternative and mobile budget.
For UI, also check phone and tablet layouts. Report only observed results in
finish.evidence.acceptance.motion_result. These are caller reports. Missing
checks leave the job partial. No rights, installs or publication are implied.

The review below records root license evidence at each revision. Existing entries
retain their original pins. Omitted projects are audit records only.

| Source at review | Scope and decision |
| --- | --- |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes/blob/efdf5d8b79bc7a15bff0a45e4a528034ee891816/LICENSE) | Apache-2.0. Reuse the existing HyperFrames entry. |
| [remotion-dev/skills](https://github.com/remotion-dev/skills/blob/2d814248b8204fd4ee081ec67a8d334f020a3b88/README.md) | No root license found. Omit the skill collection. Existing Remotion terms remain separate. |
| [greensock/gsap-skills](https://github.com/greensock/gsap-skills/blob/aed9cfd3277740755f6bfc1155c7aa645403b760/LICENSE) | MIT skills. No change to GSAP runtime restrictions. |
| [ahujasid/blender-mcp](https://github.com/ahujasid/blender-mcp/blob/ed60f22a78d1a30e57178622092dcb6bda0fa9e6/LICENSE) | GPL-3.0-or-later. Keep the existing discovery hold. No execution bridge. |
| [EL4CTEO/blender-skills](https://github.com/EL4CTEO/blender-skills/blob/164b01d081a3a45920402b527c0dddb4b02a3b14/LICENSE) | MIT. Omit Blender automation. |
| [LottieFiles/motion-design-skill](https://github.com/LottieFiles/motion-design-skill/blob/d77a9fc8cb371cab1ba5420df5bfd232cd14c9bb/LICENSE) | MIT. Timing reference only. |
| [NiazMorshed2007/reanimate](https://github.com/NiazMorshed2007/reanimate/blob/3f7a55a2986a84ca2173e86ee9127eefe31d046d/LICENSE) | MIT. Overlaps interface motion coverage. |
| [doorlessai/explainer-video](https://github.com/doorlessai/explainer-video/blob/54a75ec737d3f184998b5efeff1e823d6253c048/LICENSE) | MIT. Omit third-party style examples and assets. |
| [Jakubantalik/transitions.dev](https://github.com/Jakubantalik/transitions.dev/blob/c9e195088f3d7018d29f859e0e6d1d7d8634355a/LICENSE) | Custom terms restrict competing redistribution. Omit. |
| [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills/blob/0e181866f095b5f06d005133876e926515390d95/LICENSE) | MIT. Prefer the underlying library. |
| [scottstts/Threejs-Awesome-Graphics-Agent-Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills/blob/9384ecd3073733427b21748eb07d10b288142392/LICENSE) | MIT. Prefer the underlying library. |
| [gokayfem/shader-skills](https://github.com/gokayfem/shader-skills/blob/6b5b79a60355a65126fede68501b22306bfc43be/LICENSE) | MIT with separate example notices. Omit bundled worlds. |
| [wheresryan22/anatomy](https://github.com/wheresryan22/anatomy/blob/1482e8469b0a9e0d8cc18ea2740a01423d29ae80/LICENSE) | MIT. Omit additional skill collection. |
| [mrdoob/three.js](https://github.com/mrdoob/three.js/blob/4ce9a10145779c844d6c25c65c9c02a2e5fb81ea/LICENSE) | MIT. Reuse the existing three.js entry. |
| [motiondivision/motion](https://github.com/motiondivision/motion/blob/95c12c662dafdc03a923567d930a132b33e585f4/LICENSE.md) | MIT. Interface states. |
| [juliangarnier/anime](https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/LICENSE.md) | MIT. UI sequence. |
| [ManimCommunity/manim](https://github.com/ManimCommunity/manim/blob/5668ba317124b52a3946ab26df4293488ff67fc3/LICENSE) | MIT including LICENSE.community. Math explanation. |
| [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas/blob/7b91435c301d530351dcf5ebb91dd139c002e405/LICENSE) | MIT. Timing for explainers. |
| [sparkjsdev/spark](https://github.com/sparkjsdev/spark/blob/99c8cfa7de41e0defa189397acca2e46071a9ddb/LICENSE) | MIT. Scene viewer. |
| [microsoft/TRELLIS.2](https://github.com/microsoft/TRELLIS.2/blob/75fbf0183001ed9876c8dbb35de6b68552ee08bd/LICENSE) | MIT upstream model and code statement. Separate renderer terms. Discovery only. Distinct from TRELLIS. |
