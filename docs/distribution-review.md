# What the notices cover

This is a review of a particular build, not a legal clearance or a complete software bill of materials. For a release, use the notices from the same revision as the code. Keep notices with distributed copies.

## Hosted service and local evidence

Railway's production service configuration points to this repository's main branch and Railpack, without explicit build or start command overrides. The successful deployment inspected used b502064. This draft has not been deployed. The repository defines `next build` and `next start`, with no standalone output setting. The production image, its base layers, build logs, optional package selection and exact client responses were not inspected. Compare the deployed image and actual response assets before treating these findings as production coverage.

The local check used Node 24.22.3, Linux x64, the existing lockfile installation and Next.js 16.4.6. Run `NEXT_PUBLIC_APP_URL=https://tact.example npm run build`, then `node scripts/distribution-review.mjs`. The script counts literal markers and file traces. Optimization can remove markers and traces can include unused files. Neither establishes whether a given request executes code.

- **Browser and public files.** Next served the notices and font licenses from public. The static output contained 30 JS files, three CSS files and the two app icons. No static JS matched the full tr46 data table, a sample logo glyph, boolbase's trueFunc name, the client-only error string or the libvips binary name. Public media can be downloaded even when no page links to it.
- **Server and responses.** Of 94 Next trace manifests, 51 referenced boolbase through the server dependency tree. Two referenced client-only (empty default entry and metadata). The full tr46 mapping table appeared in five server JS files despite zero separate tr46 trace entries. A sample logo outline also appeared in five server files. Rendered SVG output can contain paths. Server-side storage does not establish that no derived material reaches clients.
- **Native files.** The Next server trace included the Sharp binding and libvips below. Neither was in the static directory. The Linux GNU Next SWC package had no runtime trace entry. Local requests for the libvips file and client-only entry under /node_modules and the server page under /_next/server returned 404.
- **Other distributions.** Source checkouts include public files, the skill catalog, notice files and generated glyph data. A container, standalone bundle, CLI, plugin, template or Studio export can contain a different subset. Inspect the actual deliverable, including OS layers, fonts and media. Keep applicable credits, license texts and source materials together. This check did not unpack separately published products.

## Package evidence

For each package below, the npm archive matched the integrity field in package-lock.json and its files matched the installed copy. The published archives omit standalone license files.

- [boolbase 1.0.0](https://registry.npmjs.org/boolbase/-/boolbase-1.0.0.tgz) declares ISC. All three files match [the initial source](https://github.com/fb55/boolbase/tree/9837d5bf4f30390ac6384a6bc605ca2d69ade4bf). The [later ISC file](https://github.com/fb55/boolbase/blob/be0bcd8a4e917a0a5895e95b523fbbed05a64871/LICENSE) accompanies unchanged index.js. Its complete text is included.
- [tr46 0.0.3](https://registry.npmjs.org/tr46/-/tr46-0.0.3.tgz) declares MIT. Its tracked files match [the package gitHead](https://github.com/Sebmaster/tr46.js/tree/a8009f9ce80ff5dbe71dd71e203afe4e4c878d28). The immediate [license commit](https://github.com/Sebmaster/tr46.js/blob/3a6f29721e7063b9ffd421e461a54beae6170001/LICENSE.md) adds only the MIT text reproduced here. The untracked mappingTable.json matches all 8,179 records of [Unicode IDNA 8.0.0](https://www.unicode.org/Public/idna/8.0.0/IdnaMappingTable.txt) byte for byte after the upstream generator's conversion of ranges and hexadecimal mappings to compact decimal JSON. The data header copyright and [current Unicode notice](https://www.unicode.org/license.txt) are included separately.
- [client-only 0.0.1](https://registry.npmjs.org/client-only/-/client-only-0.0.1.tgz) declares MIT. All three files match [Next's vendored copy](https://github.com/vercel/next.js/tree/54b876b6b161b0ecda19562eb264bec637e60d6d/packages/next/src/compiled/client-only). The package points to React for homepage and issues but provides no gitHead, repository, holder or notice. Confirm the authoritative source and copyright with the publisher before redistributing this package. The React and Next notices identify their own projects only.

## Native redistribution review

The filenames and SHA-256 values below identify local files. The package snapshot contains the Sharp Apache license and libvips package README and versions.json. The library list matches the [upstream third-party notices](https://github.com/lovell/sharp-libvips/blob/2f980c03e4bdb18da89c4761bfd9828d6b4dd158/THIRD-PARTY-NOTICES.md) below their heading.

| Package and source | File | SHA-256 |
|---|---|---|
| [@img/sharp-linux-x64 0.35.6](https://github.com/lovell/sharp/tree/7fc8ce09e7ec0f57555ab6dec4f47a0a85a4dea7) | sharp-linux-x64-0.35.6.node | 17355ad40b4693e1a743b384211bb807309080d243fb59fd908fb92faab364ab |
| [@img/sharp-libvips-linux-x64 1.3.5](https://github.com/lovell/sharp-libvips/tree/2f980c03e4bdb18da89c4761bfd9828d6b4dd158) | libvips-cpp.so.8.18.8 | b0c697d2c03b0da57649e2243be4b2a42c7f35a28c7fc97dfda94b22c26869cc |

The hosted web notices document the local package snapshot. No transfer of a container image or native bundle is planned or verified in this review. The libvips binary package declares LGPL-3.0-or-later. Assess the constituents of any future transfer separately.

The [version pin](https://github.com/lovell/sharp-libvips/blob/2f980c03e4bdb18da89c4761bfd9828d6b4dd158/versions.properties#L25) selects libvips 8.18.8. The [Linux build recipe](https://github.com/lovell/sharp-libvips/blob/2f980c03e4bdb18da89c4761bfd9828d6b4dd158/build/posix.sh#L378-L403) applies a soversion patch for the SONAME and links the static libvips core into the shared libvips-cpp file. The local file’s `readelf -d` output lists no separate libvips dependency. Dynamic dependency lists cannot enumerate embedded code.

The [packaging step](https://github.com/lovell/sharp-libvips/blob/2f980c03e4bdb18da89c4761bfd9828d6b4dd158/build/posix.sh#L489-L500) downloads `THIRD-PARTY-NOTICES.md` from the moving `main` branch and includes it in the archive. The recipe commit alone cannot identify the bytes fetched during a particular build. A match with today’s file cannot establish complete coverage of a released binary.

### Only if transferring native artifacts

1. Record the actual release digest, binary hashes and target OS, architecture and libc. Inventory the image layers and both static and dynamic components.
2. Preserve the pinned source tarballs and checksums, build scripts, flags and patches, including the soversion patch and in-place build edits. Verify them against the release build records.
3. Collect the applicable license and copyright texts for every constituent. Keep the release-matched notice and its checksum with the artifact. Investigate missing notices or mismatches before transfer.
4. Review corresponding source and relinking requirements with counsel. No complete source bundle or reproducible native build was verified here.

## Historical assets

- **Site fonts.** Both Inter Tight files and all three Newsreader files match the corresponding @fontsource packages at 5.3.1, including their license texts. JetBrains Mono matches the [Google Fonts v24 file](https://fonts.gstatic.com/s/jetbrainsmono/v24/tDbv2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKwBNntkaToggR7BYRbKPxDcwg.woff2) and its [OFL](https://github.com/google/fonts/blob/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/ofl/jetbrainsmono/OFL.txt). These are byte matches, not records of the original downloads.
- **Logo and creative glyphs.** Commit 5a0135c contains the generated data. The generator uses an external directory without a historical dependency lock. [Glyph notices](../public/glyph-notices.txt) list matching Fontsource versions and weights. From integrity-checked package archives, compare the Latin normal WOFFs for each role against src/data/logo-fonts.generated.json. The audit used FontTools to read TrueType contours, expanded implied quadratic midpoints and compared paths and advances after scaling to 1,000 units, inverting Y and rounding as in scripts/logo-fonts.mjs. All 10,833 entries across 69 role/weight records matched. This does not prove original package versions or kerning provenance. Preserve the notices and review modified font naming and downstream delivery before exporting the dataset.
- **Imagery.** The 58 public/photos files have generation briefs in src/lib/templates/photos.ts. The 14 public/shots images appear in the template wall. See 545dc51, 71a7ad7 and subsequent revisions. The README montage (668f00f), design-directions.png (844bf10), prompt optimizer video and poster (45fe497), social card (scripts/og-image.tsx), app icons and separate plugin icon need original source or generation records, including rights to depicted material and any audio, before standalone reuse. File history alone cannot clear those rights.
- **Existing skills.** THIRD_PARTY.md records condensed skills. Individual source paths are in src/data/imported-skills.json. Verify each historical source revision and any additional notices before republishing the catalog. Optional motion links are reviewed separately in [the motion inventory](motion-review.md).
