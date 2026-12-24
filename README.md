# 代码全貌解读（Code atlas）

一个面向零计算机基础用户的对话式代码解读工具。它把项目代码包或一段粘贴的代码，变成通俗中文的地图、清单和逐行解释。打开后是对话框式的解读工作台：把项目 ZIP、源码或一段代码交给它，解读结果以问答形式呈现。AI 深度解读默认开启，也可以从对话框底部切换模型；先用本机结构索引打底，再由所选模型生成架构蓝图、分页精读和逐行解释。需要离线时可以关闭 AI，退回纯本机规则模式。

## 安装

在 DSH 的 **插件 → 添加插件** 中粘贴 <https://github.com/1289641966-stack/dsh-code-atlas>，确认安装即可。仓库根目录就是完整 bundle：无需克隆、构建、配置模型密钥或修改 profile。兼容 DSH `0.3.0-rc.4`，仅使用 DSH 已提供的基础服务和当前已配置的模型。

## 在哪里找到它

在 DeepSeek Harness 左侧边栏点 **代码全貌解读**（英文界面为 **Code atlas**），主区域会打开对话式解读页面：

- 初次打开时，上方是欢迎区与「解读一个项目」「逐行解释代码」两个入口，底部是常驻的圆角对话框。顶部状态会显示 **AI 已连接** 或 **本机模式**。
- 对话框有 **解读项目**、**逐行解读** 两种方式，可以在两个入口之间切换，也可以从底部对话框上方的小标签切换。解读项目支持导入 `.zip` 压缩包、本地文件夹或几个代码文件；逐行解读支持粘贴多行代码、选择语言（或自动识别）、载入 JavaScript / Python 示例、清空输入，点「开始解读」（或在输入框中按 `Ctrl + Enter`）提交。
- 对话框底部同时显示 **AI 解读** 开关、**选择解读模型** 下拉框、提交按钮和隐私提示。默认连接 AI，发送时会把所选模型一起交给本次解读。
- 提交后，你的请求和附件摘要显示在右侧气泡里，Code Atlas 作为助手在下方显示进度；完成后，原本的解读报告直接出现在对话中，并提供「继续解读」工具条，可以接着解读另一个项目或粘贴新代码。
- 点顶部 **历史记录** 会打开侧边抽屉：查看、打开和删除保存在本机的分析结果。打开后的报告同样以对话回答形式呈现。

也可以在对话输入框打开右侧边栏，在开始界面的工具卡片里点 **代码全貌解读**。它会在右侧边栏里打开同一个工具（一个独立的标签页）；点「返回对话」会收起右侧栏，再次打开右侧栏时仍可看到这个标签页。左侧栏的主页面和右侧栏标签页共用本机保存的分析结果。

页面右上角的「返回对话」会回到原来的会话；已保存的分析不会丢。

## 能读到什么

### 项目解读

导入后先生成本机结构索引，再在 AI 模式（默认）下由 AI 补充和重写解释性内容。全貌图、文件依赖关系、调用路径和行号这些结构事实仍来自本机静态索引；AI 负责项目概览、架构蓝图、模块与关键函数说明、设计意图和分页精读。AI 报告会额外多出「AI 架构蓝图与分页精读」板块：

1. **项目全貌图** —— 入口文件、代码分组，以及它们之间的“用到”关系。点图里的方框会在模块清单中筛出对应文件。
2. **模块清单及关系** —— 每个文件是做什么的、它用到了哪些文件、被哪些文件使用，里面有哪些函数和类。
3. **关键函数** —— 按导出、被调用次数、是否位于入口等规则挑出的最多 8 个重点函数，附通俗说明和代码片段。
4. **调用路径** —— 从入口函数出发、沿着函数调用串起来的路线；找不到函数级路线时退回到文件引用路线。
5. **设计意图** —— 根据目录分区、依赖、入口和 README 写出的推测，每条都列出依据文件。

报告开头会说明这几个板块各在看什么，还有一个「第一次看代码？先认识 5 个词」的小词典。

### 粘贴代码

逐行解释会保留每一行的原始代码与行号，并给每行配一句中文说明：函数定义、变量、判断、循环、`return`、异步、事件、常见内置函数等都有对应说明；注释和空行也会解释。顶部还会给出这段代码的“重点一览”（定义了哪些函数、是否循环、是否打印等）。逐行精讲支持 JavaScript、TypeScript、Python、Java、C/C++、C#、Go、Rust、Kotlin、Swift、PHP、Ruby 和 Dart；其余语言或纯文本会保留原文，按普通文本提示。

## AI 深度解读（默认开启，模型可选）

对话框底部有 **「AI 解读」** 开关与模型下拉框。首次打开时默认开启并选中 DSH 当前配置的默认模型；关闭 AI 后，这次页面会话里会记住选择，再打开开关即可恢复。这个开关同时控制项目解读和粘贴代码，开启后提交内容会**自动走 AI 解读**，不需要再点额外按钮。顶部状态会显示连接状态；隐私提示会明确告知提交后是否会把代码发送给模型提供方。

- **使用哪个模型**：模型列表从 DSH Host 的 `llm` 服务实时读取，按提供方分组，只列出可接收文本的模型；DSH 当前默认模型标为默认。你可以在下拉框选择另一个可用模型，本次解读会按 `provider + model` 精确使用该模型，并把实际使用的模型记录在报告里；只影响本次解读，不会改动 DSH 全局默认模型。AI 开关和模型选择只在本次页面会话的内存中保留，重新加载后回到「AI 默认开启 + DSH 默认模型」。
- **密钥与不可用时的提示**：插件不保存 API Key，也不直连其他模型服务；密钥仍由 DSH 管理。请在 DSH 设置里完成模型配置。如果所选模型已经不可用，界面会显示原因、自动把下拉框切回默认模型，并给出一份标明「本机回退」的基础报告。
- **项目包如何交给 AI**：借鉴 [Zread 的代码 Wiki 流程](https://github.com/ZreadAI/zread-skill/blob/main/SKILL.md)以及 [Open Zread 的三层 Repo Map](https://github.com/gavinljj/open-zread#how-it-works)，不是把整个压缩包原样丢给模型，而是分阶段：
  1. 浏览器本机整理三层仓库地图：目录与角色 → 内部引用与函数签名 → 预算内的源码节选。
  2. AI 架构师读取仓库地图，生成项目概览、架构蓝图、建议阅读路线、模块/关键函数解释、设计意图，以及 2–3 个分页精读选题。
  3. 最多 3 个分页任务（最多 2 路并发）读取各自的真实源码，生成深读页面；页面只保留模型实际给出、且确实在本次源码材料中的来源文件，没有有效引用时显示提示而不伪造引用。某页失败不会拖垮整份报告。
  4. 蓝图与分页结果重写项目概览、模块与关键函数说明、设计意图，并新增「AI 架构蓝图与分页精读」；全貌图、文件关系和调用路径仍由本机结构索引给出。大项目只把预算内的源码节选给模型，覆盖数量会在报告中写明，不会假装读过未提供的代码。
- **粘贴代码如何交给 AI**：先把整段代码作为上下文（过长时取首尾），再按每批最多 55 行分批，让 AI 为每一行返回中文解释和整体概览；最多 600 行的逐行解读交给 AI，超出部分或个别失败批次保留本机解释并在报告中标明。本次实现没有调用 Zread CLI 或 Zread 云服务，只借用其“固定 Wiki 页面 + 先蓝图层层深入 + 每页读真实源码并引用”的架构思想。
- **失败时怎么办**：模型不可用、超时或返回无效内容时会显示原因，并自动退回到本机规则报告；无效 JSON 会先自动重试一次。AI 报告仍会保存到「历史记录」，可以关闭 AI 后重新提交获得纯本机版本。

## 数据与隐私

- **关闭 AI 时**：读取文件、解压 ZIP、结构分析和逐行解释全部在本机完成，不发起任何外部网络请求。
- **开启 AI 时**：浏览器仍在本机读取和解压代码并生成结构索引；提交解读后，会把完成本次 AI 解读所需的代码文本（项目为结构地图、README/配置摘要与预算内源码节选，粘贴代码为提交的代码）连同所选模型标识通过本机同源路由 `/view-0b9e4e01-code-atlas/ai` 交给 DSH Host，再由 DSH 的模型服务发送给对应提供方。插件自身不读取、不保存 API Key，也不会把代码发送到 DSH 模型提供方以外的地方。
- 源代码文件**只读**：插件不会写回、复制或修改导入的 ZIP、文件夹或代码文件。
- 分析结果只保存在 DSH 的本机数据目录：`$DSH_HOME/view-0b9e4e01-code-atlas/analyses.json`（Windows 默认是 `C:\Users\<用户名>\.dsh\view-0b9e4e01-code-atlas\analyses.json`）。项目报告会保留最多 8 段关键函数的代码摘录（每段有长度上限），粘贴代码的逐行报告会保留粘贴的代码本身；它们都只留在本机，可在「历史记录」里删除。
- 页面只通过同源的、需要登录的本机路由 `/view-0b9e4e01-code-atlas/analyses` 读写自己的分析结果；该路由只允许本机 owner，不接受远程内容，也不接收源代码压缩包。
- 主机数据文件最多保留最近 24 份分析。在「历史记录」里删除一份分析会从 Host 存储中移除它，不会影响源代码。旧版本留在浏览器 `localStorage` 的分析和删除标记会在 Host 可用时自动迁入 Host，随后清除全部浏览器旧键（包括旧 AI 开关）；新版本不再把分析、AI 开关或模型选择写入浏览器存储。上次打开的报告、AI 开关和模型选择只在本次页面会话中保留，重新加载后回到默认值。
- 停用、Host 重载或更新时会保留分析数据。通过 DSH 插件详情页的「卸载」按钮原生卸载本插件时，会在插件卸载阶段删除 `$DSH_HOME/view-0b9e4e01-code-atlas/`（全部本机分析结果）、清除浏览器中的旧版遗留键，并释放左侧栏入口、右侧边栏入口、主页面和路由。导入的源代码、ZIP 和项目文件不受影响。

## 自动解读的边界

本机规则是**静态结构辅助**，AI 则是基于给定上下文的**生成式解读**；两者都不是编译器、完整程序分析器，也不是作者本人对代码的说明。AI 可能产生错误、遗漏或把推测说得过于肯定；报告中 AI 生成的概览、模块说明、函数说明、设计意图、分页精读和逐行解释都应结合相关文件和原始代码核对。点击报告里的文件标签只会筛选下方模块列表，不会直接打开源码编辑器。AI 失败后自动回退的本机报告会把失败原因一并保存，重新打开仍能看到“本机回退”提示。

- 项目报告中，对 JavaScript / TypeScript 和 Python 的结构识别最完整；Java、Go、C/C++ 等语言按通用规则提取函数与引用；样式、HTML、配置和文档主要按角色说明。粘贴代码的逐行精讲覆盖 JavaScript、TypeScript、Python、Java、C/C++、C#、Go、Rust、Kotlin、Swift、PHP、Ruby 和 Dart，其他语言仍按普通文本显示。
- 调用路径、关键函数和设计意图来自文件名、注释、导入导出与调用名字的匹配，可能有遗漏或认错。报告中凡是推测都会用“可能”“看起来”等措辞，并附上可核对的行号和文件。
- 它不能可靠推断具体业务含义。遇到陌生变量或业务名词时，请以源代码和注释为准。
- 自动跳过 `node_modules`、`dist`、`build`、`vendor`、`.git`、`__pycache__`、lock 文件、图片等二进制文件。为保护浏览器：ZIP 最多读取 4000 个条目，单个文本文件上限约 1.5 MB，总文本约 9 MB；项目分析最多取 320 个文件，超出时会在报告的「分析时的小提示」里说明。
- ZIP64、不支持的压缩方式或损坏的压缩包会提示先解压，再用「选择文件夹」导入。
- 分析结果中的说明文字和中文解释以简体中文书写；界面在英文环境显示英文标签，但代码解释内容仍为中文。

## 本机包结构

- `index.js` —— Host 半：注册保存分析结果的本机路由和 JSON 文件读写，并挂载 AI 解读路由。
- `lib/ai.js` —— AI 编排：调用 DSH 的 `llm` / `agentDefaultModel` 服务；实现架构蓝图（architect）→ 最多 2 路并发的分页深读（deep dives）以及分批逐行解读。模型返回严格校验后才合并进报告。
- `client.js` —— 浏览器 Bundle（由 `scripts/build.mjs` 从 `src/` 生成），包含分析器、ZIP 读取、对话式工作台、历史抽屉、报告和样式，并注册左侧栏主页面与右侧边栏开始界面的入口。
- `cordis.patch.yml` —— 插入一条使用本包的插件行。
- `locale/zh.json`、`locale/en.json`、`icon.svg` —— 插件管理器的显示元数据与图标。

## English summary

Code atlas is a DSH interface plugin that turns a project archive or pasted code into a plain-Chinese code map in a conversation-first workspace. Open it from the left sidebar or from its card on the right sidebar's start screen. The welcome screen leads into a rounded dialog composer with project/code-snippet modes, a live model picker grouped by provider, an AI switch, and a clear privacy note; answers arrive as chat turns and saved readings reopen from a history drawer. **AI deep reading is on by default with the host's default model, and a different listed model can be chosen for the next run**: a local three-layer repository index keeps the structural facts (map, file relations, call paths, line numbers) and feeds an AI architecture blueprint, up to three source-backed deep-dive pages (at most two generated concurrently), and batch-by-batch line explanations. Pasted code gets an overall AI overview plus one AI explanation per submitted line. The selected provider/model is used only for that interpretation and is recorded in its report; the host default is not changed. Turning AI off keeps everything local and rule-based. With AI on, the code needed for the request is sent through DSH's configured model service to that model provider; source files are never changed, API keys are never handled by this plugin, and analyses stay on this machine. Both rule-based and AI explanations can be wrong and should be checked against the related files and original source.
