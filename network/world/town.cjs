// Private build input only. Bind JSON directly to the existing Rule[] literal
// in the disposable module, preserving the original V1 sources and source map.
'use strict'
const path = require('node:path')
const deps = process.env.STATIC_VOID_SDK_ROOT
if (!deps || !path.isAbsolute(deps)) throw Error('Set STATIC_VOID_SDK_ROOT to the locked node_modules')
const ts = require(path.join(deps,'typescript'))
const fs = require('node:fs')

function bind(source, text) {
  const roots = JSON.parse(text)
  if (!Array.isArray(roots) || roots.length !== 1 || roots[0]?.id !== 10)
    throw Error('Expected a single town root (10)')
  // These minima cover the actual catalog solids and the 15x15 map, not
  // just the one-cell anchor. The existing planner validates parent bounds.
  const minimum = new Map([[10,0],[11,1],[20,0],[21,0],[30,2],[40,7]])
  const seen = new Set()
  function check(rule) {
    if (!minimum.has(rule.id) || seen.has(rule.id) || !Number.isInteger(rule.radius) ||
        rule.radius < minimum.get(rule.id)) throw Error('Unknown, repeated or undersized rule')
    seen.add(rule.id)
    for (const slot of rule.children ?? []) {
      if (rule.id !== 10) throw Error('Use town as the container')
      check(slot.rule)
    }
  }
  check(roots[0])
  if (!seen.has(40) || !seen.has(11)) throw Error('Include both dungeon and house')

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
