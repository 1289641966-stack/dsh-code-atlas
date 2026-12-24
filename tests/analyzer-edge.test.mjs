import assert from 'node:assert/strict';
import { analyzeProject, analyzeSnippet, detectLanguage } from '../src/analyzer.mjs';

// Empty and tiny inputs should not explode.
const empty = analyzeProject({ files: [] });
assert.equal(empty.stats.files, 0);
assert.equal(empty.diagram, null);
assert.equal(empty.overview.entryPoints.length, 0);
const one = analyzeProject({ files: [{ path: 'index.js', text: 'console.log(1);\n' }] });
assert.equal(one.stats.codeFiles, 1);
assert.ok(one.overview.entryPoints[0].path === 'index.js');
assert.equal(one.diagram.nodes.length, 1);

// Classes, methods, alias imports, cycles, TypeScript syntax.
const project = [
  { path: 'ts-app/package.json', text: JSON.stringify({ name: 'ts-app', main: 'src/main.ts' }) },
  { path: 'ts-app/tsconfig.json', text: JSON.stringify({ compilerOptions: { strict: true } }) },
  {
    path: 'ts-app/src/main.ts',
    text: `import { Greeter as Hello } from './greeter';
import type { Person } from './types';

const person: Person = { name: '小明' };

export default function main() {
  const greeter = new Hello();
  console.log(greeter.greet(person));
}

main();
`,
  },
  {
    path: 'ts-app/src/types.ts',
    text: `export interface Person {
  name: string;
  age?: number;
}

export type Pair<T> = [T, T];
`,
  },
  {
    path: 'ts-app/src/greeter.ts',
    text: `import { helper } from './cycle';

export class Greeter {
  private prefix = '你好';

  public greet(person: { name: string }): string {
    const message = helper(person.name);
    return this.prefix + '，' + message;
  }

  async later(): Promise<void> {
    await Promise.resolve();
  }
}
`,
  },
  {
    path: 'ts-app/src/cycle.ts',
    text: "export function helper(name: string) { return name + '！'; }\nexport const unused = 1;\n",
  },
];
const report = analyzeProject({ files: project, title: 'ts-app', sourceLabel: 'ts-app.zip' });
const main = report.modules.find(m => m.path === 'src/main.ts');
const greeter = report.modules.find(m => m.path === 'src/greeter.ts');
assert.equal(main.isEntry, true);
assert.equal(main.imports.length, 2);
assert.ok(main.imports.includes('src/greeter.ts'));
assert.ok(main.imports.includes('src/types.ts'));
assert.ok(greeter.classes.some(c => c.name === 'Greeter'));
assert.ok(greeter.functions.some(f => f.name === 'greet' && f.isMethod && f.className === 'Greeter'));
assert.ok(greeter.functions.some(f => f.name === 'later' && f.isAsync && f.isMethod));
assert.ok(greeter.functions.find(f => f.name === 'greet').calls.includes('helper'));
assert.ok(greeter.functions.find(f => f.name === 'greet').summary.includes('名字') || greeter.functions.find(f => f.name === 'greet').summary.length > 10);
assert.ok(report.keyFunctions.length > 0);
assert.ok(report.keyFunctions.some(k => k.name === 'greet'));
assert.ok(report.callPaths.length > 0, 'a call or import route exists for the TypeScript project');
assert.ok(report.intent.statements.some(s => /TypeScript|界面|项目|入口/.test(s.title + s.text)));
assert.ok(report.stats.classes >= 1);

// A cycle in imports/calls must not hang or blow the stack.
const cycle = analyzeProject({
  files: [
    { path: 'index.js', text: "import { b } from './b.js';\nexport function a(n) { return n > 0 ? b(n - 1) : 0; }\na(3);\n" },
    { path: 'b.js', text: "import { a } from './index.js';\nexport function b(n) { return a(n); }\n" },
  ],
  title: 'cycle',
});
assert.ok(cycle.callPaths.length < 20);
assert.ok(cycle.modules.find(m => m.path === 'b.js').imports.includes('index.js'));

// CommonJS module.
const cjs = analyzeProject({ files: [{ path: 'index.js', text: "const { add } = require('./math');\nfunction main() { console.log(add(1, 2)); }\nmodule.exports = { main };\nmain();\n" }, { path: 'math.js', text: 'exports.add = (a, b) => a + b;\n' }] });
assert.ok(cjs.modules.find(m => m.path === 'index.js').imports.includes('math.js'));
assert.ok(cjs.modules.find(m => m.path === 'math.js').functions.some(f => f.name === 'add' && f.kind === 'arrow'));

// Python relative import & method capture.
const py = analyzeProject({
  files: [
    { path: 'tool/main.py', text: "from .helpers import greet\n\ndef main():\n    print(greet('world'))\n\nif __name__ == '__main__':\n    main()\n" },
    { path: 'tool/helpers.py', text: 'class Person:\n    def greet(self, name):\n        return name\n\ndef greet(name):\n    return "hi " + name\n' },
  ],
  title: 'tool',
});
const mainPy = py.modules.find(m => m.path === 'main.py');
assert.equal(mainPy.isEntry, true);
assert.ok(mainPy.imports.includes('helpers.py'), JSON.stringify(mainPy.imports));
const helpersPy = py.modules.find(m => m.path === 'helpers.py');
assert.ok(helpersPy.classes.some(c => c.name === 'Person'));
assert.ok(helpersPy.functions.some(f => f.name === 'greet' && f.isMethod));
assert.ok(py.keyFunctions.length > 0);

// Snippet edge cases: comments, block comment, blank, TS detection, text fallback.
const tsSnippet = "interface User {\n  name: string;\n}\n\nconst user: User = { name: 'Ann' };\nconsole.log(user.name);\n";
assert.equal(detectLanguage(tsSnippet), 'typescript');
const tsReport = analyzeSnippet(tsSnippet, 'auto');
assert.equal(tsReport.lines.length, 6);
for (const line of tsReport.lines) assert.ok(line.explanation.length > 3);

const block = analyzeSnippet('/* a note\n   still a note\n*/\nconst x = 1;\n', 'javascript');
assert.ok(block.lines[0].kind === 'comment');
assert.ok(block.lines[1].kind === 'comment');
assert.ok(block.lines[2].kind === 'comment');
assert.ok(/常量/.test(block.lines[3].explanation));

const generic = analyzeSnippet('hello world\nthis is just prose\n', 'auto');
assert.equal(generic.language, 'text');
assert.equal(generic.lines.length, 2);

// Repeated analyses of the same content produce the same id.
const id1 = analyzeSnippet('const a = 1;', 'javascript').id;
const id2 = analyzeSnippet('const a = 1;', 'javascript').id;
assert.equal(id1, id2);
const p1 = analyzeProject({ files: [{ path: 'a.js', text: 'const a = 1;\n' }], title: 'a' });
const p2 = analyzeProject({ files: [{ path: 'a.js', text: 'const a = 1;\n' }], title: 'b' });
assert.equal(p1.id, p2.id);

console.log('analyzer edge tests OK');

{
  const { analyzeProject } = await import('../src/analyzer.mjs')
  const check = (await import('node:assert/strict')).default
  const input = {cache:new Map(),hits:0,files:[{path:'a.js',text:'export function alpha(){ return 1 }'},{path:'b.js',text:"import {alpha} from './a.js'\nfunction beta(){return alpha()}"}]}
  analyzeProject(input)
  input.files[0].text='export function gamma(){return 2}'
  const updated=analyzeProject(input)
  check.equal(input.hits,1)
  check.deepEqual(updated.modules,analyzeProject({files:input.files}).modules)
}
