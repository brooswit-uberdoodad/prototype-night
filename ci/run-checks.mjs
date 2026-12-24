// node ci/run-checks.mjs LIST FOLDER: the checks of ci/build-server.sh, three at a time.
// LIST has them as check() there writes them, each value ended by a NUL: how many values
// follow, about how many seconds the check takes, then its command. The longest start first;
// a wrong number of seconds only costs time.
//   - Each check has a process group, a TMPDIR and a log in FOLDER of its own. A log is
//     printed whole when its check ends, with its name, time and result.
//   - Only exit code 0 passes. The first that ends any other way (another code, a signal, a
//     command that can't start) stops the rest and fails the run, as `set -e` did when they
//     ran one after another. So does a list that is empty, cut short or has a check twice.
import {spawn} from 'node:child_process'
import {closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import path from 'node:path'

// GitHub's public Linux runners have 4 cores and 16 GB. towns.test.cjs has a second process
// of its own for most of its time, and is about as long as all the rest three at a time.
const AT_ONCE = Math.max(2, Math.min(3, availableParallelism() - 1))

const say = text => { let left = Buffer.from(text + '\n'); while (left.length) try { left = left.subarray(writeSync(1, left)) } catch (e) { if (e.code !== 'EAGAIN') throw e } }
const [, , list, folder] = process.argv
if (!list || !folder) { console.error('usage: node ci/run-checks.mjs LIST FOLDER'); process.exit(2) }

const values = readFileSync(list, 'utf8').split('\0'), checks = []
if (values.pop() !== '') throw Error('the list of checks is cut short')
while (values.length) {
  const count = Number(values.shift()), [seconds, ...command] = values.splice(0, count)
  if (!(count >= 2) || command.length !== count - 1 || !/^\d+$/.test(seconds)) throw Error('the list of checks is cut short or has no seconds: ' + [seconds, ...command].join(' '))
  const file = command.find(word => /\.test\.[cm]?js$/.test(word)) ?? command[0]
  checks.push({name: file.split('/').slice(-2).join('/'), seconds: Number(seconds), command})
}
if (!checks.length) throw Error('there are no checks to run')
const twice = checks.find((c, i) => checks.findIndex(o => o.command.join('\0') === c.command.join('\0')) !== i)
if (twice) throw Error(twice.name + ' is on the list twice')

mkdirSync(folder, {recursive: true})
const waiting = [...checks].sort((a, b) => b.seconds - a.seconds), running = new Set(), passed = [], began = Date.now()
const since = from => ((Date.now() - from) / 1000).toFixed(1) + ' s'
// The whole group: a check may have processes of its own.
const kill = check => { if (check.child.pid) try { process.kill(-check.child.pid, 'SIGKILL') } catch (e) { if (e.code !== 'ESRCH') throw e } }
const names = of => [...of].map(c => c.name).join(', ') || 'none'

function start(check) {
  check.home = mkdtempSync(path.join(path.resolve(folder), 'check-'))
  check.log = path.join(check.home, 'log')
  const temporary = path.join(check.home, 'tmp'), log = openSync(check.log, 'a')
  mkdirSync(temporary)
  say(`---- ${check.name} starts`)
  check.from = Date.now()
  running.add(check)
  check.child = spawn(check.command[0], check.command.slice(1), {detached: true, stdio: ['ignore', log, log], env: {...process.env, TMPDIR: temporary}})
  closeSync(log)
  check.child.once('error', error => ended(check, 'could not start: ' + error.message))
  check.child.once('exit', (code, signal) => ended(check, code === 0 ? '' : signal ? 'killed by ' + signal : 'exit code ' + code))
}

function ended(check, wrong) {
  if (!running.delete(check)) return
  kill(check)
  check.took = Date.now() - check.from
  const said = readFileSync(check.log, 'utf8').trimEnd()
  say(`==== ${check.name}: ${wrong ? 'FAILED, ' + wrong : 'passed'}, after ${since(check.from)}${said ? '\n' + said : ', and said nothing'}`)
  if (wrong) {
    for (const other of running) {
      kill(other)
      say(`==== ${other.name}: stopped after ${since(other.from)}, no result. Its log so far:\n${readFileSync(other.log, 'utf8').trimEnd()}`)
    }
    say(`FAIL ${check.name}: ${wrong}. ${passed.length} of ${checks.length} checks passed. Stopped: ${names(running)}. Not started: ${names(waiting)}.`)
    process.exit(1)
  }
  passed.push(check)
  rmSync(check.home, {recursive: true, force: true})
  next()
}

function next() {
  while (running.size < AT_ONCE && waiting.length) start(waiting.shift())
  if (running.size) return
  if (passed.length !== checks.length) throw Error(`only ${passed.length} of ${checks.length} checks passed`)
  say(`PASS all ${checks.length} checks in ${since(began)}, ${AT_ONCE} at a time; one after another they take ${(checks.reduce((sum, c) => sum + c.took, 0) / 1000).toFixed(0)} s`)
  finished = true
}

// Node ends by itself with code 0 when nothing is left to wait for: that alone is no pass.
let finished = false
process.on('exit', code => { if (!code && !finished) { say('FAIL the checks ended with no result'); process.exitCode = 1 } })
// A cancelled job takes the checks with it.
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(signal, () => { for (const check of running) kill(check); process.exit(code) })
process.on('uncaughtException', error => { console.error(error); for (const check of running) if (check.child) kill(check); process.exit(1) })
next()
