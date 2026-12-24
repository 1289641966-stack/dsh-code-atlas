// Code atlas analyzer: pure, local, rule-based code reading aids.
// No network, no DOM, no filesystem. Everything is derived from the text given.

export const REPORT_SCHEMA = 1;

// ───────────────────────────── small utilities ─────────────────────────────

export function hashText(value) {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function countLines(text) {
  if (!text) return 0;
  const parts = String(text).replace(/\r\n?/g, '\n').split('\n');
  if (parts.length && parts[parts.length - 1] === '') parts.pop();
  return parts.length;
}

function normalizeNewlines(text) {
  return String(text).replace(/\r\n?/g, '\n');
}

function cleanPath(p) {
  const bits = String(p).replace(/\\/g, '/').split('/');
  const out = [];
  for (const bit of bits) {
    if (!bit || bit === '.') continue;
    if (bit === '..') { out.pop(); continue; }
    out.push(bit);
  }
  return out.join('/');
}

function dirOf(p) {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
}

function baseOf(p) {
  const i = p.lastIndexOf('/');
  return i < 0 ? p : p.slice(i + 1);
}

function extOf(p) {
  const b = baseOf(p).toLowerCase();
  const i = b.lastIndexOf('.');
  return i <= 0 ? '' : b.slice(i + 1);
}

function joinPath(dir, rel) {
  return cleanPath((dir ? dir + '/' : '') + rel);
}

function stripCommonRoot(files) {
  if (files.length < 2) return files;
  const firsts = files.map(f => f.path.split('/')[0]);
  const common = firsts[0];
  if (!common || !firsts.every(f => f === common)) return files;
  if (!files.every(f => f.path.includes('/'))) return files;
  return files.map(f => ({ ...f, path: f.path.slice(common.length + 1) })).filter(f => f.path);
}

function uniq(list) {
  return [...new Set(list)];
}

function truncate(text, max) {
  const s = String(text ?? '');
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

function splitTopLevel(text, sep) {
  const out = [];
  let depth = 0;
  let quote = '';
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      cur += c;
      if (c === '\\') { cur += text[++i] ?? ''; continue; }
      if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; cur += c; continue; }
    if (c === '(' || c === '[' || c === '{' || c === '<') depth++;
    else if (c === ')' || c === ']' || c === '}' || c === '>') depth = Math.max(0, depth - 1);
    if (c === sep && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function cleanParams(raw) {
  const text = String(raw || '').trim();
  if (!text) return [];
  return splitTopLevel(text, ',').map(part => {
    let p = part.trim();
    if (!p) return '';
    // Drop a top-level default value and a type annotation.
    let depth = 0;
    let cut = p.length;
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (c === '(' || c === '[' || c === '{' || c === '<') depth++;
      else if (c === ')' || c === ']' || c === '}' || c === '>') depth = Math.max(0, depth - 1);
      else if (depth === 0 && (c === '=' || c === ':')) { cut = i; break; }
    }
    p = p.slice(0, cut).trim().replace(/^\.\.\./, '').replace(/^[*&]+/, '').trim();
    if (!p) return '';
    if (/^[A-Za-z_$][\w$]*$/.test(p)) return p;
    return truncate(p.replace(/\s+/g, ' '), 28);
  }).filter(Boolean);
}

// ───────────────────────────── classification ─────────────────────────────

const FAMILY_BY_EXT = {
  js: 'js', mjs: 'js', cjs: 'js', jsx: 'js', ts: 'js', tsx: 'js', mts: 'js', cts: 'js',
  vue: 'web', svelte: 'web', html: 'web', htm: 'web',
  css: 'style', scss: 'style', sass: 'style', less: 'style', styl: 'style',
  py: 'python', pyw: 'python',
  java: 'generic', kt: 'generic', kts: 'generic', scala: 'generic', groovy: 'generic',
  go: 'generic', rs: 'generic', c: 'generic', h: 'generic', cc: 'generic', cpp: 'generic', cxx: 'generic',
  hpp: 'generic', hh: 'generic', cs: 'generic', swift: 'generic', m: 'generic', mm: 'generic',
  php: 'generic', rb: 'generic', dart: 'generic', lua: 'generic',
  sh: 'generic', bash: 'generic', zsh: 'generic', ps1: 'generic', sql: 'generic',
  json: 'config', jsonc: 'config', yaml: 'config', yml: 'config', toml: 'config', ini: 'config',
  conf: 'config', cfg: 'config', env: 'config', xml: 'config', properties: 'config',
  md: 'doc', markdown: 'doc', mdx: 'doc', txt: 'doc', rst: 'doc',
};

const LANG_BY_EXT = {
  js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript (JSX)',
  ts: 'TypeScript', tsx: 'TypeScript (TSX)', mts: 'TypeScript', cts: 'TypeScript',
  vue: 'Vue 组件', svelte: 'Svelte 组件', html: 'HTML 网页', htm: 'HTML 网页',
  css: 'CSS 样式', scss: 'SCSS 样式', sass: 'Sass 样式', less: 'Less 样式', styl: 'Stylus 样式',
  py: 'Python', pyw: 'Python',
  java: 'Java', kt: 'Kotlin', kts: 'Kotlin', scala: 'Scala', groovy: 'Groovy',
  go: 'Go', rs: 'Rust', c: 'C', h: 'C 头文件', cc: 'C++', cpp: 'C++', cxx: 'C++', hpp: 'C++ 头文件',
  hh: 'C++ 头文件', cs: 'C#', swift: 'Swift', m: 'Objective-C', mm: 'Objective-C++', php: 'PHP',
  rb: 'Ruby', dart: 'Dart', lua: 'Lua',
  sh: 'Shell 脚本', bash: 'Shell 脚本', zsh: 'Shell 脚本', ps1: 'PowerShell 脚本', sql: 'SQL',
  json: 'JSON 配置', jsonc: 'JSON 配置', yaml: 'YAML 配置', yml: 'YAML 配置', toml: 'TOML 配置',
  ini: 'INI 配置', conf: '配置文件', cfg: '配置文件', env: '环境配置', xml: 'XML 配置', properties: '配置文件',
  md: 'Markdown 文档', markdown: 'Markdown 文档', mdx: 'MDX 文档', txt: '纯文本', rst: 'reStructuredText 文档',
};

const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', 'bower_components', 'jspm_packages',
  'dist', 'build', 'out', 'coverage', '.nyc_output', '.next', '.nuxt', '.output', '.cache',
  '.parcel-cache', '.turbo', '.svelte-kit', '.astro', 'vendor', '__pycache__', '.venv', 'venv',
  '.pytest_cache', '.mypy_cache', '.tox', '.idea', 'target', '.gradle', '.dart_tool', 'obj',
]);

const IGNORED_FILES = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'composer.lock']);

export function isIgnoredPath(p) {
  const lower = String(p).toLowerCase();
  const bits = lower.split('/');
  if (bits.some(b => IGNORED_DIRS.has(b))) return true;
  const base = bits[bits.length - 1] || '';
  if (IGNORED_FILES.has(base)) return true;
  if (base.includes('.min.') || base.endsWith('.map') || base.endsWith('.d.ts.map')) return true;
  if (base === '.ds_store' || lower.startsWith('__macosx/')) return true;
  return false;
}

export function classifyFile(path) {
  const base = baseOf(path).toLowerCase();
  const ext = extOf(path);
  let family = FAMILY_BY_EXT[ext];
  if (!family) {
    if (['dockerfile', 'makefile', 'justfile', 'procfile', '.gitignore', '.editorconfig', '.npmrc', '.nvmrc'].includes(base)) family = 'config';
    else if (['readme', 'license', 'licence', 'changelog', 'authors', 'contributing'].includes(base.split('.')[0])) family = 'doc';
    else if (base === 'license' || base === 'licence') family = 'doc';
  }
  if (!family) return { family: 'other', lang: '', isCode: false, isConfig: false, isDoc: false };
  const lang = LANG_BY_EXT[ext] || (family === 'config' ? '配置文件' : family === 'doc' ? '文档' : family === 'style' ? '样式' : family === 'web' ? '网页' : '代码');
  return {
    family,
    lang,
    isCode: family !== 'config' && family !== 'doc',
    isConfig: family === 'config',
    isDoc: family === 'doc',
  };
}

export function isCandidateTextFile(path) {
  return classifyFile(path).family !== 'other';
}

const ROLE_LABELS = {
  entry: '程序入口', component: '界面组件', page: '页面', service: '服务', api: '接口层',
  router: '路由', model: '数据模型', store: '状态仓库', util: '小工具', config: '配置文件',
  style: '样式文件', test: '测试文件', doc: '说明文档', data: '数据文件', script: '脚本',
  module: '普通代码模块',
};

function roleFor(path, info, isEntry) {
  const lower = path.toLowerCase();
  const base = baseOf(lower);
  if (info.family === 'config') return 'config';
  if (info.family === 'doc') return 'doc';
  if (info.family === 'style') return 'style';
  if (/(^|\/)(tests?|__tests__|specs?)\//.test(lower) || /\.(test|spec)\.[a-z0-9]+$/.test(base)) return 'test';
  if (isEntry) return 'entry';
  if (info.family === 'web' || /^(html?|vue|svelte)$/.test(extOf(path))) return 'page';
  if (/(^|\/)(components?|widgets?|ui|blocks?)\//.test(lower) || /\.(jsx|tsx|vue|svelte)$/.test(base)) return 'component';
  if (/(^|\/)(pages?|views?|screens?|layouts?)\//.test(lower)) return 'page';
  if (/(^|\/)(routers?|routes?|routing)\//.test(lower) || /(^|\/)(router|routes)\./.test(lower)) return 'router';
  if (/(^|\/)(api|controllers?|endpoints?|handlers?)\//.test(lower)) return 'api';
  if (/(^|\/)(services?|server|backend|db|database|repositories?)\//.test(lower)) return 'service';
  if (/(^|\/)(models?|schemas?|entities?|types?|interfaces?)\//.test(lower)) return 'model';
  if (/(^|\/)(stores?|state|redux|contexts?)\//.test(lower)) return 'store';
  if (/(^|\/)(utils?|helpers?|lib|common|shared|hooks?|composables?)\//.test(lower)) return 'util';
  if (/(^|\/)(scripts?|bin|tools?)\//.test(lower) || /^(cli|script)\./.test(base)) return 'script';
  if (info.family === 'python' && base === '__init__.py') return 'module';
  return 'module';
}

// ───────────────────────────── plain-Chinese name hints ─────────────────────────────

const WORD_ZH = {
  app: '应用', main: '主程序', index: '入口或索引', server: '服务端', client: '客户端', router: '路由',
  routes: '路由', route: '路线', api: '接口', controller: '控制器', controllers: '控制器', service: '服务',
  services: '服务', model: '数据模型', models: '数据模型', view: '界面', views: '界面', component: '界面组件',
  components: '界面组件', utils: '小工具', util: '小工具', helpers: '小工具', helper: '小工具', config: '配置',
  configs: '配置', settings: '设置', store: '数据仓库', stores: '数据仓库', state: '状态', auth: '登录与权限',
  login: '登录', logout: '退出登录', user: '用户', users: '用户', data: '数据', db: '数据库', database: '数据库',
  hooks: '钩子', hook: '钩子', test: '测试', tests: '测试', spec: '测试', styles: '样式', style: '样式',
  assets: '素材', public: '公开资源', docs: '说明文档', doc: '说明文档', lib: '公共代码', common: '公共代码',
  shared: '共用代码', core: '核心', types: '类型定义', type: '类型', interface: '接口定义', schema: '数据结构',
  schemas: '数据结构', middleware: '中间件', middlewares: '中间件', constants: '常量', const: '常量', error: '错误',
  errors: '错误', logger: '日志', log: '日志', logs: '日志', parser: '解析器', parse: '解析', format: '格式化',
  formatter: '格式化', validator: '校验器', validate: '校验', validation: '校验', render: '渲染', template: '模板',
  page: '页面', pages: '页面', layout: '布局', header: '顶部栏', footer: '底部栏', sidebar: '侧边栏', modal: '弹窗',
  dialog: '对话框', button: '按钮', input: '输入框', form: '表单', list: '列表', item: '条目', card: '卡片',
  nav: '导航', navbar: '导航栏', menu: '菜单', notification: '通知', toast: '提示', loading: '加载中',
  spinner: '加载动画', search: '搜索', filter: '筛选', sort: '排序', upload: '上传', download: '下载',
  export: '导出', import: '导入', image: '图片', avatar: '头像', icon: '图标', chart: '图表', table: '表格',
  grid: '网格', loginUser: '登录用户', session: '会话', token: '令牌', cookie: 'Cookie', cache: '缓存',
  queue: '队列', worker: '后台工作线程', job: '任务', jobs: '任务', task: '任务', tasks: '任务', event: '事件',
  events: '事件', emitter: '事件派发器', message: '消息', messages: '消息', chat: '聊天', room: '房间',
  rooms: '房间', file: '文件', files: '文件', path: '路径', fs: '文件系统', read: '读取', reader: '读取器',
  write: '写入', writer: '写入器', open: '打开', close: '关闭', save: '保存', load: '加载', get: '获取',
  set: '设置', create: '创建', add: '添加', remove: '移除', delete: '删除', update: '更新', edit: '编辑',
  find: '查找', fetch: '获取', request: '请求', response: '响应', send: '发送', receive: '接收', start: '启动',
  stop: '停止', init: '初始化', initialize: '初始化', setup: '设置', run: '运行', build: '构建', make: '生成',
  generate: '生成', handle: '处理', handler: '处理器', click: '点击', change: '变化', submit: '提交',
  focus: '聚焦', blur: '失去焦点', key: '按键', keydown: '按下按键', keyup: '松开按键', mouse: '鼠标',
  scroll: '滚动', resize: '改变大小', time: '时间', date: '日期', timer: '定时器', delay: '延迟', wait: '等待',
  sleep: '等待', async: '异步', promise: '异步任务', then: '然后', catch: '捕获错误', try: '尝试',
  throw: '抛出错误', json: 'JSON', text: '文本', string: '字符串', number: '数字', array: '数组', object: '对象',
  map: '映射', reduce: '汇总', slice: '截取', splice: '修改数组', push: '添加', pop: '取出', concat: '拼接',
  join: '连接', split: '拆分', trim: '去掉两端空白', replace: '替换', match: '匹配', info: '信息', warn: '警告',
  debug: '调试', begin: '开始', end: '结束', finish: '完成', check: '检查', verify: '验证', normalize: '整理',
  convert: '转换', transform: '转换', serialize: '序列化', deserialize: '反序列化', encode: '编码', decode: '解码',
  encrypt: '加密', decrypt: '解密', hash: '哈希', sign: '签名', query: '查询', detail: '详情', details: '详情',
  home: '首页', about: '关于', profile: '个人资料', account: '账户', admin: '管理', dashboard: '仪表盘',
  panel: '面板', preference: '偏好', theme: '主题', language: '语言', locale: '语言', i18n: '多语言',
  translate: '翻译', trans: '翻译', logo: '标志', mark: '标记', action: '操作', actions: '操作',
  reducer: '汇总函数', dispatch: '派发', context: '上下文', provider: '提供者', consumer: '使用者',
  wrapper: '包装层', container: '容器', proxy: '代理', http: '网络请求', https: '安全网络请求', url: '网址',
  application: '应用', entry: '入口', bootstrap: '启动', boot: '启动', cli: '命令行', command: '命令',
  commands: '命令', option: '选项', options: '选项', args: '参数', argument: '参数', arguments: '参数',
  optionParser: '选项解析器', help: '帮助', version: '版本', status: '状态', success: '成功', fail: '失败',
  failure: '失败', result: '结果', results: '结果', output: '输出', input2: '输入', output2: '输出',
  total: '总计', count: '计数', sum: '求和', average: '平均', max: '最大', min: '最小', order: '顺序',
  sortBy: '排序依据', userProfile: '用户资料', database2: '数据库', mysql: 'MySQL 数据库', postgres: 'PostgreSQL 数据库',
  sqlite: 'SQLite 数据库', mongo: 'MongoDB 数据库', client2: '客户端', socket: '网络套接字', connection: '连接',
  connect: '连接', disconnect: '断开', reconnect: '重新连接', listen: '监听', port: '端口', host: '主机',
  origin: '来源', cors: '跨域设置', secret: '密钥', password: '密码', credential: '凭据', credentials: '凭据',
  role: '角色', permission: '权限', permissions: '权限', guard: '守卫', protect: '保护', protected: '受保护',
  private: '私有的', public2: '公开的', middleware2: '中间件', parseJson: '解析 JSON', stringify: '转成文字',
  readFile: '读取文件', writeFile: '写入文件', mkdir: '创建文件夹', exists: '是否存在', stat: '文件信息',
  resolve: '解析', path2: '路径', basename: '文件名', dirname: '文件夹名', extname: '扩展名',
  componentDidMount: '组件挂载', useEffect: '使用副作用', useState: '使用状态', useMemo: '使用缓存',
  useCallback: '使用回调缓存', useRef: '使用引用', useSelector: '读取状态', useDispatch: '派发状态',
  useNavigate: '使用页面跳转', useRouter: '使用路由', useParams: '读取路由参数', useLocation: '读取当前位置',
  show: '显示', hide: '隐藏', toggle: '切换', select: '选择', selected: '已选中', disabled: '已禁用',
  submit2: '提交', reset: '重置', clear: '清空', copy: '复制', paste: '粘贴', cut: '剪切', undo: '撤销',
  redo: '重做', preview: '预览', print: '打印', exportCsv: '导出 CSV', downloadFile: '下载文件',
  uploadFile: '上传文件', drag: '拖动', drop: '放下', move: '移动', sort2: '排序', group: '分组', pick: '选取',
  item2: '条目', entry2: '条目', label: '标签', value: '值', title: '标题', description: '描述', content: '内容',
  body: '正文', head: '头部', foot: '底部', tab: '标签页', tabs: '标签页', dialog2: '对话框',
  window: '窗口', screen: '屏幕', viewport: '视口', size: '大小', width: '宽度', height: '高度',
  top: '顶部', bottom: '底部', left: '左侧', right: '右侧', center: '居中', middle: '中间',
  color: '颜色', background: '背景', foreground: '前景', border: '边框', radius: '圆角', opacity: '透明度',
  class2: '类', style2: '样式', classNames: '类名组合', className: '类名', css: 'CSS 样式', scss2: 'SCSS 样式',
  animation: '动画', transition: '过渡', transform: '变换', display: '显示', position: '位置', flex: '弹性布局',
  important: '重要', required: '必填', optional: '可选', default: '默认', enabled: '已启用',
  install: '安装', uninstall: '卸载', register: '注册', unregister: '注销', subscribe: '订阅',
  unsubscribe: '取消订阅', publish: '发布', emit: '发出', trigger: '触发', listen2: '监听', notify: '通知',
  observer: '观察者', watch: '监视', watcher: '监视器', effect: '副作用', reactive: '响应式', computed: '计算值',
  ref: '引用', reactive2: '响应式', mount: '挂载', unmount: '卸载', destroy: '销毁', dispose: '释放',
  cleanup: '清理', reset2: '重置', hydrate: '填充数据', dehydrate: '脱水', snapshot: '快照', memo: '备忘录',
  cache2: '缓存', throttle: '节流', debounce: '防抖', throttle2: '节流', retry: '重试', timeout: '超时',
  queue2: '队列', pending: '进行中', done: '完成', idle: '空闲', loading2: '加载中', ready: '就绪',
  enabled2: '已启用', invalid: '无效', valid: '有效', apply: '应用', approve: '批准', reject: '拒绝',
  review: '审阅', comment: '注释', comments: '注释', reply: '回复', markdown: 'Markdown', html: 'HTML',
  velocity: '速度', distance: '距离', price: '价格', amount: '数量', quantity: '数量', rate: '比率',
  tax: '税', discount: '折扣', invoice: '发票', payment: '支付', pay: '支付', checkout: '结账', cart: '购物车',
  product: '产品', products: '产品', order2: '订单', orders: '订单', shipping: '配送', address: '地址',
  customer: '客户', customers: '客户', member: '成员', members: '成员', team: '团队', teams: '团队',
  project: '项目', projects: '项目', repo: '仓库', repository: '仓库', commit: '提交记录', branch: '分支',
  tag: '标签', release: '发布', issue: '问题单', issues: '问题单', pull: '拉取', request2: '请求',
  book: '书', note: '笔记', notes: '笔记', todo: '待办', todos: '待办', reminder: '提醒', alarm: '闹钟',
  weather: '天气', city: '城市', country: '国家', location: '位置', geo: '地理', coordinate: '坐标',
  play: '播放', pause: '暂停', resume: '继续', next: '下一步', previous: '上一步', back: '返回', forward: '前进',
  score: '分数', level: '等级', game: '游戏', player: '玩家', you: '你', me: '我', profile2: '个人资料',
  history: '历史记录', favorites: '收藏', bookmark: '书签', share: '分享', like: '喜欢', follow: '关注',
  unread: '未读', read2: '已读', seen: '已读', unseen: '未读', notification2: '通知', alert: '提醒',
  success2: '成功', warning: '警告', danger: '危险', primary: '主要', secondary: '次要', muted: '弱化',
  large: '大号', small: '小号', medium: '中号', full: '完整', compact: '紧凑', expand: '展开', collapse: '收起',
  new: '新的', old: '旧的', current: '当前', previous2: '上一个', temp: '临时', temporary: '临时',
  local: '本地', remote: '远端', global: '全局', global2: '全局', env: '环境', environment: '环境',
  development: '开发', production: '生产', staging: '预发布', constant: '常量', enum: '枚举', union: '联合',
  optional2: '可选', nullable: '可为空', readonly: '只读', strict: '严格', undefined: '未定义', null: '空值',
  boolean: '布尔值', true2: '真', false2: '假', empty: '空', filled: '已填', available: '可用',
  unavailable: '不可用', unsupported: '不支持', supported: '支持', browser: '浏览器', mobile: '手机',
  desktop: '桌面端', tablet: '平板', native: '原生', web: '网页', web2: '网页', api2: '接口',
  backend: '后端', frontend: '前端', client3: '客户端', server2: '服务端', fullstack: '全栈',
};

function tokensOf(name) {
  return String(name || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(s => s.toLowerCase());
}

function nameHint(name) {
  const seen = new Set();
  const out = [];
  for (const token of tokensOf(name)) {
    if (token.length < 2 || seen.has(token)) continue;
    const zh = WORD_ZH[token] || WORD_ZH[token.replace(/^use/, '')] || '';
    if (zh && !seen.has(zh)) { seen.add(zh); out.push(zh); }
    if (out.length >= 4) break;
  }
  return out.join('、');
}

// ───────────────────────────── comment masking ─────────────────────────────

function isRegexStart(out) {
  let i = out.length - 1;
  while (i >= 0 && /\s/.test(out[i])) i--;
  if (i < 0) return true;
  const c = out[i];
  if ('(=:[,!&|?{};>+-*%^~'.includes(c)) return true;
  if (/[A-Za-z_$]/.test(c)) {
    let j = i;
    while (j >= 0 && /[A-Za-z_$]/.test(out[j])) j--;
    const word = out.slice(j + 1, i + 1).join('');
    return ['return', 'case', 'throw', 'typeof', 'void', 'delete', 'in', 'of', 'instanceof', 'new', 'yield', 'await', 'else', 'do'].includes(word);
  }
  return false;
}

/** Replace comments (and optionally string contents) with spaces, preserving positions and newlines. */
function scanJs(text, maskStrings) {
  const out = [];
  let state = 'code';
  let i = 0;
  const n = text.length;
  const blank = value => out.push(maskStrings ? value.replace(/[^\n]/g, ' ') : value);
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    if (state === 'code') {
      if (c === '/' && d === '/') { state = 'line'; blank('  '); i += 2; continue; }
      if (c === '/' && d === '*') { state = 'block'; blank('  '); i += 2; continue; }
      if (c === "'" || c === '"') { state = c; blank(c); i++; continue; }
      if (c === '`') { state = 'template'; blank(c); i++; continue; }
      if (c === '/' && isRegexStart(out)) { state = 'regex'; blank(c); i++; continue; }
      out.push(c); i++; continue;
    }
    if (state === 'line') {
      if (c === '\n') { state = 'code'; out.push('\n'); } else out.push(' ');
      i++; continue;
    }
    if (state === 'block') {
      if (c === '*' && d === '/') { state = 'code'; out.push('  '); i += 2; continue; }
      out.push(c === '\n' ? '\n' : ' '); i++; continue;
    }
    if (state === 'regex') {
      if (c === '\\') { out.push(' ', ' '); i += 2; continue; }
      if (c === '\n') { state = 'code'; out.push('\n'); i++; continue; }
      if (c === '/') {
        state = 'code'; out.push(' '); i++;
        while (i < n && /[a-z]/i.test(text[i])) { out.push(' '); i++; }
        continue;
      }
      out.push(' '); i++; continue;
    }
    if (state === 'template') {
      if (c === '\\') { out.push(' ', ' '); i += 2; continue; }
      if (c === '`') { state = 'code'; out.push(' '); i++; continue; }
      out.push(c === '\n' ? '\n' : ' '); i++; continue;
    }
    // single / double quoted string
    if (c === '\\') { blank('\\\\'); i += 2; continue; }
    if (c === state) { state = 'code'; blank(c); i++; continue; }
    if (c === '\n') { state = 'code'; out.push('\n'); i++; continue; }
    blank(c); i++;
  }
  return out.join('');
}

function scanPython(text, maskStrings) {
  const out = [];
  let state = 'code';
  let i = 0;
  const n = text.length;
  const blank = value => out.push(maskStrings ? value.replace(/[^\n]/g, ' ') : value);
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    const e = text[i + 2];
    if (state === 'code') {
      if (c === '#') { state = 'comment'; blank(c); i++; continue; }
      if ((c === '"' || c === "'") && d === c && e === c) { state = c + c + c; blank('   '); i += 3; continue; }
      if (c === '"' || c === "'") { state = c; blank(c); i++; continue; }
      out.push(c); i++; continue;
    }
    if (state === 'comment') {
      if (c === '\n') { state = 'code'; out.push('\n'); } else out.push(' ');
      i++; continue;
    }
    if (state.length === 3) {
      if (c === '\\') { blank('\\\\'); i += 2; continue; }
      if (c === state[0] && d === state[0] && e === state[0]) { state = 'code'; blank('   '); i += 3; continue; }
      blank(c); i++; continue;
    }
    if (c === '\\') { blank('\\\\'); i += 2; continue; }
    if (c === state) { state = 'code'; blank(c); i++; continue; }
    if (c === '\n') { state = 'code'; out.push('\n'); i++; continue; }
    blank(c); i++;
  }
  return out.join('');
}

function splitLines(text) {
  return text.split('\n');
}

function leadingSpaces(line) {
  const m = line.match(/^[ \t]*/);
  return m ? m[0].replace(/\t/g, '    ').length : 0;
}

function lineStarts(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  return starts;
}

function lineAt(starts, index) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= index) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}

function findMatchingBrace(masked, open) {
  let depth = 0;
  for (let i = open; i < masked.length; i++) {
    const c = masked[i];
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

function findMatchingParen(masked, open) {
  let depth = 0;
  for (let i = open; i < masked.length; i++) {
    const c = masked[i];
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

const NOT_CALL = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'await', 'new', 'super',
  'import', 'void', 'delete', 'throw', 'case', 'else', 'do', 'with', 'yield', 'instanceof', 'in', 'of',
  'this', 'finally', 'try', 'class', 'extends', 'constructor', 'get', 'set', 'async', 'static', 'var',
  'let', 'const', 'def', 'elif', 'except', 'raise', 'lambda', 'assert', 'pass', 'break', 'continue',
  'from', 'as', 'global', 'nonlocal', 'del', 'and', 'or', 'not', 'is', 'match', 'when', 'print',
]);

function extractCalls(bodyMasked) {
  const out = new Set();
  const re = /\b([A-Za-z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = re.exec(bodyMasked))) {
    if (!NOT_CALL.has(m[1])) out.add(m[1]);
    if (out.size >= 40) break;
  }
  return [...out];
}

function headerCommentOf(text, family) {
  let s = normalizeNewlines(text);
  if (s.startsWith('#!')) {
    const nl = s.indexOf('\n');
    s = nl < 0 ? '' : s.slice(nl + 1);
  }
  let raw = '';
  if (family === 'python') {
    const m = s.match(/^\s*(?:r|u|b|f)?("""|''')([\s\S]*?)\1/);
    if (m) raw = m[2];
    if (!raw) {
      const lines = s.split('\n');
      const bits = [];
      for (const line of lines) {
        const t = line.trim();
        if (t.startsWith('#')) bits.push(t.replace(/^#+\s?/, ''));
        else if (t) break;
      }
      raw = bits.join(' ');
    }
  } else if (family === 'js' || family === 'generic' || family === 'web' || family === 'style') {
    const m = s.match(/^\s*(?:\/\*+([\s\S]*?)\*\/|\/\/+([^\n]*))/);
    if (m) raw = m[1] ?? m[2] ?? '';
    if (!raw) {
      const lines = s.split('\n');
      const bits = [];
      for (const line of lines) {
        const t = line.trim();
        if (t.startsWith('//')) bits.push(t.replace(/^\/\/+\s?/, ''));
        else if (t === '' ) continue;
        else break;
      }
      raw = bits.join(' ');
    }
  }
  raw = raw.replace(/^\s*[\s*#/]+/g, '').replace(/\s+/g, ' ').trim();
  if (!raw || raw.length < 3) return '';
  if (/copyright|licen[cs]e|eslint|prettier|@ts-|use strict|^[\s*@]+$|jshint|globals?/i.test(raw)) return '';
  return truncate(raw, 140);
}

// ───────────────────────────── JavaScript / TypeScript ─────────────────────────────

function parseImportBindings(clause, spec) {
  const bindings = [];
  let c = String(clause || '').trim().replace(/^type\s+/, '');
  if (!c) return bindings;
  const brace = c.match(/\{([\s\S]*?)\}/);
  if (brace) {
    for (const part of brace[1].split(',')) {
      let item = part.trim().replace(/^type\s+/, '');
      if (!item) continue;
      const m = item.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
      if (m) bindings.push({ local: m[2] || m[1], imported: m[1], spec });
    }
    c = c.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim();
  }
  if (!c) return bindings;
  const ns = c.match(/\*\s+as\s+([A-Za-z_$][\w$]*)/);
  if (ns) { bindings.push({ local: ns[1], imported: '*', spec }); return bindings; }
  const name = c.split(/\s+/)[0];
  if (/^[A-Za-z_$][\w$]*$/.test(name)) bindings.push({ local: name, imported: 'default', spec });
  return bindings;
}

function parseJsModule(path, text) {
  const masked = scanJs(text, true);
  const noComments = scanJs(text, false);
  const starts = lineStarts(text);
  const rawImports = [];
  const seenSpecs = new Map();
  const addImport = (spec, bindings) => {
    if (!spec) return;
    if (!seenSpecs.has(spec)) {
      const record = { spec, bindings: [] };
      seenSpecs.set(spec, record);
      rawImports.push(record);
    }
    seenSpecs.get(spec).bindings.push(...(bindings || []));
  };

  // import ... from 'spec'
  {
    const re = /(?:^|[\n;])\s*import\s+(?:type\s+)?([^;'"]*?)\s+from\s+['"]([^'"\n]+)['"]/g;
    let m;
    while ((m = re.exec(noComments))) {
      const kw = noComments.indexOf('import', m.index);
      if (kw < 0 || masked.slice(kw, kw + 6) !== 'import') continue;
      addImport(m[2], parseImportBindings(m[1], m[2]));
    }
  }
  // import 'spec' (side effect)
  {
    const re = /(?:^|[\n;])\s*import\s+['"]([^'"\n]+)['"]/g;
    let m;
    while ((m = re.exec(noComments))) {
      const kw = noComments.indexOf('import', m.index);
      if (kw < 0 || masked.slice(kw, kw + 6) !== 'import') continue;
      addImport(m[1], []);
    }
  }
  // export ... from 'spec'
  {
    const re = /(?:^|[\n;])\s*export\s+(?:type\s+)?(?:\*\s*(?:as\s+[\w$]+\s*)?|\{[^}]*\}\s*)from\s+['"]([^'"\n]+)['"]/g;
    let m;
    while ((m = re.exec(noComments))) {
      const kw = noComments.indexOf('export', m.index);
      if (kw < 0 || masked.slice(kw, kw + 6) !== 'export') continue;
      addImport(m[1], []);
    }
  }
  // dynamic import('spec')
  {
    const re = /\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/g;
    let m;
    while ((m = re.exec(noComments))) {
      if (masked.slice(m.index, m.index + 6) !== 'import') continue;
      addImport(m[1], []);
    }
  }
  // require('spec')
  {
    const re = /\brequire\(\s*['"]([^'"\n]+)['"]\s*\)/g;
    let m;
    while ((m = re.exec(noComments))) {
      if (masked.slice(m.index, m.index + 7) !== 'require') continue;
      addImport(m[1], []);
    }
  }

  const exports = new Set();
  {
    const re = /\bexport\s+(?:default\s+)?(?:async\s+)?(?:function\s*\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g;
    let m;
    while ((m = re.exec(masked))) exports.add(m[1]);
    const re2 = /\bexport\s*\{([^}]*)\}/g;
    while ((m = re2.exec(masked))) {
      for (const part of m[1].split(',')) {
        const p = part.trim().replace(/^type\s+/, '');
        if (!p) continue;
        const mm = p.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
        if (mm) exports.add(mm[2] || mm[1]);
      }
    }
    const re3 = /\bexports\.([A-Za-z_$][\w$]*)\s*=/g;
    while ((m = re3.exec(masked))) exports.add(m[1]);
    const re4 = /\bmodule\.exports\s*=\s*\{([^}]*)\}/g;
    while ((m = re4.exec(masked))) {
      for (const part of m[1].split(',')) {
        const mm = part.trim().match(/^([A-Za-z_$][\w$]*)\s*(?::|$)/);
        if (mm) exports.add(mm[1]);
      }
    }
    const re5 = /\bmodule\.exports\s*=\s*([A-Za-z_$][\w$]*)\s*(?:;|$)/gm;
    while ((m = re5.exec(masked))) { exports.add(m[1]); exports.add('default'); }
    if (/\bexport\s+default\b/.test(masked)) exports.add('default');
  }

  const functions = [];
  const classes = [];

  const bounds = (bodyOpen, bodyClose) => ({
    startIndex: bodyOpen,
    endIndex: bodyClose + 1,
    body: masked.slice(bodyOpen, bodyClose + 1),
  });

  const pushFunction = (name, kind, opts) => {
    const b = bounds(opts.open, opts.close);
    const calls = extractCalls(b.body);
    const line = lineAt(starts, opts.startIndex);
    const endLine = lineAt(starts, opts.close);
    const lineStart = starts[line - 1];
    const pre = masked.slice(lineStart, opts.startIndex);
    const isExported = kind === 'method' ? false : /\bexport\b/.test(pre) || /\bexport\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)/.test(masked.slice(Math.max(0, opts.startIndex - 60), opts.startIndex + 20));
    functions.push({
      name,
      kind,
      line,
      endLine,
      params: opts.params || [],
      isAsync: Boolean(opts.async),
      isExported: Boolean(isExported),
      isMethod: kind === 'method',
      className: opts.className || null,
      calls,
      returnsValue: /\breturn\b\s*[^;\s}]/.test(b.body),
      hasAwait: /\bawait\b/.test(b.body),
      branches: (b.body.match(/\b(?:if|for|while|case|catch)\b/g) || []).length + (b.body.match(/&&|\|\||\?(?![.?])/g) || []).length,
      lines: endLine - line + 1,
      decorators: opts.decorators || [],
      arrow: Boolean(opts.arrow),
      startIndex: opts.startIndex,
      endIndex: opts.close + 1,
    });
  };

  // class declarations first (need ranges for methods)
  {
    const re = /\bclass\s+([A-Za-z_$][\w$]*)(?:\s+extends\s+([A-Za-z_$][\w$.]+))?/g;
    let m;
    while ((m = re.exec(masked))) {
      // Skip class expressions that are assigned: only top-level-ish declarations need this list.
      const open = masked.indexOf('{', re.lastIndex);
      if (open < 0) continue;
      const close = findMatchingBrace(masked, open);
      if (close < 0) continue;
      const line = lineAt(starts, m.index);
      const endLine = lineAt(starts, close);
      const cls = {
        name: m[1], extends: m[2] || null, line, endLine,
        summary: `这是一个名叫 \`${m[1]}\` 的类（可以把它当成制作一类对象的“模板”）${m[2] ? `，它继承自 \`${m[2]}\`` : ''}。`,
        startIndex: m.index, endIndex: close + 1, open, close,
      };
      classes.push(cls);
      // methods at depth 1 of the class body
      const bodyStart = open + 1;
      const methodRe = /(^|\n)([ \t]*)(?:(?:public|private|protected|static|async|override|readonly|abstract|get|set)\s+)*\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?::[^{;\n]+)?\{/g;
      let mm;
      const bodyText = masked.slice(bodyStart, close);
      while ((mm = methodRe.exec(bodyText))) {
        const abs = bodyStart + mm.index + mm[1].length + mm[2].length;
        // compute depth at abs from open
        let depth = 0;
        for (let k = open; k < abs; k++) {
          if (masked[k] === '{') depth++;
          else if (masked[k] === '}') depth--;
        }
        if (depth !== 1) continue;
        const name = mm[3];
        if (['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'else', 'do', 'try', 'new'].includes(name)) continue;
        const parenPos = masked.indexOf('(', abs);
        const parenEnd = parenPos < 0 ? -1 : findMatchingParen(masked, parenPos);
        const bracePos = parenEnd < 0 ? -1 : masked.indexOf('{', parenEnd + 1);
        if (bracePos < 0 || bracePos > close) continue;
        const mclose = findMatchingBrace(masked, bracePos);
        if (mclose < 0 || mclose > close) continue;
        // skip if nested class method duplicates something already recorded later
        pushFunction(name, 'method', {
          open: bracePos, close: mclose, startIndex: abs,
          params: cleanParams(mm[4]), async: /\basync\b/.test(mm[0]), className: cls.name,
        });
      }
    }
  }

  // function declarations
  {
    const re = /\b(?:async\s+)?function\s*\*?\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/g;
    let m;
    while ((m = re.exec(masked))) {
      const before = masked.slice(0, m.index).replace(/\s+$/, '');
      const prev = before.slice(-1);
      if (prev && '=(:,[?!'.includes(prev)) continue;
      let open = masked.indexOf('{', re.lastIndex);
      if (open < 0) continue;
      const between = masked.slice(re.lastIndex, open);
      if (between.includes(';') || open - re.lastIndex > 400) continue;
      const close = findMatchingBrace(masked, open);
      if (close < 0) continue;
      if (functions.some(f => f.startIndex <= m.index && m.index < f.endIndex)) continue;
      pushFunction(m[1], 'function', {
        open, close, startIndex: m.index,
        params: cleanParams(m[2]), async: /^\s*async\b/.test(masked.slice(m.index, m.index + 10)),
      });
    }
  }

  // arrow functions and function expressions assigned to variables
  {
    const re = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=;\n]+)?=\s*(async\s+)?(?:\(([^)]*)\)|([A-Za-z_$][\w$]*))\s*=>/g;
    let m;
    while ((m = re.exec(masked))) {
      const name = m[1];
      const paramsRaw = m[3] !== undefined ? m[3] : (m[4] || '');
      let j = re.lastIndex;
      while (j < masked.length && /\s/.test(masked[j])) j++;
      let open, close, endIndex;
      if (masked[j] === '{') {
        open = j;
        close = findMatchingBrace(masked, open);
        if (close < 0) continue;
        endIndex = close + 1;
      } else {
        // expression body: up to the semicolon / line end at bracket depth 0
        let depth = 0;
        let k = j;
        for (; k < masked.length; k++) {
          const c = masked[k];
          if (c === '(' || c === '[' || c === '{') depth++;
          else if (c === ')' || c === ']' || c === '}') { if (depth === 0) break; depth--; }
          else if (depth === 0 && (c === ';' || c === '\n')) break;
        }
        open = j;
        close = Math.max(j, k - 1);
        endIndex = k;
      }
      const line = lineAt(starts, m.index);
      const endLine = lineAt(starts, endIndex);
      const body = masked.slice(open, close + 1);
      const lineStart = starts[line - 1];
      const pre = masked.slice(lineStart, m.index);
      functions.push({
        name,
        kind: 'arrow',
        line,
        endLine,
        params: cleanParams(paramsRaw),
        isAsync: Boolean(m[2]),
        isExported: /\bexport\b/.test(pre),
        isMethod: false,
        className: null,
        calls: extractCalls(body),
        returnsValue: masked[j] !== '{' || /\breturn\b\s*[^;\s}]/.test(body),
        hasAwait: /\bawait\b/.test(body),
        branches: (body.match(/\b(?:if|for|while|case|catch)\b/g) || []).length + (body.match(/&&|\|\||\?(?![.?])/g) || []).length,
        lines: endLine - line + 1,
        decorators: [],
        arrow: true,
        startIndex: m.index,
        endIndex,
      });
    }
  }

  // const foo = function (...) { ... }
  {
    const re = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=;\n]+)?=\s*(async\s+)?function\s*\*?\s*[A-Za-z_$][\w$]*\s*\(([^)]*)\)/g;
    let m;
    while ((m = re.exec(masked))) {
      let open = masked.indexOf('{', re.lastIndex);
      if (open < 0) continue;
      const close = findMatchingBrace(masked, open);
      if (close < 0) continue;
      if (functions.some(f => f.startIndex <= m.index && m.index < f.endIndex)) continue;
      pushFunction(m[1], 'function', {
        open, close, startIndex: m.index, params: cleanParams(m[3]), async: Boolean(m[2]),
      });
    }
  }

  // CommonJS exports: exports.foo = (...) => ... / module.exports.foo = function (...) {...}
  {
    const arrowRe = /\b(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=\s*(async\s+)?(?:\(([^)]*)\)|([A-Za-z_$][\w$]*))\s*=>/g;
    let m;
    while ((m = arrowRe.exec(masked))) {
      const name = m[1];
      const paramsRaw = m[3] !== undefined ? m[3] : (m[4] || '');
      let j = arrowRe.lastIndex;
      while (j < masked.length && /\s/.test(masked[j])) j++;
      let open, close, endIndex;
      if (masked[j] === '{') {
        open = j;
        close = findMatchingBrace(masked, open);
        if (close < 0) continue;
        endIndex = close + 1;
      } else {
        let depth = 0;
        let k = j;
        for (; k < masked.length; k++) {
          const c = masked[k];
          if (c === '(' || c === '[' || c === '{') depth++;
          else if (c === ')' || c === ']' || c === '}') { if (depth === 0) break; depth--; }
          else if (depth === 0 && (c === ';' || c === '\n')) break;
        }
        open = j;
        close = Math.max(j, k - 1);
        endIndex = k;
      }
      const line = lineAt(starts, m.index);
      const endLine = lineAt(starts, endIndex);
      const body = masked.slice(open, close + 1);
      if (functions.some(f => f.startIndex <= m.index && m.index < f.endIndex)) continue;
      functions.push({
        name, kind: 'arrow', line, endLine, params: cleanParams(paramsRaw),
        isAsync: Boolean(m[2]), isExported: true, isMethod: false, className: null,
        calls: extractCalls(body),
        returnsValue: masked[j] !== '{' || /\breturn\b\s*[^;\s}]/.test(body),
        hasAwait: /\bawait\b/.test(body),
        branches: (body.match(/\b(?:if|for|while|case|catch)\b/g) || []).length + (body.match(/&&|\|\||\?(?![.?])/g) || []).length,
        lines: endLine - line + 1, decorators: [], arrow: true,
        startIndex: m.index, endIndex,
      });
    }
    const fnRe = /\b(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=\s*(async\s+)?function\s*\*?\s*[A-Za-z_$][\w$]*\s*\(([^)]*)\)/g;
    while ((m = fnRe.exec(masked))) {
      const parenPos = masked.indexOf('(', m.index + m[0].indexOf('function'));
      const parenEnd = parenPos < 0 ? -1 : findMatchingParen(masked, parenPos);
      const open = parenEnd < 0 ? -1 : masked.indexOf('{', parenEnd + 1);
      if (open < 0) continue;
      const close = findMatchingBrace(masked, open);
      if (close < 0) continue;
      if (functions.some(f => f.startIndex <= m.index && m.index < f.endIndex)) continue;
      pushFunction(m[1], 'function', {
        open, close, startIndex: m.index, params: cleanParams(m[3]), async: Boolean(m[2]),
      });
      const last = functions[functions.length - 1];
      if (last) last.isExported = true;
    }
  }

  // dedupe by (name, line) and sort
  const seen = new Set();
  const cleaned = [];
  for (const f of functions.sort((a, b) => a.line - b.line || a.name.localeCompare(b.name))) {
    const key = f.name + '@' + f.line;
    if (seen.has(key)) continue;
    seen.add(key);
    delete f.startIndex;
    delete f.endIndex;
    cleaned.push(f);
  }
  classes.sort((a, b) => a.line - b.line);
  for (const c of classes) { delete c.startIndex; delete c.endIndex; delete c.open; delete c.close; }

  // top-level calls (outside all function bodies)
  const covered = [];
  {
    const all = [];
    for (const f of functions) {
      const line = f.line;
      // find ranges again from cleaned metadata is lost; approximate via line intervals
      all.push([line, f.endLine]);
    }
    for (const c of classes) all.push([c.line, c.endLine]);
    all.sort((a, b) => a[0] - b[0]);
    const lines = splitLines(masked);
    const top = new Set();
    for (let li = 0; li < lines.length; li++) {
      const ln = li + 1;
      if (all.some(([a, b]) => ln >= a && ln <= b)) continue;
      const trimmed = lines[li].trim();
      if (!trimmed || trimmed.startsWith('import ') || trimmed.startsWith('export ')) continue;
      const re = /\b([A-Za-z_$][\w$]*)\s*\(/g;
      let m;
      while ((m = re.exec(lines[li]))) if (!NOT_CALL.has(m[1])) top.add(m[1]);
      if (top.size > 30) break;
    }
    covered.push(...top);
  }

  return {
    rawImports,
    exports: [...exports],
    functions: cleaned,
    classes,
    topCalls: covered,
    headerComment: headerCommentOf(text, 'js'),
    family: 'js',
  };
}

// ───────────────────────────── Python ─────────────────────────────

function pythonImportRecords(text) {
  const lines = splitLines(text);
  const records = [];
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const f = line.match(/^([ \t]*)from\s+([.\w]+)\s+import\s+(.+)$/);
    if (f) {
      const bindings = [];
      for (const part of f[3].replace(/[()]/g, '').split(',')) {
        const bit = part.trim().replace(/\s+#.*$/, '');
        if (!bit || bit === '*') continue;
        const m = bit.match(/^([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?$/);
        if (m) bindings.push({ local: m[2] || m[1], imported: m[1], spec: f[2] });
      }
      records.push({ spec: f[2], bindings, names: bindings.map(b => b.imported), line: li + 1 });
      continue;
    }
    const im = line.match(/^([ \t]*)import\s+(.+)$/);
    if (im) {
      for (const part of im[2].split(',')) {
        const m = part.trim().match(/^([A-Za-z_][\w.]*)(?:\s+as\s+([A-Za-z_]\w*))?$/);
        if (m) {
          const local = m[2] || m[1].split('.')[0];
          records.push({ spec: m[1], bindings: [{ local, imported: m[1], spec: m[1] }], names: [m[1]], line: li + 1 });
        }
      }
    }
  }
  return records;
}

function parsePythonModule(path, text) {
  const masked = scanPython(text, true);
  const noComments = scanPython(text, false);
  const lines = splitLines(text);
  const maskedLines = splitLines(masked);
  const rawImports = pythonImportRecords(noComments);
  const functions = [];
  const classes = [];
  const linesCount = lines.length;

  const blockEnd = (startLi, baseIndent) => {
    let last = startLi;
    for (let j = startLi + 1; j < lines.length; j++) {
      if (!lines[j].trim()) continue;
      if (leadingSpaces(lines[j]) > baseIndent) last = j; else break;
    }
    return last;
  };

  // classes
  for (let li = 0; li < lines.length; li++) {
    const m = maskedLines[li].match(/^([ \t]*)class\s+([A-Za-z_]\w*)\s*(?:\(([^)]*)\))?\s*:/);
    if (!m) continue;
    const indent = leadingSpaces(lines[li]);
    const endLi = blockEnd(li, indent);
    classes.push({
      name: m[2], extends: (m[3] || '').trim() || null, line: li + 1, endLine: endLi + 1,
      indent, summary: `这是一个名叫 \`${m[2]}\` 的类（可以把它当成制作一类对象的“模板”）${m[3] ? `，它继承自 ${m[3].trim()}` : ''}。`,
    });
  }

  // functions (including methods)
  for (let li = 0; li < lines.length; li++) {
    const m = maskedLines[li].match(/^([ \t]*)(async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*[^:]+)?\s*:/);
    if (!m) continue;
    const indent = leadingSpaces(lines[li]);
    const endLi = blockEnd(li, indent);
    const name = m[3];
    const bodyStartIdx = lines.slice(0, li).join('\n').length + (li ? 1 : 0);
    const body = maskedLines.slice(li, endLi + 1).join('\n');
    const cls = [...classes].reverse().find(c => c.indent < indent && li + 1 > c.line && li + 1 <= c.endLine);
    const decorators = [];
    for (let k = li - 1; k >= 0; k--) {
      const t = lines[k].trim();
      if (!t) continue;
      if (t.startsWith('@')) decorators.unshift(t.replace(/\s*\(.*$/, ''));
      else break;
    }
    functions.push({
      name,
      kind: cls ? 'method' : 'function',
      line: li + 1,
      endLine: endLi + 1,
      params: cleanParams(m[4]),
      isAsync: Boolean(m[2]),
      isExported: !cls, // Python module-level names are importable
      isMethod: Boolean(cls),
      className: cls ? cls.name : null,
      calls: extractCalls(body),
      returnsValue: /\breturn\b\s*[^\s#]/.test(body),
      hasAwait: /\bawait\b/.test(body),
      branches: (body.match(/\b(?:if|elif|for|while|except)\b/g) || []).length,
      lines: endLi - li + 1,
      decorators,
      arrow: false,
    });
    void bodyStartIdx;
  }

  // top-level calls
  const top = new Set();
  const fnLines = [];
  for (const f of functions) fnLines.push([f.line, f.endLine]);
  for (let li = 0; li < maskedLines.length; li++) {
    const ln = li + 1;
    if (fnLines.some(([a, b]) => ln >= a && ln <= b)) continue;
    if (leadingSpaces(lines[li]) > 0) continue;
    const line = maskedLines[li].trim();
    if (!line || /^(?:import|from|def|class|if __name__)/.test(line)) continue;
    const re = /\b([A-Za-z_]\w*)\s*\(/g;
    let m;
    while ((m = re.exec(line))) if (!NOT_CALL.has(m[1])) top.add(m[1]);
  }

  return {
    rawImports,
    exports: functions.filter(f => !f.isMethod).map(f => f.name),
    functions,
    classes,
    topCalls: [...top],
    headerComment: headerCommentOf(text, 'python'),
    family: 'python',
  };
}

// ───────────────────────────── generic languages ─────────────────────────────

function parseGenericModule(path, text) {
  const ext = extOf(path);
  const masked = (ext === 'rb' || ext === 'sh' || ext === 'bash' || ext === 'php' || ext === 'ps1')
    ? scanPython(text, true)
    : scanJs(text, true);
  const starts = lineStarts(text);
  const lines = splitLines(masked);
  const rawImports = [];

  // simple includes / imports
  {
    const re = /(?:^|[\n;])\s*#\s*include\s*[<"]([^>"]+)[>"]/g;
    let m;
    while ((m = re.exec(text))) rawImports.push({ spec: m[1], bindings: [] });
    const re2 = /(?:^|[\n;])\s*import\s+(?:[^;\n]*\s+from\s+)?['"]([^'"\n]+)['"]/g;
    while ((m = re2.exec(text))) rawImports.push({ spec: m[1], bindings: [] });
    const re3 = /(?:^|[\n;])\s*using\s+([\w.]+)\s*;/g;
    while ((m = re3.exec(text))) rawImports.push({ spec: m[1], bindings: [] });
  }

  const functions = [];
  const classes = [];
  const addFn = (name, startIdx, paramsRaw) => {
    if (!name || NOT_CALL.has(name)) return;
    const parenPos = masked.indexOf('(', startIdx);
    const parenEnd = parenPos < 0 ? -1 : findMatchingParen(masked, parenPos);
    let open = parenEnd < 0 ? -1 : masked.indexOf('{', parenEnd + 1);
    if (open < 0) return;
    const between = masked.slice(startIdx, open);
    if (between.includes(';')) return;
    const close = findMatchingBrace(masked, open);
    if (close < 0) return;
    const body = masked.slice(open, close + 1);
    const line = lineAt(starts, startIdx);
    const endLine = lineAt(starts, close);
    if (functions.some(f => f.line === line && f.name === name)) return;
    functions.push({
      name, kind: 'function', line, endLine, params: cleanParams(paramsRaw),
      isAsync: /\basync\b/.test(masked.slice(Math.max(0, startIdx - 60), startIdx + 30)),
      isExported: /^(?:export|pub|public)\b/.test(masked.slice(Math.max(0, starts[line - 1]), startIdx).trim()),
      isMethod: false, className: null, calls: extractCalls(body),
      returnsValue: /\breturn\b\s*[^;\s}]/.test(body), hasAwait: /\bawait\b/.test(body),
      branches: (body.match(/\b(?:if|for|while|case|catch)\b/g) || []).length,
      lines: endLine - line + 1, decorators: [], arrow: false,
    });
  };

  const control = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'else', 'do', 'try', 'new', 'typeof', 'delete', 'throw', 'case', 'sizeof', 'foreach', 'synchronized', 'using', 'lock', 'match', 'when', 'select', 'defer']);

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    let m = line.match(/^\s*(?:export\s+)?(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)\s*(?:<[^>]*>)?\s*\(([^)]*)\)/);
    if (m) { addFn(m[1], starts[li] + line.indexOf(m[1]) - 0, m[2]); continue; }
    m = line.match(/function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/);
    if (m) { addFn(m[1], starts[li] + line.indexOf('function'), m[2]); continue; }
    m = line.match(/^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*\(([^)]*)\)/);
    if (m) { addFn(m[1], starts[li] + line.indexOf('func'), m[2]); continue; }
    m = line.match(/^\s*(?:(?:public|private|protected|static|final|abstract|async|override|virtual|inline|extern|export)\s+)*([A-Za-z_][\w<>\[\],.?*\s&]*?)\s+([A-Za-z_$][\w$]*)\s*\(([^;{}()]*)\)\s*(?:const\s*)?(?:throws\s+[^{]+)?\{/);
    if (m && !control.has(m[2]) && !['class', 'interface', 'enum', 'struct'].includes(m[1].trim())) {
      addFn(m[2], starts[li] + line.indexOf(m[2]), m[3]); continue;
    }
    const cm = line.match(/^\s*(?:(?:public|private|protected|abstract|final|static|export)\s+)*(?:class|interface|struct|enum|trait)\s+([A-Za-z_]\w*)/);
    if (cm) {
      const open = masked.indexOf('{', starts[li]);
      const close = open >= 0 ? findMatchingBrace(masked, open) : -1;
      classes.push({
        name: cm[1], extends: null, line: li + 1, endLine: close >= 0 ? lineAt(starts, close) : li + 1,
        summary: `这是一个名叫 \`${cm[1]}\` 的类或类型定义。`,
      });
    }
  }

  return {
    rawImports,
    exports: [],
    functions: functions.sort((a, b) => a.line - b.line),
    classes: classes.sort((a, b) => a.line - b.line),
    topCalls: [],
    headerComment: headerCommentOf(text, ext === 'rb' || ext === 'sh' || ext === 'bash' || ext === 'php' ? 'python' : 'generic'),
    family: 'generic',
  };
}

// ───────────────────────────── web files ─────────────────────────────

function parseWebModule(path, text, family) {
  const ext = extOf(path);
  const rawImports = [];
  if (family === 'web' && (ext === 'html' || ext === 'htm')) {
    const re = /<(?:script|link|img|a)[^>]+(?:src|href)\s*=\s*["']([^"']+)["']/gi;
    let m;
    while ((m = re.exec(text))) {
      const spec = m[1];
      if (/^(?:https?:)?\/\//.test(spec) || spec.startsWith('#') || spec.startsWith('data:')) continue;
      rawImports.push({ spec, bindings: [] });
    }
  } else if (ext === 'vue' || ext === 'svelte') {
    // script block imports and style links
    const jsLike = text.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<template[\s\S]*?<\/template>/gi, '');
    const inner = parseJsModule(path + '.js', jsLike);
    rawImports.push(...inner.rawImports);
    return {
      rawImports, exports: inner.exports, functions: inner.functions, classes: inner.classes,
      topCalls: inner.topCalls, headerComment: headerCommentOf(text, 'generic'), family: 'web',
    };
  } else if (family === 'style') {
    const re = /@import\s+(?:url\()?\s*["']([^"']+)["']/gi;
    let m;
    while ((m = re.exec(text))) rawImports.push({ spec: m[1], bindings: [] });
  }
  return {
    rawImports, exports: [], functions: [], classes: [], topCalls: [],
    headerComment: headerCommentOf(text, family === 'style' ? 'style' : 'web'), family: family,
  };
}

// ───────────────────────────── import resolution ─────────────────────────────

const JS_EXTS = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.mts', '.cts', '.vue', '.svelte', '.json', '.css', '.scss', '.less'];

function fileExistsCandidates(base, exts, has) {
  if (!base) return null;
  if (has(base)) return base;
  for (const e of exts) if (has(base + e)) return base + e;
  for (const e of exts) if (has(base + '/index' + e)) return base + '/index' + e;
  return null;
}

function resolveJsSpec(fromPath, spec, has) {
  let s = spec.split('?')[0].split('#')[0];
  if (!s) return null;
  if (s.startsWith('.')) {
    const base = joinPath(dirOf(fromPath), s);
    const found = fileExistsCandidates(base, JS_EXTS, has);
    if (found) return found;
    if (has(base.replace(/\.[^./]+$/, '') + '.js')) return base.replace(/\.[^./]+$/, '') + '.js';
    return null;
  }
  if (s.startsWith('/')) return fileExistsCandidates(s.replace(/^\/+/, ''), JS_EXTS, has);
  if (s.startsWith('@/')) return fileExistsCandidates('src/' + s.slice(2), JS_EXTS, has) || fileExistsCandidates(s.slice(2), JS_EXTS, has);
  if (s.startsWith('~/')) return fileExistsCandidates('src/' + s.slice(2), JS_EXTS, has) || fileExistsCandidates(s.slice(2), JS_EXTS, has);
  if (s.startsWith('src/')) return fileExistsCandidates(s, JS_EXTS, has);
  return null;
}

function resolvePythonSpec(fromPath, rec, has) {
  const spec = rec.spec;
  let bases = [];
  if (spec.startsWith('.')) {
    const dots = (spec.match(/^\.+/) || [''])[0].length;
    const rest = spec.replace(/^\.+/, '').replace(/\./g, '/');
    let dir = dirOf(fromPath);
    for (let i = 1; i < dots; i++) dir = dirOf(dir);
    if (rest) bases.push(joinPath(dir, rest));
    else bases.push(dir);
  } else {
    bases.push(spec.replace(/\./g, '/'));
  }
  for (const base of bases) {
    const found = fileExistsCandidates(base, ['.py', '.pyw'], has);
    if (found) return found;
  }
  // from pkg import name  -> pkg/name.py
  for (const name of rec.names || []) {
    if (!name || name === '*') continue;
    for (const base of bases) {
      const found = fileExistsCandidates(joinPath(base, name), ['.py', '.pyw'], has);
      if (found) return found;
    }
  }
  // Absolute dotted imports can omit a leading source root.
  if (!spec.startsWith('.')) {
    for (const name of rec.names || []) {
      if (!name || name === '*') continue;
      const tail = spec.replace(/\./g, '/') + '/' + name;
      for (const candidate of [tail + '.py', tail + '/__init__.py']) if (has(candidate)) return candidate;
    }
  }
  return null;
}

function resolveGenericSpec(fromPath, spec, has) {
  const base = spec.startsWith('.') ? joinPath(dirOf(fromPath), spec) : spec;
  return fileExistsCandidates(base, ['', '.h', '.hpp', '.js', '.ts', '.py'], has);
}

// ───────────────────────────── project analysis ─────────────────────────────

const FAMILY_ORDER = ['js', 'python', 'generic', 'web', 'style'];

function familyLabel(family) {
  return family === 'js' ? 'JavaScript / TypeScript' : family === 'python' ? 'Python' : family === 'generic' ? '其他编程语言' : family === 'web' ? '网页' : family === 'style' ? '样式' : '其他';
}

function shortPath(p, max = 44) {
  return truncate(p, max);
}

function makeModuleAnalysis(path, text, family, entrySet, entryReasons) {
  const info = classifyFile(path);
  let parsed;
  if (family === 'js') parsed = parseJsModule(path, text);
  else if (family === 'python') parsed = parsePythonModule(path, text);
  else if (family === 'web' || family === 'style') parsed = parseWebModule(path, text, family);
  else parsed = parseGenericModule(path, text);
  return { parsed, info, isEntry: entrySet.has(path) };
}

function summarizeFunction(fn) {
  if (!fn || !fn.name) return '';
  if (fn.name === 'constructor') return '这是类的构造函数：用 new 创建这个类的对象时会先执行它。';
  const hint = nameHint(fn.name);
  let s = '';
  if (fn.isMethod) s = `这是类 \`${fn.className || ''}\` 里的一个方法，名叫 \`${fn.name}\`。`;
  else s = `这是一个名叫 \`${fn.name}\` 的函数`;
  if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  else s += '名字没有直接说明用途，可以看它的代码。';
  if (fn.params && fn.params.length) {
    const ps = fn.params.slice(0, 4).map(p => '`' + p + '`').join('、');
    s += `它会接收 ${fn.params.length} 个参数（调用时传进来的数据）：${ps}${fn.params.length > 4 ? ' 等' : ''}。`;
  } else {
    s += '它不需要参数。';
  }
  if (fn.isAsync || fn.hasAwait) s += '它是异步的：里面有需要等待的步骤。';
  if (fn.calls && fn.calls.length) {
    const cs = fn.calls.slice(0, 5).map(c => '`' + c + '`').join('、');
    s += `它里面调用了 ${cs}${fn.calls.length > 5 ? ' 等' : ''}。`;
  }
  if (fn.returnsValue) s += '它会把结果交还给调用它的地方。';
  if (fn.decorators && fn.decorators.length) s += `它带有装饰器 ${fn.decorators.slice(0, 2).join('、')}（给函数附加功能的写法）。`;
  return s;
}

function summarizeModule(m) {
  const hint = nameHint(baseOf(m.path).replace(/\.[^.]+$/, ''));
  let s = '';
  if (m.family === 'config') {
    s = `这是项目里的一个配置文件（${m.lang}）。它通常用来告诉程序一些设置或记录项目的“身份信息”，一般不会直接执行。`;
  } else if (m.family === 'doc') {
    s = '这是一份用文字写成的说明文档。它不参与程序运行，但常常能告诉我们这个项目是做什么的。';
  } else if (m.role === 'entry') {
    s = `这是「${m.roleLabel}」：程序很可能是从这里开始运行的。`;
    if (m.entryReason) s += `判断依据：${m.entryReason}。`;
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'style') {
    s = '这是一个样式文件，负责决定界面长什么样（颜色、大小、位置等）。';
  } else if (m.role === 'page' && m.family === 'web') {
    s = '这是一个网页文件，描述页面上有哪些内容和区域。';
  } else if (m.role === 'component') {
    s = '这是一个界面组件文件：它像一块可重复使用的积木，负责画界面的一部分。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'page') {
    s = '这是一个页面文件：用户看到的一整页内容通常由它来组织和显示。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'test') {
    s = '这是一个测试文件：它用来检查代码是不是按预期工作，一般不会在正式运行时执行。';
  } else if (m.role === 'service') {
    s = '这是一个服务文件：它通常负责处理某一类业务或数据（比如读数据库、算业务规则）。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'api') {
    s = '这是接口层文件：它规定或处理程序与外部（网页、其他程序）之间怎样传数据。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'router') {
    s = '这是路由文件：它负责把不同的网址对应到要执行的代码。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'model') {
    s = '这是数据模型相关的文件：它描述数据长什么样，或者有哪些字段。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'store') {
    s = '这是状态存储文件：它把程序运行中要记住的数据集中放在一起。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'util') {
    s = '这是一个放通用小工具的文件：里面通常是很多地方都会用到的小函数。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else if (m.role === 'script') {
    s = '这是一个脚本文件：它通常是为了完成某件具体任务而写的一串命令或步骤。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  } else {
    s = '这是一个普通的代码模块（可以理解为项目里的一个“零件”）。';
    if (hint) s += `从名字看，它大概和「${hint}」有关。`;
  }
  if (m.headerComment) s += `文件开头的注释写着：“${m.headerComment}”。`;
  const rel = [];
  if (m.imports.length) rel.push(`用到了 ${m.imports.length} 个内部文件`);
  if (m.importedBy.length) rel.push(`被 ${m.importedBy.length} 个文件使用`);
  if (m.externalImports.length) rel.push(`还引用了 ${m.externalImports.slice(0, 3).map(x => '`' + x + '`').join('、')}${m.externalImports.length > 3 ? ' 等' : ''} 外部库`);
  if (rel.length) s += `它${rel.join('，')}。`;
  if (m.functions.length) {
    s += `文件里定义了 ${m.functions.length} 个函数${m.classes.length ? `和 ${m.classes.length} 个类` : ''}。`;
  } else if (m.classes.length) {
    s += `文件里定义了 ${m.classes.length} 个类。`;
  } else if (m.family !== 'config' && m.family !== 'doc' && !rel.length) {
    s += '没有在这里发现函数或明显的依赖，它可能只包含简单的代码、配置、注释或样式。';
  }
  return s;
}

function makeGroups(modules, entryPaths) {
  const groups = new Map();
  for (const m of modules) {
    if (!m.isCode || entryPaths.has(m.path)) continue;
    const dir = dirOf(m.path);
    let key;
    if (!dir) key = '根目录';
    else {
      const bits = dir.split('/');
      key = bits.length <= 2 ? bits.join('/') : bits.slice(-2).join('/');
    }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m.path);
  }
  return groups;
}

function groupTitle(key) {
  if (key === '根目录') return '根目录';
  return key;
}

function groupRole(key) {
  const hint = nameHint(baseOf(key));
  if (hint) return hint;
  return '代码分组';
}

function buildDiagram(modules, entryPaths, entryReasons, groups) {
  if (!modules.some(m => m.isCode)) return null;
  const moduleByPath = new Map(modules.map(m => [m.path, m]));
  const entries = [...entryPaths].filter(p => moduleByPath.has(p)).slice(0, 3);
  const nodes = [];
  const columns = [];
  const width = 920;
  const nodeW = 262;
  const nodeH = 74;
  const gapY = 14;
  const top = 34;

  const xFor = [0, 329, 658];

  if (entries.length === 0) {
    // No detected entry: show a single "whole project" node.
    const rootGroupKey = '所有代码';
    const allFiles = modules.filter(m => m.isCode).map(m => m.path);
    nodes.push({
      id: 'all', column: 0, x: xFor[0], y: top, width: nodeW, height: nodeH,
      title: '整个项目', subtitle: `${modules.filter(m => m.isCode).length} 个代码文件`, kind: 'entry', moduleIds: allFiles,
    });
    columns.push({ key: 'all', title: '项目', column: 0, x: xFor[0], width: nodeW });
    return { width, height: top + nodeH + 14, columns, nodes, edges: [] };
  }

  // group stats
  const groupList = [...groups.entries()].map(([key, paths]) => ({ key, paths }));
  // Entry nodes
  entries.forEach((p, i) => {
    const m = moduleByPath.get(p);
    nodes.push({
      id: 'entry:' + p, column: 0, x: xFor[0], y: top + i * (nodeH + gapY), width: nodeW, height: nodeH,
      title: entries.length > 1 ? shortPath(p, 30) : baseOf(p), subtitle: `程序入口 · ${m ? m.lines : 0} 行`, kind: 'entry', moduleIds: [p],
      fullTitle: p,
    });
  });
  columns.push({ key: 'entry', title: '程序入口（从这看起）', column: 0, x: xFor[0], width: nodeW });

  const entrySet = new Set(entries);
  const groupConnections = new Map();
  const importEdges = [];
  for (const m of modules) {
    for (const to of m.imports) {
      const target = moduleByPath.get(to);
      if (!target) continue;
      let a = entrySet.has(m.path) ? 'E:' + m.path : (groups.has(groupsKeyOf(m.path, groups)) ? 'G:' + groupsKeyOf(m.path, groups) : null);
      let b = entrySet.has(target.path) ? null : groupsKeyOf(target.path, groups);
      if (a && b) importEdges.push([a, 'G:' + b]);
    }
  }
  function groupsKeyOf(p, gs) {
    for (const [k, arr] of gs) if (arr.includes(p)) return k;
    return null;
  }
  // choose which groups go into the middle column: those directly imported by entries first, then by degree.
  const direct = new Set();
  const degree = new Map();
  for (const [a, b] of importEdges) {
    degree.set(a, (degree.get(a) || 0) + 1);
    degree.set(b, (degree.get(b) || 0) + 1);
    const ae = a.startsWith('E:') ? entries.find(p => a === 'E:' + p) : null;
    if (ae) direct.add(b.slice(2));
  }
  const sortedGroups = groupList.slice().sort((a, b) => {
    const da = (direct.has(a.key) ? 100 : 0) + (degree.get('G:' + a.key) || 0);
    const db = (direct.has(b.key) ? 100 : 0) + (degree.get('G:' + b.key) || 0);
    return db - da || b.paths.length - a.paths.length || a.key.localeCompare(b.key);
  });
  const middle = sortedGroups.slice(0, 4);
  const rest = sortedGroups.slice(4);
  const groupNodeIds = new Map();
  middle.forEach((g, i) => {
    const id = 'group:' + g.key;
    groupNodeIds.set(g.key, id);
    nodes.push({
      id, column: 1, x: xFor[1], y: top + i * (nodeH + gapY), width: nodeW, height: nodeH,
      title: groupTitle(g.key), subtitle: `${groupRole(g.key)} · ${g.paths.length} 个文件`, kind: 'group', moduleIds: g.paths.slice(),
    });
  });
  if (middle.length) columns.push({ key: 'main', title: '主要模块分组', column: 1, x: xFor[1], width: nodeW });
  if (rest.length) {
    const restPaths = rest.flatMap(g => g.paths);
    const restNodeId = 'group:more';
    for (const g of rest) groupNodeIds.set(g.key, restNodeId);
    nodes.push({
      id: restNodeId, column: 2, x: xFor[2], y: top, width: nodeW, height: nodeH,
      title: `其他 ${rest.length} 个分组`, subtitle: `${restPaths.length} 个文件 · 点击查看`, kind: 'group', moduleIds: restPaths.slice(),
    });
    columns.push({ key: 'more', title: '其他分组', column: 2, x: xFor[2], width: nodeW });
  }

  // edges
  const edgeMap = new Map();
  for (const [a, b] of importEdges) {
    const toNode = (() => {
      if (a.startsWith('E:')) return 'entry:' + a.slice(2);
      return groupNodeIds.get(a.slice(2)) || null;
    })();
    const toTarget = (() => {
      if (b.startsWith('E:')) return null;
      const k = b.slice(2);
      if (middle.some(g => g.key === k)) return 'group:' + k;
      return groupNodeIds.get(k) || null;
    })();
    if (!toNode || !toTarget || toNode === toTarget) continue;
    const key = toNode + '>' + toTarget;
    edgeMap.set(key, (edgeMap.get(key) || 0) + 1);
  }
  const nodeById = new Map(nodes.map(n => [n.id, n]));
  const edges = [];
  for (const [key, weight] of [...edgeMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24)) {
    const [from, to] = key.split('>');
    const a = nodeById.get(from);
    const b = nodeById.get(to);
    if (!a || !b) continue;
    if (a.column === b.column) continue; // keep the overview readable
    edges.push({ from, to, weight });
  }
  const maxNodes = Math.max(...columns.map(c => nodes.filter(n => n.column === c.column).length), 0);
  const height = top + maxNodes * (nodeH + gapY) - gapY + 14;
  return { width, height, columns, nodes, edges };
}

function buildProject(input) {
  const warnings = [];
  if (Array.isArray(input.warnings)) warnings.push(...input.warnings.filter(w => typeof w === 'string'));
  const originalTitle = input.title || '未命名项目';
  let files = (input.files || []).map(f => ({ path: cleanPath(f.path), text: normalizeNewlines(f.text ?? '') })).filter(f => f.path);
  files = stripCommonRoot(files);
  const reportId = 'p-' + hashText(files.map(f => f.path + '\u0000' + f.text).join('\u0001'));

  const skipped = [];
  const usable = [];
  for (const f of files) {
    if (isIgnoredPath(f.path)) { skipped.push(f.path); continue; }
    usable.push(f);
  }
  if (skipped.length) warnings.push(`自动跳过了 ${skipped.length} 个自动生成或第三方文件（例如 node_modules、dist、lock 文件），它们通常不是你要读的代码。`);

  // Size guard: keep at most 320 modules sorted by relevance unknown at this point → take natural order but preserve entry-ish files.
  const infoByPath = new Map();
  for (const f of usable) infoByPath.set(f.path, classifyFile(f.path));
  let selected = usable.filter(f => infoByPath.get(f.path).family !== 'other');
  const droppedOther = usable.length - selected.length;
  if (droppedOther > 0) warnings.push(`有 ${droppedOther} 个文件不是常见的代码或文本类型，没有参与分析。`);
  if (selected.length > 320) {
    const priority = f => (/^(?:src\/)?(?:index|main|app|server)\./.test(f.path) ? 0 : infoByPath.get(f.path).isCode ? 1 : 2);
    selected = selected.slice().sort((a, b) => priority(a) - priority(b) || a.path.localeCompare(b.path)).slice(0, 320).sort((a, b) => a.path.localeCompare(b.path));
    warnings.push('这个项目比较大，只解析了最重要的前 320 个文件。');
  }

  const fileMap = new Map(selected.map(f => [f.path, f.text]));
  const has = p => fileMap.has(p);
  const codeFiles = selected.filter(f => infoByPath.get(f.path).isCode);

  // First pass: parse.
  const modules = [];
  for (const f of selected) {
    const info = infoByPath.get(f.path);
    const family = info.family === 'config' || info.family === 'doc' ? info.family : info.family;
    let parsed;
    const hit = input.cache?.get(f.path)
    if (hit && hit.hash === hashText(f.text) && hit.text === f.text) {
      parsed = JSON.parse(JSON.stringify(hit.parsed))
    } else if (family === 'js' || family === 'python' || family === 'generic' || family === 'web' || family === 'style') {
      parsed = family === 'js' ? parseJsModule(f.path, f.text)
        : family === 'python' ? parsePythonModule(f.path, f.text)
          : (family === 'web' || family === 'style') ? parseWebModule(f.path, f.text, family)
            : parseGenericModule(f.path, f.text);
    } else {
      parsed = { rawImports: [], exports: [], functions: [], classes: [], topCalls: [], headerComment: family === 'config' ? '' : headerCommentOf(f.text, 'generic'), family };
    }
    if (input.cache) {
      if (hit?.text === f.text) input.hits++
      input.cache.set(f.path,{hash:hashText(f.text),text:f.text,parsed:JSON.parse(JSON.stringify(parsed))})
    }
    modules.push({
      id: f.path,
      path: f.path,
      name: baseOf(f.path),
      ext: extOf(f.path),
      family,
      lang: info.lang,
      isCode: info.isCode,
      lines: countLines(f.text),
      bytes: f.text.length,
      ...parsed,
      imports: [],
      importedBy: [],
      externalImports: [],
      unresolvedImports: [],
      importBindings: [],
      role: 'module',
      roleLabel: ROLE_LABELS.module,
      summary: '',
      isEntry: false,
      entryReason: '',
      group: null,
    });
  }
  const moduleMap = new Map(modules.map(m => [m.path, m]));

  // Resolve imports.
  for (const m of modules) {
    const resolvedSet = new Set();
    const external = [];
    const unresolved = [];
    const bindings = [];
    for (const rec of m.rawImports) {
      let target = null;
      if (m.family === 'js') target = resolveJsSpec(m.path, rec.spec, has);
      else if (m.family === 'python') target = resolvePythonSpec(m.path, rec, has);
      else if (m.family === 'generic') target = resolveGenericSpec(m.path, rec.spec, has);
      else if (m.family === 'web' || m.family === 'style') target = resolveJsSpec(m.path, rec.spec, has) || fileExistsCandidates(joinPath(dirOf(m.path), rec.spec), ['', '.html', '.css'], has);
      if (target && moduleMap.has(target) && target !== m.path) {
        resolvedSet.add(target);
        for (const b of rec.bindings || []) bindings.push({ ...b, target });
      } else if (target === m.path) {
        // self reference – ignore
      } else if (m.family === 'js' || m.family === 'python' || m.family === 'web' || m.family === 'style') {
        if (m.family === 'python' && rec.spec.startsWith('.')) unresolved.push(rec.spec);
        else if (m.family !== 'python' || !/^(?:[a-z_]\w*(?:\.[a-z_]\w*)*)$/i.test(rec.spec) || rec.spec.includes('.') === false) external.push(rec.spec);
        else external.push(rec.spec);
      }
    }
    m.imports = [...resolvedSet];
    m.externalImports = uniq(external).slice(0, 50);
    m.unresolvedImports = uniq(unresolved).slice(0, 20);
    m.importBindings = bindings;
    delete m.rawImports;
  }
  for (const m of modules) for (const to of m.imports) moduleMap.get(to)?.importedBy.push(m.path);
  for (const m of modules) m.importedBy = uniq(m.importedBy).sort();

  // Entry point candidates.
  const entryCandidates = new Map();
  const addEntry = (path, reason, weight) => {
    const p = cleanPath(path);
    if (!moduleMap.has(p) || !moduleMap.get(p).isCode) return;
    const prev = entryCandidates.get(p);
    if (!prev || weight > prev.weight) entryCandidates.set(p, { path: p, reason, weight });
  };
  for (const m of modules) {
    if (!m.isCode) continue;
    const base = baseOf(m.path).toLowerCase();
    const shallow = m.path.split('/').length <= 2;
    if (shallow) {
      if (base === 'index.html' || base === 'index.htm') addEntry(m.path, '这是网页的首页，浏览器一般先打开它', 78);
      if (/^(?:index|main|app|server|cli|entry|bootstrap)\.(?:js|mjs|cjs|ts|mts|cts|jsx|tsx)$/.test(base)) addEntry(m.path, `文件名是 ${base}，这是很常见的入口名称`, 55);
      if (['main.py', 'app.py', 'manage.py', 'wsgi.py', 'asgi.py', 'run.py', '__main__.py'].includes(base)) addEntry(m.path, `文件名是 ${base}，这是 Python 项目常见的起点`, 62);
      if (base === 'main.go' || base === 'main.rs') addEntry(m.path, `文件名是 ${base}，这是常见的程序入口`, 60);
    }
    if (m.family === 'python' && /if\s+__name__\s*==\s*['"]__main__['"]\s*:/.test(fileMap.get(m.path) || '')) addEntry(m.path, '文件里有“如果是直接运行就执行”的语句', 70);
  }
  // package.json hints
  for (const f of selected) {
    if (baseOf(f.path) !== 'package.json') continue;
    try {
      const pkg = JSON.parse(f.text);
      const baseDir = dirOf(f.path);
      const tryEntry = (value, reason, weight) => {
        if (typeof value !== 'string') return;
        let s = value.trim().replace(/^\.\//, '');
        if (/\s/.test(s) || !s) return;
        if (!/\.[a-z0-9]+$/i.test(s)) s += '.js';
        const candidates = [joinPath(baseDir, s), joinPath(baseDir, 'src/' + s), joinPath(baseDir, 'dist/' + s)];
        const hit = candidates.find(c => moduleMap.has(c));
        if (hit) addEntry(hit, reason, weight);
      };
      tryEntry(pkg.main, 'package.json 的 main 字段指向它', 95);
      tryEntry(pkg.module, 'package.json 的 module 字段指向它', 88);
      if (typeof pkg.bin === 'string') tryEntry(pkg.bin, 'package.json 的 bin 字段指向它（命令行入口）', 90);
      else if (pkg.bin && typeof pkg.bin === 'object') for (const v of Object.values(pkg.bin)) tryEntry(v, 'package.json 的 bin 字段指向它（命令行入口）', 90);
      if (pkg.scripts && typeof pkg.scripts === 'object') {
        for (const key of ['start', 'dev', 'serve']) {
          const cmd = pkg.scripts[key];
          if (typeof cmd !== 'string') continue;
          const hit = cmd.match(/[\w./-]+\.(?:js|mjs|cjs|ts|py)/);
          if (hit) {
            const s = hit[0].replace(/^\.\//, '');
            const candidates = [joinPath(baseDir, s), joinPath(baseDir, 'src/' + s)];
            const found = candidates.find(c => moduleMap.has(c));
            if (found) addEntry(found, `package.json 的 scripts.${key} 运行它`, 80);
          }
        }
      }
    } catch { /* malformed package.json – skip hints */ }
  }
  for (const m of modules) {
    if (!m.isCode) continue;
    if (/^#!.*\b(?:node|python|ruby|bash|sh)\b/.test((fileMap.get(m.path) || '').split('\n')[0] || '')) addEntry(m.path, '文件第一行写明了直接运行时用哪个程序（#! 开头）', 50);
  }
  if (entryCandidates.size === 0) {
    const roots = modules.filter(m => m.isCode && m.importedBy.length === 0).sort((a, b) => b.lines - a.lines).slice(0, 2);
    for (const m of roots) addEntry(m.path, '没有其他文件引用它，看起来最像是先运行的文件', 20);
  }
  if (entryCandidates.size === 0) {
    const top = modules.filter(m => m.isCode).sort((a, b) => b.imports.length - a.imports.length || a.path.localeCompare(b.path))[0];
    if (top) addEntry(top.path, '其他线索不够，先把它当作入口候选', 5);
  }
  const allEntryCandidates = [...entryCandidates.values()].sort((a, b) => b.weight - a.weight || a.path.localeCompare(b.path));
  const strongEntries = allEntryCandidates.filter(e => e.weight >= 78);
  let rankedEntries = allEntryCandidates;
  if (strongEntries.length) {
    const extraRoots = allEntryCandidates.filter(e => !strongEntries.includes(e) && e.weight >= 50 && (moduleMap.get(e.path)?.importedBy.length ?? 0) === 0);
    rankedEntries = [...strongEntries, ...extraRoots];
  } else {
    const rootNamed = allEntryCandidates.filter(e => e.weight >= 50 && (moduleMap.get(e.path)?.importedBy.length ?? 0) === 0);
    if (rootNamed.length) rankedEntries = rootNamed;
  }
  const entryList = rankedEntries.slice(0, 3);
  const entryPaths = new Set(entryList.map(e => e.path));
  const entryReasonByPath = new Map(entryList.map(e => [e.path, e.reason]));
  for (const m of modules) {
    if (entryPaths.has(m.path)) { m.isEntry = true; m.entryReason = entryReasonByPath.get(m.path) || ''; }
    m.role = m.family === 'config' || m.family === 'doc' ? (m.family === 'config' ? 'config' : 'doc') : roleFor(m.path, classifyFile(m.path), m.isEntry);
    if (!m.isCode) m.role = m.family === 'config' ? 'config' : 'doc';
    m.roleLabel = ROLE_LABELS[m.role] || ROLE_LABELS.module;
  }

  const groups = makeGroups(modules, entryPaths);
  for (const m of modules) {
    if (!m.isCode || m.isEntry) continue;
    for (const [k, arr] of groups) if (arr.includes(m.path)) { m.group = k; break; }
  }
  for (const [k, arr] of groups) {
    for (const p of arr) { const m = moduleMap.get(p); if (m) m.group = k; }
  }

  // Function summaries.
  const funcIndex = new Map(); // module + '::' + name -> fn
  const fnById = new Map();
  let functionCounter = 0;
  for (const m of modules) {
    for (const fn of m.functions) {
      fn.id = 'f' + (functionCounter++);
      fn.summary = summarizeFunction(fn);
      fn.inbound = 0;
      fn.outbound = [];
      fnById.set(fn.id, { fn, module: m });
      if (!funcIndex.has(m.path + '::' + fn.name)) funcIndex.set(m.path + '::' + fn.name, fn);
    }
  }
  const resolveCallTarget = (m, fn, calledName) => {
    // same module
    const direct = m.functions.find(x => x.name === calledName);
    if (direct) return direct;
    for (const b of m.importBindings || []) {
      if (b.local === calledName && b.imported !== '*') {
        const tm = moduleMap.get(b.target);
        if (!tm) continue;
        const byName = tm.functions.find(x => x.name === b.imported || (b.imported === 'default' && x.name === b.local));
        if (byName) return byName;
        if (b.imported === 'default' && tm.functions.length) {
          const exp = tm.functions.find(x => x.isExported && !x.isMethod) || tm.functions[0];
          if (exp) return exp;
        }
      }
    }
    return null;
  };
  for (const m of modules) {
    for (const fn of m.functions) {
      const targets = new Set();
      for (const named of fn.calls || []) {
        if (named === fn.name) continue;
        const t = resolveCallTarget(m, fn, named);
        if (t) targets.add(t.id);
      }
      fn.outbound = [...targets];
      for (const id of targets) { const hit = fnById.get(id); if (hit) hit.fn.inbound++; }
    }
  }

  for (const m of modules) m.summary = summarizeModule(m);

  // Key functions.
  const keyCandidates = [];
  for (const m of modules) {
    for (const fn of m.functions) {
      if (fn.name === 'constructor') continue;
      let score = 0;
      if (fn.isExported) score += 4;
      score += Math.min(fn.inbound, 5) * 2;
      if (m.isEntry) score += 3;
      if (/^(main|start|run|init|bootstrap|index)$/i.test(fn.name)) score += 4;
      if (fn.kind === 'method') score -= 1;
      if (fn.lines >= 4) score += 1;
      if (fn.lines >= 20) score += 1;
      keyCandidates.push({ m, fn, score });
    }
  }
  keyCandidates.sort((a, b) => b.score - a.score || b.fn.inbound - a.fn.inbound || b.fn.lines - a.fn.lines || a.m.path.localeCompare(b.m.path));
  const chosen = [];
  const chosenIds = new Set();
  for (const c of keyCandidates) {
    if (chosen.length >= 8) break;
    if (chosenIds.has(c.fn.id)) continue;
    chosenIds.add(c.fn.id);
    chosen.push(c);
  }
  const codeByModule = new Map(selected.map(f => [f.path, f.text]));
  const keyFunctions = chosen.map(({ m, fn, score }) => {
    const why = [];
    if (m.isEntry) why.push('它在入口文件里');
    if (fn.inbound > 0) why.push(`被调用 ${fn.inbound} 次`);
    if (fn.isExported) why.push('它被导出，别的文件可以直接使用');
    if (/^(main|start|run|init|bootstrap|index)$/i.test(fn.name)) why.push('名字表明它像是主流程的起点');
    if (fn.lines >= 20) why.push('它的代码较长，包含较多步骤');
    if (!why.length) why.push('它在本文件里比较突出');
    const full = codeByModule.get(m.path) || '';
    const codeLines = full.split('\n').slice(fn.line - 1, fn.endLine);
    const code = truncate(codeLines.join('\n'), 1500);
    return {
      id: fn.id, moduleId: m.path, path: m.path, name: fn.name, kind: fn.kind,
      line: fn.line, endLine: fn.endLine, params: fn.params, isAsync: fn.isAsync,
      isExported: fn.isExported, isMethod: fn.isMethod, className: fn.className,
      summary: fn.summary, whyKey: why.join('，') + '。', code, calls: fn.calls,
    };
  });
  // Call paths.
  const findEntryFunctions = (m) => {
    const out = [];
    const named = m.functions.filter(f => /^(main|start|run|init|bootstrap|index)$/i.test(f.name));
    for (const f of named) out.push(f);
    for (const c of m.topCalls || []) {
      const f = m.functions.find(x => x.name === c);
      if (f && !out.includes(f)) out.push(f);
    }
    if (!out.length) {
      const ex = m.functions.filter(f => f.isExported && !f.isMethod);
      out.push(...ex.slice(0, 2));
    }
    if (!out.length && m.functions.length) out.push(m.functions[0]);
    return out;
  };
  const pathSeen = new Set();
  const callPaths = [];
  const addPath = (steps, kind = 'call') => {
    const sig = steps.map(s => s.moduleId + ':' + (s.name || '')).join('>');
    if (pathSeen.has(sig)) return;
    pathSeen.add(sig);
    const names = steps.map(s => s.name).filter(Boolean);
    const title = kind === 'call' ? names.join(' → ') : steps.map(s => s.path).join(' → ');
    const pieces = steps.map(s => s.name ? `\`${s.name}\`（${s.path}:${s.line}）` : `\`${s.path}\``);
    const explanation = kind === 'call'
      ? `从 ${pieces[0]} 开始，顺着函数的调用一路往下走：${pieces.join(' → ')}。每一步左边的内容会用到右边的内容。`
      : `这里没有找到函数间的调用，只能按文件引用关系来看：${pieces.join(' → ')}。左边这个文件引用了右边的文件。`;
    callPaths.push({ id: 'cp' + callPaths.length, kind, title, steps, explanation });
  };
  for (const ep of entryList) {
    const m = moduleMap.get(ep.path);
    if (!m) continue;
    const roots = findEntryFunctions(m);
    let perEntry = 0;
    for (const root of roots) {
      if (callPaths.length >= 6) break;
      const dfs = (fn, trail) => {
        if (callPaths.length >= 6 || perEntry >= 3) return;
        const nextIds = fn.outbound || [];
        const nexts = nextIds.map(id => fnById.get(id)).filter(Boolean).filter(x => !trail.some(t => t.id === x.fn.id));
        if (!nexts.length || trail.length >= 5) {
          if (trail.length >= 2) { perEntry++; addPath(trail.map(t => ({ moduleId: t.module.path, path: t.module.path, name: t.fn.name, line: t.fn.line, summary: t.fn.summary })), 'call'); }
          return;
        }
        for (const n of nexts.slice(0, 3)) {
          dfs(n.fn, [...trail, { fn: n.fn, module: n.module }]);
          if (callPaths.length >= 6 || perEntry >= 3) return;
        }
        if (perEntry === 0 && trail.length >= 2) {
          perEntry++;
          addPath(trail.map(t => ({ moduleId: t.module.path, path: t.module.path, name: t.fn.name, line: t.fn.line, summary: t.fn.summary })), 'call');
        }
      };
      if (root.outbound && root.outbound.length) dfs(root, [{ fn: root, module: m }]);
    }
  }
  // fallback: module import paths
  if (callPaths.length === 0 && entryList.length) {
    for (const ep of entryList) {
      const m = moduleMap.get(ep.path);
      if (!m) continue;
      const walkImport = (cur, trail) => {
        if (callPaths.length >= 4) return;
        const nexts = cur.imports.map(p => moduleMap.get(p)).filter(Boolean).filter(x => !trail.includes(x));
        if (!nexts.length || trail.length >= 4) {
          if (trail.length >= 2) addPath(trail.map(x => ({ moduleId: x.path, path: x.path, name: null, line: 1, summary: x.summary })), 'import');
          return;
        }
        for (const n of nexts.slice(0, 2)) walkImport(n, [...trail, n]);
      };
      walkImport(m, [m]);
    }
  }

  // Project kind.
  let pkg = null;
  let pkgPath = '';
  for (const f of selected) if (baseOf(f.path) === 'package.json') { try { pkg = JSON.parse(f.text); pkgPath = f.path; break; } catch { /* skip */ } }
  const allDeps = pkg ? Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}), ...(pkg.peerDependencies || {}) }) : [];
  const depSet = new Set(allDeps.map(d => d.toLowerCase()));
  const hasDep = names => names.some(n => depSet.has(n));
  const uiDeps = hasDep(['react', 'react-dom', 'vue', 'svelte', '@angular/core', 'next', 'nuxt', 'preact', 'solid-js', 'vite', 'webpack']);
  const serverDeps = hasDep(['express', 'koa', 'fastify', '@nestjs/core', 'hono', 'restify', 'socket.io', 'next', 'nuxt']);
  const codeTextAll = selected.filter(f => infoByPath.get(f.path).isCode).map(f => f.text).join('\n').slice(0, 400000);
  const pyWeb = /(?:from|import)\s+(?:flask|django|fastapi|streamlit|tornado|aiohttp)\b/.test(codeTextAll);
  const hasUiFiles = modules.some(m => /\.(jsx|tsx|vue|svelte)$/.test(m.path) || (m.family === 'web' && /\.html?$/.test(m.path)));
  const hasListen = /\b(?:\.listen\s*\(|createServer\s*\(|app\.run\s*\()/.test(codeTextAll);
  const hasCli = Boolean(pkg && (pkg.bin || /(^|\/)(cli|command)/i.test(entryList.map(e => e.path).join(' ')) || /^#!.*\b(?:node|python|bash|sh)\b/.test((selected.find(f => entryPaths.has(f.path)) || {}).text || '')));
  const kinds = [];
  let projectKind = '一组代码文件';
  if (uiDeps || (hasUiFiles && uiDeps)) kinds.push('带界面的网页应用');
  if (serverDeps || pyWeb || hasListen) kinds.push('会提供网络服务或处理请求的程序');
  if (hasCli) kinds.push('命令行工具');
  if (pyWeb) kinds.push('Python 网页服务');
  if (!kinds.length && codeFiles.some(m => m.family === 'python')) projectKind = 'Python 程序';
  else if (!kinds.length && pkg && (pkg.main || pkg.exports || pkg.name)) projectKind = '可供其他项目使用的 JavaScript/TypeScript 代码库或工具包';
  else if (!kinds.length) projectKind = '一组代码文件';
  if (kinds.length) projectKind = kinds.slice(0, 2).join('、同时');
  if (kinds.length >= 2 && (uiDeps || hasUiFiles) && (serverDeps || pyWeb || hasListen)) projectKind = '前后端一体的网页项目';

  // language stats
  const langStats = new Map();
  for (const m of modules) {
    if (!m.isCode) continue;
    const key = m.lang;
    const prev = langStats.get(key) || { lang: key, files: 0, lines: 0 };
    prev.files++; prev.lines += m.lines;
    langStats.set(key, prev);
  }
  const languages = [...langStats.values()].sort((a, b) => b.lines - a.lines || a.lang.localeCompare(b.lang));

  // intent statements
  const statements = [];
  const evidenceOf = (paths) => paths.slice(0, 4).filter(Boolean);
  if (entryList.length) {
    statements.push({
      title: '程序从哪里开始',
      text: `阅读这个项目，可以先从 ${entryList.slice(0, 2).map(e => '`' + e.path + '`').join(' 和 ')} 开始。它像是这栋“代码房子”的大门：从入口一路看下去，最容易把各部分串起来。`,
      evidence: evidenceOf(entryList.map(e => e.path)),
      confidence: entryList[0].weight >= 55 ? 'high' : 'medium',
    });
  }
  if (projectKind !== '一组代码文件') {
    const reasons = [];
    if (uiDeps) reasons.push('用到了 ' + allDeps.filter(d => ['react','vue','svelte','next','nuxt','@angular/core','preact','solid-js'].includes(d)).slice(0,3).join('、') + ' 等界面工具');
    if (hasUiFiles) reasons.push('有不少 .jsx/.tsx/.vue 或 .html 界面文件');
    if (serverDeps) reasons.push('依赖了 ' + allDeps.filter(d => ['express','koa','fastify','@nestjs/core','hono','next','nuxt'].includes(d)).slice(0,3).join('、'));
    if (pyWeb) reasons.push('Python 代码导入了网页框架');
    if (hasListen) reasons.push('代码里有监听端口或启动服务的写法');
    if (hasCli) reasons.push('有命令行入口或 bin 配置');
    statements.push({
      title: '它像是一个什么样的项目',
      text: `从文件类型和用到的工具库来看，它很可能是一个「${projectKind}」。${reasons.length ? '线索：' + reasons.join('；') + '。' : ''}这只是根据外观的判断。`,
      evidence: evidenceOf([pkgPath, ...modules.filter(m => m.isCode).slice(0, 2).map(m => m.path)]),
      confidence: 'medium',
    });
  }
  if (groups.size >= 2) {
    const top = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 4);
    statements.push({
      title: '作者怎样给代码分区',
      text: `作者把代码分到了 ${top.map(([k, v]) => '`' + groupTitle(k) + '`（' + v.length + ' 个文件）').join('、')} 等区域。把相似的代码放在一起，通常是为了更好找、更好改——比如把界面、工具和数据处理分开。`,
      evidence: evidenceOf(top.flatMap(([, v]) => v.slice(0, 1))),
      confidence: 'medium',
    });
  }
  if (allDeps.length) {
    statements.push({
      title: '它借用了哪些现成的工具',
      text: `项目的 package.json 里声明了这些外部依赖：${allDeps.slice(0, 8).map(d => '`' + d + '`').join('、')}${allDeps.length > 8 ? ' 等' : ''}。它们像是别人已经做好的零件，作者安装后直接拿来使用，不必自己从头写。`,
      evidence: [pkgPath],
      confidence: 'high',
    });
  }
  let readme = null;
  let readmePath = '';
  for (const f of selected) {
    const b = baseOf(f.path).toLowerCase();
    if (/^readme(\.|$)/.test(b)) { readme = f.text; readmePath = f.path; break; }
  }
  let readmeBlurb = '';
  if (readme) {
    const lines = readme.split('\n').map(l => l.trim()).filter(Boolean);
    const heading = lines.find(l => /^#{1,3}\s+\S/.test(l) && !/^#+\s*(?:installation|install|usage|license|contributing|安装|使用|许可证|贡献)/i.test(l));
    const para = lines.find(l => !/^[#`>*\-|[\]!]/.test(l) && !/^https?:/.test(l) && l.length > 12 && !/^(npm|pnpm|yarn|git|cd|pip|python)\b/i.test(l));
    readmeBlurb = truncate((heading ? heading.replace(/^#+\s*/, '') + '：' : '') + (para || ''), 200).replace(/[\s.。]+$/, '');
    if (readmeBlurb) {
      statements.push({
        title: '项目自己的说明',
        text: `它的说明文档里写着：“${readmeBlurb}”。这是作者直接给出的介绍，比推测更可靠。`,
        evidence: [readmePath],
        confidence: 'high',
      });
    }
  }
  const testCount = modules.filter(m => m.role === 'test').length;
  const configCount = modules.filter(m => m.family === 'config').length;
  if (testCount > 0 || configCount > 0) {
    statements.push({
      title: '怎样检查与调整',
      text: `${testCount > 0 ? `项目里有 ${testCount} 个测试文件，用来自动检查代码是否按预期工作。` : ''}${configCount > 0 ? `还有 ${configCount} 个配置文件，用来调整程序的行为，而不用改核心代码。` : ''}`,
      evidence: evidenceOf(modules.filter(m => m.role === 'test' || m.family === 'config').slice(0, 3).map(m => m.path)),
      confidence: 'high',
    });
  }
  if (!statements.length) {
    statements.push({
      title: '线索不够',
      text: '在这个项目里没有找到足够清晰的结构线索，所以暂时不能可靠地推测作者的设计意图。可以先看模块清单和关键函数，自己感受一下。',
      evidence: [],
      confidence: 'low',
    });
  }

  // Overview
  const codeCount = modules.filter(m => m.isCode).length;
  const totalLines = modules.filter(m => m.isCode).reduce((a, m) => a + m.lines, 0);
  const totalFns = modules.reduce((a, m) => a + m.functions.length, 0);
  const totalClasses = modules.reduce((a, m) => a + m.classes.length, 0);
  const topLang = languages[0];
  const languagePhrase = topLang ? topLang.lang : '一些代码';
  const headline = codeCount === 0
    ? '这份项目里没有找到常见的代码文件，可能只包含配置或文档。'
    : `这是一个以 ${languagePhrase} 为主的项目：${codeCount} 个代码文件，约 ${totalLines} 行代码。`;
  const paragraphs = [];
  paragraphs.push('把项目想成一栋房子：入口是门，模块是房间，函数是每个房间里做的具体事情。下面的地图、清单和路线，会带你从大门一路看到每个房间。');
  paragraphs.push(`项目「${originalTitle}」里共有 ${modules.length} 个文件参与分析，其中代码文件 ${codeCount} 个，读到约 ${totalLines} 行代码、${totalFns} 个函数或方法、${totalClasses} 个类。${languages.length > 1 ? `除了 ${languages[0].lang}，还用到了 ${languages.slice(1, 3).map(l => l.lang).join('、')}。` : ''}`);
  if (entryList.length) paragraphs.push(`看起来程序会从 ${entryList.map(e => '`' + e.path + '`').join(' 或 ')} 开始运行。第一次读，建议先打开它。`);
  paragraphs.push('读这份报告的顺序：先看「项目全貌图」认识整体，再看「模块清单」找到你关心的文件，然后用「关键函数」和「调用路径」跟着一条执行路线走一遍，最后看「设计意图」了解作者可能的想法。');

  const diagram = buildDiagram(modules, entryPaths, entryReasonByPath, groups);

  // overview entry points need only path/reason
  const entryPoints = entryList.map(e => ({ path: e.path, reason: e.reason }));

  // strip heavy/unneeded internals from modules
  const cleanedModules = modules.map(m => {
    const { rawImports, ...rest } = m;
    void rawImports;
    return rest;
  });

  const stats = {
    files: modules.length,
    codeFiles: codeCount,
    lines: totalLines,
    functions: totalFns,
    classes: totalClasses,
    configFiles: modules.filter(m => m.family === 'config').length,
    docFiles: modules.filter(m => m.family === 'doc').length,
    groups: groups.size,
  };

  const report = {
    schema: REPORT_SCHEMA,
    id: reportId,
    kind: 'project',
    title: originalTitle,
    sourceLabel: input.sourceLabel || originalTitle,
    createdAt: input.createdAt || Date.now(),
    updatedAt: Date.now(),
    stats,
    languages,
    overview: {
      headline,
      paragraphs,
      entryPoints,
      projectKind,
      kindReasons: [],
    },
    diagram,
    modules: cleanedModules,
    keyFunctions,
    callPaths,
    intent: {
      statements,
      disclaimer: '这些说法是工具根据文件名、注释和代码结构做的推测，不是作者亲口告诉我们的。看到“可能”“看起来”时，最好打开对应文件核对一下。',
    },
    warnings,
    source: { ignoredFiles: skipped.length, skippedOther: droppedOther, originalFiles: files.length },
  };
  return report;
}

export function analyzeProject(input) {
  const report = buildProject(input || {});
  return report;
}

// ───────────────────────────── pasted code: language & lines ─────────────────────────────

export function detectLanguage(code) {
  const s = String(code || '');
  if (!s.trim()) return 'text';
  const scores = { python: 0, javascript: 0, typescript: 0 };
  const extra = {
    java: 0, cpp: 0, csharp: 0, go: 0, rust: 0, kotlin: 0,
    swift: 0, php: 0, ruby: 0, dart: 0,
  };
  const lines = s.split('\n');
  for (const line of lines) {
    const t = line.trim();
    if (/^(?:async\s+)?def\s+\w+\s*\(.*\)\s*(?:->\s*[^:]+)?\s*:/.test(t)) scores.python += 6;
    if (/^(?:from\s+[\w.]+\s+import\s+|import\s+[\w.]+(?:\s+as\s+\w+)?\s*$)/.test(t)) scores.python += 3;
    if (/^(?:if|elif|else|for|while|with|try|except|finally|class|async\s+def)\b.*:\s*$/.test(t)) scores.python += 3;
    if (/^\s*(?:#.*)?$/.test(t) || /^#\s/.test(t)) scores.python += 0.1;
    if (/\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=/.test(t)) scores.javascript += 3;
    if (/\bfunction\s+[A-Za-z_$][\w$]*\s*\(/.test(t)) scores.javascript += 4;
    if (/=>/.test(t)) scores.javascript += 2;
    if (/\bconsole\.(?:log|error|warn)\s*\(/.test(t)) scores.javascript += 3;
    if (/^\s*(?:import\s+.+\s+from\s+['"]|export\s+|module\.exports\b|require\s*\()/.test(t)) scores.javascript += 3;
    if (/;\s*$/.test(t)) scores.javascript += 1;
    if (/:\s*(?:string|number|boolean|any|unknown|void|never|Promise<|Record<|Array<)/.test(t)) scores.typescript += 5;
    if (/\binterface\s+\w+\s*\{|\btype\s+\w+\s*=|as\s+const\b|<\w+>\s*\(/.test(t)) scores.typescript += 3;
    if (/\b(?:fn|func|pub\s+fn|package|using\s+System|public\s+static\s+void\s+main)\b/.test(t)) scores.python -= 0.2;

    // Other common families. These signals are deliberately narrow so ordinary
    // JavaScript object literals or TypeScript annotations are not mislabelled.
    if (/^(?:public\s+|private\s+|protected\s+)?(?:abstract\s+|final\s+)?(?:class|interface|enum|record)\s+[A-Z]\w*/.test(t)) extra.java += 4;
    if (/\b(?:System\.out\.print|public\s+static\s+void\s+main\s*\()/.test(t)) extra.java += 6;
    if (/^package\s+[\w.]+\s*;/.test(t) || /^import\s+java\./.test(t)) extra.java += 5;
    if (/^\s*throws\s+[A-Z]\w*/.test(t) || /\bpublic\s+static\s+(?!void\s+main)/.test(t)) extra.java += 2;

    if (/^\s*#\s*include\s*[<"]/.test(t)) extra.cpp += 7;
    if (/^\s*(?:int|void)\s+main\s*\(/.test(t) || /\bstd::/.test(t) || /\b(?:cout|cerr)\s*<</.test(t)) extra.cpp += 5;
    if (/^\s*#\s*define\s+\w+/.test(t) || /\b(?:printf|scanf)\s*\(/.test(t)) extra.cpp += 4;
    if (/^\s*using\s+namespace\s+std\b/.test(t)) extra.cpp += 5;

    if (/^\s*using\s+System(?:\.[\w.]+)?\s*;/.test(t) || /\bConsole\.(?:Write|Read)/.test(t)) extra.csharp += 7;
    if (/^\s*namespace\s+[\w.]+\s*$/.test(t) || /\bpublic\s+static\s+void\s+Main\s*\(/.test(t)) extra.csharp += 4;

    if (/^\s*package\s+\w+\s*$/.test(t)) extra.go += 3;
    if (/^\s*func\s+(?:\([^)]*\)\s*)?[A-Za-z_]\w*\s*\(/.test(t)) extra.go += 6;
    if (/:=/.test(t) || /\bfmt\.(?:Print|Scan|Sprintf)/.test(t)) extra.go += 4;
    if (/^\s*import\s+\(/.test(t) || /^\s*"[a-z0-9./_-]+"\s*$/.test(t)) extra.go += 2;

    if (/^\s*(?:pub\s+)?fn\s+[A-Za-z_]\w*\s*\(/.test(t)) extra.rust += 6;
    if (/\b(?:println|print|format|assert|vec|panic|macro_rules)!\s*[\[(]/.test(t)) extra.rust += 7;
    if (/\blet\s+mut\s+\w+/.test(t) || /^\s*use\s+(?:std|crate|super)::/.test(t)) extra.rust += 4;
    if (/\bimpl(?:<[^>]+>)?\s+\w+/.test(t) || /\bmatch\s+[\w.()]+\s*\{/.test(t)) extra.rust += 4;

    if (/\bfun\s+(?:<[^>]+>\s*)?(?:[A-Za-z_]\w*\.)?[A-Za-z_]\w*\s*\(/.test(t)) extra.kotlin += 6;
    if (/\b(?:val|var)\s+[A-Za-z_]\w*\s*(?::\s*[A-Za-z_][\w<>?]*)?\s*=/.test(t)) extra.kotlin += 2;
    if (/^\s*(?:private\s+|internal\s+)?(?:data\s+)?class\s+[A-Z]\w*\s*(?:\(|\{|:)/.test(t)) extra.kotlin += 2;

    if (/^\s*import\s+(?:Foundation|SwiftUI|UIKit)\b/.test(t) || /\b(?:struct|class)\s+\w+\s*:\s*(?:View|ObservableObject)\b/.test(t)) extra.swift += 8;
    if (/^\s*(?:(?:public|private|fileprivate|internal|static|mutating)\s+)*func\s+[A-Za-z_]\w*\s*\(/.test(t)) extra.swift += 5;
    if (/^\s*guard\s+(?:let|var)\b/.test(t)) extra.swift += 6;
    if (/^\s*(?:let|var)\s+[A-Za-z_]\w*\s*:\s*(?:String|Int|Bool|Double|CGFloat|\[[A-Za-z]+\])/.test(t)) extra.swift += 3;

    if (/^\s*<\?php\b/.test(t) || /^\s*<\?=/.test(t)) extra.php += 12;
    if (/^\s*\$\w+\s*=/.test(t) || /\b(?:echo|isset|array_map)\s*\(?/.test(t) && /\$[A-Za-z_]/.test(t)) extra.php += 4;

    if (/^\s*def\s+[A-Za-z_]\w*[!?=]?\s*(?:\([^)]*\))?\s*$/.test(t)) extra.ruby += 6;
    if (/^\s*end\s*$/.test(t) && /\b(?:def|class|module|do|if)\b/.test(s)) extra.ruby += 3;
    if (/^\s*(?:puts|require(?:_relative)?)\b/.test(t) || /\battr_(?:accessor|reader|writer)\b/.test(t)) extra.ruby += 5;
    if (/^\s*def\s+self\./.test(t)) extra.ruby += 4;

    if (/^\s*(?:void\s+)?main\s*\(\s*\)\s*\{/.test(t) || /\bWidget\s+build\s*\(/.test(t) || /^\s*import\s+['"]package:flutter\//.test(t)) extra.dart += 6;
    if (/^\s*(?:final|late)\s+(?:final\s+)?[A-Za-z_]\w*\s*=/.test(t)) extra.dart += 2;
  }
  const extraTop = Object.entries(extra).sort((a, b) => b[1] - a[1])[0];
  if (extraTop && extraTop[1] >= 5) {
    const baseline = Math.max(scores.python, scores.javascript, scores.typescript);
    if (extraTop[1] >= baseline) return extraTop[0];
  }
  if (scores.python > Math.max(scores.javascript, scores.typescript) && scores.python >= 3) return 'python';
  if (scores.typescript >= 5 && scores.typescript >= scores.javascript) return 'typescript';
  if (scores.javascript >= 3) return 'javascript';
  if (/\b(?:function|=>|console\.|window\.|document\.)/.test(s)) return 'javascript';
  if (/^\s*(?:def |import |from |class ).*:/m.test(s)) return 'python';
  return 'text';
}

export function languageLabel(language) {
  return {
    javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python',
    java: 'Java', cpp: 'C / C++', csharp: 'C#', go: 'Go', rust: 'Rust',
    kotlin: 'Kotlin', swift: 'Swift', php: 'PHP', ruby: 'Ruby', dart: 'Dart',
    text: '其他 / 纯文本',
  }[language] || '代码';
}

const GENERIC_CODE_LANGS = new Set(['java', 'cpp', 'csharp', 'go', 'rust', 'kotlin', 'swift', 'php', 'ruby', 'dart']);

function jsLineExplain(rawLine, state) {
  const line = rawLine.replace(/\t/g, '    ');
  const s = line.trim();
  if (!s) return { kind: 'blank', explanation: '空行：把代码分成几段，读起来更清楚。' };
  if (state.inBlockComment) {
    if (s.includes('*/')) return { kind: 'comment', explanation: '这个多行注释（写给人看的说明，电脑不会执行）到这里结束。' };
    return { kind: 'comment', explanation: '这仍在注释块里，是写给人看的说明，电脑不会执行。' };
  }
  if (s.startsWith('//')) {
    const text = s.replace(/^\/\/+\s?/, '').trim();
    return { kind: 'comment', explanation: text ? `注释（写给人看的说明，电脑不会执行）：${truncate(text, 90)}` : '这是一行注释，用来说明旁边的代码，电脑不会执行它。' };
  }
  if (s.startsWith('/*')) {
    const body = s.replace(/^\/\*+/, '').replace(/\*+\/\s*$/, '').trim();
    return { kind: 'comment', explanation: body ? `注释（写给人看的说明，电脑不会执行）：${truncate(body, 90)}` : '注释块开始：接下来直到 */ 之前都是写给人看的说明。' };
  }
  if (s === '*/' || s.startsWith('*/')) return { kind: 'comment', explanation: '注释块到这里结束。' };

  // Detect a trailing line comment (simple heuristic: // not inside quotes).
  let codePart = s;
  let trailingComment = '';
  {
    let quote = '';
    for (let i = 0; i < s.length - 1; i++) {
      const c = s[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '/' && s[i + 1] === '/') { codePart = s.slice(0, i).trim(); trailingComment = s.slice(i + 2).trim(); break; }
    }
  }
  let explanation = explainJsStatement(codePart, state);
  if (trailingComment) explanation += ` // 后面的注释：${truncate(trailingComment, 70)}`;
  return { kind: 'code', explanation, codePart };
}

function explainJsStatement(s, state) {
  if (!s) return '';
  const ctxPrefix = (() => {
    for (let i = state.stack.length - 1; i >= 0; i--) {
      const b = state.stack[i];
      if (b.kind === 'function') return `在函数 \`${b.name || '（匿名）'}\` 里：`;
      if (b.kind === 'class') return `在类 \`${b.name}\` 里：`;
    }
    return '';
  })();

  const wrap = (text) => ctxPrefix + text;

  const importM = s.match(/^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/);
  if (importM) {
    const from = importM[1].trim();
    let names = '';
    if (from.startsWith('{')) names = from.replace(/[{}]/g, '').split(',').map(x => x.trim().split(/\s+as\s+/)[0]).filter(Boolean).slice(0, 5).join('、');
    else if (from.includes('*')) names = from.replace(/^\*\s+as\s+/, '');
    else names = from.split(',')[0].trim();
    const rel = importM[2].startsWith('.') || importM[2].startsWith('@/');
    return wrap(`从 ${rel ? '这个项目里的文件' : '一个外部工具库'} \`${importM[2]}\` 引入 ${names ? '`' + names + '`' : '一些内容'}，接下来就能在本文件里使用它。`);
  }
  if (/^import\s+['"]/.test(s)) return wrap('加载并执行这个文件或工具库，不取用它的名字。');
  if (/^export\s+default\b/.test(s)) return wrap('把后面的内容设为这个文件的“默认出口”。别的文件 import 它时，可以自己起名字。');
  if (/^export\s+/.test(s)) return wrap('把后面定义的东西导出，让别的文件也能 import 使用它。');
  if (/^export\s*\{/.test(s)) return wrap('把大括号里列出的名字导出，供别的文件使用。');

  let m = s.match(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/);
  if (m) {
    const ps = cleanParams(m[2]);
    return wrap(`定义一个名叫 \`${m[1]}\` 的函数（一段有名字、可以反复使用的代码）。${ps.length ? '它接收 ' + ps.length + ' 个参数：' + ps.slice(0, 4).map(p => '`' + p + '`').join('、') + '。' : '它不需要参数。'}大括号里的内容就是它的做法。${/^async\b/.test(s) ? 'async 表示它是异步的，可以等待耗时的操作。' : ''}`);
  }
  m = s.match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?(?:\(([^)]*)\)|([A-Za-z_$][\w$]*))\s*=>/);
  if (m) {
    const ps = cleanParams(m[2] !== undefined ? m[2] : (m[3] || ''));
    return wrap(`定义一个名叫 \`${m[1]}\` 的函数（这是“箭头函数”的简写形式）。${ps.length ? '它接收 ' + ps.length + ' 个参数：' + ps.map(p => '`' + p + '`').join('、') + '。' : '它不需要参数。'}箭头 => 右边的就是它的做法。`);
  }
  m = s.match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(.*)$/);
  if (m) {
    const head = /^const\b/.test(s) ? '常量（之后不再重新赋值的名字）' : '变量（可以理解为带名字的小盒子，用来装数据）';
    const value = m[2].replace(/;\s*$/, '');
    let extra = '';
    if (/^\s*await\b/.test(value)) extra = '先等右边的异步操作完成，再把结果放进去。';
    else if (/^['"`]/.test(value)) extra = '右边是一段文字（字符串）。';
    else if (/^\d/.test(value)) extra = '右边是一个数字。';
    else if (/^[[{]/.test(value)) extra = '右边是' + (value.startsWith('[') ? '一个列表（数组）' : '一个对象，里面用“名字: 值”成对存放数据') + '。';
    else if (/^async\b|\)\s*=>|^function\b/.test(value)) extra = '右边是一个函数。';
    else if (/\(/.test(value)) extra = '右边会先算出一个结果，再放进这个名字里。';
    return wrap(`创建一个${head}，名叫 \`${m[1]}\`，把右边的值存进去。${extra}`);
  }
  if (/^class\s+[A-Za-z_$]/.test(s)) {
    const mm = s.match(/^class\s+([A-Za-z_$][\w$]*)/);
    return wrap(`定义一个名叫 \`${mm[1]}\` 的类。类可以理解为“制作一类对象的模板”，里面会写这类对象能做什么。`);
  }
  if (/^}(?:\s*else\b.*)?$/.test(s)) return '这是某个代码块的结束大括号。';
  if (/^if\s*\(/.test(s)) return wrap(`“如果”：判断括号里的条件是否成立，成立才执行后面大括号里的内容。`);
  if (/^}\s*else\s+if\s*\(/.test(s) || /^else\s+if\s*\(/.test(s)) return wrap('“否则如果”：前面的条件不成立时，再判断这一个条件。');
  if (/^(?:}\s*)?else\b/.test(s)) return wrap('“否则”：前面的条件都不成立时，执行这里的内容。');
  if (/^for\s*\(\s*(?:const|let|var)\s+[A-Za-z_$][\w$]*\s+of\s+/.test(s)) return wrap('for…of 循环：把右边的列表里的每一项依次取出来，交给前面的名字，然后执行一遍大括号里的内容。');
  if (/^for\s*\(\s*(?:const|let|var)\s+[A-Za-z_$][\w$]*\s+in\s+/.test(s)) return wrap('for…in 循环：把右边对象里的每一个名字依次取出来，执行一遍大括号里的内容。');
  if (/^for\s*\(/.test(s)) return wrap('for 循环：按照括号里的规则（通常是一个计数器的开始、结束条件和每次变化），把大括号里的动作重复做很多遍。');
  if (/^while\s*\(/.test(s)) return wrap('while 循环：只要括号里的条件成立，就一遍又一遍地执行大括号里的内容。');
  if (/^do\s*\{/.test(s)) return wrap('先执行一次大括号里的内容，然后再看 while 的条件要不要重复。');
  if (/^switch\s*\(/.test(s)) return wrap('“根据情况选择”：看括号里的值等于下面哪个 case，就从那里开始执行。');
  if (/^case\s+/.test(s)) return wrap('当要比较的值等于 case 后面的值时，就执行这里的内容。');
  if (/^default\s*:/.test(s)) return wrap('其他情况（上面所有 case 都不匹配时）执行这里。');
  if (/^break\b/.test(s)) return wrap('跳出当前的循环或 switch 分支，继续往下走。');
  if (/^continue\b/.test(s)) return wrap('跳过这一轮循环剩下的内容，马上开始下一轮。');
  if (/^return\b/.test(s)) {
    const value = s.replace(/^return\b/, '').replace(/;\s*$/, '').trim();
    return wrap(value ? `把 \`${truncate(value, 70)}\` 的结果交还给调用这个函数的地方，函数到这里结束。` : '结束这个函数并返回，不再往下执行。');
  }
  if (/^yield\b/.test(s)) return wrap('产出一个值，并暂时停在这里，等下一次被继续。');
  if (/^throw\b/.test(s)) return wrap('主动报错并停止：把后面的内容当作错误抛出去，外面的 try/catch 可能会接住它。');
  if (/^try\s*\{/.test(s)) return wrap('“试着做”：先执行大括号里的代码，如果出错了会转到 catch 部分。');
  if (/^catch\s*(?:\([^)]*\))?\s*\{/.test(s)) return wrap('“接住错误”：如果 try 里发生了错误，就在这里处理它。');
  if (/^finally\s*\{/.test(s)) return wrap('“最后”：不管前面有没有出错，这里都会执行。');
  if (/^console\.(?:log|info|debug)\s*\(/.test(s)) return wrap('在控制台里打印出括号里的内容，方便查看程序运行时的值（一般不会显示在网页上）。');
  if (/^console\.(?:error|warn)\s*\(/.test(s)) return wrap('在控制台里输出一条错误或警告信息，方便排查问题。');
  if (/\.addEventListener\s*\(/.test(s)) return wrap('给某个对象（比如按钮或页面）登记一个“事件监听”：当指定的事情发生时，就执行后面那个函数。');
  if (/\.querySelector(?:All)?\s*\(/.test(s)) return wrap('在网页里找到符合条件的元素，方便后面读取或修改它。');
  if (/\bfetch\s*\(/.test(s)) return wrap('用 fetch 发一次请求，去拿数据（可能是网络上的，也可能是本机接口）。它不会立刻拿到结果，要用 await 或 .then 等它完成。');
  if (/\b(?:setTimeout|setInterval)\s*\(/.test(s)) return wrap(/\bsetInterval\b/.test(s) ? '设一个重复的定时器：每隔一段时间，就执行一次传进去的那个函数。' : '设一个定时器：等过了指定的时间，再执行传进去的那个函数。');
  if (/JSON\.parse\s*\(/.test(s)) return wrap('把一段 JSON 格式的文字变成程序能处理的数据（对象或数组）。');
  if (/JSON\.stringify\s*\(/.test(s)) return wrap('把程序里的数据变成 JSON 格式的文字，常用于保存或发送。');
  if (/^(?:module\.)?exports\b/.test(s)) return wrap('把这个文件里的内容导出，让别的文件可以用 require 拿到它。');
  if (/\.push\s*\(/.test(s)) return wrap('往数组（列表）的最后面添加一项内容。');
  if (/\.map\s*\(/.test(s)) return wrap('把数组里的每一项依次交给一个函数处理，得到一个新的数组。');
  if (/\.filter\s*\(/.test(s)) return wrap('把数组里符合条件的项留下来，组成一个新的数组。');
  if (/\.forEach\s*\(/.test(s)) return wrap('把数组里的每一项依次拿出来，执行一遍给定的函数。');
  if (/\.reduce\s*\(/.test(s)) return wrap('把数组里的所有项一步步合并成一个结果（比如把一串数字加起来）。');
  if (/\.then\s*\(/.test(s)) return wrap('等前面的异步操作成功完成后，再执行这里传入的函数。');
  if (/\.catch\s*\(/.test(s)) return wrap('如果前面的异步操作出错了，就在这里处理错误。');
  if (/\.includes\s*\(/.test(s)) return wrap('检查一个列表或文字里有没有包含指定的内容。');
  if (/\.length\b/.test(s)) return wrap('读取长度：一个数组里有几项，或者一段文字里有几个字符。');
  if (/^[A-Za-z_$][\w$.]*\s*\(/.test(s)) {
    const name = s.split('(')[0].trim();
    if (/^console\./.test(name)) return wrap(`调用 \`${name}\` 输出信息。`);
    return wrap(`调用 \`${name}(…)\`：执行这个函数（它可能是自己写的，也可能是工具库提供的）。`);
  }
  m = s.match(/^([A-Za-z_$][\w$.[\]'"]*)\s*(?:\+|-|\*|\/|%|\*\*)?=\s*(.+?);?$/);
  if (m && !/^(?:const|let|var)\b/.test(s)) return wrap(`更新 \`${m[1]}\` 的值：把右边算出来的结果存进去。`);
  if (/(?:===|!==|==|!=|>=|<=|>|<)/.test(s) && !/^\s*(?:if|while|for|return|const|let|var)\b/.test(s)) return wrap('比较两边的大小或是否相等，得到一个“成立 / 不成立”的结果。');
  if (/\?[^?]*:/.test(s)) return wrap('“三元运算”：问号前面是条件，问号后面、冒号前面是条件成立时的结果，冒号后面是不成立时的结果。');
  if (/^(?:case\b|default\b|break\b|continue\b)/.test(s)) return wrap('这是控制流程用的语句。');
  if (/^[{}()[\];,]+$/.test(s)) return wrap('这是括号或分隔符，用来结束或分隔上面的代码块。');
  const prop = s.match(/^['"]?([A-Za-z_$][\w$]*)['"]?\s*:\s*(.*)$/);
  if (prop) return wrap(`给一个对象设置名叫 \`${prop[1]}\` 的属性（键），值是右边的 \`${truncate(prop[2], 50)}\`。`);
  if (/^['"`]/.test(s)) return wrap('这一行是一段文字（字符串）。');
  if (/^\d/.test(s)) return wrap('这一行是一个数字。');
  return wrap(`这一行是一条 JavaScript 语句。${s.length < 80 ? '可以结合它前后几行一起理解：' : ''}它没有匹配到最常见的写法，但照着代码字面读即可。`);
}

function updateJsState(s, state) {
  // Block comments are tracked by inspecting the raw line for markers.
  if (state.inBlockComment) {
    if (s.includes('*/')) state.inBlockComment = false;
    else return;
  }
  if (s.includes('/*') && !s.includes('*/')) state.inBlockComment = true;

  // closing braces at line start pop the stack
  const trimmed = s.trim();
  let lead = 0;
  for (const c of trimmed) { if (c === '}' || c === ')' || c === ';') lead++; else break; }
  let closes = (trimmed.match(/\}/g) || []).length;
  // don't pop on braces inside strings (rough), only count leading ones for pops
  let toPop = 0;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '}') toPop++;
    else break;
  }
  while (toPop-- > 0 && state.stack.length) state.stack.pop();
  void lead;
  // push for a new block opened on this line
  const opens = (s.match(/\{/g) || []).length;
  if (opens > 0) {
    if (/^(?:async\s+)?function\b/.test(trimmed)) {
      const mm = trimmed.match(/function\s*\*?\s*([A-Za-z_$][\w$]*)/);
      state.stack.push({ kind: 'function', name: mm ? mm[1] : '（匿名）' });
    } else if (/^(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=/.test(trimmed) && /=>/.test(trimmed)) {
      const mm = trimmed.match(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)/);
      state.stack.push({ kind: 'function', name: mm ? mm[1] : '' });
    } else if (/^class\b/.test(trimmed)) {
      const mm = trimmed.match(/^class\s+([A-Za-z_$][\w$]*)/);
      state.stack.push({ kind: 'class', name: mm ? mm[1] : '' });
    } else if (/^(?:if|for|while|switch|catch|with)\b|^(?:}\s*)?else\b|^try\b|^do\b/.test(trimmed)) {
      state.stack.push({ kind: 'block' });
    } else if (opens > closes) {
      state.stack.push({ kind: 'block' });
    }
  }
  void closes;
}

function pyLineExplain(rawLine, state) {
  const line = rawLine.replace(/\t/g, '    ');
  const s = line.trim();
  if (!s) return { kind: 'blank', explanation: '空行：把代码分成几段，读起来更清楚。' };
  if (s.startsWith('#')) return { kind: 'comment', explanation: `注释（写给人看的说明，电脑不会执行）：${truncate(s.replace(/^#+\s?/, ''), 90) || '这是一行注释。'}` };
  const prefix = state.pyFunc ? `在函数 \`${state.pyFunc}\` 里：` : state.pyClass ? `在类 \`${state.pyClass}\` 里：` : '';
  const wrap = text => prefix + text;

  let m;
  if ((m = s.match(/^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*[^:]+)?\s*:/))) {
    const ps = cleanParams(m[2]);
    return { kind: 'code', explanation: `定义一个名叫 \`${m[1]}\` 的函数（一段有名字、可以反复使用的代码）。${ps.length ? '它接收 ' + ps.length + ' 个参数：' + ps.slice(0, 4).map(p => '`' + p + '`').join('、') + '。' : '它不需要参数。'}下面缩进的几行就是它的做法。${/^async\b/.test(s) ? 'async 表示它是异步的，可以等待耗时的操作。' : ''}` };
  }
  if ((m = s.match(/^class\s+([A-Za-z_]\w*)\s*(?:\(([^)]*)\))?\s*:/))) return { kind: 'code', explanation: `定义一个名叫 \`${m[1]}\` 的类（制作一类对象的模板）。下面缩进的内容是它包含的方法。` };
  if (s.startsWith('@')) return { kind: 'code', explanation: '装饰器：给下面的函数或类附加一层功能（例如把它登记成一个网址，或者要求登录后才能用）。' };
  if ((m = s.match(/^from\s+([.\w]+)\s+import\s+(.+)$/))) return { kind: 'code', explanation: `从 \`${m[1]}\` 这个${m[1].startsWith('.') ? '项目内的模块' : '工具库或模块'}里，引入 \`${truncate(m[2], 60)}\`。` };
  if ((m = s.match(/^import\s+(.+)$/))) return { kind: 'code', explanation: `引入一个模块（别人写好的 Python 文件或工具库）：\`${truncate(m[1], 60)}\`。` };
  if (/^if\s+__name__\s*==\s*['"]__main__['"]\s*:/.test(s)) return { kind: 'code', explanation: '如果这个文件是被直接运行的（而不是被别的文件导入），就执行下面缩进的代码。它通常标记着程序的入口。' };
  if (/^if\s+/.test(s)) return { kind: 'code', explanation: '“如果”：判断后面的条件是否成立，成立才执行下面缩进的代码。' };
  if (/^elif\s+/.test(s)) return { kind: 'code', explanation: '“否则如果”：前面的条件不成立时，再判断这一个条件。' };
  if (/^else\s*:/.test(s)) return { kind: 'code', explanation: '“否则”：前面的条件都不成立时，执行下面缩进的代码。' };
  if (/^for\s+.*\s+in\s+/.test(s)) return { kind: 'code', explanation: 'for 循环：把 in 后面那个列表（或集合）里的每一项依次取出来，交给前面的名字，然后执行一遍下面缩进的代码。' };
  if (/^while\s+/.test(s)) return { kind: 'code', explanation: 'while 循环：只要后面的条件成立，就一遍又一遍地执行下面缩进的代码。' };
  if (/^with\s+/.test(s)) return { kind: 'code', explanation: '使用 with 来打开一个资源（例如文件或网络连接）；缩进块结束后会自动帮你收尾关闭。' };
  if (/^try\s*:/.test(s)) return { kind: 'code', explanation: '“试着做”：先执行下面缩进的代码，出错时会转到 except 部分。' };
  if (/^except\b/.test(s)) return { kind: 'code', explanation: '“接住错误”：如果 try 里发生了错误，就在这里处理它。' };
  if (/^finally\s*:/.test(s)) return { kind: 'code', explanation: '“最后”：不管前面有没有出错，这里都会执行。' };
  if (/^raise\b/.test(s)) return { kind: 'code', explanation: '主动报错并停止：把后面的内容当作错误抛出去。' };
  if (/^return\b/.test(s)) {
    const value = s.replace(/^return\b/, '').trim();
    return { kind: 'code', explanation: value ? `把 \`${truncate(value, 70)}\` 的结果交还给调用这个函数的地方，函数到这里结束。` : '结束这个函数并返回，不再往下执行。' };
  }
  if (/^yield\b/.test(s)) return { kind: 'code', explanation: '产出一个值并暂时停在这里，下次被继续时再往下走。' };
  if (/^pass\b/.test(s)) return { kind: 'code', explanation: 'pass 是“占位符”：这里暂时什么都不做。' };
  if (/^break\b/.test(s)) return { kind: 'code', explanation: '跳出当前的循环，继续往下走。' };
  if (/^continue\b/.test(s)) return { kind: 'code', explanation: '跳过这一轮循环剩下的内容，马上开始下一轮。' };
  if (/^assert\b/.test(s)) return { kind: 'code', explanation: '断言：检查后面的条件；如果不成立，程序会报错停下来，常用来检查“应该是这样”。' };
  if ((m = s.match(/^(?:print|pprint)\s*\(/))) return { kind: 'code', explanation: '把括号里的内容打印到屏幕上（终端里），方便查看程序的中间结果。' };
  if (/^[A-Za-z_]\w*\s*(?::[^=]+)?=\s*/.test(s) && !/^(?:if|else|for|while|with|return|import|from|def|class)\b/.test(s)) {
    const mm = s.match(/^([A-Za-z_]\w*)/);
    return { kind: 'code', explanation: `创建一个叫 \`${mm[1]}\` 的变量（可以理解为带名字的小盒子），把右边算出来的值存进去。` +(s.includes('lambda') ? '右边是一个匿名的小函数（lambda）。' : '') };
  }
  if (/\blambda\b/.test(s)) return { kind: 'code', explanation: 'lambda：写一个没有名字的小函数，冒号前是参数，冒号后是它的结果。' };
  if (/\bfor\b.*\bin\b/.test(s) && /[[({]/.test(s)) return { kind: 'code', explanation: '列表推导式：用一种简短写法，从已有列表生成一个新列表。' };
  if (/^[A-Za-z_][\w.]*\s*\(/.test(s)) {
    const name = s.split('(')[0].trim();
    return { kind: 'code', explanation: `调用 \`${name}(…)\`：执行这个函数（可能是自己写的，也可能是 Python 或工具库提供的）。` };
  }
  if (/^[}\])]+$/.test(s)) return { kind: 'code', explanation: '这一行是括号的结尾。' };
  return { kind: 'code', explanation: wrap('这一行是一条 Python 语句。它没有匹配到最常见的写法，可以结合前后几行一起理解。') };
}

function updatePyState(line, state) {
  if (!line.trim()) return;
  const indent = leadingSpaces(line);
  while (state.pyStack.length && indent <= state.pyStack[state.pyStack.length - 1].indent) state.pyStack.pop();
  const s = line.trim();
  let m;
  if ((m = s.match(/^class\s+([A-Za-z_]\w*)/))) state.pyStack.push({ indent, kind: 'class', name: m[1] });
  else if ((m = s.match(/^(?:async\s+)?def\s+([A-Za-z_]\w*)/))) state.pyStack.push({ indent, kind: 'function', name: m[1] });
  const top = state.pyStack[state.pyStack.length - 1];
  state.pyFunc = top && top.kind === 'function' ? top.name : '';
  state.pyClass = top && top.kind === 'class' ? top.name : '';
}

// ── Java, C/C++, C#, Go, Rust, Kotlin, Swift, PHP, Ruby, Dart ──
// One deliberately conservative reader for brace-and-semicolon code (plus Ruby).
// It explains a line from its visible shape; it does not type-check or execute.

function genericFunctionInfo(s) {
  let m = s.match(/^(?:async\s+)?(?:(?:public|private|protected|internal|fileprivate|static|final|abstract|virtual|override|suspend|inline|open|sealed|data|mutating|extern|unsafe|synchronized|readonly)\s+)*(?:func|fn|fun)\s+(?:<[^>]+>\s*)?(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(([^)]*)\)/);
  if (m) return { name: m[1], params: m[2] };
  m = s.match(/^def\s+(?:self\.)?([A-Za-z_]\w*[!?=]?)\s*(?:\(([^)]*)\))?/);
  if (m) return { name: m[1], params: m[2] || '' };
  if (/^(?:if|for|while|switch|catch|return|throw|else|do|new|case|delete|typeof|using|lock|fixed|assert|break|continue|goto|defer|select|range|echo|print|println)\b/.test(s)) return null;
  // Constructor without a return type, e.g. `public Greeter(...) {`.
  m = s.match(/^(?:(?:public|private|protected|internal)\s+)?([A-Z]\w*)\s*\(([^)]*)\)\s*(?::\s*(?:this|super)\([^)]*\)\s*)?\{/);
  if (m) return { name: m[1], params: m[2], ctor: true };
  // Return type, then name, then parameter list, then optional throws / return type / body.
  m = s.match(/^(?:(?:public|private|protected|internal|static|final|abstract|virtual|override|async|suspend|inline|open|sealed|data|mutating|extern|unsafe|synchronized|readonly)\s+)*(?:[A-Za-z_][\w.$<>\[\],?*&]*(?:\s*[?*&])?)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:throws\s+[\w.,\s]+)?(?::\s*[\w<>\[\]?]+)?\s*(?:\{|=>)?\s*$/);
  if (m) return { name: m[1], params: m[2] };
  return null;
}

function genericLineExplain(rawLine, state, lang) {
  const line = rawLine.replace(/\t/g, '    ');
  const s = line.trim();
  if (!s) return { kind: 'blank', explanation: '空行：把代码分成几段，读起来更清楚。' };
  if (state.inBlockComment) {
    if (s.includes('*/')) return { kind: 'comment', explanation: '这个多行注释（写给人看的说明，电脑不会执行）到这里结束。' };
    return { kind: 'comment', explanation: '这仍在多行注释里，是写给人看的说明，电脑不会执行。' };
  }
  if (s.startsWith('/*')) return { kind: 'comment', explanation: '注释块开始：接下来直到 */ 之前都是说明文字，电脑不会执行。' };
  // Preprocessor directives begin with # in C/C++, so check them before Ruby's #.
  if (/^#\s*(?:include|import)\s*[<"]/.test(s)) return { kind: 'code', explanation: '引入一个头文件或现成的库，就像做菜前先把别人写好的工具和配方拿出来。' };
  if (/^#\s*define\b/.test(s)) return { kind: 'code', explanation: '定义一个编译前就会被替换的宏：给一段固定的名字或表达式起个简称。' };
  if (/^#\s*(?:if|ifdef|ifndef|elif|else|endif|pragma|region|endregion)\b/.test(s)) return { kind: 'code', explanation: '这是给编译器或开发工具看的预处理提示，用来决定哪些代码参与编译或给代码分区。' };
  if (s.startsWith('//') || (s.startsWith('#') && lang !== 'cpp')) {
    const text = s.replace(/^(?:\/\/+|#+)\s?/, '').trim();
    return { kind: 'comment', explanation: text ? `注释（写给人看的说明，电脑不会执行）：${truncate(text, 90)}` : '这是一行注释，用来说明旁边的代码，电脑不会执行它。' };
  }
  let codePart = s;
  {
    let quote = '';
    for (let i = 0; i < s.length - 1; i++) {
      const c = s[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '/' && s[i + 1] === '/') { codePart = s.slice(0, i).trim(); break; }
    }
  }
  const c = codePart;
  const label = languageLabel(lang);
  const ctxPrefix = (() => {
    for (let i = state.gstack.length - 1; i >= 0; i--) {
      const b = state.gstack[i];
      if (b.kind === 'function') return `在函数 \`${b.name || '（匿名）'}\` 里：`;
      if (b.kind === 'class') return `在类 \`${b.name}\` 里：`;
    }
    return '';
  })();
  const wrap = text => ctxPrefix + text;

  if (/^package\s+/.test(c)) return { kind: 'code', explanation: wrap(`声明这些代码属于 \`${truncate(c.replace(/^package\s+/, '').replace(/;?\s*$/, ''), 60)}\` 这个命名空间（给一组代码起个“姓氏”，避免和别人的名字撞车）。`) };
  if (/^(?:import|using)\s+/.test(c)) {
    const target = c.replace(/^(?:import|using)\s+/, '').replace(/;\s*$/, '').trim();
    return { kind: 'code', explanation: wrap(`引入或使用 \`${truncate(target, 70)}\`，这样下面就能直接使用它提供的能力，不必每次写完整名字。`) };
  }
  if (/^(?:require(?:_relative)?|include(?:_once)?)\b/.test(c)) {
    const target = c.replace(/^(?:require(?:_relative)?|include(?:_once)?)\s*/, '').replace(/;\s*$/, '').trim();
    return { kind: 'code', explanation: wrap(`加载并引入 \`${truncate(target, 70)}\` 这个文件或库，之后才能使用里面的内容。`) };
  }
  if (/^use\s+/.test(c)) return { kind: 'code', explanation: wrap(`把 \`${truncate(c.replace(/^use\s+/, '').replace(/;\s*$/, ''), 70)}\` 这个名字引入当前文件；Rust 用它引入模块里的能力，PHP 用它引入命名空间里的类。`) };
  if (/^<\?(?:php|=)/.test(c)) return { kind: 'code', explanation: '告诉服务器“下面开始是 PHP 代码”；它本身不打印任何内容。' };
  if (/^@\w+/.test(c)) return { kind: 'code', explanation: wrap('注解或装饰器：贴在下面的类、函数或变量上，用来附加额外规则（如路由、检查或框架配置）。') };
  if (/^(?:return|throw|raise)\b/.test(c)) {
    const kw = c.match(/^(\w+)/)[1];
    const value = c.replace(/^\w+\s*/, '').replace(/;\s*$/, '').trim();
    if (kw === 'return') return { kind: 'code', explanation: wrap(value ? `把 \`${truncate(value, 70)}\` 的结果交还给调用这个函数的地方，函数到这里结束。` : '结束这个函数并返回，不再往下执行。') };
    return { kind: 'code', explanation: wrap(`主动报错并停止（${kw}）：${value ? '错误信息是 ' + '`' + truncate(value, 65) + '`' : '让外层来处理这个异常'}。`) };
  }
  if (/^if\s*[\( ]/.test(c)) return { kind: 'code', explanation: wrap('“如果”：判断后面括号或条件是否成立，成立才执行下面大括号里的内容。') };
  if (/^(?:}\s*)?else\s+if\b/.test(c)) return { kind: 'code', explanation: wrap('“否则如果”：前面的条件不成立时，再判断这一个新条件。') };
  if (/^(?:}\s*)?else\b/.test(c)) return { kind: 'code', explanation: wrap('“否则”：前面的条件都不成立时，执行这里的内容。') };
  if (/^for\s*[\( ]/.test(c)) return { kind: 'code', explanation: wrap('for 循环：按括号里的规则，把大括号里的动作重复执行（常用于逐项处理一组数据或计数）。') };
  if (/^while\s*\(/.test(c)) return { kind: 'code', explanation: wrap('while 循环：只要括号里的条件成立，就一遍又一遍地执行大括号里的内容。') };
  if (/^loop\s*\{/.test(c)) return { kind: 'code', explanation: wrap('loop 循环：不断重复大括号里的内容，直到遇到 break 才跳出。') };
  if (/^do\s*\{/.test(c)) return { kind: 'code', explanation: wrap('先执行一次大括号里的内容，然后再检查 while 的条件是否要重复。') };
  if (/^switch\s*\(/.test(c) || /^when\s*(?:\([^)]*\))?\s*\{/.test(c)) return { kind: 'code', explanation: wrap('“根据情况选择”：看括号里的值符合下面哪一个分支，就从那里开始执行。') };
  if (/^case\s+/.test(c)) return { kind: 'code', explanation: wrap('当要比较的值符合 case 后面的条件时，执行这里对应的内容。') };
  if (/^default\s*:/.test(c)) return { kind: 'code', explanation: wrap('其他情况（上面所有分支都不匹配时）执行这里。') };
  if (/^break\b/.test(c)) return { kind: 'code', explanation: wrap('跳出当前的循环或 switch 分支，继续往下走。') };
  if (/^continue\b/.test(c)) return { kind: 'code', explanation: wrap('跳过这一轮循环剩下的内容，马上开始下一轮。') };
  if (/^try\b/.test(c)) return { kind: 'code', explanation: wrap('“试着做”：先执行这里的代码，如果出错就转到 catch / except 部分。') };
  if (/^catch\b/.test(c)) return { kind: 'code', explanation: wrap('“接住错误”：如果 try 里发生了错误，就在这里处理它。') };
  if (/^(?:finally|defer)\b/.test(c)) return { kind: 'code', explanation: wrap('无论前面是否出错，这段收尾工作都会在离开前执行（常用于关闭文件或释放资源）。') };
  if (/^assert\b/.test(c)) return { kind: 'code', explanation: wrap('断言：检查后面的条件；如果不成立，程序会报错停下来，常用来确认“这里应该是这样”。') };
  if (/^go\s+[A-Za-z_]\w*\s*\(/.test(c)) return { kind: 'code', explanation: wrap('Go 的 go 关键字：另外开一个并发任务去执行后面的函数，不挡住当前流程继续往下走。') };
  if (/^(?:ch|chan)?\s*<-|^<-/.test(c)) return { kind: 'code', explanation: wrap('箭头是 Go 的通道操作：从一个管道里接收数据，或把数据发送给另一个并发任务。') };
  if (/^end\s*;?\s*$/.test(c)) return { kind: 'code', explanation: '一个代码块在这里结束（例如 Ruby 的函数、判断或循环）。' };

  let m = c.match(/^(?:(?:public|private|protected|internal|abstract|final|sealed|data|open|export|partial)\s+)*(?:class|interface|struct|enum|record|trait|protocol|object|module)\s+([A-Za-z_]\w*)/);
  if (m) return { kind: 'code', explanation: wrap(`定义一个名叫 \`${m[1]}\` 的${/struct/.test(c) ? '结构体' : /enum/.test(c) ? '枚举' : /interface|protocol|trait/.test(c) ? '接口或协议' : '类'}。它像一个模板，规定这类数据有哪些字段、能做什么事。`) };
  if (/^namespace\s+/.test(c)) return { kind: 'code', explanation: wrap(`声明一个名叫 \`${truncate(c.replace(/^namespace\s+/, '').replace(/\s*\{?\s*$/, ''), 60)}\` 的命名空间，把相关的类放在一起。`) };

  const fn = genericFunctionInfo(c);
  if (fn && !/[=;]\s*$/.test(c)) {
    const ps = cleanParams(fn.params || '');
    const receives = ps.length ? `它接收 ${ps.length} 个参数：${ps.slice(0, 4).map(p => '`' + p + '`').join('、')}。` : '它不需要参数。';
    if (fn.ctor) return { kind: 'code', explanation: wrap(`这是类 \`${fn.name}\` 的构造函数：创建这个类的对象时会先执行它，用来把初始数据放好。${receives}`) };
    return { kind: 'code', explanation: wrap(`定义一个名叫 \`${fn.name}\` 的函数（可以重复使用的一段做法）。${receives}${/\bfunc\b/.test(c) && /\s+[A-Za-z_]\w*\s+\([^)]*\)\s+[A-Za-z_]\w*\s*\(/.test(c) ? '这种写法可以给已有的类型挂上一个方法。' : ''}函数体里的代码要等它被调用时才执行。`) };
  }

  if (/^(?:const|let|var|val|var|final|auto)\s+/.test(c) || /^[A-Za-z_]\w*\s*:=\s*/.test(c)) {
    const isConst = /^(?:const|val|final|auto)\b/.test(c);
    m = c.match(/^(?:(?:const|let|var|val|final|auto)\s+)(?:mut\s+)?(?:[A-Za-z_][\w<>\[\],.?]*\s+)?([A-Za-z_]\w*)\s*(?::\s*([^=]+?))?\s*=\s*(.+?);?$/);
    if (!m) m = c.match(/^([A-Za-z_]\w*)\s*:=\s*(.+?);?$/);
    if (m) {
      const rhs = m[2] !== undefined && m[1] && c.includes(':=') ? m[2] : (m[3] !== undefined ? m[3] : m[2]);
      const kindWord = isConst ? '常量（名字一旦放进值，通常不再改变）' : '变量（可以理解为带名字的小盒子，用来装数据）';
      const typeInfo = m[2] !== undefined && !c.includes(':=') ? `，类型是 \`${truncate(m[2], 36)}\`` : '';
      const extra = /^['"`]/.test(rhs || '') ? '右边是一段文字（字符串）。' : /^\d/.test(rhs || '') ? '右边是一个数字。' : /^(?:\[|\{|make\(|new\s|\[\]|map\[)/.test(rhs || '') ? '右边是一个集合或新对象，用来装多条数据。' : '';
      return { kind: 'code', explanation: wrap(`创建一个${kindWord}，名叫 \`${m[1]}\`${typeInfo}，把右边算出来的值存进去。${extra}`) };
    }
  }
  m = c.match(/^\$([A-Za-z_]\w*)\s*=\s*(.+?);?$/);
  if (m) return { kind: 'code', explanation: wrap(`给 PHP 变量 \`$${m[1]}\` 赋值：把右边 \`${truncate(m[2], 60)}\` 的结果放进去。`) };

  // C-family typed local declaration: `String name = "x";`, `int count = 3;`.
  m = c.match(/^(?:(?:final|static|readonly|const|volatile|public|private|protected)\s+)*([A-Za-z_][\w.$<>\[\],?]*(?:\s*[?*&])?)\s+([A-Za-z_]\w*)\s*=\s*(.+?);?$/);
  if (m && !/^(?:return|throw|throw new|await|new|case|using|import|package|from|function|def|class)$/.test(m[1])) {
    const rhsValue = m[3] || '';
    const kindWord = /^new\s/.test(rhsValue) ? `用 new 创建一个 \`${rhsValue.replace(/^new\s+/, '').split(/[(<]/)[0]}\` 的新对象，放进名叫 \`${m[2]}\` 的变量里` : `创建一个名叫 \`${m[2]}\` 的变量，类型是 \`${truncate(m[1].replace(/\s+$/, ''), 36)}\`，把右边算出来的值存进去`;
    const extra = /^['"`]/.test(rhsValue) ? '右边是一段文字（字符串）。' : /^\d/.test(rhsValue) ? '右边是一个数字。' : '';
    return { kind: 'code', explanation: wrap(`${kindWord}。${extra}`) };
  }
  if (lang === 'ruby') {
    m = c.match(/^([a-z_]\w*)\s*=\s*(.+?);?$/);
    if (m) return { kind: 'code', explanation: wrap(`创建一个名叫 \`${m[1]}\` 的局部变量，把右边 \`${truncate(m[2], 60)}\` 的结果存进去。`) };
  }

  if (/^(?:System\.out\.print(?:ln|f)?|Console\.(?:Write|WriteLine)|fmt\.(?:Print(?:ln|f)?|Fprint(?:ln|f)?)|println!|print!|eprintln!|dbg!|println|print|printf|puts|echo)\b/.test(c) || /^(?:cout|cerr)\s*<</.test(c)) {
    return { kind: 'code', explanation: wrap('把这一行要输出的内容显示到屏幕或控制台，方便查看程序运行时的值。') };
  }
  if (/\.(?:append|push|add|addLast|insert)\s*\(/.test(c)) return { kind: 'code', explanation: wrap('往列表、集合或数组的末尾添加一个元素。') };
  if (/\.(?:size|length|len)\s*\(?\)?/.test(c) && !/[=;]\s*$/.test(c.replace(/;\s*$/, ''))) return { kind: 'code', explanation: wrap('读取这个集合或文字里一共有多少项 / 多少个字符。') };
  if (/\.(?:forEach|map|filter|stream)\s*\(/.test(c)) return { kind: 'code', explanation: wrap('把集合里的元素依次交给后面的函数处理（可能是筛选、转换，或逐个执行一个动作）。') };
  if (/^(?:await\s+|defer\s+)?[A-Za-z_][\w.]*\s*\(/.test(c)) {
    const name = c.replace(/^(?:await\s+|defer\s+)?/, '').split(/[\s(]/)[0];
    if (/^(?:go|return)$/.test(name)) return { kind: 'code', explanation: wrap(`执行 \`${truncate(c, 70)}\` 这一步操作。`) };
    return { kind: 'code', explanation: wrap(`${/^await\b/.test(c) ? '等待并' : ''}调用 \`${name}(…)\`：执行这个函数或方法（可能是自己写的，也可能是语言或工具库提供的）。`) };
  }
  m = c.match(/^([A-Za-z_$][\w.$\[\]'"]*)\s*(?:\+|-|\*|\/|%|\?\?|&&|\|\||<<|>>)?=\s*(.+?);?$/);
  if (m) return { kind: 'code', explanation: wrap(`更新 \`${m[1]}\` 的值：先算右边 \`${truncate(m[2], 55)}\` 的结果，再存回左边。`) };
  if (/^(?:[A-Za-z_][\w.$\[\]]*)(?:\+\+|--)$|^(?:\+\+|--)[A-Za-z_][\w.$\[\]]*$/.test(c)) return { kind: 'code', explanation: wrap('把这个名字里的数字加 1 或减 1（常用来给循环计数）。') };
  if (/^(?:case\b|default\b)/.test(c)) return { kind: 'code', explanation: wrap('这是 switch 里的一个分支。') };
  if (/^[{}()[\];,]+$/.test(c)) return { kind: 'code', explanation: c.includes('}') ? '这是某个代码块的结束大括号。' : '这是括号或分隔符，用来分隔或结束代码块。' };
  return { kind: 'code', explanation: wrap(`这一行是一条 ${label} 语句。它可能是在声明数据、调用工具，或描述下一步要做的动作；可以结合它上下几行一起读。`) };
}

function updateGenericState(rawLine, state) {
  const s = rawLine.trim();
  if (state.inBlockComment) {
    if (s.includes('*/')) state.inBlockComment = false;
    return;
  }
  if (s.includes('/*') && !s.includes('*/')) state.inBlockComment = true;
  let code = s.replace(/\/\/.*$/, '');
  let leadingCloses = 0;
  for (const ch of code) { if (ch === '}') leadingCloses++; else if (ch === ' ' || ch === '\t') continue; else break; }
  while (leadingCloses-- > 0 && state.gstack.length) state.gstack.pop();
  if (!code.includes('{')) return;
  let kind = 'block';
  let name = '';
  const cls = code.match(/^(?:(?:public|private|protected|internal|abstract|final|sealed|data|open|export|partial)\s+)*(?:class|interface|struct|enum|record|trait|protocol|object)\s+([A-Za-z_]\w*)/);
  if (cls) { kind = 'class'; name = cls[1]; }
  else {
    const fn = genericFunctionInfo(code.replace(/\s*\{[\s\S]*$/, ' {'));
    if (fn) { kind = 'function'; name = fn.name; }
  }
  state.gstack.push({ kind, name });
}

function snippetTitle(baseCode, language) {
  const s = baseCode.trim();
  if (!s) return '（空白代码）';
  const m = s.match(/(?:function|def|func|fn|fun)\s+(?:\([^)]*\)\s+)?([A-Za-z_$][\w$]*)/);
  if (m) return `函数 ${m[1]} 的代码`;
  const cls = s.match(/\b(?:class|interface|struct|enum|record)\s+([A-Za-z_$][\w$]*)/);
  if (cls && GENERIC_CODE_LANGS.has(language)) return `类 ${cls[1]} 的代码`;
  const c = s.match(/^\s*(?:\/\/|#)\s*(.{2,40})$/m);
  if (c) return truncate(c[1].trim(), 40);
  const first = s.split('\n').find(l => l.trim())?.trim() || '';
  return `代码片段：${truncate(first, 34)}`;
}

function summarizeSnippet(code, language, lines) {
  const plain = code;
  const fns = [...plain.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?(?:function\s+([A-Za-z_$][\w$]*)|def\s+([A-Za-z_]\w*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>)/g)].map(m => m[1] || m[2] || m[3]);
  const genericNames = [];
  if (GENERIC_CODE_LANGS.has(language)) {
    for (const raw of plain.split('\n')) {
      const t = raw.trim();
      if (!t || /^(?:\/\/|#|\/\*|\*)/.test(t)) continue;
      const info = genericFunctionInfo(t.replace(/\s*\{[\s\S]*$/, ' {'));
      if (info && !info.ctor) genericNames.push(info.name);
    }
  }
  const names = [...new Set([...fns, ...genericNames])];
  const classes = [...plain.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:class|interface|struct|enum|record)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]);
  const imports = [
    ...[...plain.matchAll(/^\s*(?:import\s+.+\s+from\s+['"]([^'"]+)['"]|from\s+([.\w]+)\s+import\s+|import\s+([\w.]+))/gm)].map(m => m[1] || m[2] || m[3]),
    ...[...plain.matchAll(/^\s*#\s*include\s*[<"]([^>"]+)[>"]/gm)].map(m => m[1]),
    ...[...plain.matchAll(/^\s*(?:use|using)\s+([\w.:]+)/gm)].map(m => m[1]),
  ];
  const calls = [...new Set([...plain.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]).filter(n => !NOT_CALL.has(n) && !names.includes(n)))];
  let callSearchText = plain;
  if (GENERIC_CODE_LANGS.has(language)) {
    callSearchText = plain.split('\n').filter(raw => {
      const t = raw.trim();
      return !t || /^(?:\/\/|#|\/\*|\*)/.test(t) || !genericFunctionInfo(t.replace(/\s*\{[\s\S]*$/, ' {'));
    }).join('\n');
  }
  const mainCalls = [...callSearchText.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]).filter(n => names.includes(n));
  const points = [];
  if (language === 'text') {
    return {
      headline: `这是一段 ${countLines(code)} 行的文本。没有认出常见的编程语言，下面仍会逐行告诉你它在做什么。`,
      paragraphs: ['如果不是代码，就把它当成一段普通文字来读。逐行精讲目前支持 JavaScript、TypeScript、Python、Java、C/C++、C#、Go、Rust、Kotlin、Swift、PHP、Ruby 和 Dart；其他语言或框架的代码仍会保留原文，但解释可能只按普通文本处理。'],
      keyPoints: ['没有检测到上述语言的明显特征。'],
    };
  }
  const lang = languageLabel(language);
  let headline = `这是一段 ${countLines(code)} 行的 ${lang} 代码。`;
  if (names.length) headline += `它定义了 ${names.length} 个函数（${names.slice(0, 3).map(n => '`' + n + '`').join('、')}${names.length > 3 ? ' 等' : ''}）`;
  if (classes.length) headline += `${names.length ? '，' : '它'}定义了 ${classes.length} 个类（${classes.slice(0, 2).join('、')}）`;
  headline += names.length || classes.length ? '。' : '下面逐行说明它在做什么。';
  const paragraphs = [];
  paragraphs.push('读代码可以想成读一份菜谱：先看它准备了什么材料（变量和引入的工具），再看有哪些步骤（函数），最后看真正开始动手的地方（不在函数里的代码）。');
  if (imports.length) paragraphs.push(`它引入了 ${[...new Set(imports)].slice(0, 5).map(s => '`' + s + '`').join('、')}，说明会用到这些文件或工具库里的能力。`);
  if (names.length) paragraphs.push(`它定义了函数 ${names.slice(0, 4).map(n => '`' + n + '`').join('、')}。函数不是立刻执行的，要先被“调用”才开始干活。`);
  if (mainCalls.length) paragraphs.push(`代码里调用了 ${[...new Set(mainCalls)].slice(0, 4).map(n => '`' + n + '`').join('、')}，这些地方才是真正开始执行的地方。`);
  if (!paragraphs.length) paragraphs.push('这段代码比较短，可以从第一行开始慢慢往下看。');
  if (names.length) points.push(`定义了 ${names.length} 个函数：${names.slice(0, 5).join('、')}`);
  if (classes.length) points.push(`定义了 ${classes.length} 个类：${classes.slice(0, 3).join('、')}`);
  if (imports.length) points.push(`引用了 ${[...new Set(imports)].slice(0, 5).join('、')}`);
  if (/\b(?:if|elif)\b/.test(plain)) points.push(`包含条件判断（if）：可以走不同的分支`);
  if (/\b(?:for|while)\b/.test(plain)) points.push('包含循环：某些步骤会重复执行');
  if (/console\.log\s*\(|\bprint(?:ln|f)?\s*\(|Console\.Write(?:Line)?\s*\(|System\.out\.print|\bfmt\.Print|\bprintf\s*\(|\bputs\b|\becho\b/.test(plain)) points.push('会打印内容：运行过程中会把一些值显示出来');
  if (/\breturn\b/.test(plain)) points.push('用 return 把结果交回给调用它的地方');
  if (/\b(?:try|except|catch)\b/.test(plain)) points.push('有错误处理：出错时有机会补救');
  if (/\b(?:fetch\s*\(|requests\.|axios\.)/.test(plain)) points.push('会请求数据（可能是网络请求）');
  if (/\b(?:await|async)\b/.test(plain)) points.push('有异步操作：需要等待的步骤');
  if (!points.length) points.push('没有明显的函数或复杂结构，是一段直接执行的代码。');
  return { headline, paragraphs, keyPoints: points };
}

function genericTextExplain(raw) {
  const s = String(raw).trim();
  if (!s) return { kind: 'blank', explanation: '空行：把文字分成几段，读起来更清楚。' };
  if (/^(?:\/\/|#|\/\*|\*)/.test(s)) return { kind: 'comment', explanation: '这一行看起来像注释或标记，不是可以执行的代码。' };
  return {
    kind: 'text',
    explanation: '这一行看起来是普通文字，不是能识别的代码语句。' + (s.length <= 30 ? '' : '上面保留了原文，可以结合上下文阅读。'),
  };
}

export function analyzeSnippet(code, languageHint) {
  const text = normalizeNewlines(String(code ?? ''));
  const auto = detectLanguage(text);
  const language = languageHint && languageHint !== 'auto' ? languageHint : auto;
  const rawLines = text.split('\n');
  if (rawLines.length && rawLines[rawLines.length - 1] === '') rawLines.pop();
  const state = { stack: [], inBlockComment: false, pyStack: [], pyFunc: '', pyClass: '', gstack: [] };
  const lines = rawLines.map((raw, i) => {
    const blank = !raw.trim();
    const indent = leadingSpaces(raw);
    let result;
    if (language === 'text') {
      result = genericTextExplain(raw);
    } else if (language === 'javascript' || language === 'typescript') {
      result = jsLineExplain(raw, state);
      updateJsState(raw, state);
    } else if (language === 'python') {
      result = pyLineExplain(raw, state);
      updatePyState(raw, state);
    } else if (GENERIC_CODE_LANGS.has(language)) {
      result = genericLineExplain(raw, state, language);
      updateGenericState(raw, state);
    } else {
      result = genericTextExplain(raw);
    }
    return { n: i + 1, text: raw, blank, indent, kind: result.kind, explanation: result.explanation };
  });
  const overview = summarizeSnippet(text, language, lines);
  const hash = hashText(language + '\u0000' + text);
  return {
    schema: REPORT_SCHEMA,
    kind: 'snippet',
    id: 's-' + hash,
    title: snippetTitle(text, language),
    sourceLabel: '粘贴的代码',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    language,
    languageLabel: languageLabel(language),
    detectedLanguage: auto,
    code: text,
    lineCount: lines.length,
    overview,
    lines,
  };
}

export const __test = {
  scanJs, scanPython, parseJsModule, parsePythonModule, nameHint, classifyFile, cleanPath, splitTopLevel,
};
