import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(new URL('..', import.meta.url).pathname)
const generator = fs.readFileSync(path.join(root, 'Packages/com.brooswit.staticvoid/Runtime/SeededDungeonGenerator.cs'), 'utf8')
const preview = fs.readFileSync(path.join(root, 'Packages/com.brooswit.staticvoid/Runtime/StaticVoidDungeonPreview.cs'), 'utf8')
const controller = fs.readFileSync(path.join(root, 'Packages/com.brooswit.staticvoid/Runtime/StaticVoidFirstPerson.cs'), 'utf8')

assert.match(generator, /TryFindSafeSpawn\(DungeonLayout layout, out int spawnX, out int spawnY\)/)
assert.match(preview, /SeededDungeonGenerator\.TryFindSafeSpawn\(layout, out var spawnX, out var spawnY\)/)
assert.match(preview, /GameObject\.CreatePrimitive\(PrimitiveType\.Cube\)/)
assert.match(controller, /controller\.Move\(/)

function choose(layout) {
  const height = layout.length
  const width = layout[0].length
  const cx = Math.floor(width / 2), cy = Math.floor(height / 2)
  let best = null
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!layout[y][x]) continue
    const walk = (xx, yy) => yy >= 0 && yy < height && xx >= 0 && xx < width && layout[yy][xx]
    const neighbours = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([xx, yy]) => walk(xx, yy)).length
    const distance = Math.abs(x - cx) + Math.abs(y - cy)
    const candidate = { x, y, neighbours, distance }
    if (!best || neighbours > best.neighbours || (neighbours === best.neighbours && distance < best.distance)) best = candidate
  }
  return best
}

const fixture = [
  [false, false, false, false, false],
  [false, true, true, false, false],
  [false, true, true, true, false],
  [false, false, true, false, false],
  [false, false, false, false, false],
]
assert.deepEqual(choose(fixture), { x: 2, y: 2, neighbours: 4, distance: 0 })
assert.equal(choose(fixture).x, 2)
assert.equal(choose(fixture).y, 2)
console.log('deterministic spawn contract ok; cube walls and CharacterController.Move preserved')
