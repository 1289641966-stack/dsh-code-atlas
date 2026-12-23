import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyzeSnippet, detectLanguage, languageLabel } from '../src/analyzer.mjs';

const samples = {
  java: [
    'public class Greeter {',
    '    public static void main(String[] args) {',
    '        String name = "小明";',
    '        Greeter greeter = new Greeter();',
    '        System.out.println(greeter.greet(name));',
    '    }',
    '    String greet(String name) {',
    '        if (name == null) {',
    '            return "你好！";',
    '        }',
    '        return "你好，" + name + "！";',
    '    }',
    '}',
  ].join('\n'),
  cpp: '#include <iostream>\nusing namespace std;\nint main() {\n    int count = 3;\n    for (int i = 0; i < count; i++) {\n        cout << "你好 " << i << endl;\n    }\n    return 0;\n}',
  csharp: 'using System;\nnamespace Demo {\n    public class Program {\n        public static void Main() {\n            string name = "小明";\n            Console.WriteLine("你好，" + name);\n        }\n    }\n}',
  go: 'package main\nimport "fmt"\nfunc add(a int, b int) int {\n    return a + b\n}\nfunc main() {\n    total := add(2, 3)\n    fmt.Println("结果", total)\n}',
  rust: 'fn main() {\n    let mut count = 0;\n    loop {\n        count += 1;\n        if count > 3 {\n            break;\n        }\n        println!("数字：{}", count);\n    }\n}',
  kotlin: 'fun main() {\n    val names = listOf("小明", "小红")\n    for (name in names) {\n        println("你好，$name")\n    }\n}',
  swift: 'import Foundation\nfunc greet(name: String) -> String {\n    let message = "你好，" + name\n    return message\n}\nprint(greet(name: "小明"))',
  php: '<?php\nfunction greet($name) {\n    $message = "你好，" . $name;\n    echo $message;\n}\ngreet("小明");',
  ruby: 'def greet(name)\n  message = "你好，#{name}"\n  puts message\nend\n\ngreet("小明")',
  dart: "import 'package:flutter/material.dart';\nvoid main() {\n  final String name = '小明';\n  print('你好，$name');\n}",
};

for (const [language, code] of Object.entries(samples)) {
  assert.equal(detectLanguage(code), language, 'auto detect ' + language);
  const report = analyzeSnippet(code, 'auto');
  assert.equal(report.language, language);
  assert.notEqual(report.languageLabel, '其他 / 纯文本');
  for (const line of report.lines.filter(x => !x.blank)) {
    assert.equal(typeof line.explanation, 'string');
    assert.ok(line.explanation.length > 8, 'non-empty explanation for ' + language + ':' + line.n);
    assert.ok(!/这一行是一条 [A-Za-z /]+ 语句。它可能/.test(line.explanation), 'specific rule, not fallback: ' + language + ':' + line.n + ' -> ' + line.explanation);
  }
}

const java = analyzeSnippet(samples.java, 'auto');
assert.match(java.title, /Greeter/);
assert.match(java.lines[2].explanation, /类型是 `String`/);
assert.match(java.lines[3].explanation, /新建对象|新对象/);
assert.match(java.lines[4].explanation, /输出|显示/);
assert.match(java.lines[6].explanation, /函数/);

const unknown = analyzeSnippet('SELECT name FROM people;\nWHERE active = true;', 'auto');
assert.equal(unknown.language, 'text');
assert.match(unknown.lines[0].explanation, /普通文字|文本/);
assert.match(unknown.overview.paragraphs[0], /JavaScript、TypeScript、Python、Java/);

const client = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8');
for (const lang of ['java', 'cpp', 'csharp', 'go', 'rust', 'kotlin', 'swift', 'php', 'ruby', 'dart']) {
  assert.ok(client.includes("'" + lang + "'") || client.includes('"' + lang + '"'), 'built client offers ' + lang);
}
assert.ok(languageLabel('cpp').includes('C'));
assert.match(client, /关键函数的代码摘录/);

console.log('snippet languages OK:', Object.keys(samples).length, 'families, unknown text handled');
