// node ci/run-checks.test.mjs: ci/run-checks.mjs passes a list only when every check on it
// passed, and says so of each. About two seconds, with made-up checks.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const home = mkdtempSync(path.join(tmpdir(), 'run-checks-')), runner = fileURLToPath(new URL('run-checks.mjs', import.meta.url))
const js = (seconds, code, name) => [seconds, 'node', '-e', code, name + '.test.cjs']
const text = checks => checks.map(check => [check.length, ...check].join('\0') + '\0').join('')
let lists = 0
const run = list => {
  const file = path.join(home, 'list' + ++lists)
  if (list !== undefined) writeFileSync(file, typeof list === 'string' ? list : text(list))
  const {status, signal, stdout, stderr} = spawnSync('node', [runner, file, file + '.running'], {encoding: 'utf8'})
  assert.equal(signal, null)
  return {status, out: stdout + stderr}
}
const at = name => path.join(home, name)

try {
  // All of them pass: each log is there whole, both its streams, under its own name.
  const note = name => `const fs = require('fs'); fs.appendFileSync(${JSON.stringify(at('order'))}, '${name} ' + require('os').tmpdir() + '\\n'); console.log('${name} out'); console.error('${name} err')`
  // Writes more than a pipe holds and ends at once: nothing of it is lost.
  const long = `process.stdout.write('x'.repeat(300000) + ' the end\\n')`
  // Counts how many run beside it.
  const beside = name => `const fs = require('fs'), dir = ${JSON.stringify(at('beside-'))}; fs.writeFileSync(dir + '${name}', ''); setTimeout(() => { console.log('beside ' + fs.readdirSync(${JSON.stringify(home)}).filter(f => f.startsWith('beside-')).length); fs.rmSync(dir + '${name}') }, 200)`
  const good = run([js(1, note('short'), 'short'), js(2, long, 'long'), js(30, note('longest'), 'longest'), ...['a', 'b', 'c', 'd', 'e'].map(n => js(5, beside(n), n))])
  assert.equal(good.status, 0, good.out)
  assert.match(good.out, /PASS all 8 checks/)
  for (const name of ['short', 'long', 'longest', 'a', 'b', 'c', 'd', 'e']) assert.match(good.out, new RegExp(`==== ${name}\\.test\\.cjs: passed, after [\\d.]+ s`))
  assert.match(good.out, /==== short\.test\.cjs: passed, after [\d.]+ s\nshort out\nshort err\n/)
  assert.ok(good.out.includes('x'.repeat(300000) + ' the end\n'), 'a log is cut short')
  assert.ok(good.out.indexOf('longest.test.cjs starts') < good.out.indexOf('a.test.cjs starts') && good.out.indexOf('a.test.cjs starts') < good.out.indexOf('short.test.cjs starts'), 'the longest starts first')
  const most = Math.max(...[...good.out.matchAll(/^beside (\d+)$/gm)].map(m => Number(m[1])))
  assert.ok(most >= 1 && most <= 3, most + ' at a time')
  const [one, two] = readFileSync(at('order'), 'utf8').trim().split('\n').map(line => line.split(' ')[1])
  assert.ok(one !== two && one.startsWith(home) && !existsSync(one) && !existsSync(two), 'each has a folder of its own, gone after it')

  // Every way to fail ends the run, whatever passed before, and names the check.
  const pass = js(9, '', 'fine')
  const fails = {
    'exit code 1': js(1, `console.error('why'); require('assert').equal(1, 2)`, 'bad'),
    'exit code 7': js(1, 'process.exit(7)', 'bad'),
    'killed by SIGABRT': js(1, 'process.abort()', 'bad'),
    'killed by SIGKILL': js(1, `process.kill(process.pid, 'SIGKILL')`, 'bad'),
    'killed by SIGTERM': js(1, `process.kill(process.pid, 'SIGTERM'); setTimeout(() => {}, 5000)`, 'bad'),
  }
  for (const [why, check] of Object.entries(fails)) {
    const {status, out} = run([pass, check])
    assert.equal(status, 1, out)
    assert.match(out, new RegExp(`FAIL bad\\.test\\.cjs: ${why}\\. `))
    assert.doesNotMatch(out, /PASS all/)
  }
  assert.match(run([fails['exit code 1']]).out, /==== bad\.test\.cjs: FAILED, exit code 1, after [\d.]+ s\nwhy\n/)
  const gone = run([pass, [1, 'node', at('gone.test.cjs')]])
  assert.equal(gone.status, 1); assert.match(gone.out, /FAIL run-checks-\w+\/gone\.test\.cjs: exit code 1/)
  const command = run([[1, at('no-such-command')]])
  assert.equal(command.status, 1); assert.match(command.out, /could not start/)

  // A failure stops the others at once, their own processes with them, and starts no more.
  const child = `setTimeout(() => require('fs').writeFileSync(${JSON.stringify(at('outlived'))}, ''), 1500)`
  const slow = js(20, `require('child_process').spawn('node', ['-e', ${JSON.stringify(child)}]); console.log('begun'); setTimeout(() => {}, 60000)`, 'slow')
  const began = Date.now(), stop = run([slow, js(9, `setTimeout(() => process.exit(3), 300)`, 'bad'), js(8, `setTimeout(() => {}, 60000)`, 'slow2'), js(1, note('late'), 'late')])
  assert.equal(stop.status, 1); assert.ok(Date.now() - began < 20000)
  assert.match(stop.out, /slow\.test\.cjs: stopped after [\d.]+ s, no result\. Its log so far:\nbegun\n/)
  assert.match(stop.out, /Not started: .*late\.test\.cjs/)
  await new Promise(done => setTimeout(done, Math.max(0, began + 2200 - Date.now())))
  assert.ok(!existsSync(at('outlived')), 'a stopped check has a process left')

  // A list that isn't whole is no pass.
  for (const [list, why] of [['', /no checks/], [undefined, /ENOENT/], [text([pass]).slice(0, -1), /cut short/], [text([pass]) + '4\0' + '1\0node\0', /cut short/], [text([['soon', 'node', '-e', '']]), /cut short or has no seconds/], [[pass, js(3, '', 'fine')], /twice/]]) {
    const {status, out} = run(list)
    assert.notEqual(status, 0, out); assert.match(out, why)
  }
  console.log('Run-checks: PASS (passes, failures, crashes, kills, stopped and missing checks)')
} finally {
  rmSync(home, {recursive: true, force: true})
}
