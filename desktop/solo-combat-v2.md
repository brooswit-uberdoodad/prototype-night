# Private paired build: Solo 0.1.0-solo.2

Source review only. `solo-combat-v2.json` is an operator-reviewed expectation,
not a receipt generator. The independent operator pin for this pending file is
`7ba17ae17979d7119ebb0bcea0eb946ab4c48b9815faef9414c715bd98126afa`.
Never take the pin or the tools from an artifact, read it from an adjacent checksum,
or fill it from a directory under test. The private packaging tool revision is
separate from the source revisions below. Never edit the historical profiles.
No signing, publication, main attestation, redistribution approval or save migration.

## Source check (no output)

Use a trusted local tool checkout containing `desktop/solo/active_solo.py`.
E and G name the two canonical local Git repositories; TOOL is the absolute
path to that script, PROFILE the absolute path to the reviewed JSON, and MODULE
the already verified Knight SDK bundle (SHA-256 `82c2a5e79ba3c477572a6207279676da84034f81c057a01f5f8d76e5eca15877`).
Run offline; all paths are local.

```bash
python3 -IB "$TOOL" --pin 7ba17ae17979d7119ebb0bcea0eb946ab4c48b9815faef9414c715bd98126afa "$PROFILE" "$E" "$G" "$MODULE" --sources-only
```

## Later, only after private build approval

1. Use clean Git archives, not the tool worktrees. Export engine
   `c68c9985883766ff0972793443be1c562d33c2a0` to ENGINE_SRC. Export game
   `917c626e9a0e903383a8321a1e82e9c652aaf2e6` twice, selecting Assets, Packages,
   ProjectSettings and tools/build-web.sh into separate pristine src directories.
   Recheck the lock, package tree and raw inputs. No environment or output reuse.
2. Use the reviewed networkless Unity 6000.3.30f1 batch sandbox per export
   (existing read-only entitlement, short isolated TMPDIR, separate UPM caches).
   Run these **inside separate sandboxes** with fresh /work mounts:
   ```bash
   PROTOTYPE_NIGHT_CHANNEL=staging PROTOTYPE_NIGHT_WEB_OUTPUT=/work/out bash /work/src/tools/build-web.sh
   PROTOTYPE_NIGHT_CHANNEL=private-solo PROTOTYPE_NIGHT_WEB_OUTPUT=/work/out bash /work/src/tools/build-web.sh
   ```
   Here staging is a compiler choice, not deployment. Record logs, source hashes,
   and check compiler response files for the exact mutually exclusive defines.
   Only the private Solo export can enter a desktop package.
3. In the offline assembly environment use a new PAIR directory and the pinned
   SDK 2.8.3 / TypeScript 5.6.3 node_modules as STATIC_VOID_SDK_ROOT.
   ```bash
   node "$ENGINE_SRC/tools/build-network-overlay.mjs" "$PAIR/overlay"
   node "$ENGINE_SRC/tools/assemble-browser.mjs" "$BROWSER_OUT" "$PAIR/overlay" "$PAIR/browser"
   node "$ENGINE_SRC/tools/assemble-browser.mjs" "$SOLO_OUT" "$PAIR/overlay" "$PAIR/private-solo"
   ```
4. In the separate offline Windows cross-build sandbox, fresh caches, Go 1.22.2:
   ```bash
   cd "$ENGINE_SRC/desktop/solo/windows"
   GOENV=off GOTOOLCHAIN=local GOPROXY=off GOSUMDB=off CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -buildvcs=false -trimpath -ldflags="-s -w -buildid= -X main.database=prototype-night-solo -X main.modulePin=82c2a5e79ba3c477572a6207279676da84034f81c057a01f5f8d76e5eca15877" -o "$PAIR/solo-host.exe" .
   ```
   Require the pinned diagnostic code and link arguments. The previous helper is
   bound to another module. An embedded-string check is not build provenance.
5. **Stop for independent review.** Verify both clean build receipts, channel,
   compiler flags, full exact asset lists, overlay and per-file hashes, canonical
   digest, module provenance, and reproducible helper hash. Record the two
   web.json SHA-256 values, two payload digests and helper hash in a separately
   reviewed revision, replacing only the five nulls. An operator must supply the
   new JSON SHA-256 out of band. Never use the pending pin as a completed receipt.
6. From the trusted offline packager run for each target, first without --out:
   ```bash
   python3 -IB "$TOOL" --pin "$REVIEWED_PIN" "$PROFILE" "$E" "$G" "$MODULE" --inputs "$PAIR" --target "$TARGET" --electron "$ELECTRON" --runtime "$DB" --notices "$STATIC_VOID_SDK_ROOT" "${EXTRA[@]}"
   ```
   Use the existing pinned Electron 45.7.0 ZIP and matching 2.8.3 DB inputs:
   linux-x64 directory, win32-x64 ZIP, darwin-arm64 and darwin-x64 tarballs.
   EXTRA=() except Windows: EXTRA=(--go-notice "$GO_NOTICE"). Only on further
   authorization after all preflights pass, append --out with a new per-target
   directory. Independently verify all candidate.json hashes and inventories.
   Partial output is not a candidate. Native first-run and restart remain separate;
   a changed module chooses a new database, not encounter save continuity.
