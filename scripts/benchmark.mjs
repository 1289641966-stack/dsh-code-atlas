import { analyzeProject } from '../src/analyzer.mjs'
import { measure } from './measure.mjs'
import assert from 'node:assert/strict'
const files = Array.from({length: 250}, (_,i) => ({
  path: 'src/module' + i + '.js',
  text: Array.from({length:40}, (_,j) => 'export const line' + j + ' = ' + (i+j)).join('\n')
}))
await measure('local-analysis', () => {
  const { stats } = analyzeProject({ files })
  assert.equal(stats.codeFiles, files.length)
  assert.equal(stats.lines, 10000)
  return { files: stats.codeFiles, lines: stats.lines }
})
