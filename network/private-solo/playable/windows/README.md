# Windows x64 lease — private source, not registered

Only an explicitly enabled Electron 45.7.0 packaged main can call `claimWindows`.
Never resolve the helper from PATH. Both `lease-win.exe` and
`spacetimedb-standalone.exe` (2.8.3) belong in resources/private-solo.
No CLI, publisher grants, database selection or network authority in the helper.
It inherits only a private working directory and control pipes. The database
does not inherit those handles. Electron retains both SDK roles.

The shared session owns suspend/receipt, sealed commit and connection drain.
On normal close the lease then sends STOP. The helper holds the CreateProcess
handle, enforces kill-on-job-close, checks listener PID + creation stamp and
the accepted reverse tuple before the transport can send headers. It requests
Ctrl+C only on the child's isolated console with exactly two members, waits
for exit code zero and requires IPv4 and IPv6 listener vacancy. STOPPED alone
is insufficient: main must also see clean helper exit. An interrupted lease
is not a successful save. No fallback to the legacy anonymous supervisor.

## Remaining native dependency (do not enable yet)

Supply a trusted **main-only** Windows profileStore.reserve(profile, mode, helper)
port, never from preload. It must hold an exclusive per-run lock and deny
write/delete on the helper and protected ancestors through unlock. Require
fixed local disk, current-user-only protected DACL, reject reparse points and
unexpected hard links. Return a slot rooted at private-gameplay-v1 with
current/unlock, blob, stage and atomic compare-and-replace commit for sealed
buffers as in the portable contract. Reopen must reject missing/partial state.
openSigner(store, context) must use the same OS vault, bind the signer to that
context and provide the fixed in-use/signer.pem and in-use/public.pem only for
startup, with protected, crash-bounded lifetime. clear() must confirm removal.
No POSIX chmod approximation, normal saves or plaintext fallback. This store
is not implemented here. Absence blocks the provider before any spawn.

[Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage)
on Windows uses DPAPI, not isolation from other programs running as the
same user. This targets the pinned synchronous API, not Electron 46+.
[GetExtendedTcpTable](https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-getextendedtcptable)
and [owner-module rows](https://learn.microsoft.com/en-us/windows/win32/api/tcpmib/ns-tcpmib-mib_tcprow_owner_module)
must supply usable Win64 ownership evidence as a normal user. Missing,
zero or changing listener timestamps and failed queries are not accepted.

## Reproduce without running Windows or a database

From this directory with Go 1.22.2, set OUT to a fresh absolute scratch path;
use the existing strict TypeScript compile into OUT and copy playable/ there
so developer-main.js is adjacent to playable/. No module downloads.

```sh
export GOENV=off GOTOOLCHAIN=local GOWORK=off GOPROXY=off GOSUMDB=off CGO_ENABLED=0
go test -count=1 .
GOOS=windows GOARCH=amd64 go vet .
GOOS=windows GOARCH=amd64 go build -trimpath -buildvcs=false -ldflags=-H=windowsgui -o "$OUT/lease-win.exe" .
sha256sum "$OUT/lease-win.exe"
node "$OUT/playable/windows/provider.test.cjs" "$OUT/lease-win.exe"
```

The test reads PE bytes; all native responses, storage and process events are
fixtures. Do not repin an unexpected digest to make a test pass.

## Independent native evidence required

On a separately authorized Windows x64 host only, with the reviewed store,
standard policies and a disposable non-admin account: independently hash the
images, confirm x64 VC imports and the safeStorage round-trip across two
main processes. Verify exclusive lock, protected paths and signer cleanup.
Use Get-NetTCPConnection and Get-Process to independently correlate only
127.0.0.1:3000, the reversed ephemeral peer, PID, start time and executable.
Check busy-port refusal, denied query and second instance without granting
privileges. Confirm suspended generation, drain, clean console stop, no
listener/child, then reopen once without republish and check the same
position and equipment. Record only counts, hashes and status; never vault
data, command environment or grants. Stop if device policy denies execution.
