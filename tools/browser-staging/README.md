# Browser-only staging receiver review

Local builder, receiver library and disposable integration tests only. No service, SSH command, repository
fetch, deployment or workflow is installed. The reviewed landing offers **Offline**
and separately identifies both earlier c2 desktop builds. Neither the backend, the
online landing, nor the optional online.route response is a public static file here.

## Which revision is eligible?

1. Static Void `fcd8aa918ebd93af439d7cf593bb3b7c949f53e6` provides the
   locked Unity snapshot, pinned 2.8.3 server and browser overlay.
2. Prototype Night `8376081fdd86fe2904bf2b0cea5d3047256b1585` is the
   exact reviewed game commit on c2. Its package lock pins the engine tree. The
   browser was tested with a patch-based review version; it is not a release.
3. This follow-up operator commit is **not the game revision**. Keep it on the
   receiver review line. Never present this tip, a patch fingerprint or a synthetic
   commit as main. A merge, squash, rebase or other main revision requires fresh
   source-to-artifact review and updated pins. Do not weaken the equality check.

Treat candidate.json as separately reviewed operator policy. Do not load it or
execute the receiver from an uploaded artifact. The pinned publication.json binds
the original source patches, web.json, module digest and both c2 download URLs,
sizes and hashes. The operator must independently attest the commit, engine tree and
build inputs: a manifest alone cannot establish who built it. Do not rewrite the
tested Web files to change their label.

The separated Unity 6000.3.30f1 export is pinned by the SHA-256 of its raw.sha256
(17 sorted relative paths), its 29-file assembled Web digest and the private
ACCEPTANCE.md receipt hash. Verify the receipt offline, never send it in the frame.
Both landing hashes come from the game commit’s landing generator. Keep the
Host/Join variant private until the separate online checks pass. The receiver
rechecks its bytes, route, gateway and module before switching the offline root.

## Rehearse

Python 3 standard library, local Git objects, absolute paths and a writable dedicated
scratch directory on the build disk. No remote needed. Run from the receiver checkout:

```sh
timeout 110 python3 -B tools/browser-staging/test_receiver.py \
  --engine "$ENGINE_CHECKOUT" --handoff "$PRIVATE_HANDOFF" \
  --previous "$C2_PROOF" --scratch "$DISPOSABLE_SCRATCH"
```

The handoff contains operator/{publication.json,web.json,gameplay.mjs,
prototype-night-staging.js,online.route,online-index.html} and static/versions/<game SHA>/.
The prior proof supplies bundle/{web,staging-manifest.json,Windows ZIP} and
linux/{Linux tar.gz}. Only the old c2 wrappers and main observations are simulated.
The test reads actual commit objects, matches every embedded engine file, checks
the pinned backend and gateway, uses real browser and desktop bytes and exercises
lock contention, intervening paired preparation, malformed frames, late main
changes, retry, rollback and replay. It never writes the supplied inputs.

## Browser build entry (operator review only)

The opt-in Servy command mirrors the existing main builder's source archive on
stdin, but emits the browser receiver's binary frame on stdout, **not** a paired
tarball. No installation or trigger is included. Treat the builder checkout,
candidate.json and publication.json as trusted operator files, not upload input.
Run with the existing Servy account and a clean environment. Never run scripts from
the archive on the host. The only eligible request is:

```sh
python3 -B tools/browser-staging/build_main.py staging refs/heads/main \
  8376081fdd86fe2904bf2b0cea5d3047256b1585 \
  fcd8aa918ebd93af439d7cf593bb3b7c949f53e6 "$ARCHIVE_SHA256" \
  < "$VERIFIED_ARCHIVE" > "$FRESH_PRIVATE_FRAME"
```

The operator must first resolve authenticated Prototype Night main independently,
require this exact game SHA and verify the archive digest. Literal arguments are
not evidence of main. Pin the engine independently. The command checks both local
Git objects (not checkout files), uses builder-v1's lock, source guard, editor
version and isolated Unity recipe, inserting the staging channel exactly once.
It matches all Unity input blobs and the complete embedded package to the two
commits, and assembles the overlay in a second networkless sandbox with pinned
SDK dependencies. Keep the archive and its credentials separate. A busy lock
returns 75; discard any output on nonzero exit. No fallthrough to other modes.

The installed recipe expects existing license sockets. The isolated acceptance
used an existing entitlement mounted read-only. Recheck licensing before any new
editor invocation; do not change sign-in or assume an identical rebuild.
Only byte-identical raw and assembled Web exports and both exact landing pages pass. A fresh Unity build may differ. In that
case stop and review a new immutable candidate; never substitute old bytes or
repin automatically. Send only the successful frame to Receiver.prepare, not
the Web/Windows/Linux dispatcher. The trusted receiver uses the separate operator
handoff whose publication and Web manifest hashes match this review. Re-resolve
main after preparation and before Receiver.activate. Neither the builder nor the
receiver test authorizes a live switch.

To exercise the same entry locally **without Unity**, use a clean existing
pre-overlay Unity export for UNITY_OUTPUT and a fresh FRAME path on the scratch
disk. This test substitutes only the licensed editor invocation, checks its recipe
and stages a clean archive from the pinned commit. Rejected inputs deliberately
produce stderr diagnostics, including the source guard's digest error.

```sh
timeout 90 python3 -B tools/browser-staging/test_builder.py \
  --unity-output "$UNITY_OUTPUT" --scratch "$DISPOSABLE_SCRATCH" --frame "$FRAME"
timeout 110 python3 -B tools/browser-staging/test_receiver.py \
  --engine "$ENGINE_CHECKOUT" --handoff "$PRIVATE_HANDOFF" \
  --previous "$C2_PROOF" --scratch "$DISPOSABLE_SCRATCH" --browser-frame "$FRAME"
```

## Staging integration boundary

- Existing main polling triggers paired builds, not this code. The reviewed
  builder-v1 expects 13 locked files; this package has 25. Its default build also
  omits `-prototypeNightChannel staging` and the overlay step. Do not switch main
  expecting browser multiplayer to deploy. Only select this separate command for
  the explicitly approved browser candidate. Keep the original paired build-one,
  normal Web/Windows/Linux path and immutable desktop downloads unchanged. No tag,
  branch push or release triggers this code. Production stays release-only and held.
- Operator serializes across prepare/activate. In this local model resolve()
  independently returns (repository, refs/heads/main, full SHA). In a split host
  implementation re-resolve through the trusted operator after transfer and
  immediately before activation. Never trust a sender-supplied ref or put source
  credentials on the receiver. Bound the transport duration. Only the trusted
  staging dispatcher can select a fixed root and operator metadata.
- Prepare receives sorted relative names from the pinned list, **not** the wire:
  29 game files and the offline index. Frame each as an unsigned eight-byte
  big-endian length then bytes, 64 MiB total, exact EOF. Private preparation never
  changes the public pointer. Use the existing root/.publish.lock inode and
  owner-only sibling <root>-state on the same filesystem. Observe the paired
  .pn-pending-v1 digest; never replace its state. Keep that directory outside
  HTTP and deny dotfiles at ingress. The receipt is a compare-and-swap guard,
  not authentication. The current root must match the enrolled c2 redirect.
- Activation rechecks pending state, exact main, old downloads and artifact bytes,
  installs the immutable version then atomically replaces the root redirect.
  Only an identical installed version may be reused. An interrupted switch can
  leave an unselected version. This is a one-candidate transition, not a general
  durable deployment coordinator. Verify real baseline, lock ownership, access
  permissions, restart recovery and anonymous downloads before any live use.
- Online remains separately gated: dedicated staging origin, isolated DB signer,
  exact gameplay upgrade and bodyless identity POST only. Verify HTTP/1.1
  preserves the SDK's exact invalid-identity reason; HTTP/2 equivalence is not
  proven. No authorization, body or query logging. Review browser storage policy.
- Rollback is manually authorized only. Disable ingress and drain clients first.
  Under the same lock rollback requires the exact active candidate, verifies c2,
  redirects back with an advanced generation and leaves both immutable versions
  and the Linux sibling in place. Never restore a previous ticket or reset the
  generation. If another publication has won, stop and review its state.
