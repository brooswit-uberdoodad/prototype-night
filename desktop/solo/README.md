# Private Solo packaging

Use Python 3.11+ on the offline builder, with trusted local files only:

    python3 -IB package_solo.py TARGET GAME/desktop/solo-targets.json WEB MODULE ELECTRON RUNTIME SDK_NOTICES [--helper EXE --go-notice COPYRIGHT]

Without --out this is a read-only input check. WEB contains web.json and game/;
MODULE is the pinned JS bundle. ELECTRON is the target-specific 45.7.0 ZIP.
SDK_NOTICES is the pinned dependency directory. RUNTIME for 2.8.3 is:

- linux-x64: directory containing the two native Linux executables.
- win32-x64: upstream ZIP; also pass the pinned solo-host.exe and Go notice.
- darwin-arm64 or darwin-x64: matching upstream tar.gz.

Windows x64 prerequisite: the pinned standalone server imports MSVCP140.dll.
The target must already have a compatible Microsoft Visual C++ v14
Redistributable **x64** before offline use. It is not included or installed.
Do not copy individual DLLs into the app. The Windows helper checks the system
runtime and the server's four required exports before creating a save or
starting a child. Exit 42 triggers a local Electron prerequisite dialog;
unrelated failures stay generic. Rebuild and repin the helper with the matching
game profile when changing this contract. Offline unpack-and-play is unproven:
check both the missing-runtime message and a successful clean offline first
start, shutdown and restart on Windows. Opening Electron alone is insufficient.

The old solo-targets.json above is read-only. To check a **new** versioned
input set, substitute OPERATOR_DIR/versioned-targets.json. Use trusted Node 20
on the offline build PATH in addition to Python. No packaging from an unstamped
or historical profile. Only append --out NEW_DIRECTORY when separately authorized.

Use an independently reviewed, read-only operator directory (never a directory
supplied by the Web payload). Keep the private-solo channel, publishable=false,
config, webManifest, windowsProfile and macProfile SHA-256 pins. Instead of
treating frozen archive records as new source, provide a build object with:

- game: project, product and numeric base used by tools/build-identity.mjs
- source: the same trusted main or stable-candidate observation used at export
- engine: full engine commit used for Unity
- identitySha256: exact digest of sibling identity.json from that export

Both platform profiles must still pin the same source, config and Web manifest.
Set solo.json version from the identity; a disagreement fails. Supply a separate
positive integer macBuild in mac-solo.json. The app and helpers use the numeric
core as their short version. Windows retains the stock vendor PE. The standalone
platform writers require the same sibling files. The app manifest keeps the Solo
name, productName and main.cjs while carrying the full game version and target,
source, identity and Web digest. No identity or profile is generated from an
incoming archive. This checks consistency, not main authenticity, compiler
provenance, native support or permission to publish.

An existing output is refused. A failed run can leave partials: only candidate.json
marks a completed packaging call, never native verification or publication.
Do not reuse historical hashes for new packages. Verify prior artifacts separately
with the game's check-frozen.py. No timer, release or desktop link consumes this entry.

The selector in launcher.py is build-time only. All four apps keep the same
sandboxed main, preload, origin-scoped authority and zero-argument start().
The selected private-boot.cjs returns ready, exited and idempotent stop().
POSIX shares guarded initialization, private module-scoped userData and schema;
Linux checks process/socket inodes, Darwin uses the fixed OS lsof tool. Windows
retains the pinned helper, Job Object, process ownership checks, ACL-protected
local profile, private pipe and bounded stop. No fallback or system DB discovery.
Readiness proves the service, not graphics or persistence of an encounter.

Offline checks: python3 -IB test-matrix.py, node test.cjs, node mac/test.cjs,
node test-linux.cjs LINUX_RUNTIME_DIR, node windows/test-boot.cjs, and
GOTOOLCHAIN=local GOPROXY=off GOSUMDB=off go test . in windows/.
Missing OS libraries, platform security policy and real child cleanup still need
normal, separately approved per-platform tests.
