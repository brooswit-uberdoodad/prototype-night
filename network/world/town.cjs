// Private build input only. Bind JSON directly to the existing Rule[] literal
// in the disposable module, preserving the original V1 sources and source map.
'use strict'
const path = require('node:path')
const deps = process.env.STATIC_VOID_SDK_ROOT
if (!deps || !path.isAbsolute(deps)) throw Error('Set STATIC_VOID_SDK_ROOT to the locked node_modules')
const ts = require(path.join(deps,'typescript'))
const fs = require('node:fs')

const asset = 'Assets/Editor/SurveyTown.json'
const catalog = 'Packages/com.brooswit.staticvoid/Samples~/WorldSurvey/Tiles.json'
function bind(source, text, tiles = JSON.parse(fs.readFileSync(path.join(__dirname,'../..',catalog),'utf8'))) {
  const roots = JSON.parse(text)
  if (!Array.isArray(roots) || roots.length !== 1 || roots[0]?.id !== 10)
    throw Error(asset + ': expected a single town root (10)')
  // These minima cover the actual catalog solids and the 15x15 map, not
  // just the one-cell anchor. The existing planner validates parent bounds.
  const minimum = new Map([[10,0],[11,1],[20,0],[21,0],[30,2],[40,7]])
  const ids = new Set(tiles.definitions.map(t=>t.id))
  const seen = new Map()
  const ancestors = new Set()
  function check(rule, at, parent) {
    const fail = reason => { throw Error(at + ': ' + reason) }
    const id = rule?.id
    if (id == null) fail('Missing rule or rule.id')
    if (!minimum.has(id)) fail('Unknown rule ' + id)
    if (seen.has(id)) {
      const first = seen.get(id)
      const kind = ancestors.has(id) ? 'Cycle to ancestor' : 'Repeated'
      fail(kind + ' rule ' + id + ' at ' + first)
    }
    if (parent && parent.id !== 10) fail('Only town (10) can contain children, not rule ' + parent.id)
    if (!Number.isInteger(rule.radius) || rule.radius < minimum.get(id))
      fail('Invalid or undersized radius for rule ' + id + ' (minimum ' + minimum.get(id) + ')')
    // Town is invisible. A valid house must cover every server-selected variant.
    for (const tile of id === 10 ? [] : id === 11 ? [101,102,103] : [id])
      if (!ids.has(tile)) fail('Missing tile ' + tile + ' for rule ' + id + ' in ' + catalog)
    seen.set(id,at)
    if (rule.children != null && !Array.isArray(rule.children)) fail('Expected children array for rule ' + id)
    ancestors.add(id)
    rule.children?.forEach((slot,i)=>check(slot?.rule,at+'.children['+i+'].rule',rule))
    ancestors.delete(id)
  }
  check(roots[0],asset+'[0]')
  if (!seen.has(40)) throw Error(asset + ': missing dungeon rule 40')
  if (!seen.has(11)) throw Error(asset + ': missing house rule 11')

  const tree = ts.createSourceFile('survey.ts',source,ts.ScriptTarget.ES2020,true)
  const targets = tree.statements.filter(ts.isVariableStatement)
    .flatMap(s=>[...s.declarationList.declarations])
    .filter(d=>d.name.getText() === 'rules' && d.type?.getText() === 'Rule[]')
  if (targets.length !== 1 || !targets[0].initializer || !ts.isArrayLiteralExpression(targets[0].initializer))
    throw Error('Expected one survey rules initializer')
  const expr = targets[0].initializer
  // Re-serialize data, never splice executable input. Full tsc checks follow.
  return source.slice(0,expr.getStart()) + JSON.stringify(roots) + source.slice(expr.end)
}

if (require.main === module) {
  const read = p=>fs.readFileSync(p,'utf8')
  const source = bind(read('survey.ts'),read('../../Assets/Editor/SurveyTown.json'))
  fs.writeFileSync(process.argv[2],source,{flag:'wx'})
}
module.exports = bind
