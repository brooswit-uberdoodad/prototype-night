#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
manifest="$project_root/Packages/manifest.json"
package="$project_root/Packages/com.brooswit.staticvoid/package.json"
lock="$project_root/staging/static-void-package.lock.json"

test -f "$manifest"
test -f "$package"
test -f "$lock"
node - "$manifest" "$package" "$lock" <<'NODE'
const fs = require('fs')
const crypto = require('crypto')
const path = require('path')
const [manifestPath, packagePath, lockPath] = process.argv.slice(2)
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
if (manifest.dependencies['com.brooswit.staticvoid']) throw new Error('manifest must use the embedded package')
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'))
if (pkg.name !== 'com.brooswit.staticvoid') throw new Error('package name mismatch')
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
for (const entry of lock.files) {
  const file = path.join(path.dirname(lockPath), '..', entry.path)
  const actual = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  if (actual !== entry.sha256) throw new Error(`package hash mismatch: ${entry.path}`)
}
console.log(`embedded package ok: ${pkg.name}@${pkg.version}; ${lock.files.length} locked files`)
NODE
