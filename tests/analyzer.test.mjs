import { analyzeProject, analyzeSnippet, detectLanguage, hashText, countLines } from '../src/analyzer.mjs';

const files = [
  {
    path: 'demo-main/package.json',
    text: JSON.stringify({ name: 'demo-app', description: 'A tiny task list demo', main: 'src/index.js', scripts: { start: 'node src/index.js' }, dependencies: { express: '^4.0.0' } }, null, 2),
  },
  {
    path: 'demo-main/README.md',
    text: '# Task list demo\n\nA small task list application used to try out a code reading tool.\n',
  },
  {
    path: 'demo-main/src/index.js',
    text: `import { createApp } from './app.js';
import { loadTasks } from './tasks.js';

async function main() {
  const tasks = await loadTasks();
  const app = createApp(tasks);
  app.listen(3000);
}

main();
`,
  },
  {
    path: 'demo-main/src/app.js',
    text: `import { formatTask } from './utils/format.js';

export function createApp(tasks) {
  return {
    listen(port) {
      console.log('listening on ' + port);
    },
    list() {
      return tasks.map(formatTask);
    },
  };
}
`,
  },
  {
    path: 'demo-main/src/tasks.js',
    text: `export async function loadTasks() {
  const raw = [];
  return raw;
}

export function addTask(tasks, title) {
  if (!title) {
    return tasks;
  }
  tasks.push({ title, done: false });
  return tasks;
}
`,
  },
  {
    path: 'demo-main/src/utils/format.js',
    text: `export function formatTask(task) {
  return (task.done ? '[x] ' : '[ ] ') + task.title;
}
`,
  },
  { path: 'demo-main/node_modules/lib/index.js', text: 'module.exports = 1;' },
  { path: 'demo-main/src/logo.png', text: '' },
];

const report = analyzeProject({ files, title: 'demo-main', sourceLabel: 'demo-main.zip' });
console.log('title', report.title, 'stats', report.stats);
console.log('headline', report.overview.headline);
console.log('entries', report.overview.entryPoints);
console.log('warnings', report.warnings);
console.log('modules', report.modules.map(m => [m.path, m.role, m.imports, m.importedBy, m.externalImports, m.functions.map(f => f.name + ':' + f.inbound)]));
console.log('diagram nodes', report.diagram?.nodes.map(n => [n.id, n.title, n.subtitle, n.moduleIds.length]));
console.log('diagram edges', report.diagram?.edges);
console.log('key fns', report.keyFunctions.map(f => [f.name, f.whyKey, f.line]));
console.log('paths', report.callPaths.map(p => [p.kind, p.title]));
console.log('intent', report.intent.statements.map(s => [s.title, s.confidence, s.text]));
console.log('json size', JSON.stringify(report).length);

const code = `import fs from 'node:fs';

// 读取配置
function loadConfig(path) {
  const raw = fs.readFileSync(path, 'utf8');
  if (!raw) {
    throw new Error('empty config');
  }
  return JSON.parse(raw);
}

const config = loadConfig('./config.json');
console.log(config);
`;
const snip = analyzeSnippet(code, 'auto');
console.log('\nsnippet lang', snip.language, snip.languageLabel, snip.lineCount, snip.title);
console.log(snip.overview.headline);
console.log(snip.overview.keyPoints);
for (const l of snip.lines) console.log(String(l.n).padStart(2), l.text.slice(0, 40).padEnd(40), '|', l.explanation);

const py = `from pathlib import Path

def read_names(folder):
    # 读取名字
    names = []
    for p in Path(folder).glob('*.txt'):
        if p.name:
            names.append(p.name)
    return names

if __name__ == '__main__':
    print(read_names('.'))
`;
const ps = analyzeSnippet(py, 'auto');
console.log('\npython detect', ps.language, ps.detectedLanguage, ps.title);
console.log(ps.overview.headline);
for (const l of ps.lines) console.log(String(l.n).padStart(2), l.text.slice(0, 40).padEnd(40), '|', l.explanation);

console.log('detect js', detectLanguage(code), 'detect py', detectLanguage(py));
console.log('hash', hashText('abc'), 'lines', countLines('a\nb\n'));
