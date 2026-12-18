# Public staging cutover and rollback

Checklist for moving `prototype-night-staging.brooswit.nexus` from the old Servy
publisher to the CI deploy that Ship already runs privately. It only describes steps.
Nothing in this file changes routing, secrets or the old publisher.

## What the repos say today

- `.github/workflows/ship.yml` calls Static Void `game.yml` with
  `staging-check: private`. Every push to main deploys through the receiver
  (`ci/deploy/receiver/static-void-receive`) and checks on the server itself
  (`ship.sh verify`).
- The CI receiver publishes to the database named in its root-owned account file
  (`/etc/static-void/accounts/<account>.env`). Ship's log says
  `Deployed <sha> to prototype-night-ci-staging`, so that database is
  `prototype-night-ci-staging`. Each build's `game/online.route` names it.
- The old publisher (Servy main polling, builder-v1 paired builds) serves the public
  host and uses the database `prototype-night-staging`
  (`tools/browser-staging/publication.json`).
- The public check `ci/deploy/check.sh SITE [DATABASE]` defaults the database to
  the first label of the host, `prototype-night-staging`.

## Guard finding

Switching `staging-check` and `DEPLOY_CHECK` to `public` after the route change
would fail every push to main: `check.sh` would expect
`/v1/database/prototype-night-staging/subscribe`, but `online.route` says
`prototype-night-ci-staging`. The deploy itself would still land; only the check
fails. Three ways to fix it, pick one before switching to public:

1. Add a `staging-database` input to `game.yml` and pass it as `check.sh`'s
   second argument; set it to `prototype-night-ci-staging` in `ship.yml`.
2. Keep `private` after the cutover. Ship still verifies the build on the server,
   and the public route is checked separately with the database named explicitly:
   `check.sh prototype-night-staging.brooswit.nexus prototype-night-ci-staging`.
3. Rename the receiver's database to `prototype-night-staging` (fresh root and
   database first, since `install.sh` refuses an existing web root).

The guard needs both sides to agree. If only one of the `DEPLOY_CHECK` variable or
`ship.yml` changes, staging stops at "Check staging settings" before connecting.
Change the variable first, then merge the `ship.yml` change, so that the merge's
own Ship run is the first public check.

## One-time routing (server side, done once)

1. Confirm the latest Ship run on main passed staging (private) and note its SHA.
2. Save the public host's whole current virtual-host config (web root, identity
   route and database routes) as one unit, and note the build it serves and the old
   publisher's timer state, for rollback.
3. Pause the old publisher's main polling, so it can't overwrite the route.
4. Point the public host's web root at the CI receiver's `WEB_ROOT`.
5. Route `/v1/database/prototype-night-ci-staging/*` and `/v1/identity/*` on the
   public host to the SpacetimeDB server the receiver publishes to. Leave the old
   `prototype-night-staging` route in place until the end of the soak.
6. From outside: the landing page names `/versions/<sha>/game/`, that build
   loads, Host and Join work with two clients, and a move is confirmed.
7. Apply the guard fix you chose above, if any.

The old database's players and world do not carry over: the CI site has its own.

## Future automatic deploys (no manual steps)

- Every push to main: Ship builds, smokes, deploys a new `versions/<sha>` and swaps
  the landing page atomically, then checks it. The receiver keeps the newest `KEEP`
  builds.
- A published GitHub release: production deploys the same way. Production's check
  defaults to public and has the same database-name rule: with `check.sh`'s default
  it expects a database named `prototype-night`.
- The old publisher stays paused. Retire it only after a soak, by separate decision.

## Rollback

1. Restore the virtual-host config saved in one-time step 2 as one unit: web root,
   identity route and database routes together. Restoring only the web root can leave
   the old build asking the new server for identity while its database routes point
   at the old one. Its builds and its `prototype-night-staging` database were left in
   place, so nothing needs rebuilding.
2. If the guard was switched to `public`, set `DEPLOY_CHECK` back to `private` and
   revert the `ship.yml` change. CI then keeps deploying to its own root without
   touching the public host.
3. Check the public landing page serves the old build's SHA, and a fresh Host and
   Join works with a server-confirmed move.
4. Only then resume the old publisher's main polling.

No repo change is needed to roll back unless the guard was switched.
