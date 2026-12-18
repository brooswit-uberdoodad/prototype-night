# Private build stamp (metadata only)

Use the pinned engine from staging/static-void-package.lock.json and a clean disposable game tree. No fetch, deployment, publication credentials, or version allocation here. The operator supplies a trusted observation outside the game tree, independently rechecked against the actual archived source. This tool validates shape and consistency, not Git ancestry or authenticity.

- Main observation: `{"project":"prototype-night","kind":"main","ref":"refs/heads/main","sourceCommit":"<40 lowercase hex>","ordinal":7}`. Persist an increasing positive safe integer for each NEW build; a retry of the identical candidate reuses its ordinal.
- Stable candidate: `{"project":"prototype-night","kind":"stable-candidate","ref":"refs/tags/v0.1.0","sourceCommit":"<commit>","resolvedCommit":"<same independently resolved commit>"}`. Exact game base only. A private version check, not permission to issue a tag, promote or rebuild. A separate release gate must require a published stable release, verify the tested artifact and promote unchanged bytes. Never turn an existing main prerelease into a stable binary by relabeling it.

Private invocation from game root (use new output paths; run only the metadata command for the desired target):
```bash
set -euo pipefail
set -C
stamp() { node tools/private-version.mjs "$engine" "$observation" "$@"; }
stamp manifest > "$out/identity.json"
version=$(stamp unity "$out/identity.json")
test -n "$version"
# Only during a separately authorized isolated Unity export: pass
# PROTOTYPE_NIGHT_PRIVATE_VERSION="$version" to the existing build-web.sh
# inside the build boundary. Do not inherit ambient environment or change mode.
# Use the existing assemble-browser.mjs output (web.json and game/) below.
stamp browser "$out/identity.json" "$assembled" > "$assembled/index.html"
# For a private test wrapper with main.cjs; this is only package metadata.
stamp "$target" "$out/identity.json" "$assembled" > "$out/package.json"
```

The outer index is a private Play-only page. Desktop target is exactly win32-x64, linux-x64, darwin-arm64 or darwin-x64. No generated metadata establishes that a binary exists. Require reviewed wrappers, archive digests, admission and separate native OS metadata checks before listing any target. Do not replace existing package profiles, legacy links or the staging validator.

The Unity label uses Application.version in the bootstrap OnGUI, independent of menu or session state. Only a stamped build defines PROTOTYPE_NIGHT_BUILD_LABEL. The post-build check reads, never edits, Unity's productVersion. Keep a trusted build receipt binding source, manifest, compiler settings and final Web digest: a page or version alone cannot attest what was compiled.

Offline regression: `node tools/test-private-version.mjs ENGINE LAN4_WEB_JSON`. Uses only the pinned LAN.4 path list and fresh synthetic bytes; set TMPDIR to private scratch. No editor, native app or network.

## Private download comparison (no links)

Run `stamp check-downloads "$out/identity.json" "$assembled" MATRIX REVIEW REVIEW_SHA256` after the Play-only page is assembled. Use a private, immutable input directory. The matrix contains product, sourceCommit, version, webDigest, identitySha256 and downloads (one proposed row per available target, archive beside matrix). Historical preview lists are separate, never candidates by default.

Supply the SHA-256 of a separately reviewed receipt from outside the candidate. Its browser record binds those five fields to the measured Unity version. Each archives record binds the exact proposed row to the reviewed target, sourceCommit, identitySha256, webDigest, unityVersion and packageVersion. See `test-check-downloads.mjs` for the exact shapes. Archive bytes, name, URL, verified signing, native acceptance and Mac notarization must agree. The checker compares these attestations; it cannot verify signatures, establish that the reviewer is trusted, or perform native testing. Missing evidence cannot establish availability. Even a match produces no link or publication authority.

Offline regression: `node tools/test-check-downloads.mjs ENGINE PRIVATE_VERSION_WEB_FIXTURE [EARLIER_MATRIX ...]`. Uses the pinned private Web fixture and inert desktop files in private TMPDIR.
