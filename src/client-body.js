// DSH_LINKS_BEGIN
const linkId='code-atlas'
const linkNames={'data-space':'资料空间','translate-excel':'翻译与词汇','code-atlas':'代码全貌解读','side-chat':'侧边聊天','video-to-text':'视频转文字','school-mail':'同济邮箱','github-workbench':'GitHub 工作台','project-memory':'记忆与隐私'}
const linkActions={'data-space':'选择空间保存资料','translate-excel':'翻译正文、字幕与复习生词','code-atlas':'本地阅读代码与调用关系','side-chat':'在当前对话打开讨论草稿','video-to-text':'转写、字幕与课程笔记','school-mail':'收件箱、待办与日程','github-workbench':'仓库、分支与文件','project-memory':'检查共享范围与恢复状态'}
let linkHub
function makeLinkHub(){
  const plugins=new Map(),listeners=new Set()
  let packet,timer,dialog
  function broadcast(){for(const fn of listeners)fn()}
  function clear(){clearTimeout(timer);packet=null;broadcast()}
  function navigate(id){
    const go=plugins.get(id)
    if(!go)throw Error('请先安装并启用'+linkNames[id])
    go()
  }
  function send(source,target,item){
    if(packet?.busy)throw Error('正在接收上一份资料，请稍后再试')
    if(!plugins.has(target))throw Error('请先安装并启用'+linkNames[target])
    if(!item||!item.name||(!item.file&&!item.text?.trim()&&!item.files?.length))throw Error('没有可转交的内容')
    const bytes=item.file?.size??new Blob([item.text||JSON.stringify(item.files)]).size
    if(bytes>12*1024*1024)throw Error('一次最多转交 12 MB，请缩小范围')
    if(!window.confirm([linkNames[source]+' → '+linkNames[target],item.name+' · '+Math.ceil(bytes/1024)+' KB',item.text?.slice(0,180)||'',packet?'将替换尚未接收的内容。':'','仅在当前窗口暂存 2 分钟，目标页确认后才会使用。继续？'].filter(Boolean).join('\n')))return false
    clear()
    packet={source,target,item,until:Date.now()+120000}
    timer=setTimeout(clear,120000)
    broadcast()
    try{navigate(target)}catch(e){clear();throw e}
    return true
  }
  function palette(){
    if(dialog?.open){dialog.close();return}
    const node=(tag,text,css)=>{const el=document.createElement(tag);if(text)el.textContent=text;el.style.cssText=css||'';return el}
    dialog=node('dialog','','margin:auto;width:min(500px,92vw);box-sizing:border-box;overflow:auto;max-height:80vh;border:1px solid var(--dsw-alias-border-l1,#8885);border-radius:17px;padding:18px;background:var(--dsw-alias-bg-base,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 18px 64px #0003;font:14px/1.5 system-ui')
    dialog.setAttribute('aria-label','插件工作台')
    const box=dialog
    const pending=node('div')
    function renderPending(){
      pending.replaceChildren()
      const p=packet
      if(!p)return
      const line=node('div','待接收 · '+linkNames[p.target]+' · '+p.item.name.slice(0,72),'margin:8px 0;font-size:13px;overflow-wrap:anywhere')
      const resume=node('button','打开目标页','background:transparent;border:0;cursor:pointer;color:inherit')
      resume.onclick=()=>{box.close();if(packet===p)navigate(p.target)}
      const discard=node('button','丢弃','background:transparent;border:0;cursor:pointer;color:inherit')
      discard.onclick=()=>{if(packet===p&&!p.busy)clear()}
      line.append(resume,discard);pending.append(line)
    }
    listeners.add(renderPending)
    renderPending()
    box.onclose=()=>{listeners.delete(renderPending);box.remove()}
    const header=node('div','','display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px')
    const close=node('button','×','cursor:pointer;color:inherit;background:transparent;border:0;font-size:20px;line-height:1;border-radius:7px;width:28px;height:28px')
    close.setAttribute('aria-label','关闭')
    close.onclick=()=>box.close()
    header.append(node('strong','插件工作台','font-size:17px;font-weight:600'),close)
    const input=node('input','','box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1,#8886);border-radius:9px;background:var(--dsw-alias-bg-layer-1,transparent);color:inherit;font:inherit')
    input.placeholder='搜索插件或操作'
    input.setAttribute('aria-label',input.placeholder)
    const list=node('div','','margin:12px -4px 0;max-height:52vh;overflow:auto;padding:2px 4px')
    const icons={
      'data-space':'M3 6h7l2 2h9v12H3z M3 11h18',
      'video-to-text':'M4 4h16v16H4z M10 8l6 4-6 4z',
      'code-atlas':'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 4l-4 16',
      'project-memory':'M4 7l8-4 8 4-8 4z M4 12l8 4 8-4 M4 17l8 4 8-4',
      'side-chat':'M4 4h16v13h-9l-6 4v-4H4z M8 9h8 M8 13h5',
      'school-mail':'M3 5h18v14H3z M3 6l9 7 9-7',
      'github-workbench':'M6 8v8 M6 16c0-6 12-2 12-8 M3.5 5.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M15.5 5.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M3.5 18.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
      'translate-excel':'M3 6h12 M9 3v3 M6 9l6 7 M13 6Q11 14 3 17 M13 21l4-11 4 11 M15 17h4'
    }
    let current
    function choose(button){
      if(current){current.style.background='transparent';current.lastChild.style.opacity='0'}
      current=button
      if(button){button.style.background='var(--dsw-alias-bg-layer-2,#8882)';button.lastChild.style.opacity='.7'}
    }
    function render(){
      list.replaceChildren()
      for(const [id,name] of Object.entries(linkNames)){
        const active=plugins.has(id)
        if(!(id+name+linkActions[id]).toLowerCase().includes(input.value.trim().toLowerCase()))continue
        const b=node('button','','display:flex;align-items:center;text-align:left;gap:12px;width:100%;padding:9px 12px;border:0;border-radius:9px;background:transparent;color:inherit;cursor:pointer;font:inherit')
        const template=document.createElement('template')
        template.innerHTML='<svg></svg>'
        const svg=template.content.firstChild
        for(const [key,value] of Object.entries({width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.6,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':true}))svg.setAttribute(key,value)
        const path=document.createElementNS(svg.namespaceURI,'path')
        path.setAttribute('d',icons[id]);svg.append(path)
        const copy=node('span','','flex:1;display:flex;gap:2px 12px;flex-wrap:wrap;align-items:center;justify-content:space-between')
        copy.append(node('span',name,'font-weight:500'),node('span',active?linkActions[id]:'未启用','font-size:12px;color:var(--dsw-alias-label-secondary)'))
        const arrow=node('span','↵','opacity:0')
        arrow.setAttribute('aria-hidden','true')
        b.append(svg,copy,arrow)
        b.disabled=!active
        if(!active){b.style.opacity='.45';b.style.cursor='default'}
        else b.onmouseenter=b.onfocus=()=>choose(b)
        b.onclick=()=>{box.close();try{navigate(id)}catch(e){window.alert(e.message)}}
        list.append(b)
      }
      choose(list.querySelector('button:enabled'))
      if(!list.childElementCount)list.append(node('p','没有匹配的操作','text-align:center;padding:18px;color:var(--dsw-alias-label-secondary)'))
    }
    input.oninput=render
    input.onkeydown=e=>{
      if(e.isComposing)return
      if(e.key==='Enter'){e.preventDefault();current?.click();return}
      if(!['ArrowUp','ArrowDown'].includes(e.key))return
      const items=Array.from(list.querySelectorAll('button:enabled'))
      if(!items.length)return
      e.preventDefault()
      choose(items[(items.indexOf(current)+(e.key==='ArrowUp'?-1:1)+items.length)%items.length])
      current.scrollIntoView({block:'nearest'})
    }
    render()
    box.append(header,input,pending,list,node('small','↑ ↓ 选择　↵ 打开　Esc 关闭','display:block;color:var(--dsw-alias-label-secondary);border-top:1px solid var(--dsw-alias-border-l1);margin-top:10px;padding-top:10px;font-size:12px'))
    const host=document.querySelector('[data-dsh-workbench]')
    if(!host){listeners.delete(renderPending);return}
    host.append(box);box.showModal();input.focus()
  }
  const keyboard=e=>{
    if(e.defaultPrevented||e.repeat||e.isComposing||!(e.metaKey||e.ctrlKey)||!e.shiftKey||e.altKey||e.code!=='KeyK')return
    e.preventDefault();palette()
  }
  return {plugins,listeners,palette,send,clear,peek(id){return packet?.target===id&&packet.until>Date.now()?packet:null},
    register(id,go){
      if(!plugins.size)window.addEventListener('keydown',keyboard)
      plugins.set(id,go);broadcast()
      return ()=>{
        if(plugins.get(id)!==go)return
        plugins.delete(id)
        if(packet?.target===id||packet?.source===id)clear()
        if(!plugins.size){window.removeEventListener('keydown',keyboard);dialog?.close()}
        broadcast()
      }
    }}
}
function registerLinks(ctx){
  if(typeof window==='undefined'||typeof window.addEventListener!=='function'||typeof document==='undefined')return
  linkHub=window[Symbol.for('dsh.local.link.v1')]??=makeLinkHub()
  ctx.slots.inject('shell.overlay',()=>ctx.slots.register({name:'shell.overlay',id:'workbench-'+linkId,order:190},()=>h('div',{'data-dsh-workbench':linkId,style:{display:'contents'}})))
  ctx.effect(()=>linkHub.register(linkId,()=>{
    const layout=ctx.get?.('layout')||ctx.layout
    if(!layout?.selectPanel)throw Error('当前 DSH 不支持切换面板，请通过左栏打开')
    layout.selectPanel(linkId==='side-chat'?null:linkId==='code-atlas'?'code-atlas-0b9e4e01':linkId)
    if(linkId==='side-chat'){
      const right=ctx.get?.('sidebarRight')
      if(right?.openTab)setTimeout(()=>right.openTab('side-chat'),160)
      else window.alert('请在当前主对话的右侧边栏打开「侧边聊天」。')
    }
  }),'插件工作台')
}
const linkStyle={border:'1px solid var(--dsw-alias-border-l1,#8885)',background:'transparent',borderRadius:7,padding:'5px 9px',color:'inherit',font:'inherit',fontSize:12,cursor:'pointer',margin:2}
function linkOut(target,label,read){
  if(!linkHub?.plugins.has(target))return null
  return h('button',{type:'button',style:linkStyle,onClick:async e=>{
    const b=e.currentTarget;b.disabled=true
    try{linkHub.send(linkId,target,await read())}catch(err){window.alert(err.message)}finally{b.disabled=false}
  }},label)
}
function LinkInbox({accept,caption,disabled}){
  const [,tick]=React.useState(0)
  const refresh=()=>tick(x=>x+1)
  const [error,note]=React.useState(''),[busy,setBusy]=React.useState(false)
  React.useEffect(()=>{if(!linkHub)return;linkHub.listeners.add(refresh);refresh();return ()=>linkHub.listeners.delete(refresh)},[])
  const p=linkHub?.peek(linkId)
  React.useEffect(()=>{note('')},[p])
  if(!p)return null
  return h('section',{'aria-label':'待接收资料',style:{flexShrink:0,padding:'8px 12px',fontSize:13,overflowWrap:'anywhere',borderBottom:'1px solid var(--dsw-alias-border-l1,#8885)'}},
    h('strong',null,'来自'+linkNames[p.source]+' · '),p.item.name.slice(0,96),
    h('button',{type:'button',style:linkStyle,disabled:disabled||busy,onClick:async()=>{
      if(linkHub.peek(linkId)!==p||p.busy)return
      p.busy=true;setBusy(true);note('')
      try{await accept(p.item);if(linkHub.peek(linkId)===p)linkHub.clear()}
      catch(e){note(e.message)}finally{setBusy(false);p.busy=false}
    }},caption),h('button',{type:'button',disabled:busy,style:linkStyle,onClick:()=>{if(linkHub.peek(linkId)===p)linkHub.clear()}},'丢弃'),
    error?h('div',{role:'alert'},error):null)
}
// DSH_LINKS_END
function ResourcePanel(){
  const [data,show]=React.useState(null),[note,tell]=React.useState(''),[busy,wait]=React.useState(false)
  const [options,edit]=React.useState({})
  async function request(body){
    wait(true)
    try{
      const result=await (await fetch('/api/plugin-check/dsh-code-atlas?manage=1',{cache:'no-store',...(body?{method:'POST',headers:{'content-type':'application/json','x-dsh-local':'1'},body:JSON.stringify(body)}:{})})).json()
      if(!result.ok)throw Error(result.message)
      show(result);edit(result.settings);tell(result.message||'')
    }catch(e){tell(e.message)}finally{wait(false)}
  }
  const button=(text,body)=>h('button',{type:'button',disabled:busy,style:{cursor:'pointer',border:'1px solid var(--dsw-alias-border-l1)',background:'transparent',color:'inherit',borderRadius:7,padding:'5px 9px',margin:3},onClick:()=>request(body)},text)
  const line=(title,r)=>h('p',null,title+' · 输入 '+r.input+' / 输出 '+r.output+' / 估算 '+r.estimated+' · 缓存 '+r.hits+' 次')
  const numeric=(k,label)=>h('label',{key:k,style:{display:'flex',justifyContent:'space-between',marginBlock:6}},label,h('input',{style:{width:100},type:'number',min:0,value:options[k]??0,onChange:e=>edit({...options,[k]:Number(e.target.value)})}))
  const toggle=(k,label)=>h('label',{style:{display:'block'}},h('input',{type:'checkbox',checked:!!options[k],onChange:e=>edit({...options,[k]:e.target.checked})}),label)
  const model=['dsh-code-atlas','dsh-school-mail','dsh-translate-excel','dsh-video-to-text'].includes('dsh-code-atlas')
  return h('details',{onToggle:e=>{if(e.target.open&&!data)request()},style:{fontSize:13,marginBlock:12}},
    h('summary',{style:{cursor:'pointer',fontWeight:600}},'用量与本机备份'),
    h('div',{role:'status'},busy?'处理中…':note),
    data?h('div',null,
      h('p',null,'DSH 进程内存 '+data.rss+' MB'+(model||'dsh-code-atlas'==='dsh-data-space'?' · 软上限 '+data.memory.mb+' MB':'')),
      model?h('div',null,h('strong',null,'AI 用量 · tokens / UTC'),
        data.broken?h('div',{role:'alert'},'用量记录损坏，已暂停新调用'):null,
        line('今日',data.today),line('本月',data.month),
        data.last?h('p',null,'上次预计输入 '+data.last.input+' · 输出上限 '+data.last.max+(data.last.blocked?' · 预算不足':' · 合计 '+data.last.spent)):null,
        h('small',null,'预算按预计输入和最大输出预留。未报告用量时按字符估算。0 表示不限。'),
        numeric('task','单次任务'),numeric('day','每天'),numeric('month','每月'),
        toggle('economy','低成本模式 · 每次输出最多 2048'),
        toggle('cache','本机内存复用相同请求 · 最长 5 分钟')):null,
      model||'dsh-code-atlas'==='dsh-data-space'?numeric('memory','内存软上限 MB · 0 自动'):null,
      'dsh-code-atlas'==='dsh-video-to-text'?h('small',null,'设为 1024 MB 或更低启用单任务、单线程模式。'):null,
      model||'dsh-code-atlas'==='dsh-data-space'?button('保存设置',{action:'settings',settings:options}):null,button('刷新'),
      data.backups?h('div',null,h('p',null,'每天自动备份 · 保留最近 7 份'),button('立即备份',{action:'backup'}),
        data.backups.map(id=>h('div',{key:id},new Date(Number(id.slice(0,13))).toLocaleString(),button('校验',{action:'verify',id})))):h('small',null,'不备份 GitHub 账号凭据或仓库源码。')):null)
}
function EnvironmentCheck() {
  const dialog = React.useRef(null)
  const [report,setReport] = React.useState(null)
  const [busy,setBusy] = React.useState(false)
  const zh = typeof document === 'undefined' || (document.documentElement.lang || navigator.language || 'zh').startsWith('zh')
  const tr = (a,b) => zh ? a : b
  const title = tr('环境检查','Environment check')
  const labels = {
    storage:tr('DSH 数据目录可写','Writable DSH home'), model:tr('模型服务接口','Model service'),
    sessions:tr('对话服务','Session service'),credentials:tr('凭据服务','Credential service'),
    platform:tr('自动安装平台支持','Runtime platform support'),engine:tr('记忆引擎','Memory engine'),
    video:tr('解码和 OCR','Video decoding and OCR'),speech:tr('语音模块路径','Speech module path'),
    template:tr('Excel 模板','Excel template'),
  }
  const fixes = {
    storage:tr('检查 DSH 数据目录的写入权限。','Check write access to DSH home.'),
    model:tr('在 DSH 设置中启用模型服务。','Enable model services in DSH.'),
    sessions:tr('重新打开主对话。','Reopen the main conversation.'),
    credentials:tr('请在桌面版启用凭据服务。','Enable the desktop credential service.'),
    reveal:tr('请使用系统文件管理器手动打开路径。','Open the path in a file manager.'),
    git:tr('安装 Git 并重启 DSH。没有 Git 时可用 tar 下载源码快照。','Install Git and restart DSH. With tar, a source snapshot is still available.'),
    tar:tr('安装 tar 以使用归档下载。Git 克隆仍可单独使用。','Install tar for archive downloads. Git can clone independently.'),
    platform:tr('请使用支持的系统和处理器。','Use a supported OS and processor.'),
    engine:tr('检查独立引擎是否已启用且为 0.8.9，或重新安装内置版。','Check standalone engine 0.8.9 or reinstall the bundled version.'),
    video:tr('等待自检结束。若失败，在视频页重试安装。','Wait for validation, then retry on the video page if needed.'),
    speech:tr('检查 DSH 安装包中的 sherpa-onnx-node。','Check sherpa-onnx-node in the DSH installation.'),
    template:tr('重新安装插件，已有词汇表请保留。','Reinstall the plugin and keep existing workbooks.'),
  }
  async function check(){
    setBusy(true)
    try {
      const r=await fetch('/api/plugin-check/dsh-code-atlas',{cache:'no-store',signal:AbortSignal.timeout(7000)})
      if (!r.ok) throw Error()
      const data=await r.json()
      if (!Array.isArray(data.checks)) throw Error()
      setReport(data)
    }catch{setReport(false)}finally{setBusy(false)}
  }
  const btn={display:'inline-flex',alignItems:'center',justifyContent:'center',gap:6,padding:'6px 10px',border:'1px solid var(--dsw-alias-border-l1)',borderRadius:8,background:'var(--dsw-alias-bg-base)',color:'var(--dsw-alias-label-primary)',font:'inherit',fontSize:13,cursor:'pointer'}
  const muted={color:'var(--dsw-alias-label-secondary)',fontSize:12,lineHeight:1.65,overflowWrap:'anywhere'}
  return h(React.Fragment,null,
        h('span',{className:'panel-utils'},linkHub?h('button',{type:'button',title:'插件工作台','aria-label':'插件工作台',onClick:()=>linkHub.palette(),style:{...btn,padding:6,width:30,height:30,border:0,color:muted.color}},h('svg',{width:17,height:17,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:1.5,'aria-hidden':true},...[2,11].flatMap(x=>[2,11].map(y=>h('rect',{key:x+'-'+y,x,y,width:6,height:6,rx:1.5}))))):null,
    h('button',{type:'button',title,'aria-label':title,'aria-haspopup':'dialog',style:{...btn,width:30,height:30,padding:0,flex:'none',border:0,color:muted.color},onClick:()=>{dialog.current.showModal();void check()}},
      h('svg',{width:17,height:17,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round','aria-hidden':true},h('circle',{cx:12,cy:12,r:9}),h('path',{d:'M12 11v5M12 7.5v.2'})))),
    h('dialog',{ref:dialog,'aria-label':title,className:'panel-health',style:{background:'var(--dsw-alias-bg-base)',color:'var(--dsw-alias-label-primary)',margin:'auto',width:'min(390px,92vw)',maxHeight:'85vh',padding:22,borderRadius:16,border:'1px solid var(--dsw-alias-border-l1)',boxShadow:'0 12px 48px color-mix(in srgb,var(--dsw-alias-label-primary) 13%,transparent)',textAlign:'left',fontSize:14,lineHeight:1.6,overflow:'auto',whiteSpace:'normal'}},
      h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between'}},h('strong',{style:{fontSize:17}},title),h('button',{type:'button',style:btn,onClick:()=>dialog.current.close()},tr('关闭','Close'))),
      h('div',{'aria-live':'polite',style:{margin:'12px 0'}},busy?tr('检查中…','Checking…'):report===false?tr('无法读取状态，请重启 DSH 后重试。','Restart DSH and try again.'):report?h(React.Fragment,null,
        h('p',{style:{...muted,marginBottom:14}},report.id+' '+report.version+' · '+report.system+' '+report.arch+' · Node '+report.node),
        report.checks.map(item=>h('div',{key:item.label,style:{borderTop:'1px solid var(--dsw-alias-border-l1)',padding:'10px 0'}},
          h('div',{style:{display:'flex',justifyContent:'space-between',gap:12}},labels[item.label]||item.label,h('span',{style:{color:item.ok?'var(--dsw-alias-state-success-primary)':'var(--dsw-alias-state-warn-primary)'}},item.ok?tr('通过','OK'):tr('待处理','Check'))),
          !item.ok?h('div',{style:muted},fixes[item.help]):null)),
        h('p',{style:muted},tr('仅检查本机组件与路径。账号、模型调用和网络连接未测试。','Local components and paths only. Accounts, inference and network access are untested.'))):null),
      h(ResourcePanel),h('button',{type:'button',disabled:busy,onClick:check,style:btn},tr('重新检查','Check again'))))
}

/* Code atlas client body. Build wraps this inside the module-loader factory with
   `React`, `h` and the inlined `CodeAtlas` analyzer in scope. */

// The same self-contained analyzer factory runs in either realm.
const workspaces = new Map()
function SourceExplorer({ report, t }) {
  const workspace=workspaces.get(report.id)
  const [filter,searchFunctions]=useState('')
  const [file,setFile]=useState(report.modules[0]?.path)
  const [line,setLine]=useState(1)
  const [scroll,setScroll]=useState(0)
  const [diff,setDiff]=useState(false)
  const [ai,setAi]=useState(null)
  const [baseline,setBaseline]=useState(null)
  const pane=useRef(null), action=useRef(0)
  const m=report.modules.find(x=>x.path===file)
  const functions=useMemo(()=>report.modules.flatMap(x=>x.functions.map(fn=>({...fn,path:x.path}))),[report])
  const current=functions.filter(x=>x.path===file&&x.line<=line&&x.endLine>=line).sort((a,b)=>b.line-a.line||a.endLine-b.endLine)[0]
  const impact=useMemo(()=>{
    const parents=new Map()
    for(const fn of functions)for(const id of fn.outbound||[]){
      if(!parents.has(id))parents.set(id,[])
      parents.get(id).push(fn)
    }
    const seen=new Set([current?.id]),queue=current?[current]:[],rows=[]
    for(let i=0;i<queue.length;i++){
      const callee=queue[i]
      for(const fn of parents.get(callee.id)||[])if(!seen.has(fn.id)){
        seen.add(fn.id);queue.push(fn)
        rows.push({fn,via:callee.name,direct:callee===current})
      }
    }
    return rows
  },[functions,current])
  const rows=useMemo(()=>{
    const source=workspace?.files.get(file)||''
    if(!diff)return source.split('\n')
    const a=(baseline?.get(file)||'').split('\n'), b=source.split('\n')
    let start=0,end=0
    while(start<a.length&&a[start]===b[start])start++
    while(end<Math.min(a.length,b.length)-start&&a[a.length-end-1]===b[b.length-end-1])end++
    return [...a.slice(0,start).map(v=>'  '+v),...a.slice(start,a.length-end).map(v=>'- '+v),...b.slice(start,b.length-end).map(v=>'+ '+v),...b.slice(b.length-end).map(v=>'  '+v)]
  },[file,diff,baseline,workspace])
  if(!workspace)return null
  function jump(path,n=1,compare=false){
    action.current++; setFile(path);setLine(n);setDiff(compare);setAi(null)
    const y=Math.max(0,n-4)*22;setScroll(y)
    requestAnimationFrame(()=>{if(pane.current)pane.current.scrollTop=y})
  }
  const start=Math.max(0,Math.floor(scroll/22)-4)
  const button=(title,click,key=title)=>h('button',{type:'button',key,className:'ca-btn',onClick:click,style:{maxWidth:'100%',overflowWrap:'anywhere',whiteSpace:'normal',height:'auto'}},title)
  const link=fn=>button(fn.name+' · '+fn.path+':'+fn.line,()=>jump(fn.path,fn.line),fn.id)
  const references=fn=>{
    const caller=report.modules.find(x=>x.path===fn.path)
    const names=[current.name,...(caller.importBindings||[]).filter(x=>x.target===file&&x.imported===current.name).map(x=>x.local)]
    const lines=workspace.files.get(fn.path).split('\n')
    return lines.slice(fn.line-1,fn.endLine).flatMap((v,i)=>names.some(n=>v.includes(n+'(')||v.includes(n+' ('))?[button(fn.name+' · '+fn.path+':'+(fn.line+i),()=>jump(fn.path,fn.line+i),fn.id+'-'+i)]:[])
  }
  const tree=(paths,level=0)=>{
    const dirs=new Map(),leaves=[]
    for(const path of paths){const parts=path.split('/');if(parts.length===level+1)leaves.push(path);else{const group=parts[level];if(!dirs.has(group))dirs.set(group,[]);dirs.get(group).push(path)}}
    return [...Array.from(dirs,([key,items])=>h('details',{key,open:items.includes(file)},h('summary',{style:{cursor:'pointer',padding:4}},key),h('div',{style:{paddingLeft:10}},tree(items,level+1)))),...leaves.map(path=>h('button',{type:'button',key:path,title:path,onClick:()=>jump(path),style:{display:'block',width:'100%',padding:5,border:0,textAlign:'left',cursor:'pointer',color:'inherit',background:path===file?'var(--dsw-alias-bg-layer-2)':'transparent',overflowWrap:'anywhere'}},path.split('/').pop()))]
  }
  const changed=baseline?[...new Set([...baseline.keys(),...workspace.files.keys()])].filter(p=>baseline.get(p)!==workspace.files.get(p)):[]
  async function explain(){
    const token=++action.current
    const code=workspace.files.get(file)
    if(!code||!window.confirm('将所选文件发送至 DSH 当前模型进行解读？'))return
    setAi('正在解读…')
    try{
      const local=CodeAtlas.analyzeSnippet(code)
      const result=await interpretWithAi({kind:'snippet',code,language:local.language,report:local})
      if(token===action.current)setAi(result)
    }catch(e){if(token===action.current)setAi(e.message)}
  }
  return h('details',{className:'ca-card',style:{padding:14,marginBottom:14}},
    h('summary',{style:{cursor:'pointer',fontWeight:600}},'源码与调用关系 · 复用 '+workspace.hits+' 个文件'),
    h('input',{type:'search',value:filter,placeholder:'跨文件查找函数或路径',onChange:e=>searchFunctions(e.target.value),style:{width:'100%',marginBlock:8,padding:8,borderRadius:8,border:'1px solid var(--dsw-alias-border-l1)',color:'inherit',background:'transparent'}}),
    filter.trim()?h('div',{style:{maxHeight:155,overflow:'auto'}},...functions.filter(f=>(f.name+' '+f.path).toLowerCase().includes(filter.trim().toLowerCase())).slice(0,60).map(f=>h('div',{key:f.id},link(f)))):null,
    current&&!diff?h('div',null,linkOut('side-chat','讨论选中函数',()=>({name:current.name+' · '+file,text:'请解释函数 '+current.name+' 的作用和测试边界。\n'+file+':'+current.line+'\n'+rows.slice(current.line-1,current.endLine).join('\n')})),
      linkOut('data-space','保存函数笔记',()=>({name:'函数笔记.md',text:['# '+current.name,file+':'+current.line,'调用方 '+functions.filter(f=>f.outbound.includes(current.id)).map(f=>f.name).join('、'),'调用目标 '+functions.filter(f=>current.outbound.includes(f.id)).map(f=>f.name).join('、'),'','~~~',...rows.slice(current.line-1,current.endLine),'~~~'].join('\n')}))):null,
    h('div',{style:{display:'flex',flexWrap:'wrap',gap:10,paddingBlock:10}},h('label',null,'选择旧版 ZIP 比较 ',h('input',{type:'file',accept:'.zip',style:{maxWidth:'100%'},onChange:async e=>{
      try{const input=await ingestFileList(e.target.files);const {cache}=await runProjectWorker({...input,cache:new Map(),hits:0});setBaseline(new Map([...cache].map(([p,f])=>[p,f.text])));jump(file)}
      catch(error){setAi(error.message)}
    }})),baseline?'变更 '+changed.length+' 个文件':null,...changed.map(p=>button((!baseline.has(p)?'新增 ':!workspace.files.has(p)?'删除 ':'修改 ')+p,()=>jump(p,1,true)))),
    h('div',{style:{display:'grid',gridTemplateColumns:'minmax(90px,25%) minmax(0,1fr)',gap:10}},
      h('nav',{style:{maxHeight:360,overflow:'auto'}},tree([...workspace.files.keys()].sort())),
      h('div',{style:{minWidth:0}},h('strong',{style:{overflowWrap:'anywhere'}},file),
        h('div',{style:{display:'flex',gap:6,flexWrap:'wrap',marginBlock:8}},baseline?button(diff?'查看源码':'查看差异',()=>jump(file,1,!diff)):null,m?button('AI 解读此文件',explain):null),
        h('div',{ref:pane,onScroll:e=>setScroll(e.currentTarget.scrollTop),style:{height:308,overflow:'auto',background:'var(--dsw-alias-bg-layer-1)',font:'12px/22px monospace'}},
          h('div',{style:{height:rows.length*22,position:'relative',minWidth:'100%',width:'max-content'}},rows.slice(start,start+25).map((v,i)=>h('div',{key:start+i,onClick:()=>!diff&&setLine(start+i+1),style:{position:'absolute',top:(start+i)*22,whiteSpace:'pre',minWidth:'100%',cursor:'pointer',background:diff?(v.startsWith('+')?'#1ab65b22':v.startsWith('-')?'#ea524522':'transparent'):line===start+i+1?'var(--dsw-alias-bg-layer-2)':'transparent'}},String(start+i+1).padStart(5)+'  '+v)))))),
    diff?h('p',null,'按首尾相同行定位变更区间，区间内旧版 '+rows.filter(x=>x.startsWith('-')).length+' 行，新版 '+rows.filter(x=>x.startsWith('+')).length+' 行。'+(m?'当前直接依赖此文件的模块有 '+(m.importedBy.join('、')||'0 个'):'文件已移除，请检查旧引用。')):null,
    !diff&&m?h('div',{style:{display:'flex',gap:6,flexWrap:'wrap',marginBlock:10}},'函数定义',...functions.filter(f=>f.path===file).map(link)):null,
    current&&!diff?h('details',null,h('summary',null,'修改影响 · '+impact.length+' 个可能受影响的函数'),
      h('small',null,'按静态调用关系反向查找，动态调用可能遗漏。优先验证直接调用方。'),
      ...impact.slice(0,80).map(({fn,via,direct})=>h('div',{key:fn.id},direct?'直接 ':'经 '+via+' ',link(fn))),
      impact.length>80?'仅显示前 80 项':null):null,
    current&&!diff?h('div',null,h('div',null,'引用者 → ',current.name,' → 调用目标'),h('div',{style:{display:'flex',alignItems:'center',flexWrap:'wrap',gap:6}},...functions.filter(f=>f.outbound.includes(current.id)).flatMap(references),h('strong',null,' → '+current.name+' → '),...functions.filter(f=>current.outbound.includes(f.id)).map(link))):null,
    ai?(typeof ai==='string'?h('p',null,ai):h(SnippetReportView,{report:ai,t,save:null,onReset:()=>setAi(null)})):null)
}

let parseCache=new Map()
async function analyzeInBackground(input) {
  const cache=new Map([...parseCache].filter(([path])=>input.files.some(f=>f.path===path||f.path.endsWith('/'+path))))
  const payload={...input,cache,hits:0}
  const result=await runProjectWorker(payload)
  parseCache=new Map(result.report.modules.map(m=>[m.path,result.cache.get(m.path)]))
  workspaces.set(result.report.id,{files:new Map(result.report.modules.map(m=>[m.path,result.cache.get(m.path)?.text||''])),hits:result.hits})
  while(workspaces.size>2)workspaces.delete(workspaces.keys().next().value)
  return result.report
}
async function runProjectWorker(input) {
  if (typeof Worker !== 'function' || typeof URL.createObjectURL !== 'function') {
    return {report:CodeAtlas.analyzeProject(input),cache:input.cache,hits:input.hits};
  }
  let worker, url, timer;
  try {
    const source = `const analyzer = (${createAnalyzer.toString()})();
self.onmessage = event => self.postMessage({report:analyzer.analyzeProject(event.data),cache:event.data.cache,hits:event.data.hits});`;
    url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    worker = new Worker(url);
    return await new Promise((resolve, reject) => {
      worker.onmessage = event => resolve(event.data);
      worker.onmessageerror = reject;
      worker.onerror = event => { event.preventDefault?.(); reject(event); };
      timer = setTimeout(() => reject(new Error('Analyzer worker timeout')), 120000);
      worker.postMessage(input);
    });
  } catch {
    // Some embedded WebViews disallow blob workers.
    return {report:CodeAtlas.analyzeProject(input),cache:input.cache,hits:input.hits};
  } finally {
    clearTimeout(timer);
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
  }
}

const NS = 'code-atlas.0b9e4e01';
const PANEL_ID = 'code-atlas-0b9e4e01';
const RIGHTBAR_TYPE_ID = '@dsh-local/view-0b9e4e01-3c3c-4946-a3bf-054dd6fd1a9e';
const LOCAL_KEY = 'dsh.code-atlas.0b9e4e01.analyses.v1';
const LAST_KEY = 'dsh.code-atlas.0b9e4e01.last.v1';
const DELETED_KEY = 'dsh.code-atlas.0b9e4e01.deleted.v1';
const AI_KEY = 'dsh.code-atlas.0b9e4e01.ai.v1';
const HOST_ROUTE = '/view-0b9e4e01-code-atlas/analyses';
const AI_ROUTE = '/view-0b9e4e01-code-atlas/ai';
const MAX_LOCAL_RECORDS = 12;
const MAX_SAVED_RECORDS = 24;

const DICT = {
  zh: {
    'entry.label': '代码全貌解读',
    'rightbar.description': '看懂项目全貌，逐行解释代码',
    'ai.toggle': 'AI 深度解读',
    'ai.toggleAria': '开启或关闭 AI 深度解读',
    'ai.on': '已开启',
    'ai.off': '已关闭',
    'ai.checking': '正在检查模型…',
    'ai.unavailable': '当前不可用',
    'ai.eyebrowAi': 'AI 精读 · Zread 式架构',
    'ai.subtitleAi': '先用本机结构索引画出代码地图，再由 DSH 配置的 AI 生成架构蓝图、分页精读和逐行解释。开启 AI 后，提交的代码会发送给模型提供方；源文件始终只读。',
    'ai.privacyAi': 'AI 已开启 · 经 DSH 模型 · 不改源码',
    'ai.barOnDesc': '导入项目或粘贴代码后会自动执行：本机三层结构索引 → AI 生成蓝图 → AI 分页深读或逐行精读。',
    'ai.barOffDesc': '当前不会把代码发送给模型，只使用本机规则。重新打开开关即可恢复 AI 解读。',
    'ai.modelLabel': '模型：{model}',
    'ai.modelUnavailable': '当前不可用：{reason}',
    'ai.checkFailed': '无法连接 AI 服务：{reason}',
    'ai.onToast': '已开启 AI 深度解读：之后提交的项目包和代码默认交给 AI 解读。',
    'ai.offToast': '已关闭 AI 深度解读：之后只在本机分析，不上传代码。',
    'ai.importPrivacyOn': 'AI 已开启：提交后，文件内容会通过 DSH 当前配置的模型服务发送给模型提供方用于生成解读；不会发送到其他地方，也不会改写源文件。关闭 AI 后只在本机分析。结果（含代码摘录）保存在本机。',
    'ai.snippetPrivacyOn': 'AI 已开启：提交后，这段代码会通过 DSH 当前配置的模型服务发送给模型提供方用于逐行解读，并随结果保存在本机。关闭 AI 后只在本机分析。',
    'ai.snippetLedeAi': 'AI 已开启：粘贴多行代码后点「逐行解读」，会由 AI 结合整段上下文解释每一行，并生成整体说明与重点。',
    'ai.analyzingProject': '本机结构索引已完成，AI 正在生成架构蓝图和分页精读…',
    'ai.analyzingSnippet': 'AI 正在阅读代码并逐行解读，请稍等…',
    'ai.failedFallback': 'AI 解读没有成功，已先用本机规则生成基础报告：{message}',
    'ai.fallbackTag': '本机回退',
    'ai.fallbackNote': '这次 AI 解读没有成功：{message}。下面是本机规则生成的基础报告；可在模型恢复后重新提交，关闭 AI 则只使用本机规则。',
    'ai.badgeProject': 'AI 深度解读报告',
    'ai.badgeSnippet': 'AI 逐行解读',
    'ai.engineTag': 'AI 解读',
    'ai.reportDisclosure': '本报告由本地三层结构索引与 AI 分阶段解读生成（模型：{model}）。AI 结论可能有误，请结合相关文件核对源码。',
    'ai.snippetDisclosure': '以下解释由 AI（{model}）生成；代码已发送给该模型提供方，结论可能有误，请以实际运行结果和代码注释为准。',
    'ai.wikiNo': 'AI',
    'ai.wikiTitle': 'AI 架构蓝图与分页精读',
    'ai.wikiLede': '参考 Zread 的解读架构：先通览目录和接口，再形成架构蓝图，最后由多个分页任务深读真实源码，每条结论尽量指回文件。',
    'ai.architectureTitle': '架构蓝图',
    'ai.readingPathTitle': '建议阅读路线',
    'ai.pageEvidence': '相关文件',
    'ai.coverage': 'AI 覆盖：查看 {modules} 个模块的结构，完整阅读 {full} 个文件、节选阅读 {sampled} 个文件，生成 {pages} 个精读分页。',
    'ai.snippetCoverage': 'AI 覆盖：{ai} / {total} 行由 AI 解释，共调用模型 {calls} 次。',
    'ai.wikiDisclaimer': '分页精读是 AI 自动生成的阅读指南，不是作者确认，也不能替代运行和测试。点击相关文件会筛选下方模块，请结合源码核对。',
    'ai.snippetDisclaimer': '以上逐行解释由 AI 生成，可能存在错误；变量和函数的真实含义以代码、注释和实际运行结果为准。',
    'ai.lineTag': 'AI 解释',
    'ai.noPages': 'AI 已完成蓝图，但分页深读没有生成成功；可以继续阅读下面的模块、函数和设计意图。',
    'page.eyebrow': '零基础 · 本机 · 不上传',
    'page.title': '代码全貌解读',
    'page.subtitle': '把项目压缩包或一段代码，变成零基础也能看懂的中文地图。全程在这台电脑上完成：不上传，也不会改动你的源文件。',
    'page.back': '返回对话',
    'page.privacy': '本机处理 · 不上传 · 不改源码',
    'tabs.aria': '代码全貌解读的页面切换',
    'tabs.project': '解读项目',
    'tabs.snippet': '粘贴代码',
    'tabs.saved': '已保存',
    'tabs.savedCount': '已保存（{count}）',
    'common.cancel': '取消',
    'footer.note': '所有解读都是在本机根据文件名、注释和代码结构自动生成的规则判断，不是作者亲口所说。遇到“可能”“看起来”时，请以源代码为准。',
    'footer.storage': '你的源代码只被读取，从不被写入或修改。分析结果只保存在这台电脑上。',
    'footer.noteAi': 'AI 开启时，概览、设计意图、分页精读和逐行解释由模型基于本地结构索引生成，可能出错；请点依据文件核对。',
    'footer.storageAi': 'AI 解读会把完成任务所需的代码发送给 DSH 配置的模型提供方；源文件只读，结果仍只保存在本机。',
    'import.heading': '导入一个本地项目，马上看懂它的全貌',
    'import.lede': '支持 .zip 压缩包，也可以选一个文件夹或几个代码文件。第一次用？选一个 ZIP 最省事。',
    'import.drop': '把 ZIP 拖到这里，或点这里选择',
    'import.dropActive': '松开鼠标，开始导入',
    'import.dropHint': '也可以点下面的按钮，选择文件夹或代码文件',
    'import.folder': '选择文件夹',
    'import.files': '选择代码文件',
    'import.toSnippet': '或者，直接粘贴一段代码',
    'import.privacy': '文件只在这台电脑的浏览器里读取：不会上传，也不会改动。分析结果（包含最多 8 段关键函数的代码摘录）会自动保存在本机。',
    'import.reading': '正在读取文件…',
    'import.analyzing': '正在本机分析，请稍等…',
    'import.error': '这次没有读出内容：{message}',
    'import.expect.title': '读完之后你会看到',
    'import.expect.one': '项目全貌图：程序从哪里开始，各大块之间谁用到了谁',
    'import.expect.two': '模块清单及关系：每个文件负责什么，它用到了谁',
    'import.expect.three': '关键函数：最重要的函数都在做什么',
    'import.expect.four': '调用路径：从入口出发，代码一步步走到哪里',
    'import.expect.five': '设计意图：作者为什么这样安排（带依据的推测）',
    'import.types': '会识别 JavaScript、TypeScript、Python、Java、Go 等常见代码，以及 HTML、CSS、配置和说明文档。',
    'import.tips': '小提醒：会自动跳过 node_modules、dist 这类第三方或自动生成的文件夹。',
    'report.projectBadge': '项目解读报告',
    'report.snippetBadge': '代码逐行解读',
    'report.newProject': '解读另一个项目',
    'report.newSnippet': '返回编辑',
    'report.stat.codeFiles': '代码文件',
    'report.stat.lines': '行代码',
    'report.stat.functions': '函数 / 方法',
    'report.stat.classes': '类',
    'report.stat.groups': '代码分组',
    'report.save.saving': '正在保存到本机…',
    'report.save.host': '已保存在本机',
    'report.save.browser': '已保存在浏览器（本机）',
    'report.save.saved': '来自本机保存',
    'report.save.failed': '这次没能保存；刷新后会丢失',
    'report.warnings': '分析时的小提示（{count}）',
    'report.glossary.title': '第一次看代码？先认识 5 个词',
    'glossary.code.term': '代码',
    'glossary.code.text': '电脑照着做的一串指令。项目里的每个 .js、.py 等文件都是代码。',
    'glossary.function.term': '函数',
    'glossary.function.text': '一段有名字、可以反复使用的代码，就像菜谱里的一个步骤。',
    'glossary.module.term': '模块',
    'glossary.module.text': '通常就是一个文件。一个模块可以引用另一个模块里的函数或数据。',
    'glossary.call.term': '调用',
    'glossary.call.text': '让某个函数开始工作。比如 greet("小明") 就是在调用 greet。',
    'glossary.entry.term': '入口',
    'glossary.entry.text': '程序最先开始执行的文件，就像一栋房子的门。',
    'section.diagram.no': '01',
    'section.diagram.title': '项目全貌图',
    'section.diagram.lede': '先看整体：这个项目从哪个文件开始，代码分布在哪些区域，谁又用到了谁。点一下图里的方框，就会在下面的模块清单里筛出对应的文件。',
    'diagram.aria': '项目全貌图：方框表示入口或代码分组，箭头表示左边用到了右边',
    'diagram.legend': '方框 = 入口或代码分组；箭头 = 左边的代码用到了右边的代码。',
    'diagram.empty': '这个项目里没有足够的代码结构可以画全貌图。可以先看下面的模块清单。',
    'diagram.pickHint': '点方框，筛出对应文件',
    'diagram.clicked': '正在看全貌图里选中的 {count} 个文件',
    'diagram.expandNode': '查看这组文件',
    'section.modules.no': '02',
    'section.modules.title': '模块清单及关系',
    'section.modules.lede': '模块通常就是一个文件。这里列出每个文件是做什么的、它用到了哪些文件，以及被哪些文件使用。先找感兴趣的名字，再展开看里面的函数。',
    'modules.search': '搜索文件名、函数名或说明…',
    'modules.searchClear': '清除搜索',
    'modules.clearFilter': '清除筛选',
    'modules.count': '{total} 个模块',
    'modules.uses': '它用到',
    'modules.usedBy': '被这些文件用到',
    'modules.external': '外部库',
    'modules.detailsToggle': '展开：里面的 {functions} 个函数、{classes} 个类',
    'modules.noMatch': '没有找到匹配的模块。换一个关键词，或者清除筛选试试。',
    'modules.showMore': '显示更多（还有 {rest} 个）',
    'modules.showAll': '显示全部 {count} 个模块',
    'modules.clickModule': '查看这个模块',
    'modules.lines': '{count} 行',
    'modules.classesHead': '它里面的类',
    'modules.functionsHead': '它里面的函数',
    'section.functions.no': '03',
    'section.functions.title': '关键函数',
    'section.functions.lede': '从项目里挑出最重要的函数（最多 8 个）：它们通常被很多地方调用，或者位于入口。每个函数都有一句通俗说明和一段代码。',
    'functions.why': '为什么挑它',
    'functions.showCode': '看这段代码',
    'functions.empty': '这个项目里没有识别到函数（可能都是配置文件或很短的脚本）。可以看看模块清单。',
    'functions.line': '第 {line} 行',
    'report.badge.entry': '入口',
    'report.badge.exported': '对外导出',
    'report.badge.async': '异步',
    'report.badge.method': '类的方法',
    'section.paths.no': '04',
    'section.paths.title': '调用路径',
    'section.paths.lede': '程序不是所有代码一起运行，而是一个接一个地调用。下面这些路线从入口出发，跟着函数调用一路往下走。',
    'paths.step': '第 {n} 步',
    'paths.empty': '暂时没有找到清晰的调用路径。可以先看「模块清单」里的『它用到』关系。',
    'paths.callKind': '函数调用路线',
    'paths.importKind': '文件引用路线',
    'paths.importLede': '这里没有找到函数之间的调用，所以按文件引用关系画了路线：左边这个文件引用了右边的文件。',
    'paths.disclaimer': '这些路线是工具按函数名和引用关系自动串起来的，可能有漏掉或认错的地方；可以用括号里的文件名和行号去核对。',
    'section.intent.no': '05',
    'section.intent.title': '设计意图',
    'section.intent.lede': '作者为什么把这些代码这样安排？下面每一条都是根据目录、依赖和说明文档做的推测，并附上了依据文件。',
    'intent.confidence.high': '有直接依据',
    'intent.confidence.medium': '合理推测',
    'intent.confidence.low': '线索较少',
    'intent.evidence': '依据',
    'snippet.heading': '粘贴一段代码，逐行告诉你它在做什么',
    'snippet.lede': '把多行代码直接粘贴到下面的框里，选好语言（不确定就用“自动识别”），再点「逐行解读」。每一行代码都会配一句通俗中文解释；逐行精讲支持 JavaScript、TypeScript、Python、Java、C/C++、C#、Go、Rust、Kotlin、Swift、PHP、Ruby 和 Dart。',
    'snippet.placeholder': "在这里粘贴代码…\n例如：\nfunction greet(name) {\n  return '你好，' + name;\n}",
    'snippet.language': '代码语言',
    'snippet.lang.auto': '自动识别',
    'snippet.lang.text': '其他 / 纯文本',
    'snippet.submit': '逐行解读',
    'snippet.clear': '清空',
    'snippet.sample': '填入示例',
    'snippet.samplePy': 'Python 示例',
    'snippet.sampleJs': 'JavaScript 示例',
    'snippet.needCode': '先粘贴一些代码再开始。',
    'snippet.privacy': '粘贴的代码也只在本机分析，不会上传。分析结果（包含这段代码）会保存在本机，方便你下次再看。',
    'snippet.analyzing': '正在逐行解读…',
    'snippet.languageAria': '选择代码语言',
    'snippet.pointsTitle': '重点一览',
    'snippet.linesTitle': '逐行解释',
    'snippet.linesLede': '每一行先显示原代码和行号，下面的一句话是它的中文解释。',
    'snippet.disclaimer': '解释由本机规则生成；变量和函数的具体含义，以代码和它自己的注释为准。',
    'snippet.explainTag': '解释',
    'snippet.overviewTitle': '这段代码在做什么',
    'snippet.lineCount': '{language} · 共 {lines} 行',
    'snippet.keyboard': '小提示：在输入框里按 Ctrl + Enter 也可以开始解读。',
    'saved.heading': '已保存的分析',
    'saved.lede': '这些结果保存在这台电脑上，打开就能继续看，不会改动你的源代码。',
    'saved.loading': '正在读取已保存的分析…',
    'saved.empty': '还没有保存的分析。去「解读项目」或「粘贴代码」试一次吧，结果会自动保存在这里。',
    'saved.open': '打开',
    'saved.delete': '删除',
    'saved.confirm': '确定删除这份分析？',
    'saved.confirmYes': '确认删除',
    'saved.deleteFailed': '删除没有成功，这份分析仍在列表中。请稍后再试。',
    'saved.kind.project': '项目',
    'saved.kind.snippet': '代码',
    'saved.meta.project': '{files} 个代码文件 · {lines} 行',
    'saved.meta.snippet': '{language} · {lines} 行',
    'saved.note': '这里保存解读结果，其中包含最多 8 段关键函数的代码摘录；你的 ZIP 和原始文件不会被复制或改动。删除保存的分析也不会影响源代码。',
    'saved.count': '共 {count} 份',
    'saved.goProject': '去解读一个项目',
    'saved.goSnippet': '去粘贴一段代码',
    'saved.unknownTime': '时间未知',
  },
  en: {
    'entry.label': 'Code atlas',
    'rightbar.description': 'See the whole project and explain code line by line',
    'ai.toggle': 'AI deep read',
    'ai.toggleAria': 'Turn AI deep reading on or off',
    'ai.on': 'On',
    'ai.off': 'Off',
    'ai.checking': 'Checking model…',
    'ai.unavailable': 'Unavailable',
    'ai.eyebrowAi': 'AI deep read · Zread-style architecture',
    'ai.subtitleAi': 'First a local structural index draws the code map; then the AI configured in DSH writes the architecture blueprint, deep-dive pages and line explanations. With AI on, submitted code is sent to the model provider; source files stay read-only.',
    'ai.privacyAi': 'AI on · via DSH model · sources untouched',
    'ai.barOnDesc': 'Projects and snippets automatically go through: local three-layer index → AI blueprint → AI deep-dive pages or line-by-line reading.',
    'ai.barOffDesc': 'No code is sent to a model; only local rules are used. Turn the switch back on to resume AI reading.',
    'ai.modelLabel': 'Model: {model}',
    'ai.modelUnavailable': 'Unavailable: {reason}',
    'ai.checkFailed': 'Could not reach the AI service: {reason}',
    'ai.onToast': 'AI deep reading is on: submitted project archives and code now go to AI by default.',
    'ai.offToast': 'AI deep reading is off: analysis stays local and no code is uploaded.',
    'ai.importPrivacyOn': 'AI is on: when you submit, file content is sent through the configured DSH model service to the model provider for interpretation. It is not sent anywhere else and source files are never changed. Turn AI off for local-only analysis. Results (including source excerpts) stay on this machine.',
    'ai.snippetPrivacyOn': 'AI is on: when you submit, this code is sent through the configured DSH model service to the model provider for line-by-line reading and saved locally with the result. Turn AI off for local-only analysis.',
    'ai.snippetLedeAi': 'AI is on: paste multi-line code and choose “Explain line by line”. AI reads the whole snippet to explain each line and summarise the main points.',
    'ai.analyzingProject': 'Local structural index ready. AI is writing the architecture blueprint and deep-dive pages…',
    'ai.analyzingSnippet': 'AI is reading the code and explaining every line…',
    'ai.failedFallback': 'AI reading did not succeed, so a basic local report is shown: {message}',
    'ai.fallbackTag': 'Local fallback',
    'ai.fallbackNote': 'AI reading did not succeed this time: {message}. The basic report below was produced by local rules; resubmit after the model recovers, or switch AI off for local-only reading.',
    'ai.badgeProject': 'AI deep-read report',
    'ai.badgeSnippet': 'AI line-by-line reading',
    'ai.engineTag': 'AI reading',
    'ai.reportDisclosure': 'This report combines a local three-layer structural index with staged AI reading (model: {model}). AI conclusions can be wrong; check the source of the related files.',
    'ai.snippetDisclosure': 'The explanations below were written by AI ({model}). The code was sent to that model provider; outputs can be wrong. Trust actual runs and code comments.',
    'ai.wikiNo': 'AI',
    'ai.wikiTitle': 'AI architecture blueprint and deep dives',
    'ai.wikiLede': 'Inspired by Zread: survey the directory and interfaces, build an architecture blueprint, then let page agents read the real source for their own topic and cite files.',
    'ai.architectureTitle': 'Architecture blueprint',
    'ai.readingPathTitle': 'Suggested reading path',
    'ai.pageEvidence': 'Related files',
    'ai.coverage': 'AI coverage: {modules} modules surveyed, {full} files read in full and {sampled} sampled, {pages} deep-dive pages written.',
    'ai.snippetCoverage': 'AI coverage: {ai} of {total} lines explained by AI, {calls} model calls.',
    'ai.wikiDisclaimer': 'Deep-dive pages are AI-generated reading guides, not author-confirmed facts and not a substitute for running or testing the code. Clicking a related file filters the module list below; check the source yourself.',
    'ai.snippetDisclaimer': 'These line explanations were generated by AI and may be wrong. Trust the code, comments and actual run results.',
    'ai.lineTag': 'AI',
    'ai.noPages': 'AI finished the blueprint, but its deep-dive pages could not be generated. The module, function and intent notes below are still available.',
    'page.eyebrow': 'Beginner friendly · local · nothing uploaded',
    'page.title': 'Code atlas',
    'page.subtitle': 'Turn a project archive or a piece of code into a plain-Chinese map anyone can read. Analysis text is written in Chinese. Everything happens on this machine: nothing is uploaded and source files are never changed.',
    'page.back': 'Back to conversation',
    'page.privacy': 'Local · Not uploaded · Sources untouched',
    'tabs.aria': 'Code atlas views',
    'tabs.project': 'Read a project',
    'tabs.snippet': 'Paste code',
    'tabs.saved': 'Saved',
    'tabs.savedCount': 'Saved ({count})',
    'common.cancel': 'Cancel',
    'footer.note': 'Every explanation is a rule-based reading generated locally from file names, comments and code structure — not a statement from the author. When you see “probably” or “looks like”, trust the source code.',
    'footer.storage': 'Your source files are only read, never written or changed. Analyses stay on this machine.',
    'footer.noteAi': 'With AI on, overviews, design intent, deep-dive pages and line explanations are generated by a model from the local structural index and may be wrong; open the cited files to check them.',
    'footer.storageAi': 'AI reading sends the code needed for your request to the configured DSH model provider. Source files stay read-only and results stay on this machine.',
    'import.heading': 'Import a local project and see its whole picture',
    'import.lede': 'Accepts a .zip archive, or a folder, or a few code files. New here? A ZIP is the easiest.',
    'import.drop': 'Drop a ZIP here, or click to choose one',
    'import.dropActive': 'Release to start importing',
    'import.dropHint': 'You can also choose a folder or some code files below',
    'import.folder': 'Choose a folder',
    'import.files': 'Choose code files',
    'import.toSnippet': 'Or paste a piece of code instead',
    'import.privacy': 'Files are read only inside the browser on this machine: nothing is uploaded and nothing is changed. Analyses, including up to eight key-function source excerpts, are saved locally automatically.',
    'import.reading': 'Reading the files…',
    'import.analyzing': 'Analysing on this machine…',
    'import.error': 'Could not read anything this time: {message}',
    'import.expect.title': 'What you will get',
    'import.expect.one': 'Project overview map: where the program starts and which parts use which',
    'import.expect.two': 'Module list and relationships: what each file does and what it uses',
    'import.expect.three': 'Key functions: what the most important functions do',
    'import.expect.four': 'Call paths: how execution travels from the entry point',
    'import.expect.five': 'Design intent: evidence-backed guesses about why the code is arranged this way',
    'import.types': 'Recognises common JavaScript, TypeScript, Python, Java, Go and other code, plus HTML, CSS, configuration and documentation.',
    'import.tips': 'Tip: folders such as node_modules and dist are skipped automatically.',
    'report.projectBadge': 'Project reading report',
    'report.snippetBadge': 'Line-by-line reading',
    'report.newProject': 'Read another project',
    'report.newSnippet': 'Back to editing',
    'report.stat.codeFiles': 'code files',
    'report.stat.lines': 'lines of code',
    'report.stat.functions': 'functions / methods',
    'report.stat.classes': 'classes',
    'report.stat.groups': 'code groups',
    'report.save.saving': 'Saving locally…',
    'report.save.host': 'Saved on this machine',
    'report.save.browser': 'Saved in this browser (local)',
    'report.save.saved': 'From local storage',
    'report.save.failed': 'Not saved this time; it will disappear on refresh',
    'report.warnings': 'Reading notes ({count})',
    'report.glossary.title': 'New to code? Meet five words first',
    'glossary.code.term': 'Code',
    'glossary.code.text': 'Instructions a computer follows. Every .js, .py file in a project is code.',
    'glossary.function.term': 'Function',
    'glossary.function.text': 'A named piece of code you can reuse, like one step in a recipe.',
    'glossary.module.term': 'Module',
    'glossary.module.text': 'Usually one file. A module can use functions or data from another module.',
    'glossary.call.term': 'Call',
    'glossary.call.text': 'Ask a function to start working. greet("Sam") calls greet.',
    'glossary.entry.term': 'Entry point',
    'glossary.entry.text': 'The file where a program starts, like the front door of a house.',
    'section.diagram.no': '01',
    'section.diagram.title': 'Project overview map',
    'section.diagram.lede': 'Start with the whole: which file begins the program, where the code lives, and who uses whom. Click a box in the map to filter the module list below.',
    'diagram.aria': 'Project overview map: boxes are entries or code groups and arrows mean the left side uses the right side',
    'diagram.legend': 'Box = entry point or code group; arrow = the code on the left uses the code on the right.',
    'diagram.empty': 'There is not enough structure to draw an overview map. Look at the module list below.',
    'diagram.pickHint': 'Click a box to filter its files',
    'diagram.clicked': 'Showing the {count} files selected in the overview map',
    'diagram.expandNode': 'Show these files',
    'section.modules.no': '02',
    'section.modules.title': 'Module list and relationships',
    'section.modules.lede': 'A module is usually one file. Each entry says what the file does, which files it uses and which files use it. Open one to see its functions.',
    'modules.search': 'Search file names, function names or descriptions…',
    'modules.searchClear': 'Clear search',
    'modules.clearFilter': 'Clear filter',
    'modules.count': '{total} modules',
    'modules.uses': 'It uses',
    'modules.usedBy': 'Used by',
    'modules.external': 'External libraries',
    'modules.detailsToggle': 'Open: {functions} functions and {classes} classes inside',
    'modules.noMatch': 'No module matches. Try another keyword or clear the filter.',
    'modules.showMore': 'Show more ({rest} left)',
    'modules.showAll': 'Show all {count} modules',
    'modules.clickModule': 'View this module',
    'modules.lines': '{count} lines',
    'modules.classesHead': 'Classes in this file',
    'modules.functionsHead': 'Functions in this file',
    'section.functions.no': '03',
    'section.functions.title': 'Key functions',
    'section.functions.lede': 'The most important functions in the project (at most eight), chosen because they are widely called or sit at an entry point. Each has a plain-Chinese explanation and its code.',
    'functions.why': 'Why it was chosen',
    'functions.showCode': 'Show the code',
    'functions.empty': 'No functions were recognised (the project may hold only configuration or very short scripts). Look at the module list instead.',
    'functions.line': 'line {line}',
    'report.badge.entry': 'entry',
    'report.badge.exported': 'exported',
    'report.badge.async': 'async',
    'report.badge.method': 'class method',
    'section.paths.no': '04',
    'section.paths.title': 'Call paths',
    'section.paths.lede': 'Code does not all run at once: one thing calls the next. These routes start at an entry point and follow function calls downward.',
    'paths.step': 'Step {n}',
    'paths.empty': 'No clear call path was found yet. Look at the “It uses” relationships in the module list.',
    'paths.callKind': 'Function call route',
    'paths.importKind': 'File reference route',
    'paths.importLede': 'No function-to-function calls were found here, so these routes follow file references: the file on the left imports the file on the right.',
    'paths.disclaimer': 'Routes are joined automatically from function names and references; something may be missed or misread. Use the file name and line number to check.',
    'section.intent.no': '05',
    'section.intent.title': 'Design intent',
    'section.intent.lede': 'Why is the code arranged this way? Every point below is a guess drawn from folders, dependencies and documentation, with the evidence files attached.',
    'intent.confidence.high': 'Direct evidence',
    'intent.confidence.medium': 'Reasonable guess',
    'intent.confidence.low': 'Few clues',
    'intent.evidence': 'Evidence',
    'snippet.heading': 'Paste some code and learn what each line does',
    'snippet.lede': 'Paste multi-line code below, pick a language (leave it on auto detect if unsure), then press “Explain line by line”. Every line gets a plain-Chinese explanation. Detailed line rules cover JavaScript, TypeScript, Python, Java, C/C++, C#, Go, Rust, Kotlin, Swift, PHP, Ruby and Dart.',
    'snippet.placeholder': "Paste code here…\nfor example:\nfunction greet(name) {\n  return 'Hello, ' + name;\n}",
    'snippet.language': 'Code language',
    'snippet.lang.auto': 'Auto detect',
    'snippet.lang.text': 'Other / plain text',
    'snippet.submit': 'Explain line by line',
    'snippet.clear': 'Clear',
    'snippet.sample': 'Use a sample',
    'snippet.samplePy': 'Python sample',
    'snippet.sampleJs': 'JavaScript sample',
    'snippet.needCode': 'Paste some code before starting.',
    'snippet.privacy': 'Pasted code is analysed only on this machine and never uploaded. The result (including this code) is saved locally so you can come back to it.',
    'snippet.analyzing': 'Explaining line by line…',
    'snippet.languageAria': 'Choose a code language',
    'snippet.pointsTitle': 'At a glance',
    'snippet.linesTitle': 'Line-by-line explanation',
    'snippet.linesLede': 'Each line shows the original code and line number; the sentence below is its Chinese explanation.',
    'snippet.disclaimer': 'Explanations come from local rules; for what variables and functions really mean, trust the code and its own comments.',
    'snippet.explainTag': 'Explanation',
    'snippet.overviewTitle': 'What this code does',
    'snippet.lineCount': '{language} · {lines} lines',
    'snippet.keyboard': 'Tip: press Ctrl + Enter inside the box to start too.',
    'saved.heading': 'Saved analyses',
    'saved.lede': 'These results live on this machine. Open one to keep reading; your source code is never changed.',
    'saved.loading': 'Reading saved analyses…',
    'saved.empty': 'Nothing saved yet. Try “Read a project” or “Paste code” — results are saved here automatically.',
    'saved.open': 'Open',
    'saved.delete': 'Delete',
    'saved.confirm': 'Delete this saved analysis?',
    'saved.confirmYes': 'Delete',
    'saved.deleteFailed': 'Could not delete this analysis; it is still listed. Please try again.',
    'saved.kind.project': 'Project',
    'saved.kind.snippet': 'Code',
    'saved.meta.project': '{files} code files · {lines} lines',
    'saved.meta.snippet': '{language} · {lines} lines',
    'saved.note': 'Saved analyses include up to eight key-function source excerpts. Your ZIP and original files are never copied or changed; deleting a saved analysis does not touch source code.',
    'saved.count': '{count} analyses',
    'saved.goProject': 'Read a project',
    'saved.goSnippet': 'Paste some code',
    'saved.unknownTime': 'Unknown time',
  },
};

// ───────────────────────────── conversation workspace copy ─────────────────────────────

Object.assign(DICT.zh, {
  'chat.brandSub': '代码全貌解读',
  'chat.workspaceAria': '代码解读对话',
  'chat.history': '历史记录',
  'chat.historyAria': '打开已保存的解读历史，共 {count} 份',
  'chat.historyEyebrow': '你的代码图书馆',
  'chat.historyClose': '关闭历史记录',
  'chat.historyOpen': '查看历史记录',
  'chat.statusReady': 'AI 已连接',
  'chat.statusLoading': '正在连接 AI',
  'chat.statusUnavailable': 'AI 暂不可用',
  'chat.statusLocal': '本机模式',
  'chat.heroEyebrowAi': 'AI 已就绪 · 默认开启',
  'chat.heroEyebrowLocal': '本机模式 · 隐私优先',
  'chat.heroTitle': '选择解读方式',
  'chat.heroSub': '导入项目查看结构和调用路径，或粘贴代码逐行解读。',
  'chat.heroSubLocal': '在本机分析项目结构或代码片段。',
  'chat.starterProjectTitle': '解读一个项目',
  'chat.starterProjectDesc': '拖入 ZIP 或源码文件夹，看懂整体架构',
  'chat.starterSnippetTitle': '逐行解释代码',
  'chat.starterSnippetDesc': '粘贴一段代码，把每一行都讲明白',
  'chat.modeAria': '选择解读方式',
  'chat.modeProject': '解读项目',
  'chat.modeSnippet': '逐行解读',
  'chat.composeProjectHint': 'ZIP · 文件夹 · 源码文件',
  'chat.projectDrop': '拖入一个项目，或点击选择 ZIP',
  'chat.projectDropHint': '也可以从本机选择文件夹或源码文件',
  'chat.projectDropActive': '松手，开始读取项目',
  'chat.projectTypes': '支持常见源码与文本文件，最多 400 个文件',
  'chat.samplesLabel': '示例',
  'chat.ai': 'AI 解读',
  'chat.modelAria': '选择解读模型',
  'chat.modelLoading': '正在获取模型…',
  'chat.modelEmpty': '暂无可用模型',
  'chat.modelDefault': '默认',
  'chat.send': '开始解读',
  'chat.sending': '解读中…',
  'chat.addProject': '添加项目',
  'chat.continue': '继续解读',
  'chat.continueProject': '解读另一个项目',
  'chat.continueSnippet': '粘贴新代码',
  'chat.privacyOn': '提交后，所选代码会经 DSH 发送给模型提供方；源文件只读，结果保存在本机。',
  'chat.privacyOff': '本机模式：代码不会发送给模型，只使用本机规则分析。',
  'chat.privacyUnavailable': 'AI 当前不可用：提交后会先尝试连接，失败则仅在本机用规则生成基础报告。',
  'chat.pendingReading': '正在读取项目文件…',
  'chat.pendingProject': '正在解读这个项目',
  'chat.pendingSnippet': '正在逐行解读这段代码',
  'chat.byline': 'Code Atlas',
  'chat.yourRequest': '你的请求',
  'chat.snippetRequest': '请逐行解释这段代码，并告诉我它在做什么。',
  'chat.projectRequest': '请帮我读懂这个项目：{title}',
  'chat.attachmentCode': '{language} · {lines} 行',
  'chat.attachmentProject': '项目源码',
  'chat.pendingModel': '模型：{model}',
  'chat.aiTag': 'AI 解读',
  'chat.localTag': '本机规则',
  'chat.historyHeading': '解读历史',
  'chat.savedCount': '共 {count} 份',
  'chat.drawerHint': '已保存的结果只在这台电脑上',
});

Object.assign(DICT.en, {
  'chat.brandSub': 'Code reading studio',
  'chat.workspaceAria': 'Code-reading conversation',
  'chat.history': 'History',
  'chat.historyAria': 'Open reading history, {count} saved',
  'chat.historyEyebrow': 'Your code library',
  'chat.historyClose': 'Close history',
  'chat.historyOpen': 'Open history',
  'chat.statusReady': 'AI connected',
  'chat.statusLoading': 'Connecting to AI',
  'chat.statusUnavailable': 'AI unavailable',
  'chat.statusLocal': 'Local mode',
  'chat.heroEyebrowAi': 'AI ready · on by default',
  'chat.heroEyebrowLocal': 'Local mode · privacy first',
  'chat.heroTitle': 'Understand code, one conversation at a time.',
  'chat.heroSub': 'Drop in a project archive or paste a snippet. Code Atlas maps the structure first, then AI explains the architecture and the logic line by line.',
  'chat.heroSubLocal': 'Drop in a project archive or paste a snippet. Code Atlas maps the structure on this computer and explains the logic layer by layer.',
  'chat.starterProjectTitle': 'Read a project',
  'chat.starterProjectDesc': 'Drop a ZIP or source folder to see the whole architecture',
  'chat.starterSnippetTitle': 'Explain code line by line',
  'chat.starterSnippetDesc': 'Paste a snippet and make every line clear',
  'chat.modeAria': 'Choose how to read',
  'chat.modeProject': 'Project',
  'chat.modeSnippet': 'Code snippet',
  'chat.composeProjectHint': 'ZIP · folder · source files',
  'chat.projectDrop': 'Drop a project here, or choose a ZIP',
  'chat.projectDropHint': 'You can also choose a folder or source files from this computer',
  'chat.projectDropActive': 'Release to start reading the project',
  'chat.projectTypes': 'Common source and text files, up to 400 files',
  'chat.samplesLabel': 'Examples',
  'chat.ai': 'AI reading',
  'chat.modelAria': 'Choose the reading model',
  'chat.modelLoading': 'Loading models…',
  'chat.modelEmpty': 'No models available',
  'chat.modelDefault': 'Default',
  'chat.send': 'Start reading',
  'chat.sending': 'Reading…',
  'chat.addProject': 'Add project',
  'chat.continue': 'Continue with',
  'chat.continueProject': 'Another project',
  'chat.continueSnippet': 'New code',
  'chat.privacyOn': 'On submit, the selected code is sent to the model provider through DSH. Source files stay read-only and results stay on this computer.',
  'chat.privacyOff': 'Local mode: code is never sent to a model; only local rules are used.',
  'chat.privacyUnavailable': 'AI is currently unavailable: submission will try to connect, then fall back to local rules if it cannot.',
  'chat.pendingReading': 'Opening the project files…',
  'chat.pendingProject': 'Reading this project',
  'chat.pendingSnippet': 'Explaining this code line by line',
  'chat.byline': 'Code Atlas',
  'chat.yourRequest': 'Your request',
  'chat.snippetRequest': 'Explain this code line by line and tell me what it does.',
  'chat.projectRequest': 'Help me understand this project: {title}',
  'chat.attachmentCode': '{language} · {lines} lines',
  'chat.attachmentProject': 'Project source',
  'chat.pendingModel': 'Model: {model}',
  'chat.aiTag': 'AI reading',
  'chat.localTag': 'Local rules',
  'chat.historyHeading': 'Reading history',
  'chat.savedCount': '{count} saved',
  'chat.drawerHint': 'Saved results live on this computer only',
});

// ───────────────────────────── tiny UI icons ─────────────────────────────

function svgIcon(size, children) {
  return h('svg', {
    width: size || 16, height: size || 16, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': true, focusable: 'false', style: { flex: 'none', display: 'block' },
  }, children);
}

function IconArrowLeft() { return svgIcon(15, [h('path', { key: 'a', d: 'M19 12H5M11 18l-6-6 6-6' })]); }
function IconShield() { return svgIcon(15, [h('path', { key: 'a', d: 'M12 3 5 6v5c0 4.2 2.9 7.8 7 9 4.1-1.2 7-4.8 7-9V6l-7-3Z' }), h('path', { key: 'b', d: 'm9 12 2 2 4-4' })]); }
function IconUpload({ size } = {}) { return svgIcon(size || 30, [h('path', { key: 'a', d: 'M12 16V4M7 9l5-5 5 5' }), h('path', { key: 'b', d: 'M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2' })]); }
function IconFolder() { return svgIcon(16, [h('path', { key: 'a', d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z' })]); }
function IconFile() { return svgIcon(16, [h('path', { key: 'a', d: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z' }), h('path', { key: 'b', d: 'M14 3v6h6M8 13h8M8 17h5' })]); }
function IconText() { return svgIcon(16, [h('path', { key: 'a', d: 'M5 5h14M12 5v14M8 19h8' })]); }
function IconSparkles({ size }) { return svgIcon(size || 16, [h('path', { key: 'a', d: 'M11 3.5l1.7 4.3 4.3 1.7-4.3 1.7L11 15.5l-1.7-4.3L5 9.5l4.3-1.7L11 3.5Z' }), h('path', { key: 'b', d: 'M18.5 14l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z' })]); }
function IconArrowUp({ size }) { return svgIcon(size || 16, [h('path', { key: 'a', d: 'M12 19V5M6 11l6-6 6 6' })]); }
function IconPlus({ size }) { return svgIcon(size || 16, [h('path', { key: 'a', d: 'M12 5v14M5 12h14' })]); }
function IconCode({ size }) { return svgIcon(size || 16, [h('path', { key: 'a', d: 'M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 4l-3 16' })]); }
function IconHistory({ size }) { return svgIcon(size || 16, [h('path', { key: 'a', d: 'M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5' }), h('path', { key: 'b', d: 'M3.5 3.5v5h5M12 7.5v5l3.2 1.8' })]); }
function IconClose({ size }) { return svgIcon(size || 16, [h('path', { key: 'a', d: 'M6 6l12 12M18 6 6 18' })]); }
function IconArrowRight({ size }) { return svgIcon(size || 16, [h('path', { key: 'a', d: 'M5 12h14M13 6l6 6-6 6' })]); }
function IconChevronDown({ size }) { return svgIcon(size || 12, [h('path', { key: 'a', d: 'm6 9 6 6 6-6' })]); }

function AtlasGlyph({ size }) {
  const s = size || 20;
  return h('svg', {
    width: s, height: s, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, focusable: 'false', style: { flex: 'none', display: 'block' },
  },
  h('rect', { x: 2.8, y: 2.8, width: 18.4, height: 18.4, rx: 5.2, fill: 'var(--dsw-alias-brand-primary)' }),
  h('path', { d: 'M12 8.2v2.9M12 11.1H7.8v2.6M12 11.1h4.2v2.6', stroke: 'var(--dsw-alias-bg-base)', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }),
  h('rect', { x: 8.2, y: 4.4, width: 7.6, height: 4.5, rx: 1.5, fill: 'var(--dsw-alias-bg-base)' }),
  h('rect', { x: 4.6, y: 13.2, width: 6.3, height: 5.6, rx: 1.6, fill: 'var(--dsw-alias-bg-base)', opacity: 0.78 }),
  h('rect', { x: 13.1, y: 13.2, width: 6.3, height: 5.6, rx: 1.6, fill: 'var(--dsw-alias-bg-base)', opacity: 0.5 }));
}

// Sidebar icon: outline map glyph at the requested edge, in currentColor.
function CodeAtlasIcon({ size }) {
  return h('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
  },
  h('rect', { x: 8.2, y: 3.2, width: 7.6, height: 4.8, rx: 1.5 }),
  h('path', { d: 'M12 8v3.6M5.6 14.8v-3.2h12.8v3.2' }),
  h('rect', { x: 2.6, y: 14.8, width: 6, height: 5, rx: 1.5 }),
  h('rect', { x: 15.4, y: 14.8, width: 6, height: 5, rx: 1.5 }));
}

// Inline text with `code` spans for backticked parts.
function RichText({ text }) {
  const s = String(text == null ? '' : text);
  const parts = s.split('`');
  if (parts.length === 1) return s;
  return h(React.Fragment, null, parts.map((part, i) => (
    i % 2 === 1 ? h('code', { key: i, className: 'ca-inline-code' }, part) : part
  )));
}

function fmtNum(value) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return String(value == null ? '' : value);
  return n.toLocaleString('zh-CN');
}

function fmtDate(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

function fnDisplayName(fn) {
  return (fn.isMethod && fn.className ? fn.className + '.' : '') + fn.name;
}

function fnSignature(fn) {
  return fn.name + '(' + ((fn.params || []).filter(Boolean).join(', ')) + ')';
}

// ───────────────────────────── local persistence ─────────────────────────────

function isSavedRecord(x) {
  return Boolean(x) && typeof x === 'object' && typeof x.id === 'string' && (x.kind === 'project' || x.kind === 'snippet');
}

let lastReportId = '';
let aiEnabledPreference = true;
let aiModelPreference = null;

function readLocalSaved() {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSavedRecord) : [];
  } catch { return []; }
}

function mergeSavedRecords(a, b) {
  const map = new Map();
  for (const item of [...(a || []), ...(b || [])]) {
    if (!isSavedRecord(item)) continue;
    const prev = map.get(item.id);
    if (!prev || (item.updatedAt || 0) > (prev.updatedAt || 0)) map.set(item.id, item);
  }
  return [...map.values()].sort((x, y) => (y.updatedAt || 0) - (x.updatedAt || 0));
}

async function localRoute(method, suffix, body) {
  if (typeof fetch !== 'function') return null;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => { try { controller.abort(); } catch { /* ignore */ } }, 5000) : null;
  try {
    const response = await fetch(HOST_ROUTE + (suffix || ''), {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { accept: 'application/json' } : { 'content-type': 'application/json', accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller ? controller.signal : undefined,
    });
    if (!response.ok) return null;
    return await response.json();
  } catch { return null; } finally { if (timer) clearTimeout(timer); }
}

async function loadSavedRecords() {
  const local = readLocalSaved();
  const deleted = new Set(readLocalDeleted());
  let host = [];
  let hostReachable = false;
  try {
    const reply = await localRoute('GET');
    if (reply && Array.isArray(reply.items)) {
      host = reply.items.filter(isSavedRecord);
      hostReachable = true;
    }
  } catch { /* host store unavailable: leave any legacy browser copy untouched for a later retry */ }
  const allowedLocal = local.filter(x => !deleted.has(x.id));
  const merged = mergeSavedRecords(allowedLocal, host.filter(x => !deleted.has(x.id))).slice(0, MAX_SAVED_RECORDS);
  if (!hostReachable) return merged;

  // Migrate the old browser-storage copies into the Host store. Once the
  // Host is authoritative, erase every legacy key so uninstall leaves nothing.
  let migrated = true;
  const hostById = new Map(host.map(item => [item.id, item]));
  for (const id of deleted) {
    const reply = await localRoute('DELETE', '?id=' + encodeURIComponent(id));
    if (!reply || reply.ok !== true) migrated = false;
  }
  for (const item of allowedLocal) {
    const previous = hostById.get(item.id);
    if (previous && (previous.updatedAt || 0) >= (item.updatedAt || 0)) continue;
    const reply = await localRoute('POST', '', { record: item });
    if (reply && reply.ok === true) hostById.set(item.id, item);
    else migrated = false;
  }
  if (migrated) clearLegacyBrowserKeys();
  return merged;
}

async function saveReportRecord(record) {
  const reply = await localRoute('POST', '', { record }).catch(() => null);
  return reply && reply.ok === true ? 'host' : 'none';
}

async function deleteReportRecord(id) {
  const reply = await localRoute('DELETE', '?id=' + encodeURIComponent(id)).catch(() => null);
  return reply && reply.ok === true ? 'host' : 'none';
}

function rememberLastReport(id) {
  lastReportId = id || '';
}

function readLastReportId() {
  return lastReportId;
}

function readAiEnabled() {
  return aiEnabledPreference;
}

function writeAiEnabled(enabled) {
  aiEnabledPreference = Boolean(enabled);
}

function readAiModelPreference() {
  return aiModelPreference ? { provider: aiModelPreference.provider, model: aiModelPreference.model } : null;
}

function writeAiModelPreference(selection) {
  aiModelPreference = selection && typeof selection.provider === 'string' && typeof selection.model === 'string'
    ? { provider: selection.provider, model: selection.model }
    : null;
}

async function fetchAiStatus() {
  if (typeof fetch !== 'function') return { available: false, reason: '浏览器不支持网络请求。' };
  const controller = new AbortController();
  const timer = setTimeout(() => { try { controller.abort(); } catch { /* ignore */ } }, 15000);
  try {
    const response = await fetch(AI_ROUTE, { method: 'GET', credentials: 'same-origin', headers: { accept: 'application/json' }, signal: controller.signal });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    if (!response.ok || !data) return { available: false, reason: data?.error?.message || `HTTP ${response.status}` };
    return data;
  } catch (error) {
    return { available: false, reason: error?.name === 'AbortError' ? '连接超时' : '无法连接到本机 AI 服务' };
  } finally { clearTimeout(timer); }
}

async function interpretWithAi(payload, externalSignal) {
  const size=payload.code?.length||payload.files?.reduce((n,f)=>n+f.text.length,0)||0
  if(size>30000&&typeof window.confirm==='function'&&!window.confirm('原始资料约 '+size+' 字符。分段解读可能产生多次模型费用，继续？'))throw Error('已取消 AI 解读')
  const controller = new AbortController();
  const onAbort = () => { try { controller.abort(); } catch { /* ignore */ } };
  if (externalSignal) externalSignal.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => { try { controller.abort(); } catch { /* ignore */ } }, 600000);
  try {
    const response = await fetch(AI_ROUTE, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload), signal: controller.signal,
    });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    if (!response.ok || !data || data.ok !== true || !data.report) {
      const error = new Error(data?.error?.message || `AI 服务返回错误（HTTP ${response.status}）`);
      error.code = data?.error?.code || 'AI_HTTP_ERROR';
      throw error;
    }
    return data.report;
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error(externalSignal?.aborted ? 'AI 解读已取消。' : 'AI 解读超时，请稍后重试或关闭 AI 后使用本机规则。');
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener?.('abort', onAbort);
  }
}

function readLocalDeleted() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DELETED_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter(x => typeof x === 'string') : [];
  } catch { return []; }
}

function clearLegacyBrowserKeys() {
  for (const key of [LOCAL_KEY, LAST_KEY, DELETED_KEY, AI_KEY]) {
    try { window.localStorage.removeItem(key); } catch { /* storage unavailable */ }
  }
}

// ───────────────────────────── ZIP reader (browser only) ─────────────────────────────

const MAX_ZIP_ENTRIES = 4000;
const MAX_TEXT_FILE_BYTES = 1500000;
const MAX_TOTAL_TEXT = 9000000;

function decodeZipName(bytes, flaggedUtf8) {
  const utf8 = new TextDecoder('utf-8', { fatal: !flaggedUtf8 });
  try { return utf8.decode(bytes); } catch { /* fall through */ }
  try { return new TextDecoder('gbk').decode(bytes); } catch { /* fall through */ }
  try { return new TextDecoder('latin1').decode(bytes); } catch { return Array.from(bytes, b => String.fromCharCode(b)).join(''); }
}

function decodeTextBytes(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    try { return new TextDecoder('utf-16le').decode(bytes); } catch { /* fall through */ }
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    try { return new TextDecoder('utf-16be').decode(bytes); } catch { /* fall through */ }
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* fall through */ }
  try { return new TextDecoder('gbk').decode(bytes); } catch { /* fall through */ }
  return new TextDecoder('latin1').decode(bytes);
}

async function inflateZipBytes(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器无法解压 ZIP。请先解压，再用「选择文件夹」导入。');
  }
  let stream;
  try {
    stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  } catch (_err) {
    throw new Error('这个 ZIP 用了当前浏览器不支持的压缩方式。请先解压，再用「选择文件夹」导入。');
  }
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

async function readZipArchive(buffer, filename) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 22) throw new Error('这个文件太小，不像是 ZIP 压缩包。');
  const view = new DataView(buffer);
  let eocd = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen === bytes.length) { eocd = i; break; }
    }
  }
  if (eocd < 0) throw new Error('没有找到 ZIP 的文件目录。它可能不是 ZIP，或者文件已经损坏。');
  const totalEntries = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (totalEntries === 0xffff || cdOffset === 0xffffffff) {
    throw new Error('这个压缩包使用了 ZIP64 格式，暂时不能直接读取。请先解压，再用「选择文件夹」导入。');
  }
  const files = [];
  const warnings = [];
  const skipped = { ignored: 0, other: 0, large: 0, unsupported: 0, unsafe: 0 };
  let totalText = 0;
  let p = cdOffset;
  let seen = 0;
  let hitLimit = false;
  for (let index = 0; index < totalEntries; index++) {
    if (index >= MAX_ZIP_ENTRIES) { hitLimit = true; break; }
    if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) break;
    seen++;
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const compressedSize = view.getUint32(p + 20, true);
    const uncompressedSize = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    const nameBytes = bytes.subarray(p + 46, p + 46 + nameLen);
    const rawName = decodeZipName(nameBytes, (flags & 0x800) !== 0).replace(/\\/g, '/');
    p += 46 + nameLen + extraLen + commentLen;

    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error('这个压缩包使用了 ZIP64 格式，暂时不能直接读取。请先解压，再用「选择文件夹」导入。');
    }
    if (rawName.endsWith('/')) continue;
    const safePath = CodeAtlas.cleanPath(rawName);
    if (!safePath || rawName.includes('..') || /^[A-Za-z]:/.test(rawName)) { skipped.unsafe++; continue; }
    if (CodeAtlas.isIgnoredPath(safePath)) { skipped.ignored++; continue; }
    if (!CodeAtlas.isCandidateTextFile(safePath)) { skipped.other++; continue; }
    if (uncompressedSize > MAX_TEXT_FILE_BYTES || totalText + uncompressedSize > MAX_TOTAL_TEXT) { skipped.large++; continue; }
    if (method !== 0 && method !== 8) { skipped.unsupported++; continue; }
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) { skipped.unsafe++; continue; }
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compressedSize > bytes.length) { skipped.unsafe++; continue; }
    let data;
    try {
      if (method === 0) {
        data = bytes.subarray(dataStart, dataStart + compressedSize);
      } else {
        data = await inflateZipBytes(bytes.subarray(dataStart, dataStart + compressedSize));
      }
    } catch (_err) {
      skipped.unsupported++;
      continue;
    }
    if (data.length > MAX_TEXT_FILE_BYTES || totalText + data.length > MAX_TOTAL_TEXT) { skipped.large++; continue; }
    const text = decodeTextBytes(data);
    if (text.includes('\u0000')) { skipped.other++; continue; }
    totalText += text.length;
    files.push({ path: safePath, text });
  }
  if (!files.length) {
    const reasons = [];
    if (skipped.ignored) reasons.push(`自动跳过 ${skipped.ignored} 个第三方或自动生成的文件`);
    if (skipped.other) reasons.push(`${skipped.other} 个图片等非文本文件不参与分析`);
    if (skipped.large) reasons.push(`${skipped.large} 个文件太大，或总内容超过读取上限`);
    if (skipped.unsupported) reasons.push(`${skipped.unsupported} 个文件用了不支持的压缩方式或解压失败`);
    if (skipped.unsafe) reasons.push(`${skipped.unsafe} 个条目的路径或压缩结构异常`);
    if (hitLimit) reasons.push(`文件条目超过 ${MAX_ZIP_ENTRIES} 个的上限`);
    if (reasons.length) {
      const next = skipped.unsupported || skipped.unsafe
        ? '可以先解压这个压缩包，再用「选择文件夹」导入其中的源代码。'
        : '请解压后选择里面的源代码文件或文件夹；如果项目只有第三方库、图片或超大文件，它暂时没有可供解读的源代码。';
      throw new Error(`没有可分析的文件：${reasons.join('；')}。${next}`);
    }
    throw new Error('这个压缩包里没有找到可以分析的代码或文本文件。请确认选对了项目压缩包。');
  }
  if (skipped.ignored) warnings.push(`已自动跳过压缩包里 ${skipped.ignored} 个第三方或自动生成的文件（如 node_modules、dist）。`);
  if (skipped.other) warnings.push(`压缩包里有 ${skipped.other} 个图片等非文本文件，没有参与分析。`);
  if (skipped.large) warnings.push(`有 ${skipped.large} 个文件太大，或总内容太多，已经跳过。`);
  if (skipped.unsupported) warnings.push(`有 ${skipped.unsupported} 个文件用了不支持的压缩方式，或解压失败，已经跳过。`);
  if (skipped.unsafe) warnings.push(`有 ${skipped.unsafe} 个压缩包条目路径异常，已经跳过。`);
  if (hitLimit) warnings.push(`压缩包里的文件太多，只读取了前 ${MAX_ZIP_ENTRIES} 个条目。`);
  return { files, title: filename.replace(/\.zip$/i, '') || '我的项目', sourceLabel: filename, warnings };
}

async function ingestFileList(inputFiles) {
  const files = Array.from(inputFiles || []);
  if (!files.length) throw new Error('没有选中任何文件。');
  if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
    let buffer;
    try { buffer = await files[0].arrayBuffer(); } catch { throw new Error('浏览器无法读取这个 ZIP 文件。'); }
    return readZipArchive(buffer, files[0].name);
  }
  let title = '我的项目';
  let sourceLabel = '';
  if (files.length === 1 && !files[0].webkitRelativePath) {
    title = files[0].name.replace(/\.[^.]+$/, '') || files[0].name;
    sourceLabel = files[0].name;
  } else if (files.some(file => file.webkitRelativePath)) {
    const rel0 = files[0].webkitRelativePath || files[0].name;
    title = rel0.split('/')[0] || '我的项目';
    sourceLabel = title;
  } else {
    title = '我的项目';
    sourceLabel = files.length + ' 个文件';
  }
  const out = [];
  const skipped = { ignored: 0, other: 0, large: 0 };
  let total = 0;
  for (const file of files) {
    const path = CodeAtlas.cleanPath(file.webkitRelativePath || file.name);
    if (!path) continue;
    if (CodeAtlas.isIgnoredPath(path)) { skipped.ignored++; continue; }
    if (!CodeAtlas.isCandidateTextFile(path)) { skipped.other++; continue; }
    if (file.size > MAX_TEXT_FILE_BYTES) { skipped.large++; continue; }
    if (total + file.size > MAX_TOTAL_TEXT) { skipped.large++; continue; }
    try {
      const text = await file.text();
      total += text.length;
      out.push({ path, text });
    } catch { skipped.other++; }
  }
  if (!out.length) throw new Error('选中的文件里没有可以分析的代码或文本。');
  const warnings = [];
  if (skipped.ignored) warnings.push(`已自动跳过 ${skipped.ignored} 个第三方或自动生成的文件（如 node_modules、dist）。`);
  if (skipped.other) warnings.push(`有 ${skipped.other} 个图片等非文本文件，没有参与分析。`);
  if (skipped.large) warnings.push(`有 ${skipped.large} 个文件太大，或总内容太多，已经跳过。`);
  return { files: out, title, sourceLabel, warnings };
}

// ───────────────────────────── shared UI pieces ─────────────────────────────

function SaveBadge({ t, save }) {
  if (!save) return null;
  const spec = {
    saving: { kind: 'saving', text: t('report.save.saving') },
    host: { kind: 'host', text: t('report.save.host') },
    browser: { kind: 'browser', text: t('report.save.browser') },
    saved: { kind: 'host', text: t('report.save.saved') },
    failed: { kind: 'failed', text: t('report.save.failed') },
  }[save.where] || { kind: 'failed', text: t('report.save.failed') };
  return h('span', { className: 'ca-save', 'data-kind': spec.kind, role: 'status' },
    h('span', { className: 'ca-save-dot', 'aria-hidden': true }), spec.text);
}

function Glossary({ t }) {
  const keys = ['code', 'function', 'module', 'call', 'entry'];
  return h('details', { className: 'ca-details' },
    h('summary', null, t('report.glossary.title')),
    h('div', { className: 'ca-glossary-grid' }, keys.map(k => h('div', { key: k },
      h('div', { className: 'ca-glossary-term' }, t('glossary.' + k + '.term')),
      h('div', { className: 'ca-glossary-text' }, t('glossary.' + k + '.text'))))));
}

function BusyBar({ label, t }) {
  return h('div', { className: 'ca-busy', role: 'status', 'aria-live': 'polite' },
    h('span', { className: 'ca-spinner', 'aria-hidden': true }),
    h('span', { className: 'ca-busy-text' }, label),
    h('span', { className: 'ca-progress', 'aria-hidden': true }));
}

function Notice({ notice, t, onDismiss }) {
  if (!notice) return null;
  return h('div', { className: 'ca-notice', 'data-kind': notice.kind || 'error', role: notice.kind === 'error' ? 'alert' : 'status' },
    h('span', { className: 'ca-notice-text' }, notice.text),
    h('button', { type: 'button', className: 'ca-notice-close', 'aria-label': t('common.cancel'), onClick: onDismiss }, '×'));
}

function SectionHead({ no, title, lede }) {
  return h('div', { className: 'ca-section-head' },
    h('div', { className: 'ca-section-no' }, no),
    h('h2', { className: 'ca-section-title' }, title),
    lede ? h('p', { className: 'ca-section-lede' }, lede) : null);
}

// ───────────────────────────── project import view ─────────────────────────────

function ProjectImport({ t, busy, onFiles, onGoSnippet, aiEnabled }) {
  const zipRef = useRef(null);
  const dirRef = useRef(null);
  const codesRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const running = Boolean(busy);
  const busyLabel = busy === 'reading' ? t('import.reading') : busy === 'ai' ? t('ai.analyzingProject') : t('import.analyzing');

  useEffect(() => {
    const el = dirRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  const take = (event) => {
    const list = Array.from(event.target.files || []);
    event.target.value = '';
    if (list.length) onFiles(list);
  };

  return h(React.Fragment, null,
    h('section', { className: 'ca-card ca-import' },
      h('div', { className: 'ca-import-head' },
        h('div', { className: 'ca-import-orb', 'aria-hidden': true }, h(IconUpload)),
        h('div', null,
          h('h2', { className: 'ca-import-title' }, t('import.heading')),
          h('p', { className: 'ca-copy ca-copy-soft' }, t('import.lede')))),
      busy ? h(BusyBar, { t, label: busyLabel }) : null,
      h('button', {
        type: 'button', className: 'ca-drop', 'data-drag': drag ? 'true' : 'false', disabled: running,
        onClick: () => { if (!running && zipRef.current) zipRef.current.click(); },
        onDragEnter: (e) => { e.preventDefault(); setDrag(true); },
        onDragOver: (e) => { e.preventDefault(); setDrag(true); },
        onDragLeave: () => setDrag(false),
        onDrop: (e) => { e.preventDefault(); setDrag(false); if (running) return; const list = Array.from(e.dataTransfer.files || []); if (list.length) onFiles(list); },
      },
      h('span', { className: 'ca-drop-glyph', 'aria-hidden': true }, h(IconUpload)),
      h('span', { className: 'ca-drop-title' }, drag ? t('import.dropActive') : t('import.drop')),
      h('span', { className: 'ca-drop-hint' }, t('import.dropHint'))),
      h('div', { className: 'ca-import-actions' },
        h('button', { type: 'button', className: 'ca-btn', disabled: running, onClick: () => dirRef.current && dirRef.current.click() }, h(IconFolder), t('import.folder')),
        h('button', { type: 'button', className: 'ca-btn', disabled: running, onClick: () => codesRef.current && codesRef.current.click() }, h(IconFile), t('import.files')),
        h('button', { type: 'button', className: 'ca-btn ca-btn-ghost', disabled: running, onClick: onGoSnippet }, h(IconText), t('import.toSnippet'))),
      h('input', { ref: zipRef, type: 'file', accept: '.zip,application/zip,application/x-zip-compressed', style: { display: 'none' }, tabIndex: -1, 'aria-hidden': true, onChange: take }),
      h('input', { ref: dirRef, type: 'file', multiple: true, style: { display: 'none' }, tabIndex: -1, 'aria-hidden': true, onChange: take }),
      h('input', { ref: codesRef, type: 'file', multiple: true, accept: '.js,.jsx,.mjs,.cjs,.ts,.tsx,.mts,.cts,.py,.java,.go,.rs,.c,.h,.cpp,.hpp,.cs,.rb,.php,.swift,.kt,.kts,.vue,.svelte,.html,.htm,.css,.scss,.less,.json,.yml,.yaml,.toml,.md,.txt', style: { display: 'none' }, tabIndex: -1, 'aria-hidden': true, onChange: take }),
      h('p', { className: 'ca-copy ca-copy-soft ca-small' }, t('import.types')),
      h('p', { className: 'ca-copy ca-copy-soft ca-small' }, t('import.tips')),
      h('div', { className: 'ca-privacy-inline' }, h(IconShield), h('span', null, aiEnabled ? t('ai.importPrivacyOn') : t('import.privacy')))),

    h('section', { className: 'ca-card ca-expect' },
      h('h2', { className: 'ca-expect-title' }, t('import.expect.title')),
      h('ol', { className: 'ca-expect-list' },
        [1, 2, 3, 4, 5].map((n, i) => h('li', { key: n, className: 'ca-expect-item' },
          h('span', { className: 'ca-expect-no', 'aria-hidden': true }, String(n)),
          h('span', null, t('import.expect.' + ['one', 'two', 'three', 'four', 'five'][i])))))));
}

// ───────────────────────────── diagram ─────────────────────────────

function OverviewDiagram({ diagram, reportId, t, pickedIds, onPick }) {
  if (!diagram || !diagram.nodes || !diagram.nodes.length) {
    return h('p', { className: 'ca-copy ca-copy-soft' }, t('diagram.empty'));
  }
  const nodeById = new Map(diagram.nodes.map(n => [n.id, n]));
  const markerId = 'ca-arrow-' + String(reportId || 'map').replace(/[^A-Za-z0-9_-]/g, '');
  const pickedSet = pickedIds ? new Set(pickedIds) : null;
  const nodesById = diagram.nodes;
  const edges = (diagram.edges || []).map((edge) => {
    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    if (!from || !to) return null;
    const x1 = from.x + from.width;
    const y1 = from.y + from.height / 2;
    const x2 = to.x;
    const y2 = to.y + to.height / 2;
    const curve = Math.max(34, (x2 - x1) / 2);
    return { edge, d: `M${x1},${y1} C${x1 + curve},${y1} ${x2 - curve},${y2} ${x2},${y2}` };
  }).filter(Boolean);

  return h('div', { className: 'ca-diagram-wrap' },
    h('div', { className: 'ca-diagram-card' },
      h('svg', { className: 'ca-diagram', viewBox: `0 0 ${diagram.width} ${diagram.height}`, role: 'img', 'aria-label': t('diagram.aria') },
        h('defs', null,
          h('marker', { id: markerId, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
            h('path', { d: 'M0,0 L10,5 L0,10 Z', className: 'ca-arrow-head' }))),
        (diagram.columns || []).map(col => h('text', { key: col.key, x: col.x + 2, y: 16, className: 'ca-diagram-col' }, col.title)),
        edges.map(({ edge, d }) => h('path', {
          key: edge.from + '>' + edge.to, d, className: 'ca-diagram-edge', markerEnd: `url(#${markerId})`,
        }, h('title', null, t('diagram.legend')))),
        nodesById.map((node) => {
          const picked = pickedSet ? node.moduleIds.every(id => pickedSet.has(id)) && pickedSet.size === node.moduleIds.length : false;
          return h('g', {
            key: node.id, className: 'ca-diagram-node', 'data-kind': node.kind, 'data-picked': picked ? 'true' : undefined,
            role: 'button', tabIndex: 0, 'aria-label': `${node.title} — ${node.subtitle}. ${t('diagram.expandNode')}`,
            onClick: () => onPick(node),
            onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(node); } },
          },
          h('title', null, `${node.fullTitle || node.title} — ${node.subtitle}`),
          h('rect', { x: node.x, y: node.y, width: node.width, height: node.height, rx: 12, className: 'ca-node-rect' }),
          h('text', { x: node.x + 16, y: node.y + 30, className: 'ca-node-title' }, node.title),
          h('text', { x: node.x + 16, y: node.y + 52, className: 'ca-node-sub' }, node.subtitle));
        }))),
    h('div', { className: 'ca-diagram-caption' },
      h('span', null, t('diagram.legend')),
      h('span', { className: 'ca-copy-soft' }, t('diagram.pickHint'))));
}

// ───────────────────────────── module list ─────────────────────────────

function ModuleCard({ m, t, onPickModule, onPickEvidence }) {
  const hasDetails = (m.functions && m.functions.length) || (m.classes && m.classes.length);
  return h('article', { className: 'ca-module' },
    h('div', { className: 'ca-module-head' },
      h('span', { className: 'ca-role', 'data-entry': m.isEntry ? 'true' : undefined }, m.roleLabel),
      h('code', { className: 'ca-path' }, m.path),
      m.isEntry ? h('span', { className: 'ca-badge' }, t('report.badge.entry')) : null,
      h('span', { className: 'ca-module-lines' }, t('modules.lines', { count: fmtNum(m.lines) }))),
    h('p', { className: 'ca-copy ca-module-summary' }, h(RichText, { text: m.summary })),
    (m.imports.length || m.importedBy.length || (m.externalImports && m.externalImports.length))
      ? h('div', { className: 'ca-relations' },
        m.imports.length ? h('div', { className: 'ca-rel-row' },
          h('span', { className: 'ca-rel-label' }, '→ ' + t('modules.uses')),
          m.imports.map(p => h('button', { key: p, type: 'button', className: 'ca-linkchip', title: t('modules.clickModule'), onClick: () => onPickModule(p) }, p))) : null,
        m.importedBy.length ? h('div', { className: 'ca-rel-row' },
          h('span', { className: 'ca-rel-label' }, '← ' + t('modules.usedBy')),
          m.importedBy.map(p => h('button', { key: p, type: 'button', className: 'ca-linkchip', title: t('modules.clickModule'), onClick: () => onPickModule(p) }, p))) : null,
        m.externalImports && m.externalImports.length ? h('div', { className: 'ca-rel-row' },
          h('span', { className: 'ca-rel-label' }, t('modules.external')),
          m.externalImports.slice(0, 8).map(p => h('span', { key: p, className: 'ca-linkchip ca-linkchip-static' }, p))) : null)
      : null,
    hasDetails ? h('details', { className: 'ca-details-inline' },
      h('summary', null, t('modules.detailsToggle', { functions: m.functions.length, classes: m.classes.length })),
      (m.functions && m.functions.length) ? h('ul', { className: 'ca-fn-list' }, m.functions.map(f => h('li', { key: f.id || (f.name + '@' + f.line), className: 'ca-fn-item' },
        h('div', null,
          h('span', { className: 'ca-fn-name' }, fnSignature(f)),
          h('span', { className: 'ca-fn-line' }, t('functions.line', { line: f.line }))),
        h('div', { className: 'ca-fn-summary' }, h(RichText, { text: f.summary }))))) : null,
      (m.classes && m.classes.length) ? h('div', { className: 'ca-classes' },
        h('div', { className: 'ca-fn-line' }, t('modules.classesHead')),
        m.classes.map(c => h('p', { key: c.name + '@' + c.line, className: 'ca-class-summary' },
          h('code', { className: 'ca-inline-code' }, c.name),
          ' ' + h(RichText, { text: c.summary })))) : null)
      : null);
}

// ───────────────────────────── AI controls and Zread-style briefing ─────────────────────────────

function aiModelKey(selection) {
  return selection ? JSON.stringify([selection.provider, selection.model]) : '';
}

function parseAiModelKey(value) {
  try {
    const parsed = JSON.parse(String(value || ''));
    return Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === 'string' && typeof parsed[1] === 'string'
      ? { provider: parsed[0], model: parsed[1] } : null;
  } catch { return null; }
}

function aiModelChoices(status) {
  if (!status) return [];
  const rows = [];
  const seen = new Set();
  const add = (entry) => {
    if (!entry || typeof entry.provider !== 'string' || typeof entry.model !== 'string' || !entry.provider || !entry.model) return;
    const key = aiModelKey(entry);
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({
      provider: entry.provider,
      providerName: String(entry.providerName || entry.provider),
      model: entry.model,
      name: String(entry.name || entry.model),
      description: String(entry.description || ''),
      badge: String(entry.badge || ''),
      default: Boolean(entry.default),
    });
  };
  if (Array.isArray(status.models)) status.models.forEach(add);
  if (status.available && status.provider && status.model) {
    if (!seen.has(aiModelKey(status))) add({ provider: status.provider, providerName: status.provider, model: status.model, name: status.model, default: true });
  }
  return rows;
}

function resolveAiModel(status, preference) {
  const choices = aiModelChoices(status);
  if (preference) {
    const wanted = aiModelKey(preference);
    const found = choices.find(item => aiModelKey(item) === wanted);
    if (found) return { provider: found.provider, model: found.model };
  }
  if (status && status.available && status.provider && status.model) return { provider: status.provider, model: status.model };
  const fallback = choices.find(item => item.default) || choices[0];
  return fallback ? { provider: fallback.provider, model: fallback.model } : null;
}

function aiModelLabel(status, selection) {
  if (!selection) return '';
  const choices = aiModelChoices(status);
  const key = aiModelKey(selection);
  const match = choices.find(item => aiModelKey(item) === key);
  return match ? match.name : String(selection.model || '');
}

function aiConnectionState(enabled, status) {
  if (!enabled) return 'local';
  if (status === null || status === undefined) return 'loading';
  return status.available ? 'ready' : 'unavailable';
}

function aiConnectionText(t, state) {
  if (state === 'ready') return t('chat.statusReady');
  if (state === 'loading') return t('chat.statusLoading');
  if (state === 'unavailable') return t('chat.statusUnavailable');
  return t('chat.statusLocal');
}

function aiModelDisplay(ai) {
  const model = String(ai?.model || 'DSH 模型');
  const provider = String(ai?.provider || '');
  return provider && provider !== model ? `${provider} / ${model}` : model;
}

function AiModeBar({ t, enabled, status, busy, onToggle }) {
  const checking = status === null || status === undefined;
  let stateText = t('ai.checking');
  if (!checking && status.available) stateText = t('ai.modelLabel', { model: status.provider && status.provider !== status.model ? `${status.provider} / ${status.model}` : status.model });
  else if (!checking) stateText = t('ai.modelUnavailable', { reason: status.reason || t('ai.unavailable') });
  return h('section', { className: 'ca-ai-bar', 'data-on': enabled ? 'true' : 'false', 'aria-label': t('ai.toggleAria') },
    h('div', { className: 'ca-ai-bar-head' },
      h('button', {
        type: 'button', role: 'switch', className: 'ca-ai-switch', 'aria-checked': enabled ? 'true' : 'false',
        'aria-label': t('ai.toggleAria'), disabled: Boolean(busy), onClick: onToggle,
      },
      h('span', { className: 'ca-ai-switch-track', 'aria-hidden': true }, h('span', { className: 'ca-ai-switch-thumb' })),
      h('span', { className: 'ca-ai-switch-label' }, t('ai.toggle'))),
      h('span', { className: 'ca-ai-state-pill' }, enabled ? t('ai.on') : t('ai.off')),
      h('span', { className: 'ca-ai-status' }, stateText)),
    h('p', { className: 'ca-ai-bar-desc' }, enabled ? t('ai.barOnDesc') : t('ai.barOffDesc')));
}

function AiReportNote({ t, report, kind }) {
  const ai = report && report.aiMeta && report.aiMeta.mode === 'ai' ? report.aiMeta : null;
  if (!ai) return null;
  const cov = ai.coverage || {};
  let coverageText = '';
  if (kind === 'snippet') {
    if (cov.linesByAi !== undefined) coverageText = t('ai.snippetCoverage', { ai: fmtNum(cov.linesByAi), total: fmtNum(cov.totalLines), calls: fmtNum(ai.usage && ai.usage.calls) });
  } else if (cov.modules !== undefined) {
    coverageText = t('ai.coverage', { modules: fmtNum(cov.modules), full: fmtNum(cov.fullSourceFiles), sampled: fmtNum(cov.sampledSourceFiles), pages: fmtNum(cov.wikiPages) });
  }
  return h('div', { className: 'ca-ai-disclosure', role: 'note' },
    h('span', { className: 'ca-ai-mini-tag' }, t('ai.engineTag')),
    h('div', { className: 'ca-ai-disclosure-body' },
      h('p', { className: 'ca-ai-disclosure-text' }, t(kind === 'snippet' ? 'ai.snippetDisclosure' : 'ai.reportDisclosure', { model: aiModelDisplay(ai) })),
      coverageText ? h('p', { className: 'ca-ai-coverage' }, coverageText) : null,
      (ai.warnings || []).map((warning, i) => h('p', { key: i, className: 'ca-ai-warning' }, warning))));
}

function AiFallbackNote({ t, report }) {
  const fallback = report && report.aiFallback;
  if (!fallback) return null;
  return h('div', { className: 'ca-ai-disclosure ca-ai-fallback', role: 'note' },
    h('span', { className: 'ca-ai-mini-tag' }, t('ai.fallbackTag')),
    h('p', { className: 'ca-ai-disclosure-text' }, t('ai.fallbackNote', { message: fallback.message || '未知原因' })));
}

function AiBriefing({ report, t, onPick }) {
  const ai = report && report.aiMeta && report.aiMeta.mode === 'ai' ? report.aiMeta : null;
  if (!ai) return null;
  const layers = Array.isArray(ai.architectureLayers) ? ai.architectureLayers : [];
  const trail = Array.isArray(ai.readingPath) ? ai.readingPath : [];
  const pages = Array.isArray(ai.pages) ? ai.pages : [];
  if (!layers.length && !trail.length && !pages.length) return null;
  const pick = (path) => { if (typeof onPick === 'function') onPick(path); };
  const layerCards = layers.map((layer, i) => h('article', { key: i, className: 'ca-card ca-ai-layer' },
    h('h4', { className: 'ca-ai-layer-name' }, h(RichText, { text: layer.name })),
    h('p', { className: 'ca-copy ca-ai-layer-role' }, h(RichText, { text: layer.role })),
    layer.modules && layer.modules.length ? h('div', { className: 'ca-rel-row' },
      layer.modules.map(p => h('button', { key: p, type: 'button', className: 'ca-linkchip', onClick: () => pick(p) }, p))) : null));
  const trailCard = trail.length ? h('div', { className: 'ca-card ca-ai-trail' },
    h('h3', { className: 'ca-ai-subhead ca-ai-trail-title' }, t('ai.readingPathTitle')),
    h('ol', { className: 'ca-ai-trail-list' }, trail.map((step, i) => h('li', { key: i },
      h('button', { type: 'button', className: 'ca-linkchip', onClick: () => pick(step.path) }, step.path),
      h('span', { className: 'ca-ai-trail-why' }, h(RichText, { text: step.reason })))))) : null;
  const pageCards = pages.map((page, i) => h('article', { key: page.id || ('aip' + i), className: 'ca-card ca-ai-page' },
    h('div', { className: 'ca-ai-page-head' },
      h('span', { className: 'ca-ai-page-no', 'aria-hidden': true }, String(i + 1).padStart(2, '0')),
      h('h3', { className: 'ca-ai-page-title' }, h(RichText, { text: page.title }))),
    page.summary ? h('p', { className: 'ca-copy ca-ai-page-summary' }, h(RichText, { text: page.summary })) : null,
    (page.sections || []).map((sec, j) => h('div', { key: j, className: 'ca-ai-page-section' },
      h('h4', { className: 'ca-ai-page-heading' }, h(RichText, { text: sec.heading })),
      h('p', { className: 'ca-copy' }, h(RichText, { text: sec.body })))),
    (page.evidence || []).length ? h('div', { className: 'ca-rel-row ca-ai-page-evidence' },
      h('span', { className: 'ca-rel-label' }, t('ai.pageEvidence')),
      page.evidence.map(p => h('button', { key: p, type: 'button', className: 'ca-linkchip', onClick: () => pick(p) }, p))) : null));
  return h('section', { className: 'ca-section ca-ai-wiki', id: 'ca-ai-wiki' },
    h(SectionHead, { no: t('ai.wikiNo'), title: t('ai.wikiTitle'), lede: t('ai.wikiLede') }),
    layers.length ? h('div', { className: 'ca-ai-blueprint' },
      h('h3', { className: 'ca-ai-subhead' }, t('ai.architectureTitle')),
      h('div', { className: 'ca-ai-layers' }, layerCards)) : null,
    trailCard,
    pages.length ? h('div', { className: 'ca-ai-pages' }, pageCards) : h('p', { className: 'ca-copy ca-copy-soft ca-card' }, t('ai.noPages')),
    h('p', { className: 'ca-copy ca-copy-soft ca-small' }, t('ai.wikiDisclaimer')));
}

// ───────────────────────────── project report view ─────────────────────────────

function ProjectReportView({ report, t, save, onReset }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const aiOn = Boolean(report.aiMeta && report.aiMeta.mode === 'ai');

  const sortedModules = useMemo(() => {
    return report.modules.slice().sort((a, b) => (Number(Boolean(b.isEntry)) - Number(Boolean(a.isEntry))) || a.path.localeCompare(b.path));
  }, [report]);

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedModules.filter((m) => {
      if (picked && !picked.includes(m.path)) return false;
      if (!q) return true;
      return m.path.toLowerCase().includes(q)
        || String(m.roleLabel || '').toLowerCase().includes(q)
        || String(m.summary || '').toLowerCase().includes(q)
        || (m.functions || []).some(f => String(f.name || '').toLowerCase().includes(q));
    });
  }, [sortedModules, query, picked]);

  const scrollToModules = () => {
    try {
      const el = document.getElementById('ca-modules');
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch { /* ignore */ }
  };
  const pickFromDiagram = (node) => {
    setQuery('');
    setPicked((node.moduleIds || []).slice());
    setExpanded(false);
    setTimeout(scrollToModules, 30);
  };
  const pickModule = (path) => {
    setQuery('');
    setPicked([path]);
    setExpanded(false);
    setTimeout(scrollToModules, 30);
  };
  const clearPicked = () => setPicked(null);

  const limit = expanded ? filteredModules.length : 18;
  const visible = filteredModules.slice(0, limit);
  const stats = report.stats || {};
  const statItems = [
    { key: 'codeFiles', value: stats.codeFiles, label: t('report.stat.codeFiles') },
    { key: 'lines', value: stats.lines, label: t('report.stat.lines') },
    { key: 'functions', value: stats.functions, label: t('report.stat.functions') },
    { key: 'classes', value: stats.classes, label: t('report.stat.classes') },
    { key: 'groups', value: stats.groups, label: t('report.stat.groups') },
  ];

  return h(React.Fragment, null,
    h(SourceExplorer,{key:report.id,report,t}),
    h('section', { className: 'ca-card ca-report-top-card' },
      h('div', { className: 'ca-report-top' },
        h('div', null,
          h('div', { className: 'ca-eyebrow' }, aiOn ? t('ai.badgeProject') : t('report.projectBadge')),
          h('h2', { className: 'ca-report-title' }, report.title || '未命名项目'),
          h('div', { className: 'ca-report-meta' },
            h('span', null, report.sourceLabel || ''),
            h('span', null, fmtDate(report.updatedAt)))),
        h('div', { className: 'ca-report-actions' },
          h(SaveBadge, { t, save }),
          h('button', { type: 'button', className: 'ca-btn', onClick: onReset }, t('report.newProject')))),
      h('p', { className: 'ca-copy ca-headline' }, report.overview.headline),
      aiOn ? h(AiReportNote, { t, report, kind: 'project' }) : null,
      !aiOn ? h(AiFallbackNote, { t, report }) : null,
      h('div', { className: 'ca-stats' }, statItems.map(item => h('div', { key: item.key, className: 'ca-stat' },
        h('div', { className: 'ca-stat-value' }, fmtNum(item.value || 0)),
        h('div', { className: 'ca-stat-label' }, item.label)))),
      h('div', { className: 'ca-prose' }, (report.overview.paragraphs || []).map((p, i) => h('p', { key: i, className: 'ca-copy' }, h(RichText, { text: p }))))),

    aiOn ? h(AiBriefing, { report, t, onPick: pickModule }) : null,

    h(Glossary, { t }),

    report.warnings && report.warnings.length ? h('details', { className: 'ca-details ca-warnings' },
      h('summary', null, t('report.warnings', { count: report.warnings.length })),
      h('ul', { className: 'ca-warning-list' }, report.warnings.map((w, i) => h('li', { key: i }, w)))) : null,

    h('section', { className: 'ca-section', id: 'ca-diagram' },
      h(SectionHead, { no: t('section.diagram.no'), title: t('section.diagram.title'), lede: t('section.diagram.lede') }),
      h(OverviewDiagram, { diagram: report.diagram, reportId: report.id, t, pickedIds: picked ? picked : null, onPick: pickFromDiagram })),

    h('section', { className: 'ca-section', id: 'ca-modules' },
      h(SectionHead, { no: t('section.modules.no'), title: t('section.modules.title'), lede: t('section.modules.lede') }),
      h('div', { className: 'ca-toolbar' },
        h('div', { className: 'ca-searchwrap' },
          h('input', {
            type: 'search', className: 'ca-input', value: query,
            placeholder: t('modules.search'), 'aria-label': t('modules.search'),
            onChange: (e) => { setQuery(e.target.value); setExpanded(false); },
          }),
          query ? h('button', { type: 'button', className: 'ca-btn ca-btn-ghost ca-search-clear', onClick: () => setQuery('') }, t('modules.searchClear')) : null),
        picked ? h('button', { type: 'button', className: 'ca-btn ca-btn-ghost', onClick: clearPicked }, t('modules.clearFilter')) : null),
      h('div', { className: 'ca-resultline' },
        picked ? h('span', { className: 'ca-filter-note' }, t('diagram.clicked', { count: picked.length })) : null,
        h('span', null, t('modules.count', { total: fmtNum(filteredModules.length) }))),
      visible.length ? h('div', { className: 'ca-list' }, visible.map(m => h(ModuleCard, { key: m.path, m, t, onPickModule: pickModule })))
        : h('div', { className: 'ca-empty ca-empty-small' }, t('modules.noMatch')),
      filteredModules.length > limit ? h('button', { type: 'button', className: 'ca-btn ca-btn-wide', onClick: () => setExpanded(true) },
        t('modules.showAll', { count: fmtNum(filteredModules.length) })) : null),

    h('section', { className: 'ca-section', id: 'ca-functions' },
      h(SectionHead, { no: t('section.functions.no'), title: t('section.functions.title'), lede: t('section.functions.lede') }),
      report.keyFunctions.length ? h('div', { className: 'ca-list' }, report.keyFunctions.map(fn => h('article', { key: fn.id, className: 'ca-card ca-fn-card' },
        h('div', { className: 'ca-fn-head' },
          h('div', null,
            h('code', { className: 'ca-fn-signature' }, fnSignature(fn)),
            h('div', { className: 'ca-fn-loc' }, fn.path + ' · ' + t('functions.line', { line: fn.line }))),
          h('div', { className: 'ca-badges' },
            fn.isExported ? h('span', { className: 'ca-badge' }, t('report.badge.exported')) : null,
            fn.isAsync ? h('span', { className: 'ca-badge' }, t('report.badge.async')) : null,
            fn.isMethod ? h('span', { className: 'ca-badge' }, t('report.badge.method')) : null)),
        h('p', { className: 'ca-copy' }, h(RichText, { text: fn.summary })),
        h('p', { className: 'ca-why' }, t('functions.why') + '：', h(RichText, { text: fn.whyKey })),
        h('details', { className: 'ca-details-inline' },
          h('summary', null, t('functions.showCode')),
          h('pre', { className: 'ca-code-block' }, fn.code)))))
        : h('div', { className: 'ca-empty ca-empty-small' }, t('functions.empty'))),

    h('section', { className: 'ca-section', id: 'ca-paths' },
      h(SectionHead, { no: t('section.paths.no'), title: t('section.paths.title'), lede: t('section.paths.lede') }),
      report.callPaths.some(p => p.kind === 'import') ? h('p', { className: 'ca-copy ca-copy-soft' }, t('paths.importLede')) : null,
      report.callPaths.length ? h('div', { className: 'ca-list' }, report.callPaths.map((path) => h('article', { key: path.id, className: 'ca-card ca-path-card' },
        h('div', { className: 'ca-path-head' },
          h('span', { className: 'ca-badge' }, path.kind === 'call' ? t('paths.callKind') : t('paths.importKind')),
          h('code', { className: 'ca-path-title' }, path.title)),
        h('ol', { className: 'ca-steps' }, path.steps.map((step, i) => h('li', { key: i, className: 'ca-step' },
          h('span', { className: 'ca-step-no', 'aria-hidden': true }, String(i + 1)),
          h('div', { className: 'ca-step-body' },
            h('div', { className: 'ca-step-head' },
              h('span', { className: 'ca-step-name' }, step.name || step.path),
              h('span', { className: 'ca-step-meta' }, step.path + (step.line && step.name ? ':' + step.line : ''))),
            step.summary ? h('p', { className: 'ca-step-summary' }, h(RichText, { text: step.summary })) : null)))),
        h('p', { className: 'ca-copy ca-copy-soft ca-path-explain' }, h(RichText, { text: path.explanation })))))
        : h('div', { className: 'ca-empty ca-empty-small' }, t('paths.empty')),
      report.callPaths.length ? h('p', { className: 'ca-copy ca-copy-soft ca-small' }, t('paths.disclaimer')) : null),

    h('section', { className: 'ca-section', id: 'ca-intent' },
      h(SectionHead, { no: t('section.intent.no'), title: t('section.intent.title'), lede: t('section.intent.lede') }),
      h('div', { className: 'ca-list' }, (report.intent.statements || []).map((s, i) => h('article', { key: i, className: 'ca-card ca-intent' },
        h('div', { className: 'ca-intent-head' },
          h('h3', { className: 'ca-intent-title' }, s.title),
          h('span', { className: 'ca-badge ca-conf-' + s.confidence }, t('intent.confidence.' + (s.confidence || 'low')))),
        h('p', { className: 'ca-copy' }, h(RichText, { text: s.text })),
        s.evidence && s.evidence.length ? h('div', { className: 'ca-rel-row ca-intent-evidence' },
          h('span', { className: 'ca-rel-label' }, t('intent.evidence')),
          s.evidence.map(e => h('button', { key: e, type: 'button', className: 'ca-linkchip', title: t('modules.clickModule'), onClick: () => pickModule(e) }, e))) : null))),
      h('p', { className: 'ca-copy ca-copy-soft ca-small' }, report.intent.disclaimer)));
}

// ───────────────────────────── snippet editor and report ─────────────────────────────

const SAMPLE_JS = [
  '// 一个简单的问候函数',
  'function greet(name) {',
  "  const message = '你好，' + name + '！';",
  '  return message;',
  '}',
  '',
  "const names = ['小明', '小红'];",
  'for (const name of names) {',
  '  console.log(greet(name));',
  '}',
].join('\n');

const SAMPLE_PY = [
  '# 计算平均分',
  'def average(scores):',
  '    total = 0',
  '    for score in scores:',
  '        total += score',
  '    return total / len(scores)',
  '',
  'print(average([90, 80, 100]))',
].join('\n');

function SnippetEditor({ t, code, setCode, language, setLanguage, busy, onSubmit, onClear, onSample, aiEnabled }) {
  const running = Boolean(busy);
  const langs = ['auto', 'javascript', 'typescript', 'python', 'java', 'cpp', 'csharp', 'go', 'rust', 'kotlin', 'swift', 'php', 'ruby', 'dart', 'text'];
  const langLabels = {
    auto: t('snippet.lang.auto'), javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python',
    java: 'Java', cpp: 'C / C++', csharp: 'C#', go: 'Go', rust: 'Rust', kotlin: 'Kotlin',
    swift: 'Swift', php: 'PHP', ruby: 'Ruby', dart: 'Dart', text: t('snippet.lang.text'),
  };
  return h('section', { className: 'ca-card ca-snippet-editor' },
    h('div', { className: 'ca-import-head' },
      h('div', { className: 'ca-import-orb ca-import-orb-alt', 'aria-hidden': true }, h(IconText)),
      h('div', null,
        h('h2', { className: 'ca-import-title' }, t('snippet.heading')),
        h('p', { className: 'ca-copy ca-copy-soft' }, aiEnabled ? t('ai.snippetLedeAi') : t('snippet.lede')))),
    h('div', { className: 'ca-field-label' }, t('snippet.language')),
    h('div', { className: 'ca-snippet-controls' },
      h('select', {
        className: 'ca-select', value: language, 'aria-label': t('snippet.languageAria'),
        onChange: (e) => setLanguage(e.target.value),
      }, langs.map(v => h('option', { key: v, value: v }, langLabels[v]))),
      h('span', { className: 'ca-copy-soft ca-small' }, t('snippet.keyboard'))),
    h('label', { className: 'ca-sr-only', htmlFor: 'ca-snippet-code' }, t('snippet.language')),
    h('textarea', {
      id: 'ca-snippet-code', className: 'ca-input ca-textarea', value: code, spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off',
      placeholder: t('snippet.placeholder'), 'aria-label': t('snippet.heading'),
      onChange: (e) => setCode(e.target.value),
      onKeyDown: (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !running) { e.preventDefault(); onSubmit(); } },
    }),
    busy ? h(BusyBar, { t, label: busy === 'ai' ? t('ai.analyzingSnippet') : t('snippet.analyzing') }) : null,
    h('div', { className: 'ca-import-actions ca-snippet-actions' },
      h('button', { type: 'button', className: 'ca-btn ca-btn-primary', disabled: running, onClick: onSubmit }, t('snippet.submit')),
      h('button', { type: 'button', className: 'ca-btn', disabled: running || !code, onClick: onClear }, t('snippet.clear')),
      h('span', { className: 'ca-actions-sep', 'aria-hidden': true }),
      h('button', { type: 'button', className: 'ca-btn ca-btn-ghost', disabled: running, onClick: () => onSample(SAMPLE_JS) }, t('snippet.sampleJs')),
      h('button', { type: 'button', className: 'ca-btn ca-btn-ghost', disabled: running, onClick: () => onSample(SAMPLE_PY) }, t('snippet.samplePy'))),
    h('div', { className: 'ca-privacy-inline' }, h(IconShield), h('span', null, aiEnabled ? t('ai.snippetPrivacyOn') : t('snippet.privacy'))));
}

function SnippetReportView({ report, t, save, onReset }) {
  const aiOn = Boolean(report.aiMeta && report.aiMeta.mode === 'ai');
  return h(React.Fragment, null,
    h('section', { className: 'ca-card ca-report-top-card' },
      h('div', { className: 'ca-report-top' },
        h('div', null,
          h('div', { className: 'ca-eyebrow' }, aiOn ? t('ai.badgeSnippet') : t('report.snippetBadge')),
          h('h2', { className: 'ca-report-title' }, report.title || '代码片段'),
          h('div', { className: 'ca-report-meta' },
            h('span', null, t('snippet.lineCount', { language: report.languageLabel, lines: fmtNum(report.lineCount) })),
            h('span', null, fmtDate(report.updatedAt)))),
        h('div', { className: 'ca-report-actions' },
          h(SaveBadge, { t, save }),
          h('button', { type: 'button', className: 'ca-btn', onClick: onReset }, t('report.newSnippet')))),
      h('p', { className: 'ca-copy ca-headline' }, report.overview.headline),
      aiOn ? h(AiReportNote, { t, report, kind: 'snippet' }) : null,
      !aiOn ? h(AiFallbackNote, { t, report }) : null,
      h('div', { className: 'ca-prose' }, report.overview.paragraphs.map((p, i) => h('p', { key: i, className: 'ca-copy' }, h(RichText, { text: p })))),
      h('div', { className: 'ca-points' },
        h('div', { className: 'ca-points-title' }, t('snippet.pointsTitle')),
        h('ul', { className: 'ca-points-list' }, report.overview.keyPoints.map((p, i) => h('li', { key: i }, h(RichText, { text: p })))))),

    h('section', { className: 'ca-section', id: 'ca-snippet-lines' },
      h('h2', { className: 'ca-section-title' }, t('snippet.linesTitle')),
      h('p', { className: 'ca-section-lede' }, t('snippet.linesLede')),
      h('div', { className: 'ca-lines' }, report.lines.map(line => h('div', {
        key: line.n, className: 'ca-line', 'data-kind': line.kind, 'data-blank': line.blank ? 'true' : undefined,
      },
      h('span', { className: 'ca-line-no', 'aria-hidden': true }, String(line.n)),
      h('div', { className: 'ca-line-main' },
        h('pre', { className: 'ca-line-code' }, line.text || ' '),
        h('p', { className: 'ca-line-explain' },
          h('span', { className: 'ca-say' }, line.explanationSource === 'ai' ? t('ai.lineTag') : t('snippet.explainTag')),
          h('span', null, h(RichText, { text: line.explanation }))))))),
      h('p', { className: 'ca-copy ca-copy-soft ca-small' }, aiOn ? t('ai.snippetDisclaimer') : t('snippet.disclaimer'))));
}

// ───────────────────────────── saved panel ─────────────────────────────

function SavedPanel({ t, saved, ready, onOpen, onDelete, onGoProject, onGoSnippet }) {
  const [confirmId, setConfirmId] = useState(null);
  if (!ready) {
    return h('div', { className: 'ca-history-state' }, h(BusyBar, { t, label: t('saved.loading') }));
  }
  if (!saved.length) {
    return h('div', { className: 'ca-history-state' },
      h('div', { className: 'ca-history-state-icon', 'aria-hidden': true }, h(IconHistory)),
      h('h2', { className: 'ca-history-state-title' }, t('chat.historyHeading')),
      h('p', { className: 'ca-history-state-copy' }, t('saved.empty')),
      h('div', { className: 'ca-history-state-actions' },
        h('button', { type: 'button', className: 'ca-btn ca-btn-primary', onClick: onGoProject }, t('saved.goProject')),
        h('button', { type: 'button', className: 'ca-btn', onClick: onGoSnippet }, t('saved.goSnippet'))));
  }
  return h(React.Fragment, null,
    h('div', { className: 'ca-history-intro' },
      h('div', { className: 'ca-history-intro-icon', 'aria-hidden': true }, h(IconHistory)),
      h('div', null,
        h('div', { className: 'ca-history-eyebrow' }, t('chat.historyEyebrow')),
        h('h2', { className: 'ca-history-title' }, t('chat.historyHeading')),
        h('p', { className: 'ca-history-lede' }, t('saved.lede')))),
    h('div', { className: 'ca-history-meta' },
      h('span', { className: 'ca-history-count' }, t('chat.savedCount', { count: saved.length })),
      h('span', { className: 'ca-history-local' }, h(IconShield), t('chat.drawerHint'))),
    h('div', { className: 'ca-history-list' }, saved.map((item) => {
      const meta = item.kind === 'project'
        ? t('saved.meta.project', { files: fmtNum(item.stats && item.stats.codeFiles), lines: fmtNum(item.stats && item.stats.lines) })
        : t('saved.meta.snippet', { language: item.languageLabel || '', lines: fmtNum(item.lineCount) });
      return h('article', { key: item.id, className: 'ca-saved-item' },
        h('span', { className: 'ca-saved-kind' }, item.kind === 'project' ? t('saved.kind.project') : t('saved.kind.snippet')),
        h('div', { className: 'ca-saved-main' },
          h('h3', { className: 'ca-saved-title' }, item.title || '未命名分析'),
          h('p', { className: 'ca-saved-meta' }, h('span', null, meta), h('span', null, fmtDate(item.updatedAt) || t('saved.unknownTime')))),
        confirmId === item.id
          ? h('div', { className: 'ca-saved-confirm' },
            h('span', null, t('saved.confirm')),
            h('button', { type: 'button', className: 'ca-btn ca-btn-danger', onClick: () => { setConfirmId(null); onDelete(item.id); } }, t('saved.confirmYes')),
            h('button', { type: 'button', className: 'ca-btn', onClick: () => setConfirmId(null) }, t('common.cancel')))
          : h('div', { className: 'ca-saved-actions' },
            h('button', { type: 'button', className: 'ca-btn ca-history-open', onClick: () => onOpen(item) }, t('saved.open')),
            h('button', { type: 'button', className: 'ca-btn ca-btn-ghost', onClick: () => setConfirmId(item.id) }, t('saved.delete'))));
    })),
    h('p', { className: 'ca-history-note' }, t('saved.note')));
}

// ───────────────────────────── page ─────────────────────────────

function LegacyCodeAtlasPage(props) {
  const t = props.t;
  const onBack = props.onBack;
  const inRightbar = Boolean(props.inRightbar);
  const [tab, setTab] = useState('project');
  const [project, setProject] = useState(null);
  const [snippet, setSnippet] = useState(null);
  const [saved, setSaved] = useState([]);
  const [savedReady, setSavedReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [save, setSave] = useState(null);
  const [snippetCode, setSnippetCode] = useState('');
  const [snippetLang, setSnippetLang] = useState('auto');
  const aliveRef = useRef(true);
  const aiAbortRef = useRef(null);
  const [aiEnabled, setAiEnabled] = useState(() => readAiEnabled());
  const [aiStatus, setAiStatus] = useState(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => () => { if (aiAbortRef.current) aiAbortRef.current.abort(); }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const status = await fetchAiStatus();
      if (alive) setAiStatus(status);
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const list = await loadSavedRecords();
      if (!alive) return;
      setSaved(list);
      setSavedReady(true);
      const lastId = readLastReportId();
      if (lastId) {
        const item = list.find(x => x.id === lastId);
        if (item) {
          if (item.kind === 'project') {
            setProject(item);
            setTab('project');
          } else {
            setSnippet(item);
            setSnippetCode(item.code || '');
            setTab('snippet');
          }
          setSave({ id: item.id, where: 'saved' });
        }
      }
    })();
    return () => { alive = false; };
  }, []);

  const persist = async (report) => {
    setSave({ id: report.id, where: 'saving' });
    const where = await saveReportRecord(report);
    if (!aliveRef.current) return where;
    if (where !== 'none') {
      setSaved(prev => mergeSavedRecords(prev, [report]).slice(0, MAX_SAVED_RECORDS));
      rememberLastReport(report.id);
    }
    setSave({ id: report.id, where: where === 'host' ? 'host' : where === 'browser' ? 'browser' : 'failed' });
    return where;
  };

  const stampReport = (report) => {
    const now = Date.now();
    const prev = saved.find(x => x.id === report.id);
    return { ...report, createdAt: prev ? prev.createdAt || report.createdAt : report.createdAt || now, updatedAt: now };
  };

  const toggleAi = () => {
    if (busy) return;
    const next = !aiEnabled;
    setAiEnabled(next);
    writeAiEnabled(next);
    setNotice({ kind: 'info', text: t(next ? 'ai.onToast' : 'ai.offToast') });
    if (next) {
      void fetchAiStatus().then(status => { if (aliveRef.current) setAiStatus(status); });
    }
  };

  const handleFiles = async (files) => {
    if (busy) return;
    setNotice(null);
    setBusy('reading');
    await new Promise(resolve => setTimeout(resolve, 30));
    try {
      const ingested = await ingestFileList(files);
      if (!aliveRef.current) return;
      setBusy('analyzing');
      await new Promise(resolve => setTimeout(resolve, 30));
      let analysis = await analyzeInBackground({
        files: ingested.files,
        title: ingested.title,
        sourceLabel: ingested.sourceLabel,
        warnings: ingested.warnings,
      });
      if (aiEnabled) {
        setBusy('ai');
        await new Promise(resolve => setTimeout(resolve, 30));
        const controller = new AbortController();
        aiAbortRef.current = controller;
        try {
          const enhanced = await interpretWithAi({ kind: 'project', files: ingested.files, report: analysis }, controller.signal);
          if (!aliveRef.current) return;
          if (!enhanced || !enhanced.aiMeta || enhanced.aiMeta.mode !== 'ai') throw new Error('AI 服务没有返回可用的增强报告。');
          analysis = enhanced;
        } catch (error) {
          if (!aliveRef.current) return;
          const message = error && error.message ? error.message : String(error);
          analysis = { ...analysis, aiFallback: { message, at: Date.now(), model: aiStatus && aiStatus.model ? aiStatus.model : '' } };
          setNotice({ kind: 'error', text: t('ai.failedFallback', { message }) });
        } finally {
          if (aiAbortRef.current === controller) aiAbortRef.current = null;
        }
      }
      const stamped = stampReport(analysis);
      setProject(stamped);
      setTab('project');
      setBusy('');
      await persist(stamped);
    } catch (error) {
      if (!aliveRef.current) return;
      const message = error && error.message ? error.message : String(error);
      setNotice({ kind: 'error', text: t('import.error', { message }) });
      setBusy('');
    }
  };

  const handleSnippetAnalyze = async () => {
    if (busy) return;
    if (!snippetCode.trim()) {
      setNotice({ kind: 'error', text: t('snippet.needCode') });
      return;
    }
    setNotice(null);
    setBusy('snippet');
    await new Promise(resolve => setTimeout(resolve, 30));
    try {
      const codeSnapshot = snippetCode;
      const languageSnapshot = snippetLang;
      let analysis = CodeAtlas.analyzeSnippet(codeSnapshot, languageSnapshot);
      if (aiEnabled) {
        setBusy('ai');
        await new Promise(resolve => setTimeout(resolve, 30));
        const controller = new AbortController();
        aiAbortRef.current = controller;
        try {
          const enhanced = await interpretWithAi({ kind: 'snippet', code: codeSnapshot, language: languageSnapshot, report: analysis }, controller.signal);
          if (!aliveRef.current) return;
          if (!enhanced || !enhanced.aiMeta || enhanced.aiMeta.mode !== 'ai') throw new Error('AI 服务没有返回可用的逐行报告。');
          analysis = enhanced;
        } catch (error) {
          if (!aliveRef.current) return;
          const message = error && error.message ? error.message : String(error);
          analysis = { ...analysis, aiFallback: { message, at: Date.now(), model: aiStatus && aiStatus.model ? aiStatus.model : '' } };
          setNotice({ kind: 'error', text: t('ai.failedFallback', { message }) });
        } finally {
          if (aiAbortRef.current === controller) aiAbortRef.current = null;
        }
      }
      const stamped = stampReport(analysis);
      setSnippet(stamped);
      setTab('snippet');
      setBusy('');
      await persist(stamped);
    } catch (error) {
      if (!aliveRef.current) return;
      const message = error && error.message ? error.message : String(error);
      setNotice({ kind: 'error', text: t('import.error', { message }) });
      setBusy('');
    }
  };

  const openSaved = (item) => {
    setNotice(null);
    if (item.kind === 'project') {
      setProject(item);
      setTab('project');
    } else {
      setSnippet(item);
      setSnippetCode(item.code || '');
      setTab('snippet');
    }
    setSave({ id: item.id, where: 'saved' });
    rememberLastReport(item.id);
  };

  const deleteSaved = async (id) => {
    const where = await deleteReportRecord(id);
    if (!aliveRef.current) return;
    if (where === 'none') {
      setNotice({ kind: 'error', text: t('saved.deleteFailed') });
      return;
    }
    setSaved(prev => prev.filter(x => x.id !== id));
    setSave(prev => (prev && prev.id === id ? null : prev));
    if (readLastReportId() === id) rememberLastReport(null);
  };

  const resetProject = () => {
    setProject(null);
    setSave(null);
    if (readLastReportId() === (project && project.id)) rememberLastReport(null);
  };
  const resetSnippet = () => {
    setSnippet(null);
    setSave(null);
    if (readLastReportId() === (snippet && snippet.id)) rememberLastReport(null);
  };

  let content = null;
  if (tab === 'project') {
    content = project
      ? h(ProjectReportView, { report: project, t, save: save && save.id === project.id ? save : null, onReset: resetProject })
      : h(ProjectImport, { t, aiEnabled, busy: busy === 'reading' || busy === 'analyzing' || busy === 'ai' ? busy : '', onFiles: handleFiles, onGoSnippet: () => { setNotice(null); setTab('snippet'); } });
  } else if (tab === 'snippet') {
    content = snippet
      ? h(SnippetReportView, { report: snippet, t, save: save && save.id === snippet.id ? save : null, onReset: resetSnippet })
      : h(SnippetEditor, {
        t, code: snippetCode, setCode: setSnippetCode, language: snippetLang, setLanguage: setSnippetLang, aiEnabled,
        busy: busy === 'snippet' || busy === 'ai' ? busy : '', onSubmit: handleSnippetAnalyze,
        onClear: () => setSnippetCode(''),
        onSample: (sample) => { setSnippetCode(sample); setSnippetLang('auto'); setNotice(null); },
      });
  } else {
    content = h(SavedPanel, {
      t, saved, ready: savedReady, onOpen: openSaved, onDelete: deleteSaved,
      onGoProject: () => { setNotice(null); setTab('project'); },
      onGoSnippet: () => { setNotice(null); setTab('snippet'); },
    });
  }

  const tabs = [
    { id: 'project', label: t('tabs.project') },
    { id: 'snippet', label: t('tabs.snippet') },
    { id: 'saved', label: saved.length ? t('tabs.savedCount', { count: saved.length }) : t('tabs.saved') },
  ];
  const activeSaved = tab === 'project' ? project : tab === 'snippet' ? snippet : null;
  const showingAiReport = Boolean(activeSaved && activeSaved.aiMeta && activeSaved.aiMeta.mode === 'ai');
  const chromeAi = showingAiReport || (aiEnabled && !activeSaved);
  const footerAi = chromeAi;

  return h('div', { className: 'ca-page', 'data-surface': inRightbar ? 'rightbar' : 'main' },
    h('style', null, CSS_TEXT),
    h('div', { className: 'ca-shell' },
      h('header', { className: 'ca-head' },
        h('div', { className: 'ca-head-main' },
          h('div', { className: 'ca-eyebrow' }, h('span', { className: 'ca-eyebrow-glyph', 'aria-hidden': true }, '◆'), chromeAi ? t('ai.eyebrowAi') : t('page.eyebrow')),
          h('h1', { className: 'ca-title' }, t('page.title')),
          h('p', { className: 'ca-lede' }, chromeAi ? t('ai.subtitleAi') : t('page.subtitle'))),
        h('div', { className: 'ca-head-side' },
          h('button', { type: 'button', className: 'ca-btn ca-btn-ghost', onClick: onBack }, h(IconArrowLeft), t('page.back')),
          h('span', { className: 'ca-privacy' }, h(IconShield), chromeAi ? t('ai.privacyAi') : t('page.privacy')))),
      h('div', { className: 'ca-tabs', role: 'tablist', 'aria-label': t('tabs.aria') },
        tabs.map(item => h('button', {
          key: item.id, type: 'button', role: 'tab', 'aria-selected': tab === item.id ? 'true' : 'false',
          className: 'ca-tab', onClick: () => { setNotice(null); setTab(item.id); },
        }, item.label))),
      h(AiModeBar, { t, enabled: aiEnabled, status: aiStatus, busy: Boolean(busy), onToggle: toggleAi }),
      h(Notice, { notice, t, onDismiss: () => setNotice(null) }),
      content,
      h('footer', { className: 'ca-footer' },
        h('p', { className: 'ca-footer-line' }, footerAi ? t('footer.noteAi') : t('footer.note')),
        h('p', { className: 'ca-footer-line' }, footerAi ? t('footer.storageAi') : t('footer.storage')))));
}

// ───────────────────────────── conversation-first workspace ─────────────────────────────

const CHAT_SNIPPET_LANGS = ['auto', 'javascript', 'typescript', 'python', 'java', 'cpp', 'csharp', 'go', 'rust', 'kotlin', 'swift', 'php', 'ruby', 'dart', 'text'];

function snippetLanguageLabels(t) {
  return {
    auto: t('snippet.lang.auto'), javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python',
    java: 'Java', cpp: 'C / C++', csharp: 'C#', go: 'Go', rust: 'Rust', kotlin: 'Kotlin',
    swift: 'Swift', php: 'PHP', ruby: 'Ruby', dart: 'Dart', text: t('snippet.lang.text'),
  };
}

function snippetLanguageName(language, t) {
  const labels = snippetLanguageLabels(t);
  return labels[language] || language || t('snippet.lang.auto');
}

function ChatTopBar({ t, state, status, savedCount, onOpenHistory, onBack }) {
  const statusTitle = state === 'unavailable' && status && status.reason ? status.reason : aiConnectionText(t, state);
  return h('header', { className: 'ca-top' },
    h('div', { className: 'ca-brand' },
      h('span', { className: 'ca-brand-glyph', 'aria-hidden': true }, h(AtlasGlyph, { size: 32 })),
      h('span', { className: 'ca-brand-copy' },
        h('span', { className: 'ca-brand-name' }, t('chat.brandSub')),
        h('span', { className: 'ca-brand-sub' }, 'Code Atlas'))),
    h('div', { className: 'ca-top-actions' }, h(EnvironmentCheck),
      h('span', { className: 'ca-top-status', 'data-state': state, title: statusTitle, role: 'status' },
        h('span', { className: 'ca-status-dot', 'data-state': state, 'aria-hidden': true }),
        h('span', { className: 'ca-top-status-text' }, aiConnectionText(t, state))),
      h('button', {
        type: 'button', className: 'ca-top-btn', 'aria-label': t('chat.historyAria', { count: savedCount }),
        'aria-haspopup': 'dialog', onClick: onOpenHistory,
      },
      h(IconHistory), h('span', { className: 'ca-top-btn-label' }, t('chat.history')),
      h('span', { className: 'ca-history-badge' }, String(savedCount))),
      h('button', { type: 'button', className: 'ca-top-btn ca-top-btn-back', 'aria-label': t('page.back'), onClick: onBack },
        h(IconArrowLeft), h('span', { className: 'ca-top-btn-label' }, t('page.back')))));
}

function ModelPicker({ t, status, selection, disabled, onSelect }) {
  if (!status) {
    return h('div', { className: 'ca-model-picker ca-model-placeholder', role: 'status' },
      h('span', { className: 'ca-mini-spinner', 'aria-hidden': true }),
      h('span', null, t('chat.modelLoading')));
  }
  const choices = aiModelChoices(status);
  if (!choices.length) {
    return h('div', { className: 'ca-model-picker ca-model-placeholder', title: status.reason || '', role: 'status' },
      h(IconSparkles, { size: 14 }), h('span', null, t('chat.modelEmpty')));
  }
  const groups = [];
  const byProvider = new Map();
  for (const item of choices) {
    let group = byProvider.get(item.provider);
    if (!group) {
      group = { provider: item.provider, name: item.providerName || item.provider, items: [] };
      byProvider.set(item.provider, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  const value = selection ? aiModelKey(selection) : '';
  return h('div', { className: 'ca-model-picker', 'data-empty': choices.length ? 'false' : 'true' },
    h('span', { className: 'ca-model-picker-glyph', 'aria-hidden': true }, h(IconSparkles, { size: 14 })),
    h('select', {
      className: 'ca-model-select', value, disabled: Boolean(disabled),
      'aria-label': t('chat.modelAria'), title: t('chat.modelAria'),
      onChange: (event) => {
        const picked = parseAiModelKey(event.target.value);
        const match = picked && choices.find(item => aiModelKey(item) === aiModelKey(picked));
        if (match && typeof onSelect === 'function') onSelect({ provider: match.provider, model: match.model });
      },
    }, groups.map(group => h('optgroup', { key: group.provider, label: group.name },
      group.items.map(item => {
        const label = (item.name || item.model) + (item.default ? ` (${t('chat.modelDefault')})` : '');
        return h('option', {
          key: aiModelKey(item), value: aiModelKey(item),
          title: item.description || `${group.name} / ${item.model}`,
        }, label);
      })))),
    h('span', { className: 'ca-model-chevron', 'aria-hidden': true }, h(IconChevronDown, { size: 12 })));
}

function AiToggle({ t, enabled, busy, onToggle }) {
  return h('button', {
    type: 'button', role: 'switch', className: 'ca-ai-toggle', 'aria-checked': enabled ? 'true' : 'false',
    'aria-label': t('ai.toggleAria'), disabled: Boolean(busy), onClick: onToggle,
  },
  h('span', { className: 'ca-ai-toggle-icon', 'aria-hidden': true }, h(IconSparkles, { size: 13 })),
  h('span', { className: 'ca-ai-toggle-label' }, t('chat.ai')),
  h('span', { className: 'ca-ai-mini-track', 'aria-hidden': true }, h('span', { className: 'ca-ai-mini-thumb' })));
}

function ChatComposer({
  t, mode, setMode, code, setCode, language, setLanguage, busy, aiEnabled, aiStatus, selection,
  onSelectModel, onToggleAi, onFiles, onSubmit, onClear, onSample,
}) {
  const zipRef = useRef(null);
  const dirRef = useRef(null);
  const codesRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const running = Boolean(busy);
  const langLabels = snippetLanguageLabels(t);
  const pick = (ref) => { if (!running && ref && ref.current) ref.current.click(); };
  const take = (event) => {
    const list = Array.from(event.target.files || []);
    event.target.value = '';
    if (list.length) onFiles(list);
  };
  useEffect(() => {
    const el = dirRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);
  const privacy = !aiEnabled ? 'local' : aiStatus && !aiStatus.available ? 'unavailable' : 'ai';
  const privacyText = privacy === 'local' ? t('chat.privacyOff') : privacy === 'unavailable' ? t('chat.privacyUnavailable') : t('chat.privacyOn');

  return h('section', {
    className: 'ca-composer', 'data-mode': mode, 'data-drag': drag ? 'true' : 'false',
    'aria-label': mode === 'project' ? t('chat.modeProject') : t('chat.modeSnippet'),
  },
  h('div', { className: 'ca-compose-top' },
    h('div', { className: 'ca-mode-switch', role: 'tablist', 'aria-label': t('chat.modeAria') },
      h('button', {
        type: 'button', role: 'tab', className: 'ca-mode-tab', 'aria-selected': mode === 'project' ? 'true' : 'false',
        disabled: running, onClick: () => setMode('project'),
      }, h(IconFolder), h('span', null, t('chat.modeProject'))),
      h('button', {
        type: 'button', role: 'tab', className: 'ca-mode-tab', 'aria-selected': mode === 'snippet' ? 'true' : 'false',
        disabled: running, onClick: () => setMode('snippet'),
      }, h(IconCode), h('span', null, t('chat.modeSnippet')))),
    h('span', { className: 'ca-compose-hint' }, mode === 'project' ? t('chat.composeProjectHint') : t('snippet.keyboard'))),

  mode === 'project'
    ? h(React.Fragment, null,
      h('button', {
        type: 'button', className: 'ca-project-drop', 'data-drag': drag ? 'true' : 'false', disabled: running,
        onClick: () => pick(zipRef),
        onDragEnter: (e) => { e.preventDefault(); setDrag(true); },
        onDragOver: (e) => { e.preventDefault(); setDrag(true); },
        onDragLeave: () => setDrag(false),
        onDrop: (e) => {
          e.preventDefault(); setDrag(false);
          if (running) return;
          const list = Array.from(e.dataTransfer.files || []);
          if (list.length) onFiles(list);
        },
      },
      h('span', { className: 'ca-project-drop-glyph', 'aria-hidden': true }, h(IconUpload, { size: 21 })),
      h('span', { className: 'ca-project-drop-copy' },
        h('span', { className: 'ca-project-drop-title' }, drag ? t('chat.projectDropActive') : t('chat.projectDrop')),
        h('span', { className: 'ca-project-drop-hint' }, t('chat.projectDropHint'))),
      h('span', { className: 'ca-project-drop-arrow', 'aria-hidden': true }, h(IconArrowRight, { size: 17 }))),
      h('div', { className: 'ca-project-alt' },
        h('button', { type: 'button', className: 'ca-soft-btn', disabled: running, onClick: () => pick(dirRef) }, h(IconFolder), t('import.folder')),
        h('button', { type: 'button', className: 'ca-soft-btn', disabled: running, onClick: () => pick(codesRef) }, h(IconFile), t('import.files')),
        h('span', { className: 'ca-project-types' }, t('chat.projectTypes'))),
      h('input', { ref: zipRef, type: 'file', accept: '.zip,application/zip,application/x-zip-compressed', style: { display: 'none' }, tabIndex: -1, 'aria-hidden': true, onChange: take }),
      h('input', { ref: dirRef, type: 'file', multiple: true, style: { display: 'none' }, tabIndex: -1, 'aria-hidden': true, onChange: take }),
      h('input', { ref: codesRef, type: 'file', multiple: true, accept: '.js,.jsx,.mjs,.cjs,.ts,.tsx,.mts,.cts,.py,.java,.go,.rs,.c,.h,.cpp,.hpp,.cs,.rb,.php,.swift,.kt,.kts,.vue,.svelte,.html,.htm,.css,.scss,.less,.json,.yml,.yaml,.toml,.md,.txt', style: { display: 'none' }, tabIndex: -1, 'aria-hidden': true, onChange: take }))
    : h('div', { className: 'ca-code-shell' },
      h('div', { className: 'ca-code-chrome' },
        h('span', { className: 'ca-code-prompt', 'aria-hidden': true }, '›_'),
        h('select', {
          className: 'ca-lang-select', value: language, 'aria-label': t('snippet.languageAria'),
          onChange: (event) => setLanguage(event.target.value),
        }, CHAT_SNIPPET_LANGS.map(value => h('option', { key: value, value }, langLabels[value]))),
        h('div', { className: 'ca-code-tools' },
          h('span', { className: 'ca-samples-label' }, t('chat.samplesLabel')),
          h('button', { type: 'button', className: 'ca-code-tool', disabled: running, onClick: () => onSample(SAMPLE_JS) }, t('snippet.sampleJs')),
          h('button', { type: 'button', className: 'ca-code-tool', disabled: running, onClick: () => onSample(SAMPLE_PY) }, t('snippet.samplePy')),
          code ? h('button', { type: 'button', className: 'ca-code-tool ca-code-clear', disabled: running, onClick: onClear }, t('snippet.clear')) : null)),
      h('label', { className: 'ca-sr-only', htmlFor: 'ca-snippet-code' }, t('snippet.language')),
      h('textarea', {
        id: 'ca-snippet-code', className: 'ca-code-input', value: code, spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off',
        placeholder: t('snippet.placeholder'), 'aria-label': t('snippet.heading'), rows: 5,
        onChange: (event) => setCode(event.target.value),
        onKeyDown: (event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !running) { event.preventDefault(); onSubmit(); }
        },
      })),

  h('div', { className: 'ca-compose-foot' },
    h('div', { className: 'ca-ai-controls' },
      h(AiToggle, { t, enabled: aiEnabled, busy: running, onToggle: onToggleAi }),
      h('span', { className: 'ca-foot-divider', 'aria-hidden': true }),
      h(ModelPicker, { t, status: aiStatus, selection, disabled: running, onSelect: onSelectModel })),
    mode === 'project'
      ? h('button', { type: 'button', className: 'ca-send-btn', disabled: running, onClick: () => pick(zipRef) },
        running ? t('chat.sending') : t('chat.addProject'), h(IconFolder))
      : h('button', { type: 'button', className: 'ca-send-btn', disabled: running || !code.trim(), onClick: onSubmit },
        running ? t('chat.sending') : t('chat.send'), h(IconArrowUp, { size: 15 }))),
  h('p', { className: 'ca-compose-privacy', 'data-mode': privacy }, h(IconShield), h('span', null, privacyText)));
}

function WelcomeView({ t, aiEnabled, mode, onChoose }) {
  return h('section', { className: 'ca-welcome' },
    h('div', { className: 'ca-hero-mark', 'aria-hidden': true }, h(CodeAtlasIcon, { size: 38 })),
    h('div', { className: 'ca-hero-chip' }, h(IconSparkles, { size: 13 }), aiEnabled ? t('chat.heroEyebrowAi') : t('chat.heroEyebrowLocal')),
    h('h1', { className: 'ca-hero-title' }, t('chat.heroTitle')),
    h('p', { className: 'ca-hero-sub' }, aiEnabled ? t('chat.heroSub') : t('chat.heroSubLocal')),
    h('div', { className: 'ca-starters' },
      h('button', { type: 'button', className: 'ca-starter', 'data-active': mode === 'project' ? 'true' : undefined, onClick: () => onChoose('project') },
        h('span', { className: 'ca-starter-icon', 'aria-hidden': true }, h(IconFolder)),
        h('span', { className: 'ca-starter-copy' },
          h('span', { className: 'ca-starter-title' }, t('chat.starterProjectTitle')),
          h('span', { className: 'ca-starter-desc' }, t('chat.starterProjectDesc'))),
        h('span', { className: 'ca-starter-arrow', 'aria-hidden': true }, h(IconArrowRight))),
      h('button', { type: 'button', className: 'ca-starter', 'data-active': mode === 'snippet' ? 'true' : undefined, onClick: () => onChoose('snippet') },
        h('span', { className: 'ca-starter-icon', 'aria-hidden': true }, h(IconCode)),
        h('span', { className: 'ca-starter-copy' },
          h('span', { className: 'ca-starter-title' }, t('chat.starterSnippetTitle')),
          h('span', { className: 'ca-starter-desc' }, t('chat.starterSnippetDesc'))),
        h('span', { className: 'ca-starter-arrow', 'aria-hidden': true }, h(IconArrowRight)))));
}

function UserTurn({ t, entry }) {
  const isProject = entry.kind === 'project';
  const requestText = isProject
    ? t('chat.projectRequest', { title: entry.title || t('chat.attachmentProject') })
    : t('chat.snippetRequest');
  const chips = [];
  if (isProject) {
    if (entry.sourceLabel) chips.push({ key: 'source', icon: h(IconFolder), text: entry.sourceLabel });
    if (entry.stats) chips.push({ key: 'stats', icon: h(IconText), text: t('saved.meta.project', { files: fmtNum(entry.stats.codeFiles), lines: fmtNum(entry.stats.lines) }) });
  } else {
    chips.push({ key: 'code', icon: h(IconCode), text: t('chat.attachmentCode', { language: entry.languageLabel || entry.language || 'Code', lines: fmtNum(entry.lineCount) }) });
  }
  return h('div', { className: 'ca-turn ca-turn-user' },
    h('div', { className: 'ca-user-bubble' },
      h('span', { className: 'ca-sr-only' }, t('chat.yourRequest') + '：'),
      h('p', { className: 'ca-user-request' }, requestText),
      chips.length ? h('div', { className: 'ca-user-meta' }, chips.map(chip => h('span', { key: chip.key, className: 'ca-user-chip' }, chip.icon, h('span', null, chip.text)))) : null));
}

function AiAvatar() {
  return h('div', { className: 'ca-ai-avatar', 'aria-hidden': true }, h(AtlasGlyph, { size: 27 }));
}

function PendingThread({ t, pending, busy, aiEnabled }) {
  const label = busy === 'reading' ? t('chat.pendingReading')
    : busy === 'analyzing' || busy === 'snippet' ? (busy === 'snippet' ? t('snippet.analyzing') : t('import.analyzing'))
      : busy === 'ai' ? (pending.kind === 'project' ? t('ai.analyzingProject') : t('ai.analyzingSnippet'))
        : t('chat.sending');
  return h('div', { className: 'ca-thread' },
    h(UserTurn, { t, entry: pending }),
    h('div', { className: 'ca-turn ca-turn-ai' },
      h(AiAvatar),
      h('div', { className: 'ca-ai-column' },
        h('div', { className: 'ca-ai-byline' },
          h('span', { className: 'ca-ai-name' }, t('chat.byline')),
          h('span', { className: 'ca-ai-tag', 'data-mode': aiEnabled ? 'ai' : 'local' }, aiEnabled ? t('chat.aiTag') : t('chat.localTag')),
          aiEnabled && pending.model ? h('span', { className: 'ca-ai-model' }, pending.model) : null),
        h('div', { className: 'ca-thinking', role: 'status', 'aria-live': 'polite' },
          h('span', { className: 'ca-spinner', 'aria-hidden': true }),
          h('span', { className: 'ca-thinking-text' }, label),
          h('span', { className: 'ca-thinking-dots', 'aria-hidden': true }, h('i', { key: '1' }), h('i', { key: '2' }), h('i', { key: '3' }))))));
}

function ReportThread({ t, kind, report, save, onReset, aiStatus }) {
  const aiOn = Boolean(report.aiMeta && report.aiMeta.mode === 'ai');
  const modelLabel = aiOn ? (aiModelLabel(aiStatus, { provider: report.aiMeta.provider, model: report.aiMeta.model }) || report.aiMeta.model) : '';
  return h('div', { className: 'ca-thread' },
    h(UserTurn, { t, entry: report }),
    h('div', { className: 'ca-turn ca-turn-ai' },
      h(AiAvatar),
      h('div', { className: 'ca-ai-column' },
        h('div', { className: 'ca-ai-byline' },
          h('span', { className: 'ca-ai-name' }, t('chat.byline')),
          h('span', { className: 'ca-ai-tag', 'data-mode': aiOn ? 'ai' : 'local' }, aiOn ? t('chat.aiTag') : t('chat.localTag')),
          aiOn && modelLabel ? h('span', { className: 'ca-ai-model', title: `${report.aiMeta.provider || ''} / ${report.aiMeta.model || ''}`.trim() }, modelLabel) : null),
        h('div', { className: 'ca-answer' },
          kind === 'project'
            ? h(ProjectReportView, { report, t, save, onReset })
            : h(SnippetReportView, { report, t, save, onReset })))));
}

function ContinueDock({ t, state, status, selection, onOpen }) {
  const model = resolveAiModel(status, selection);
  const label = state === 'ready' ? (model ? aiModelLabel(status, model) : aiConnectionText(t, state)) : aiConnectionText(t, state);
  return h('div', { className: 'ca-continue', role: 'group', 'aria-label': t('chat.continue') },
    h('span', { className: 'ca-continue-lead' }, h(IconSparkles, { size: 14 }), t('chat.continue')),
    h('button', { type: 'button', className: 'ca-continue-chip', onClick: () => onOpen('project') }, h(IconFolder), t('chat.continueProject')),
    h('button', { type: 'button', className: 'ca-continue-chip', onClick: () => onOpen('snippet') }, h(IconCode), t('chat.continueSnippet')),
    h('span', { className: 'ca-continue-model', 'data-state': state, title: label },
      h('span', { className: 'ca-status-dot', 'data-state': state, 'aria-hidden': true }), h('span', { className: 'ca-continue-model-text' }, label)));
}

function HistoryDrawer({ t, saved, savedReady, onClose, onOpen, onDelete, onGoProject, onGoSnippet, closeRef }) {
  return h('div', { className: 'ca-overlay' },
    h('div', { className: 'ca-overlay-backdrop', 'aria-hidden': true, onClick: onClose }),
    h('aside', { className: 'ca-history-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('chat.historyHeading') },
      h('div', { className: 'ca-drawer-top' },
        h('span', { className: 'ca-drawer-top-brand' }, h(AtlasGlyph, { size: 25 }), h('span', null, t('chat.history'))),
        h('button', { type: 'button', ref: closeRef, className: 'ca-icon-btn', 'aria-label': t('chat.historyClose'), onClick: onClose }, h(IconClose))),
      h('div', { className: 'ca-history-scroll' },
        h(SavedPanel, { t, saved, ready: savedReady, onOpen, onDelete, onGoProject, onGoSnippet }))));
}

function CodeAtlasPage(props) {
  const t = props.t;
  const onBack = props.onBack;
  const inRightbar = Boolean(props.inRightbar);
  const [composeMode, setComposeMode] = useState('snippet');
  const [composeOpen, setComposeOpen] = useState(true);
  const [activeKind, setActiveKind] = useState(null);
  const [pending, setPending] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [project, setProject] = useState(null);
  const [snippet, setSnippet] = useState(null);
  const [saved, setSaved] = useState([]);
  const [savedReady, setSavedReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [save, setSave] = useState(null);
  const [snippetCode, setSnippetCode] = useState('');
  const [snippetLang, setSnippetLang] = useState('auto');
  const [aiEnabled, setAiEnabled] = useState(() => readAiEnabled());
  const [aiStatus, setAiStatus] = useState(null);
  const [aiSelection, setAiSelection] = useState(() => readAiModelPreference());
  const aliveRef = useRef(true);
  const aiAbortRef = useRef(null);
  const threadRef = useRef(null);
  const closeHistoryRef = useRef(null);
  const active = activeKind === 'project' ? project : activeKind === 'snippet' ? snippet : null;
  const selectedModel = resolveAiModel(aiStatus, aiSelection);
  const selectedModelName = aiModelLabel(aiStatus, selectedModel);
  const connection = aiConnectionState(aiEnabled, aiStatus);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => () => { if (aiAbortRef.current) aiAbortRef.current.abort(); }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const status = await fetchAiStatus();
      if (alive) setAiStatus(status);
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!aiSelection || !aiStatus) return;
    const choices = aiModelChoices(aiStatus);
    if (choices.length && !choices.some(item => aiModelKey(item) === aiModelKey(aiSelection))) {
      writeAiModelPreference(null);
      setAiSelection(null);
    }
  }, [aiStatus, aiSelection]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const list = await loadSavedRecords();
      if (!alive) return;
      setSaved(list);
      setSavedReady(true);
      const lastId = readLastReportId();
      if (lastId) {
        const item = list.find(x => x.id === lastId);
        if (item) {
          if (item.kind === 'project') {
            setProject(item);
            setComposeMode('project');
          } else {
            setSnippet(item);
            setSnippetCode(item.code || '');
            setSnippetLang(item.language || 'auto');
            setComposeMode('snippet');
          }
          setActiveKind(item.kind);
          setComposeOpen(false);
          setSave({ id: item.id, where: 'saved' });
        }
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!historyOpen) return undefined;
    const onKeyDown = (event) => { if (event && event.key === 'Escape') setHistoryOpen(false); };
    try { window.addEventListener('keydown', onKeyDown); } catch { /* no DOM listener in tests */ }
    return () => { try { window.removeEventListener('keydown', onKeyDown); } catch { /* ignore */ } };
  }, [historyOpen]);

  useEffect(() => {
    if (!historyOpen) return;
    const el = closeHistoryRef.current;
    if (el && typeof el.focus === 'function') {
      try { el.focus(); } catch { /* focus is an enhancement */ }
    }
  }, [historyOpen]);

  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    try {
      if (typeof el.scrollTo === 'function') el.scrollTo({ top: 0, behavior: 'smooth' });
      else el.scrollTop = 0;
    } catch { try { el.scrollTop = 0; } catch { /* ignore */ } }
  }, [activeKind, active && active.id, pending && pending.at]);

  const refreshStatus = () => {
    void fetchAiStatus().then(status => { if (aliveRef.current) setAiStatus(status); });
  };

  const adoptModel = (selection) => {
    writeAiModelPreference(selection);
    setAiSelection(selection ? { provider: selection.provider, model: selection.model } : null);
  };

  const persist = async (report) => {
    setSave({ id: report.id, where: 'saving' });
    const where = await saveReportRecord(report);
    if (!aliveRef.current) return where;
    if (where !== 'none') {
      setSaved(prev => mergeSavedRecords(prev, [report]).slice(0, MAX_SAVED_RECORDS));
      rememberLastReport(report.id);
    }
    setSave({ id: report.id, where: where === 'host' ? 'host' : where === 'browser' ? 'browser' : 'failed' });
    return where;
  };

  const stampReport = (report) => {
    const now = Date.now();
    const prev = saved.find(x => x.id === report.id);
    return { ...report, createdAt: prev ? prev.createdAt || report.createdAt : report.createdAt || now, updatedAt: now };
  };

  const toggleAi = () => {
    if (busy) return;
    const next = !aiEnabled;
    setAiEnabled(next);
    writeAiEnabled(next);
    setNotice({ kind: 'info', text: t(next ? 'ai.onToast' : 'ai.offToast') });
    if (next) refreshStatus();
  };

  const handleFiles = async (files,localOnly=false) => {
    if (busy) return;
    const selection = selectedModel;
    const modelName = !localOnly && aiEnabled && selection ? selectedModelName : '';
    const first = files && files[0];
    const guessedTitle = first && (first.webkitRelativePath ? String(first.webkitRelativePath).split('/')[0] : String(first.name || '').replace(/\.zip$/i, '')) || t('chat.attachmentProject');
    setNotice(null);
    setBusy('reading');
    setPending({
      kind: 'project', title: guessedTitle, sourceLabel: first && first.name ? String(first.name) : '',
      stats: null, model: modelName, at: Date.now(),
    });
    await new Promise(resolve => setTimeout(resolve, 30));
    try {
      const ingested = await ingestFileList(files);
      if (!aliveRef.current) return;
      setPending(prev => prev ? { ...prev, title: ingested.title, sourceLabel: ingested.sourceLabel } : prev);
      setBusy('analyzing');
      await new Promise(resolve => setTimeout(resolve, 30));
      let analysis = await analyzeInBackground({
        files: ingested.files,
        title: ingested.title,
        sourceLabel: ingested.sourceLabel,
        warnings: ingested.warnings,
      });
      setPending(prev => prev ? { ...prev, stats: { codeFiles: analysis.stats.codeFiles, lines: analysis.stats.lines } } : prev);
      if (aiEnabled&&!localOnly) {
        setBusy('ai');
        await new Promise(resolve => setTimeout(resolve, 30));
        const controller = new AbortController();
        aiAbortRef.current = controller;
        try {
          const payload = { kind: 'project', files: ingested.files, report: analysis };
          if (selection) { payload.provider = selection.provider; payload.model = selection.model; }
          const enhanced = await interpretWithAi(payload, controller.signal);
          if (!aliveRef.current) return;
          if (!enhanced || !enhanced.aiMeta || enhanced.aiMeta.mode !== 'ai') throw new Error('AI 服务没有返回可用的增强报告。');
          analysis = enhanced;
        } catch (error) {
          if (!aliveRef.current) return;
          const message = error && error.message ? error.message : String(error);
          if (error && (error.code === 'AI_MODEL_UNAVAILABLE' || error.code === 'AI_MODEL_INVALID')) {
            adoptModel(null);
            refreshStatus();
          }
          analysis = { ...analysis, aiFallback: { message, at: Date.now(), model: selection ? selection.model : '' } };
          setNotice({ kind: 'error', text: t('ai.failedFallback', { message }) });
        } finally {
          if (aiAbortRef.current === controller) aiAbortRef.current = null;
        }
      }
      const stamped = stampReport(analysis);
      setProject(stamped);
      setActiveKind('project');
      setPending(null);
      setComposeOpen(false);
      setBusy('');
      await persist(stamped);
    } catch (error) {
      if (!aliveRef.current) return;
      const message = error && error.message ? error.message : String(error);
      setNotice({ kind: 'error', text: t('import.error', { message }) });
      setPending(null);
      setComposeOpen(true);
      setBusy('');
      if(localOnly)throw error
    }
  };

  const handleSnippetAnalyze = async () => {
    if (busy) return;
    if (!snippetCode.trim()) {
      setNotice({ kind: 'error', text: t('snippet.needCode') });
      return;
    }
    const selection = selectedModel;
    const modelName = aiEnabled && selection ? selectedModelName : '';
    const codeSnapshot = snippetCode;
    const languageSnapshot = snippetLang;
    const previewLines = codeSnapshot.replace(/\r\n?/g, '\n').split('\n');
    if (previewLines.length && previewLines[previewLines.length - 1] === '') previewLines.pop();
    setNotice(null);
    setBusy('snippet');
    setPending({
      kind: 'snippet', title: '', languageLabel: snippetLanguageName(languageSnapshot, t),
      lineCount: previewLines.length, model: modelName, at: Date.now(),
    });
    await new Promise(resolve => setTimeout(resolve, 30));
    try {
      let analysis = CodeAtlas.analyzeSnippet(codeSnapshot, languageSnapshot);
      setPending(prev => prev ? { ...prev, languageLabel: analysis.languageLabel, lineCount: analysis.lineCount } : prev);
      if (aiEnabled) {
        setBusy('ai');
        await new Promise(resolve => setTimeout(resolve, 30));
        const controller = new AbortController();
        aiAbortRef.current = controller;
        try {
          const payload = { kind: 'snippet', code: codeSnapshot, language: languageSnapshot, report: analysis };
          if (selection) { payload.provider = selection.provider; payload.model = selection.model; }
          const enhanced = await interpretWithAi(payload, controller.signal);
          if (!aliveRef.current) return;
          if (!enhanced || !enhanced.aiMeta || enhanced.aiMeta.mode !== 'ai') throw new Error('AI 服务没有返回可用的逐行报告。');
          analysis = enhanced;
        } catch (error) {
          if (!aliveRef.current) return;
          const message = error && error.message ? error.message : String(error);
          if (error && (error.code === 'AI_MODEL_UNAVAILABLE' || error.code === 'AI_MODEL_INVALID')) {
            adoptModel(null);
            refreshStatus();
          }
          analysis = { ...analysis, aiFallback: { message, at: Date.now(), model: selection ? selection.model : '' } };
          setNotice({ kind: 'error', text: t('ai.failedFallback', { message }) });
        } finally {
          if (aiAbortRef.current === controller) aiAbortRef.current = null;
        }
      }
      const stamped = stampReport(analysis);
      setSnippet(stamped);
      setActiveKind('snippet');
      setPending(null);
      setComposeOpen(false);
      setBusy('');
      await persist(stamped);
    } catch (error) {
      if (!aliveRef.current) return;
      const message = error && error.message ? error.message : String(error);
      setNotice({ kind: 'error', text: t('import.error', { message }) });
      setPending(null);
      setComposeOpen(true);
      setBusy('');
    }
  };

  const openSaved = (item) => {
    setNotice(null);
    setPending(null);
    setHistoryOpen(false);
    if (item.kind === 'project') {
      setProject(item);
      setComposeMode('project');
    } else {
      setSnippet(item);
      setSnippetCode(item.code || '');
      setSnippetLang(item.language || 'auto');
      setComposeMode('snippet');
    }
    setActiveKind(item.kind);
    setComposeOpen(false);
    setSave({ id: item.id, where: 'saved' });
    rememberLastReport(item.id);
  };

  const deleteSaved = async (id) => {
    const where = await deleteReportRecord(id);
    if (!aliveRef.current) return;
    if (where === 'none') {
      setNotice({ kind: 'error', text: t('saved.deleteFailed') });
      return;
    }
    setSaved(prev => prev.filter(x => x.id !== id));
    setSave(prev => (prev && prev.id === id ? null : prev));
    if (readLastReportId() === id) rememberLastReport(null);
  };

  const resetProject = () => {
    setProject(null);
    setSave(null);
    setActiveKind(null);
    setPending(null);
    setNotice(null);
    setComposeMode('project');
    setComposeOpen(true);
    if (readLastReportId() === (project && project.id)) rememberLastReport(null);
  };

  const resetSnippet = () => {
    setSnippet(null);
    setSave(null);
    setActiveKind(null);
    setPending(null);
    setNotice(null);
    setComposeMode('snippet');
    setComposeOpen(true);
    if (readLastReportId() === (snippet && snippet.id)) rememberLastReport(null);
  };

  const chooseMode = (next) => {
    if (busy) return;
    setNotice(null);
    setComposeMode(next);
    setComposeOpen(true);
  };

  const openHistoryItem = (item) => openSaved(item);
  const leaveHistoryFor = (next) => {
    setHistoryOpen(false);
    chooseMode(next);
  };

  const showComposer = !active || composeOpen;
  const activeSave = save && active && save.id === active.id ? save : null;
  let body = null;
  if (pending) {
    body = h(PendingThread, { t, pending, busy, aiEnabled });
  } else if (active && activeKind === 'project') {
    body = h(ReportThread, { t, kind: 'project', report: active, save: activeSave, onReset: resetProject, aiStatus });
  } else if (active && activeKind === 'snippet') {
    body = h(ReportThread, { t, kind: 'snippet', report: active, save: activeSave, onReset: resetSnippet, aiStatus });
  } else {
    body = h(WelcomeView, { t, aiEnabled, mode: composeMode, onChoose: (next) => { if (!busy) setComposeMode(next); } });
  }

  return h('div', { className: 'ca-page', 'data-surface': inRightbar ? 'rightbar' : 'main' },
    h('style', null, CSS_TEXT),
    h('div', { className: 'ca-chat-shell' },
      h(ChatTopBar, {
        t, state: connection, status: aiStatus, savedCount: saved.length,
        onOpenHistory: () => setHistoryOpen(true), onBack,
      }),
      h('div', { className: 'ca-workspace' },
        !inRightbar?h(LinkInbox,{caption:'本地解读并保存报告',disabled:!!busy||!savedReady,accept:async item=>{
          const files=(item.files||[{path:item.name,text:item.text}]).map(x=>{
            const f=new File([x.text],x.path.split('/').pop(),{type:'text/plain'})
            Object.defineProperty(f,'webkitRelativePath',{value:'source/'+x.path})
            return f
          })
          if(!item.files&&!/\.(?:[cm]?[jt]sx?|py|java|go|rs|c|h|cpp|cs|rb|php|vue|swift|kt|scala|lua|dart|sql)$/i.test(item.name)){
            if(snippetCode&&!window.confirm('替换原有代码草稿？'))throw Error('保留原稿')
            setSnippetCode(item.text);setComposeMode('snippet');setComposeOpen(true);setActiveKind(null);setAiEnabled(false)
          }else await handleFiles(files,true)
        }}):null,
        h('main', { className: 'ca-main', ref: threadRef, 'aria-label': t('chat.workspaceAria') },
          notice ? h('div', { className: 'ca-notice-wrap' }, h(Notice, { notice, t, onDismiss: () => setNotice(null) })) : null,
          body),
        h('div', { className: 'ca-dock' },
          showComposer
            ? h(ChatComposer, {
              t, mode: composeMode, setMode: setComposeMode,
              code: snippetCode, setCode: setSnippetCode, language: snippetLang, setLanguage: setSnippetLang,
              busy: busy ? (busy === 'reading' || busy === 'analyzing' || busy === 'snippet' || busy === 'ai' ? busy : 'analyzing') : '',
              aiEnabled, aiStatus, selection: selectedModel, onSelectModel: adoptModel, onToggleAi: toggleAi,
              onFiles: handleFiles, onSubmit: handleSnippetAnalyze,
              onClear: () => setSnippetCode(''), onSample: (sample) => { setSnippetCode(sample); setSnippetLang('auto'); setNotice(null); },
            })
            : h(ContinueDock, {
              t, state: connection, status: aiStatus, selection: aiSelection,
              onOpen: (next) => { if (!busy) chooseMode(next); },
            })))),
    historyOpen
      ? h(HistoryDrawer, {
        t, saved, savedReady, closeRef: closeHistoryRef,
        onClose: () => setHistoryOpen(false), onOpen: openHistoryItem, onDelete: deleteSaved,
        onGoProject: () => leaveHistoryFor('project'), onGoSnippet: () => leaveHistoryFor('snippet'),
      })
      : null);
}

// ───────────────────────────── styles (theme tokens only) ─────────────────────────────

const CSS_TEXT = `
.ca-page { --ca-brand: var(--dsw-alias-brand-primary); --ca-ink: var(--dsw-alias-label-primary); --ca-muted: var(--dsw-alias-label-secondary); --ca-line: var(--dsw-alias-border-l1); --ca-line-strong: var(--dsw-alias-border-l2); --ca-card: var(--dsw-alias-bg-layer-1); --ca-soft: var(--dsw-alias-bg-layer-2); --ca-bg: var(--dsw-alias-bg-base); --ca-danger: var(--dsw-alias-state-error-primary); --ca-ok: var(--dsw-alias-state-success-primary); --ca-warn: var(--dsw-alias-state-warn-primary); --ca-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", "Courier New", monospace; flex: 1 1 auto; min-height: 0; height: 100%; overflow-y: auto; box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); scroll-behavior: smooth; }
.ca-page *, .ca-page *::before, .ca-page *::after { box-sizing: border-box; }
.ca-page button, .ca-page input, .ca-page textarea, .ca-page select { font-family: inherit; }
.ca-shell { display: flex; flex-direction: column; gap: 20px; max-width: 1040px; margin: 0 auto; padding: 26px clamp(16px, 4vw, 44px) 60px; }
html[data-platform="darwin"] .ca-shell { padding-top: calc(26px + var(--dsh-frame-top-clearance, 0px)); }
.ca-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; flex-wrap: wrap; }
.ca-head-main { min-width: 0; flex: 1 1 420px; }
.ca-eyebrow { display: inline-flex; align-items: center; gap: 7px; color: var(--ca-brand); font-size: 12px; font-weight: 650; letter-spacing: .04em; }
.ca-eyebrow-glyph { font-size: 9px; line-height: 1; }
.ca-title { margin: 8px 0 0; font-size: clamp(25px, 3vw, 31px); font-weight: 650; line-height: 1.25; letter-spacing: -.01em; }
.ca-lede { margin: 9px 0 0; max-width: 680px; color: var(--ca-muted); font-size: 13.5px; line-height: 1.8; }
.ca-head-side { display: flex; flex-direction: column; align-items: flex-end; gap: 9px; flex: none; }
.ca-privacy { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; border: 1px solid var(--ca-line); background: var(--ca-card); color: var(--ca-muted); font-size: 11.5px; line-height: 1.5; white-space: nowrap; }
.ca-tabs { display: inline-flex; align-items: center; gap: 3px; padding: 4px; border-radius: 12px; background: var(--ca-soft); border: 1px solid var(--ca-line); align-self: flex-start; max-width: 100%; overflow-x: auto; }
.ca-tab { border: 0; background: transparent; color: var(--ca-muted); font-size: 13px; font-weight: 560; padding: 8px 15px; border-radius: 9px; cursor: pointer; white-space: nowrap; transition: background .15s, color .15s; }
.ca-tab:hover { color: var(--ca-ink); }
.ca-tab[aria-selected="true"] { background: var(--ca-card); color: var(--ca-ink); box-shadow: 0 0 0 1px var(--ca-line); }
.ca-tab:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; }
.ca-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 36px; padding: 0 13px; border-radius: 10px; border: 1px solid var(--ca-line-strong); background: var(--ca-card); color: var(--ca-ink); font-size: 13px; font-weight: 560; line-height: 1.3; cursor: pointer; transition: background .15s, border-color .15s, transform .1s; }
.ca-btn:hover:not(:disabled) { background: var(--ca-soft); }
.ca-btn:active:not(:disabled) { transform: translateY(1px); }
.ca-btn:disabled { opacity: .5; cursor: not-allowed; }
.ca-btn:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; }
.ca-btn-primary { background: var(--ca-brand); border-color: var(--ca-brand); color: var(--ca-bg); }
.ca-btn-primary:hover:not(:disabled) { background: var(--ca-brand); filter: brightness(1.05); }
.ca-btn-ghost { border-color: transparent; background: transparent; color: var(--ca-muted); }
.ca-btn-ghost:hover:not(:disabled) { background: var(--ca-soft); color: var(--ca-ink); }
.ca-btn-danger { color: var(--ca-danger); border-color: var(--ca-danger); background: transparent; }
.ca-btn-wide { width: 100%; }
.ca-card { border: 1px solid var(--ca-line); background: var(--ca-card); border-radius: 16px; padding: 22px; }
.ca-copy { margin: 0; color: var(--ca-ink); font-size: 13.5px; line-height: 1.85; overflow-wrap: anywhere; }
.ca-copy-soft { color: var(--ca-muted); }
.ca-small { font-size: 12px; line-height: 1.7; }
.ca-inline-code { font-family: var(--ca-mono); font-size: .88em; background: var(--ca-soft); border: 1px solid var(--ca-line); border-radius: 5px; padding: 1px 5px; overflow-wrap: anywhere; word-break: break-word; }
.ca-import { display: flex; flex-direction: column; gap: 16px; }
.ca-import-head { display: flex; align-items: flex-start; gap: 14px; }
.ca-import-orb { flex: none; width: 48px; height: 48px; display: flex; align-items: center; justify-content: center; border-radius: 14px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-brand-primary); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1)); }
.ca-import-orb-alt { background: var(--ca-soft); color: var(--ca-ink); border-color: var(--ca-line); }
.ca-import-title { margin: 0; font-size: 19px; font-weight: 650; line-height: 1.4; }
.ca-import-head .ca-copy { margin-top: 5px; }
.ca-drop { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; width: 100%; padding: 30px 20px; border: 1.5px dashed var(--ca-line-strong); border-radius: 16px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); color: var(--ca-ink); font-size: 14px; cursor: pointer; transition: border-color .15s, background .15s; }
.ca-drop:hover:not(:disabled), .ca-drop[data-drag="true"] { border-color: var(--ca-brand); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1)); }
.ca-drop:disabled { opacity: .6; cursor: wait; }
.ca-drop:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; }
.ca-drop-glyph { color: var(--ca-brand); }
.ca-drop-title { font-size: 15px; font-weight: 600; }
.ca-drop-hint { color: var(--ca-muted); font-size: 12px; }
.ca-import-actions { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.ca-actions-sep { width: 1px; height: 20px; background: var(--ca-line); margin: 0 2px; }
.ca-privacy-inline { display: flex; align-items: flex-start; gap: 8px; color: var(--ca-muted); font-size: 12px; line-height: 1.7; padding-top: 2px; }
.ca-privacy-inline svg { margin-top: 2px; color: var(--ca-ok); }
.ca-expect { display: flex; flex-direction: column; gap: 12px; }
.ca-expect-title { margin: 0; font-size: 15px; font-weight: 620; }
.ca-expect-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 9px 20px; }
.ca-expect-item { display: flex; align-items: flex-start; gap: 9px; font-size: 12.5px; line-height: 1.65; color: var(--ca-ink); }
.ca-expect-no { flex: none; width: 20px; height: 20px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: var(--ca-soft); border: 1px solid var(--ca-line); color: var(--ca-muted); font-size: 11px; font-weight: 600; }
.ca-busy { display: flex; align-items: center; gap: 10px; padding: 11px 13px; border: 1px solid var(--ca-line); border-radius: 11px; background: var(--ca-card); color: var(--ca-ink); font-size: 12.5px; }
.ca-busy-text { flex: none; }
.ca-spinner { flex: none; width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--ca-line-strong); border-top-color: var(--ca-brand); animation: ca-spin 1s linear infinite; }
.ca-progress { flex: 1; min-width: 60px; height: 3px; border-radius: 999px; background: var(--ca-soft); overflow: hidden; }
.ca-progress::after { content: ''; display: block; width: 34%; height: 100%; background: var(--ca-brand); border-radius: 999px; animation: ca-slide 1.3s ease-in-out infinite; }
@keyframes ca-spin { to { transform: rotate(360deg); } }
@keyframes ca-slide { 0% { transform: translateX(-110%); } 100% { transform: translateX(310%); } }
@media (prefers-reduced-motion: reduce) { .ca-spinner, .ca-progress::after { animation: none; } .ca-page { scroll-behavior: auto; } }
.ca-notice { display: flex; align-items: flex-start; gap: 12px; padding: 11px 14px; border-radius: 11px; border: 1px solid var(--ca-line); font-size: 12.5px; line-height: 1.65; background: var(--ca-card); color: var(--ca-ink); }
.ca-notice[data-kind="error"] { border-color: color-mix(in srgb, var(--ca-danger) 45%, var(--ca-line)); background: color-mix(in srgb, var(--ca-danger) 7%, var(--ca-card)); color: var(--ca-danger); }
.ca-notice-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ca-notice-close { flex: none; border: 0; background: transparent; color: inherit; font-size: 17px; line-height: 1; cursor: pointer; padding: 2px 3px; border-radius: 5px; }
.ca-notice-close:focus-visible { outline: 2px solid currentColor; }
.ca-report-top-card { display: flex; flex-direction: column; gap: 14px; }
.ca-report-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; flex-wrap: wrap; }
.ca-report-title { margin: 6px 0 0; font-size: 23px; line-height: 1.35; font-weight: 650; overflow-wrap: anywhere; }
.ca-report-meta { margin-top: 6px; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: var(--ca-muted); }
.ca-report-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ca-save { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; border: 1px solid var(--ca-line); background: var(--ca-card); color: var(--ca-muted); font-size: 11.5px; line-height: 1.4; white-space: nowrap; }
.ca-save[data-kind="host"] { color: var(--ca-ok); border-color: color-mix(in srgb, var(--ca-ok) 40%, var(--ca-line)); }
.ca-save[data-kind="failed"] { color: var(--ca-danger); border-color: color-mix(in srgb, var(--ca-danger) 40%, var(--ca-line)); }
.ca-save-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.ca-headline { font-size: 15px; font-weight: 600; line-height: 1.65; }
.ca-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(112px, 1fr)); gap: 9px; }
.ca-stat { border: 1px solid var(--ca-line); border-radius: 11px; padding: 10px 12px; background: var(--ca-soft); }
.ca-stat-value { font-size: 21px; font-weight: 650; line-height: 1.3; font-variant-numeric: tabular-nums; }
.ca-stat-label { margin-top: 2px; font-size: 11.5px; color: var(--ca-muted); }
.ca-prose { display: flex; flex-direction: column; gap: 8px; }
.ca-details { border: 1px solid var(--ca-line); background: var(--ca-card); border-radius: 12px; padding: 0 16px; }
.ca-details > summary { list-style: none; display: flex; align-items: center; gap: 8px; cursor: pointer; padding: 12px 0; font-size: 13px; font-weight: 560; color: var(--ca-ink); }
.ca-details > summary::-webkit-details-marker { display: none; }
.ca-details > summary::after { content: '+'; margin-left: auto; color: var(--ca-muted); font-size: 17px; line-height: 1; }
.ca-details[open] > summary::after { content: '−'; }
.ca-details > summary:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; border-radius: 4px; }
.ca-glossary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px 22px; padding: 2px 0 15px; }
.ca-glossary-term { font-size: 12.5px; font-weight: 620; margin-bottom: 2px; }
.ca-glossary-text { font-size: 12px; line-height: 1.7; color: var(--ca-muted); }
.ca-warnings { background: color-mix(in srgb, var(--ca-warn) 5%, var(--ca-card)); }
.ca-warning-list { margin: 0 0 14px; padding-left: 18px; color: var(--ca-muted); font-size: 12px; line-height: 1.8; }
.ca-section { display: flex; flex-direction: column; gap: 12px; scroll-margin-top: 16px; }
.ca-section-head { display: flex; flex-direction: column; gap: 4px; }
.ca-section-no { color: var(--ca-brand); font-size: 11.5px; font-weight: 700; letter-spacing: .06em; }
.ca-section-title { margin: 0; font-size: 19px; line-height: 1.4; font-weight: 650; }
.ca-section-lede { margin: 2px 0 0; max-width: 860px; color: var(--ca-muted); font-size: 13px; line-height: 1.75; }
.ca-diagram-wrap { display: flex; flex-direction: column; gap: 8px; }
.ca-diagram-card { border: 1px solid var(--ca-line); background: var(--ca-card); border-radius: 16px; padding: 12px; overflow-x: auto; }
.ca-diagram { display: block; width: 100%; min-width: 660px; height: auto; }
.ca-diagram-caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 18px; color: var(--ca-muted); font-size: 11.5px; line-height: 1.6; }
.ca-diagram-col { fill: var(--ca-muted); font-size: 12px; font-weight: 600; }
.ca-diagram-node { cursor: pointer; outline: none; }
.ca-node-rect { fill: var(--ca-soft); stroke: var(--ca-line-strong); stroke-width: 1.4; transition: fill .15s, stroke .15s; }
.ca-diagram-node[data-kind="entry"] .ca-node-rect { fill: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-1)); stroke: var(--ca-brand); stroke-width: 1.8; }
.ca-diagram-node:hover .ca-node-rect, .ca-diagram-node:focus-visible .ca-node-rect { stroke: var(--ca-brand); stroke-width: 2.2; }
.ca-diagram-node[data-picked="true"] .ca-node-rect { stroke: var(--ca-brand); stroke-width: 2.6; }
.ca-node-title { fill: var(--ca-ink); font-size: 14px; font-weight: 600; }
.ca-node-sub { fill: var(--ca-muted); font-size: 11.5px; }
.ca-diagram-edge { fill: none; stroke: var(--ca-line-strong); stroke-width: 1.5; opacity: .85; transition: stroke .15s, opacity .15s; }
.ca-diagram-edge:hover { stroke: var(--ca-brand); opacity: 1; }
.ca-arrow-head { fill: var(--ca-line-strong); }
.ca-toolbar { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.ca-searchwrap { position: relative; flex: 1 1 260px; display: flex; align-items: center; gap: 6px; }
.ca-input { width: 100%; font-size: 13px; color: var(--ca-ink); background: var(--ca-card); border: 1px solid var(--ca-line-strong); border-radius: 10px; padding: 9px 12px; outline: none; line-height: 1.5; }
.ca-input::placeholder { color: var(--ca-muted); opacity: .85; }
.ca-input:focus { border-color: var(--ca-brand); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.ca-search-clear { flex: none; min-height: 30px; }
.ca-resultline { display: flex; justify-content: space-between; align-items: center; gap: 8px 14px; flex-wrap: wrap; color: var(--ca-muted); font-size: 12px; }
.ca-filter-note { color: var(--ca-brand); font-weight: 560; }
.ca-list { display: flex; flex-direction: column; gap: 10px; }
.ca-module { border: 1px solid var(--ca-line); background: var(--ca-card); border-radius: 14px; padding: 15px 17px; display: flex; flex-direction: column; gap: 8px; }
.ca-module-head { display: flex; align-items: center; gap: 7px 9px; flex-wrap: wrap; }
.ca-role { flex: none; font-size: 11px; line-height: 1.5; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--ca-line); background: var(--ca-soft); color: var(--ca-muted); white-space: nowrap; }
.ca-role[data-entry="true"] { color: var(--ca-brand); border-color: var(--ca-brand); }
.ca-path { font-family: var(--ca-mono); font-size: 12.5px; font-weight: 600; color: var(--ca-ink); overflow-wrap: anywhere; }
.ca-module-lines { margin-left: auto; flex: none; font-size: 11.5px; color: var(--ca-muted); white-space: nowrap; }
.ca-module-summary { font-size: 12.5px; line-height: 1.8; }
.ca-relations { display: flex; flex-direction: column; gap: 6px; }
.ca-rel-row { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 6px; font-size: 11.5px; color: var(--ca-muted); }
.ca-rel-label { flex: none; font-weight: 600; color: var(--ca-muted); }
.ca-linkchip { display: inline-block; max-width: 100%; padding: 2px 7px; border-radius: 7px; border: 1px solid var(--ca-line); background: var(--ca-soft); color: var(--ca-ink); font-family: var(--ca-mono); font-size: 11px; line-height: 1.6; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
button.ca-linkchip:hover { border-color: var(--ca-brand); color: var(--ca-brand); }
button.ca-linkchip:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; }
.ca-linkchip-static { cursor: default; }
.ca-details-inline { border-top: 1px dashed var(--ca-line); padding-top: 8px; }
.ca-details-inline > summary { cursor: pointer; font-size: 12px; font-weight: 560; color: var(--ca-muted); line-height: 1.6; }
.ca-details-inline > summary:hover { color: var(--ca-ink); }
.ca-details-inline > summary:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; }
.ca-fn-list { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.ca-fn-item { padding-left: 11px; border-left: 2px solid var(--ca-line); }
.ca-fn-name { font-family: var(--ca-mono); font-size: 12px; font-weight: 600; color: var(--ca-ink); overflow-wrap: anywhere; }
.ca-fn-line { margin-left: 7px; font-size: 11px; color: var(--ca-muted); white-space: nowrap; }
.ca-fn-summary { margin-top: 2px; color: var(--ca-muted); font-size: 12px; line-height: 1.7; }
.ca-classes { margin-top: 10px; }
.ca-class-summary { margin: 5px 0 0; color: var(--ca-muted); font-size: 12px; line-height: 1.7; }
.ca-empty { display: flex; flex-direction: column; gap: 12px; }
.ca-empty-small { border: 1px dashed var(--ca-line-strong); border-radius: 12px; padding: 18px; color: var(--ca-muted); font-size: 12.5px; line-height: 1.7; }
.ca-empty-title { margin: 0; font-size: 18px; }
.ca-empty-actions { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 4px; }
.ca-fn-card { display: flex; flex-direction: column; gap: 9px; }
.ca-fn-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.ca-fn-signature { font-family: var(--ca-mono); font-size: 13.5px; font-weight: 600; color: var(--ca-ink); overflow-wrap: anywhere; }
.ca-fn-loc { margin-top: 3px; color: var(--ca-muted); font-size: 11.5px; font-family: var(--ca-mono); overflow-wrap: anywhere; }
.ca-badges { display: flex; gap: 5px; flex-wrap: wrap; flex: none; }
.ca-badge { display: inline-block; font-size: 10.5px; line-height: 1.5; padding: 2px 7px; border-radius: 999px; border: 1px solid var(--ca-line); background: var(--ca-soft); color: var(--ca-muted); white-space: nowrap; }
.ca-why { margin: 0; color: var(--ca-muted); font-size: 12px; line-height: 1.7; }
.ca-code-block { margin: 8px 0 0; padding: 13px 14px; border-radius: 10px; border: 1px solid var(--ca-line); background: var(--ca-soft); color: var(--ca-ink); overflow: auto; max-height: 360px; font-family: var(--ca-mono); font-size: 12px; line-height: 1.7; white-space: pre; tab-size: 2; }
.ca-path-card { display: flex; flex-direction: column; gap: 9px; }
.ca-path-head { display: flex; align-items: flex-start; gap: 8px; flex-wrap: wrap; }
.ca-path-title { font-family: var(--ca-mono); font-size: 12.5px; font-weight: 600; color: var(--ca-ink); overflow-wrap: anywhere; }
.ca-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 9px; }
.ca-step { display: flex; align-items: flex-start; gap: 9px; }
.ca-step-no { flex: none; width: 22px; height: 22px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--ca-line); background: var(--ca-soft); color: var(--ca-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.ca-step-body { min-width: 0; flex: 1; }
.ca-step-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 7px; }
.ca-step-name { font-family: var(--ca-mono); font-size: 12px; font-weight: 600; color: var(--ca-ink); overflow-wrap: anywhere; }
.ca-step-meta { font-family: var(--ca-mono); font-size: 11px; color: var(--ca-muted); overflow-wrap: anywhere; }
.ca-step-summary { margin: 2px 0 0; color: var(--ca-muted); font-size: 12px; line-height: 1.65; }
.ca-path-explain { margin-top: 2px; }
.ca-intent { display: flex; flex-direction: column; gap: 8px; }
.ca-intent-head { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.ca-intent-title { margin: 0; font-size: 14px; font-weight: 620; }
.ca-conf-high { color: var(--ca-ok); border-color: color-mix(in srgb, var(--ca-ok) 40%, var(--ca-line)); }
.ca-conf-medium { color: var(--ca-warn); border-color: color-mix(in srgb, var(--ca-warn) 40%, var(--ca-line)); }
.ca-intent-evidence { padding-top: 2px; }
.ca-snippet-editor { display: flex; flex-direction: column; gap: 11px; }
.ca-field-label { margin-top: 2px; font-size: 12px; font-weight: 560; color: var(--ca-muted); }
.ca-snippet-controls { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ca-select { min-height: 34px; padding: 0 11px; border-radius: 9px; border: 1px solid var(--ca-line-strong); background: var(--ca-card); color: var(--ca-ink); font-size: 12.5px; }
.ca-select:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; }
.ca-textarea { min-height: 250px; resize: vertical; font-family: var(--ca-mono); font-size: 12.5px; line-height: 1.7; white-space: pre; tab-size: 2; overflow: auto; }
.ca-snippet-actions { margin-top: 1px; }
.ca-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.ca-points { border: 1px solid var(--ca-line); border-radius: 11px; padding: 12px 14px; background: var(--ca-soft); }
.ca-points-title { font-size: 12px; font-weight: 620; margin-bottom: 5px; }
.ca-points-list { margin: 0; padding-left: 18px; color: var(--ca-muted); font-size: 12px; line-height: 1.8; }
.ca-lines { border: 1px solid var(--ca-line); border-radius: 14px; background: var(--ca-card); overflow: hidden; }
.ca-line { display: grid; grid-template-columns: 46px minmax(0, 1fr); border-top: 1px solid var(--ca-line); }
.ca-line:first-child { border-top: 0; }
.ca-line[data-blank="true"] { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent); }
.ca-line-no { padding: 10px 7px 10px 9px; text-align: right; font-family: var(--ca-mono); font-size: 11px; line-height: 1.75; color: var(--ca-muted); user-select: none; font-variant-numeric: tabular-nums; }
.ca-line-main { padding: 9px 14px 10px 2px; min-width: 0; }
.ca-line-code { margin: 0; font-family: var(--ca-mono); font-size: 12px; line-height: 1.7; color: var(--ca-ink); white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
.ca-line[data-blank="true"] .ca-line-code { color: var(--ca-muted); font-family: inherit; font-style: italic; font-size: 11.5px; }
.ca-line-explain { margin: 5px 0 0; display: flex; align-items: flex-start; gap: 6px; color: var(--ca-muted); font-size: 12px; line-height: 1.7; overflow-wrap: anywhere; }
.ca-say { flex: none; margin-top: 3px; padding: 0 5px; border-radius: 4px; border: 1px solid var(--ca-line); background: var(--ca-soft); color: var(--ca-muted); font-size: 10px; line-height: 1.6; font-weight: 600; }
.ca-saved-count { align-self: flex-start; color: var(--ca-muted); font-size: 12px; margin-top: -4px; }
.ca-saved-item { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; border: 1px solid var(--ca-line); background: var(--ca-card); border-radius: 14px; padding: 13px 15px; }
.ca-saved-kind { flex: none; padding: 4px 9px; border-radius: 8px; border: 1px solid var(--ca-line); background: var(--ca-soft); color: var(--ca-muted); font-size: 11px; }
.ca-saved-main { flex: 1 1 220px; min-width: 0; }
.ca-saved-title { margin: 0; font-size: 14px; font-weight: 620; line-height: 1.45; overflow-wrap: anywhere; }
.ca-saved-meta { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 2px 12px; color: var(--ca-muted); font-size: 11.5px; }
.ca-saved-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.ca-saved-confirm { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--ca-ink); font-size: 12px; }
.ca-footer { border-top: 1px solid var(--ca-line); padding-top: 14px; display: flex; flex-direction: column; gap: 4px; }
.ca-footer-line { margin: 0; color: var(--ca-muted); font-size: 11.5px; line-height: 1.7; }
@media (max-width: 720px) {
  .ca-shell { padding-left: 14px; padding-right: 14px; gap: 16px; }
  .ca-card { padding: 16px; border-radius: 14px; }
  .ca-head-side { align-items: flex-start; flex-direction: row; flex-wrap: wrap; }
  .ca-title { font-size: 25px; }
  .ca-stats { grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); }
  .ca-actions-sep { display: none; }
  .ca-module-lines { margin-left: 0; }
  .ca-line { grid-template-columns: 36px minmax(0, 1fr); }
  .ca-line-main { padding-right: 9px; }
}
/* The same page also opens as a tab inside the right sidebar; keep it compact there. */
.ca-page[data-surface="rightbar"] .ca-shell { max-width: none; padding: 20px 16px 44px; gap: 16px; }
.ca-page[data-surface="rightbar"] .ca-head { gap: 10px; }
.ca-page[data-surface="rightbar"] .ca-head-main { flex-basis: 100%; }
.ca-page[data-surface="rightbar"] .ca-head-side { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; width: 100%; }
.ca-page[data-surface="rightbar"] .ca-title { margin-top: 5px; font-size: 24px; }
.ca-page[data-surface="rightbar"] .ca-lede { margin-top: 6px; font-size: 12.5px; line-height: 1.7; }
.ca-page[data-surface="rightbar"] .ca-card { padding: 16px; border-radius: 14px; }
.ca-page[data-surface="rightbar"] .ca-copy { font-size: 13px; line-height: 1.75; }
.ca-page[data-surface="rightbar"] .ca-import-head { gap: 11px; }
.ca-page[data-surface="rightbar"] .ca-import-orb { width: 40px; height: 40px; border-radius: 12px; }
.ca-page[data-surface="rightbar"] .ca-import-title { font-size: 17px; }
.ca-page[data-surface="rightbar"] .ca-expect-list { grid-template-columns: 1fr; }
.ca-page[data-surface="rightbar"] .ca-ai-bar { padding: 11px 12px; }
.ca-page[data-surface="rightbar"] .ca-ai-layers { grid-template-columns: 1fr; }
.ca-page[data-surface="rightbar"] .ca-ai-page { padding: 14px 14px 14px 16px; }

/* AI mode: one honest, visible switch; Zread-style blueprint and wiki pages. */
.ca-ai-bar { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 1px solid var(--ca-line); border-radius: 14px; background: var(--ca-soft); }
.ca-ai-bar[data-on="true"] { border-color: color-mix(in srgb, var(--ca-brand) 36%, var(--ca-line)); background: color-mix(in srgb, var(--ca-brand) 7%, var(--ca-card)); }
.ca-ai-bar-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ca-ai-switch { display: inline-flex; align-items: center; gap: 8px; border: 0; background: transparent; color: var(--ca-ink); font-size: 13px; font-weight: 620; padding: 3px; cursor: pointer; border-radius: 8px; }
.ca-ai-switch:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; }
.ca-ai-switch:disabled { opacity: .55; cursor: wait; }
.ca-ai-switch-track { position: relative; display: inline-block; width: 34px; height: 19px; border-radius: 999px; background: var(--ca-line-strong); transition: background .15s; }
.ca-ai-switch[aria-checked="true"] .ca-ai-switch-track { background: var(--ca-brand); }
.ca-ai-switch-thumb { position: absolute; top: 2px; left: 2px; width: 15px; height: 15px; border-radius: 50%; background: var(--ca-card); transition: transform .15s; }
.ca-ai-switch[aria-checked="true"] .ca-ai-switch-thumb { transform: translateX(15px); }
.ca-ai-state-pill { padding: 3px 8px; border-radius: 999px; border: 1px solid var(--ca-line); background: var(--ca-card); color: var(--ca-muted); font-size: 11px; line-height: 1.5; }
.ca-ai-bar[data-on="true"] .ca-ai-state-pill { color: var(--ca-brand); border-color: color-mix(in srgb, var(--ca-brand) 36%, var(--ca-line)); }
.ca-ai-status { font-size: 11.5px; color: var(--ca-muted); overflow-wrap: anywhere; }
.ca-ai-bar-desc { margin: 0; font-size: 12px; line-height: 1.7; color: var(--ca-muted); }
.ca-ai-disclosure { display: flex; align-items: flex-start; gap: 9px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--ca-brand) 30%, var(--ca-line)); border-radius: 11px; background: color-mix(in srgb, var(--ca-brand) 6%, var(--ca-card)); }
.ca-ai-mini-tag { flex: none; padding: 2px 7px; border-radius: 6px; background: var(--ca-brand); color: var(--ca-bg); font-size: 10px; font-weight: 670; letter-spacing: .03em; line-height: 1.7; }
.ca-ai-disclosure-body { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ca-ai-disclosure-text, .ca-ai-coverage, .ca-ai-warning { margin: 0; font-size: 11.5px; line-height: 1.7; color: var(--ca-muted); overflow-wrap: anywhere; }
.ca-ai-warning { color: var(--ca-warn); }
.ca-ai-subhead { margin: 0 0 8px; font-size: 13px; font-weight: 640; }
.ca-ai-blueprint { display: flex; flex-direction: column; gap: 12px; }
.ca-ai-layers { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
.ca-ai-layer { display: flex; flex-direction: column; gap: 6px; padding: 14px; }
.ca-ai-layer-name { margin: 0; font-size: 14px; font-weight: 640; }
.ca-ai-layer-role { font-size: 12.5px; line-height: 1.75; }
.ca-ai-trail { display: flex; flex-direction: column; gap: 2px; }
.ca-ai-trail-title { margin-bottom: 6px; }
.ca-ai-trail-list { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 7px; }
.ca-ai-trail-list li { font-size: 12px; line-height: 1.7; color: var(--ca-muted); }
.ca-ai-trail-why { margin-left: 6px; overflow-wrap: anywhere; }
.ca-ai-pages { display: flex; flex-direction: column; gap: 12px; }
.ca-ai-page { display: flex; flex-direction: column; gap: 11px; border-left: 3px solid var(--ca-brand); padding-left: 18px; }
.ca-ai-page-head { display: flex; align-items: baseline; gap: 9px; }
.ca-ai-page-no { flex: none; color: var(--ca-brand); font-size: 11px; font-weight: 700; letter-spacing: .06em; }
.ca-ai-page-title { margin: 0; font-size: 17px; line-height: 1.45; font-weight: 650; }
.ca-ai-page-summary { font-size: 13.5px; font-weight: 570; color: var(--ca-ink); }
.ca-ai-page-section { display: flex; flex-direction: column; gap: 4px; }
.ca-ai-page-heading { margin: 0; font-size: 13.5px; font-weight: 640; color: var(--ca-ink); }
.ca-ai-page-evidence { padding-top: 8px; border-top: 1px solid var(--ca-line); }

/* ── Conversation workspace: a calm, dialog-first surface built only from theme tokens. ── */
.ca-page {
  position: relative;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
  background:
    radial-gradient(900px 440px at 86% -8%, color-mix(in srgb, var(--ca-brand) 12%, transparent), transparent 68%),
    radial-gradient(760px 400px at 3% 108%, color-mix(in srgb, var(--ca-brand) 6%, transparent), transparent 72%),
    var(--ca-bg);
}
.ca-chat-shell { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; max-width: 1040px; margin: 0 auto; padding: 0 clamp(12px, 3vw, 28px); }
html[data-platform="darwin"] .ca-top { padding-top: calc(12px + var(--dsh-frame-top-clearance, 0px)); min-height: calc(64px + var(--dsh-frame-top-clearance, 0px)); }
.ca-top { display: flex; align-items: center; gap: 12px; flex: none; min-height: 64px; padding: 12px 2px 10px; }
.ca-brand { display: inline-flex; align-items: center; gap: 9px; min-width: 0; }
.ca-brand-glyph { display: inline-flex; flex: none; line-height: 0; }
.ca-brand-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.ca-brand-name { color: var(--ca-ink); font-size: 15px; font-weight: 680; line-height: 1.25; letter-spacing: -.015em; white-space: nowrap; }
.ca-brand-sub { color: var(--ca-muted); font-size: 10.5px; line-height: 1.35; letter-spacing: .02em; white-space: nowrap; }
.ca-top-actions { display: flex; align-items: center; gap: 6px; min-width: 0; margin-left: auto; }
.ca-top-status { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px; border: 1px solid transparent; border-radius: 999px; color: var(--ca-muted); font-size: 11px; font-weight: 570; line-height: 1; white-space: nowrap; transition: color .18s, background .18s, border-color .18s; }
.ca-top-status[data-state="ready"] { color: color-mix(in srgb, var(--ca-ok) 82%, var(--ca-ink)); background: color-mix(in srgb, var(--ca-ok) 8%, transparent); border-color: color-mix(in srgb, var(--ca-ok) 17%, transparent); }
.ca-top-status[data-state="loading"] { color: var(--ca-brand); background: color-mix(in srgb, var(--ca-brand) 6%, transparent); border-color: color-mix(in srgb, var(--ca-brand) 16%, transparent); }
.ca-top-status[data-state="unavailable"] { color: var(--ca-danger); background: color-mix(in srgb, var(--ca-danger) 6%, transparent); border-color: color-mix(in srgb, var(--ca-danger) 16%, transparent); }
.ca-top-status[data-state="local"] { background: var(--ca-soft); border-color: var(--ca-line); }
.ca-status-dot { display: inline-block; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--ca-muted); }
.ca-status-dot[data-state="ready"] { background: var(--ca-ok); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ca-ok) 14%, transparent); }
.ca-status-dot[data-state="loading"] { background: var(--ca-brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ca-brand) 13%, transparent); animation: ca-pulse 1.4s ease-in-out infinite; }
.ca-status-dot[data-state="unavailable"] { background: var(--ca-danger); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ca-danger) 12%, transparent); }
.ca-status-dot[data-state="local"] { background: var(--ca-muted); }
.ca-top-btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 34px; padding: 0 10px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--ca-muted); font-size: 12px; font-weight: 570; line-height: 1; white-space: nowrap; cursor: pointer; transition: color .15s, background .15s, border-color .15s; }
.ca-top-btn:hover { background: var(--ca-soft); color: var(--ca-ink); }
.ca-top-btn[aria-haspopup="dialog"] { background: var(--ca-card); border-color: var(--ca-line); color: var(--ca-ink); }
.ca-top-btn[aria-haspopup="dialog"]:hover { border-color: var(--ca-line-strong); background: var(--ca-soft); }
.ca-top-btn-back { padding: 0 8px; }
.ca-history-badge { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--ca-soft); color: var(--ca-muted); font-size: 10px; font-weight: 660; line-height: 1; font-variant-numeric: tabular-nums; }
.ca-top-btn:focus-visible, .ca-top-btn:focus-visible, .ca-icon-btn:focus-visible, .ca-starter:focus-visible, .ca-mode-tab:focus-visible,
.ca-project-drop:focus-visible, .ca-soft-btn:focus-visible, .ca-code-tool:focus-visible, .ca-ai-toggle:focus-visible,
.ca-send-btn:focus-visible, .ca-continue-chip:focus-visible, .ca-history-open:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 2px; }
.ca-workspace { display: flex; flex: 1; flex-direction: column; min-height: 0; }
.ca-main { flex: 1; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 8px 3px 16px; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--ca-line-strong) transparent; }
.ca-notice-wrap { width: 100%; max-width: 860px; margin: 0 auto 12px; }
.ca-notice-wrap .ca-notice { padding: 10px 12px; border-radius: 14px; background: var(--ca-card); box-shadow: 0 4px 14px color-mix(in srgb, var(--ca-bg) 28%, transparent); }

/* Welcome: a quiet invitation with two starter choices. */
.ca-welcome { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100%; padding: 12px 6px 18px; text-align: center; }
.ca-hero-mark { position: relative; display: grid; place-items: center; flex: none; width: 76px; height: 76px; margin-bottom: 18px; border: 1px solid color-mix(in srgb, var(--ca-brand) 26%, var(--ca-line)); border-radius: 24px; background: linear-gradient(145deg, color-mix(in srgb, var(--ca-brand) 21%, var(--ca-card)), color-mix(in srgb, var(--ca-brand) 4%, var(--ca-card))); color: var(--ca-brand); box-shadow: 0 16px 38px color-mix(in srgb, var(--ca-brand) 16%, transparent), inset 0 1px 0 color-mix(in srgb, var(--ca-bg) 60%, transparent); }
.ca-hero-mark::before { content: ''; position: absolute; top: 5px; right: 5px; width: 11px; height: 11px; border: 2px solid var(--ca-card); border-radius: 50%; background: var(--ca-warn); }
.ca-hero-mark::after { content: ''; position: absolute; bottom: 10px; left: -4px; width: 8px; height: 8px; border-radius: 50%; background: var(--ca-brand); opacity: .38; }
.ca-hero-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border: 1px solid color-mix(in srgb, var(--ca-brand) 24%, var(--ca-line)); border-radius: 999px; background: color-mix(in srgb, var(--ca-brand) 7%, var(--ca-card)); color: var(--ca-brand); font-size: 11px; font-weight: 620; line-height: 1.5; letter-spacing: .02em; }
.ca-hero-title { max-width: 620px; margin: 12px 0 0; color: var(--ca-ink); font-size: clamp(28px, 4vw, 38px); font-weight: 690; line-height: 1.3; letter-spacing: -.035em; text-wrap: balance; }
.ca-hero-sub { max-width: 590px; margin: 12px 0 0; color: var(--ca-muted); font-size: 13px; line-height: 1.85; text-wrap: balance; }
.ca-starters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px; width: min(620px, 100%); margin-top: 24px; text-align: left; }
.ca-starter { appearance: none; display: flex; align-items: center; gap: 11px; min-width: 0; padding: 12px 13px; border: 1px solid var(--ca-line); border-radius: 16px; background: var(--ca-card); color: var(--ca-ink); text-align: left; cursor: pointer; box-shadow: 0 3px 12px color-mix(in srgb, var(--ca-bg) 22%, transparent); transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease, background .16s ease; }
.ca-starter:hover, .ca-starter[data-active="true"] { border-color: color-mix(in srgb, var(--ca-brand) 42%, var(--ca-line)); background: color-mix(in srgb, var(--ca-brand) 5%, var(--ca-card)); box-shadow: 0 7px 20px color-mix(in srgb, var(--ca-brand) 12%, transparent); transform: translateY(-1px); }
.ca-starter-icon { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 11px; background: color-mix(in srgb, var(--ca-brand) 10%, var(--ca-soft)); color: var(--ca-brand); }
.ca-starter-copy { display: flex; flex: 1; flex-direction: column; gap: 2px; min-width: 0; }
.ca-starter-title { color: var(--ca-ink); font-size: 13px; font-weight: 650; line-height: 1.45; }
.ca-starter-desc { color: var(--ca-muted); font-size: 11.3px; line-height: 1.55; }
.ca-starter-arrow { display: inline-flex; flex: none; color: var(--ca-muted); transition: transform .16s, color .16s; }
.ca-starter:hover .ca-starter-arrow { color: var(--ca-brand); transform: translateX(2px); }

/* The dialog box: one surface for attachments, code, model choice and the AI switch. */
.ca-dock { flex: none; padding: 4px clamp(0px, 1vw, 8px) 14px; }
.ca-composer { display: flex; flex-direction: column; gap: 11px; width: 100%; max-width: 860px; margin: 0 auto; padding: 14px 16px 12px; border: 1px solid var(--ca-line-strong); border-radius: 24px; background: var(--ca-card); box-shadow: 0 16px 42px color-mix(in srgb, var(--ca-bg) 38%, transparent), 0 2px 8px color-mix(in srgb, var(--ca-bg) 18%, transparent); transition: border-color .18s ease, box-shadow .18s ease; }
.ca-composer:focus-within { border-color: color-mix(in srgb, var(--ca-brand) 48%, var(--ca-line-strong)); box-shadow: 0 16px 42px color-mix(in srgb, var(--ca-bg) 38%, transparent), 0 0 0 3px color-mix(in srgb, var(--ca-brand) 11%, transparent); }
.ca-compose-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.ca-mode-switch { display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: 11px; background: var(--ca-soft); }
.ca-mode-tab { appearance: none; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 11px; border: 0; border-radius: 8px; background: transparent; color: var(--ca-muted); font-size: 11.8px; font-weight: 600; line-height: 1; white-space: nowrap; cursor: pointer; transition: color .15s, background .15s, box-shadow .15s; }
.ca-mode-tab svg { width: 14px; height: 14px; opacity: .8; }
.ca-mode-tab:hover:not(:disabled) { color: var(--ca-ink); }
.ca-mode-tab[aria-selected="true"] { background: var(--ca-card); color: var(--ca-ink); box-shadow: 0 1px 4px color-mix(in srgb, var(--ca-bg) 28%, transparent), 0 0 0 1px color-mix(in srgb, var(--ca-line) 72%, transparent); }
.ca-mode-tab[aria-selected="true"] svg { color: var(--ca-brand); opacity: 1; }
.ca-mode-tab:disabled { opacity: .55; cursor: wait; }
.ca-compose-hint { padding-right: 2px; color: var(--ca-muted); font-size: 11px; line-height: 1.5; }
.ca-project-drop { appearance: none; display: flex; align-items: center; gap: 12px; width: 100%; padding: 15px; border: 1.5px dashed color-mix(in srgb, var(--ca-brand) 36%, var(--ca-line-strong)); border-radius: 16px; background: color-mix(in srgb, var(--ca-brand) 4%, var(--ca-soft)); color: var(--ca-ink); text-align: left; cursor: pointer; transition: border-color .16s, background .16s; }
.ca-project-drop:hover:not(:disabled), .ca-project-drop[data-drag="true"] { border-color: var(--ca-brand); background: color-mix(in srgb, var(--ca-brand) 9%, var(--ca-soft)); }
.ca-project-drop:disabled { opacity: .6; cursor: wait; }
.ca-project-drop-glyph { display: grid; place-items: center; flex: none; width: 39px; height: 39px; border: 1px solid color-mix(in srgb, var(--ca-brand) 22%, var(--ca-line)); border-radius: 12px; background: var(--ca-card); color: var(--ca-brand); }
.ca-project-drop-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ca-project-drop-title { color: var(--ca-ink); font-size: 13.2px; font-weight: 620; line-height: 1.5; }
.ca-project-drop-hint { color: var(--ca-muted); font-size: 11.2px; line-height: 1.55; }
.ca-project-drop-arrow { display: inline-flex; flex: none; margin-left: auto; color: var(--ca-brand); opacity: .8; transition: transform .16s; }
.ca-project-drop:hover .ca-project-drop-arrow { transform: translateX(2px); }
.ca-project-alt { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; padding: 0 2px; }
.ca-soft-btn { appearance: none; display: inline-flex; align-items: center; gap: 5px; height: 29px; padding: 0 9px; border: 1px solid var(--ca-line); border-radius: 8px; background: transparent; color: var(--ca-muted); font-size: 11.2px; font-weight: 570; line-height: 1; white-space: nowrap; cursor: pointer; transition: color .15s, background .15s, border-color .15s; }
.ca-soft-btn:hover:not(:disabled) { border-color: var(--ca-line-strong); background: var(--ca-soft); color: var(--ca-ink); }
.ca-soft-btn:disabled { opacity: .5; cursor: wait; }
.ca-project-types { margin-left: auto; color: var(--ca-muted); font-size: 10.6px; line-height: 1.55; }
.ca-code-shell { overflow: hidden; border: 1px solid var(--ca-line); border-radius: 16px; background: color-mix(in srgb, var(--ca-soft) 47%, var(--ca-card)); transition: border-color .16s, box-shadow .16s; }
.ca-code-shell:focus-within { border-color: color-mix(in srgb, var(--ca-brand) 44%, var(--ca-line)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ca-brand) 9%, transparent); }
.ca-code-chrome { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-height: 38px; padding: 4px 8px 4px 11px; border-bottom: 1px solid color-mix(in srgb, var(--ca-line) 78%, transparent); background: color-mix(in srgb, var(--ca-soft) 68%, transparent); }
.ca-code-prompt { color: var(--ca-brand); font-family: var(--ca-mono); font-size: 11px; font-weight: 700; letter-spacing: -.09em; user-select: none; }
.ca-lang-select { height: 27px; padding: 0 5px; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--ca-ink); font-size: 11.2px; font-weight: 630; cursor: pointer; outline: none; }
.ca-lang-select:hover { border-color: var(--ca-line); background: var(--ca-card); }
.ca-lang-select:focus-visible { outline: 2px solid var(--ca-brand); outline-offset: 1px; }
.ca-code-tools { display: flex; align-items: center; justify-content: flex-end; gap: 2px; flex-wrap: wrap; margin-left: auto; }
.ca-samples-label { margin-right: 2px; color: var(--ca-muted); font-size: 10.4px; line-height: 1.5; }
.ca-code-tool { appearance: none; padding: 4px 7px; border: 0; border-radius: 6px; background: transparent; color: var(--ca-muted); font-size: 10.7px; font-weight: 570; line-height: 1.5; white-space: nowrap; cursor: pointer; transition: color .15s, background .15s; }
.ca-code-tool:hover:not(:disabled) { background: color-mix(in srgb, var(--ca-brand) 8%, transparent); color: var(--ca-brand); }
.ca-code-tool:disabled { opacity: .5; cursor: wait; }
.ca-code-tool.ca-code-clear { color: var(--ca-danger); }
.ca-code-tool.ca-code-clear:hover:not(:disabled) { background: color-mix(in srgb, var(--ca-danger) 9%, transparent); color: var(--ca-danger); }
.ca-code-input { display: block; width: 100%; min-height: 132px; max-height: 280px; margin: 0; padding: 12px 14px; resize: vertical; border: 0; outline: 0; background: transparent; color: var(--ca-ink); font-family: var(--ca-mono); font-size: 12.2px; line-height: 1.7; tab-size: 2; white-space: pre; overflow: auto; }
.ca-code-input::placeholder { color: var(--ca-muted); opacity: .72; }
.ca-compose-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 1px; }
.ca-ai-controls { display: flex; flex: 1 1 auto; align-items: center; gap: 7px; flex-wrap: wrap; min-width: 0; }
.ca-ai-toggle { appearance: none; display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 9px 0 5px; border: 1px solid color-mix(in srgb, var(--ca-brand) 25%, var(--ca-line)); border-radius: 999px; background: color-mix(in srgb, var(--ca-brand) 7%, var(--ca-card)); color: var(--ca-ink); font-size: 11.8px; font-weight: 630; line-height: 1; white-space: nowrap; cursor: pointer; transition: background .16s, border-color .16s, color .16s; }
.ca-ai-toggle[aria-checked="false"] { border-color: var(--ca-line); background: var(--ca-soft); color: var(--ca-muted); }
.ca-ai-toggle:disabled { opacity: .55; cursor: wait; }
.ca-ai-toggle-icon { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border-radius: 50%; background: var(--ca-brand); color: var(--ca-bg); transition: background .16s, color .16s; }
.ca-ai-toggle[aria-checked="false"] .ca-ai-toggle-icon { background: color-mix(in srgb, var(--ca-muted) 28%, var(--ca-soft)); color: var(--ca-muted); }
.ca-ai-mini-track { position: relative; display: inline-block; flex: none; width: 27px; height: 16px; border-radius: 999px; background: var(--ca-brand); transition: background .16s; }
.ca-ai-toggle[aria-checked="false"] .ca-ai-mini-track { background: var(--ca-line-strong); }
.ca-ai-mini-thumb { position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--ca-card); box-shadow: 0 1px 3px color-mix(in srgb, var(--ca-bg) 30%, transparent); transition: transform .16s ease; }
.ca-ai-toggle[aria-checked="true"] .ca-ai-mini-thumb { transform: translateX(11px); }
.ca-foot-divider { width: 1px; height: 18px; margin: 0 1px; background: var(--ca-line); }
.ca-model-picker { position: relative; display: inline-flex; align-items: center; gap: 5px; min-width: 0; height: 34px; max-width: min(100%, 320px); padding: 0 8px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--ca-muted); font-size: 11.3px; line-height: 1.4; white-space: nowrap; transition: border-color .15s, background .15s; }
.ca-model-picker:hover, .ca-model-picker:focus-within { border-color: var(--ca-line); background: var(--ca-soft); }
.ca-model-picker-glyph { display: inline-flex; flex: none; color: var(--ca-brand); opacity: .86; }
.ca-model-select { appearance: none; -webkit-appearance: none; min-width: 0; max-width: 248px; padding: 0 15px 0 0; border: 0; outline: 0; background: transparent; color: var(--ca-ink); font-size: 11.8px; font-weight: 610; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; cursor: pointer; }
.ca-model-select:disabled { opacity: .55; cursor: wait; }
.ca-model-chevron { position: absolute; top: 50%; right: 6px; display: inline-flex; color: var(--ca-muted); pointer-events: none; transform: translateY(-50%); }
.ca-model-placeholder { gap: 6px; cursor: default; color: var(--ca-muted); }
.ca-model-placeholder .ca-mini-spinner { flex: none; width: 12px; height: 12px; border: 1.5px solid var(--ca-line-strong); border-top-color: var(--ca-brand); border-radius: 50%; animation: ca-spin 1s linear infinite; }
.ca-send-btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 7px; flex: none; min-height: 36px; padding: 0 11px 0 15px; border: 1px solid var(--ca-brand); border-radius: 12px; background: var(--ca-brand); color: var(--ca-bg); font-size: 12.2px; font-weight: 650; line-height: 1; white-space: nowrap; cursor: pointer; box-shadow: 0 5px 14px color-mix(in srgb, var(--ca-brand) 23%, transparent); transition: filter .15s, transform .12s, box-shadow .15s, opacity .15s; }
.ca-send-btn:hover:not(:disabled) { filter: brightness(1.06); box-shadow: 0 7px 18px color-mix(in srgb, var(--ca-brand) 30%, transparent); transform: translateY(-1px); }
.ca-send-btn:active:not(:disabled) { transform: translateY(0); }
.ca-send-btn:disabled { opacity: .43; cursor: not-allowed; box-shadow: none; }
.ca-compose-privacy { display: flex; align-items: flex-start; gap: 6px; margin: 0; padding: 0 3px; color: var(--ca-muted); font-size: 10.6px; line-height: 1.65; }
.ca-compose-privacy svg { flex: none; margin-top: 1px; color: var(--ca-ok); }
.ca-compose-privacy[data-mode="unavailable"] svg { color: var(--ca-warn); }
.ca-compose-privacy[data-mode="local"] svg { color: var(--ca-muted); }

/* The dock after an answer stays chat-like and invites another reading. */
.ca-continue { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; width: 100%; max-width: 880px; margin: 0 auto; padding: 7px 9px; border: 1px solid var(--ca-line); border-radius: 18px; background: color-mix(in srgb, var(--ca-card) 94%, transparent); box-shadow: 0 8px 26px color-mix(in srgb, var(--ca-bg) 24%, transparent); }
.ca-continue-lead { display: inline-flex; align-items: center; gap: 5px; padding: 0 4px 0 5px; color: var(--ca-brand); font-size: 11.4px; font-weight: 640; white-space: nowrap; }
.ca-continue-chip { appearance: none; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border: 1px solid transparent; border-radius: 9px; background: var(--ca-soft); color: var(--ca-ink); font-size: 11.5px; font-weight: 580; line-height: 1; white-space: nowrap; cursor: pointer; transition: color .15s, background .15s, border-color .15s; }
.ca-continue-chip svg { width: 14px; height: 14px; }
.ca-continue-chip:hover { border-color: color-mix(in srgb, var(--ca-brand) 28%, var(--ca-line)); background: color-mix(in srgb, var(--ca-brand) 8%, var(--ca-soft)); color: var(--ca-brand); }
.ca-continue-model { display: inline-flex; align-items: center; gap: 6px; min-width: 0; margin-left: auto; padding: 0 6px 0 4px; color: var(--ca-muted); font-size: 10.8px; font-weight: 560; white-space: nowrap; }
.ca-continue-model-text { max-width: 160px; overflow: hidden; text-overflow: ellipsis; }

/* Conversation turns and the report as the assistant's answer. */
.ca-thread { display: flex; flex-direction: column; gap: 20px; width: 100%; max-width: 880px; margin: 0 auto; padding: 5px 1px 16px; }
.ca-turn-user { display: flex; justify-content: flex-end; padding-left: clamp(22px, 14%, 110px); }
.ca-user-bubble { max-width: 100%; min-width: 0; padding: 11px 15px 12px; border: 1px solid color-mix(in srgb, var(--ca-brand) 24%, var(--ca-line)); border-radius: 19px 19px 6px 19px; background: color-mix(in srgb, var(--ca-brand) 8%, var(--ca-card)); box-shadow: 0 3px 12px color-mix(in srgb, var(--ca-bg) 18%, transparent); }
.ca-user-request { margin: 0; color: var(--ca-ink); font-size: 13px; font-weight: 590; line-height: 1.65; overflow-wrap: anywhere; }
.ca-user-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
.ca-user-chip { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; padding: 2px 7px; border: 1px solid color-mix(in srgb, var(--ca-brand) 14%, var(--ca-line)); border-radius: 6px; background: color-mix(in srgb, var(--ca-card) 76%, transparent); color: var(--ca-muted); font-size: 10.4px; line-height: 1.55; overflow-wrap: anywhere; }
.ca-user-chip svg { flex: none; width: 12px; height: 12px; opacity: .8; }
.ca-turn-ai { display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 11px; align-items: start; }
.ca-ai-avatar { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 11px; line-height: 0; box-shadow: 0 4px 12px color-mix(in srgb, var(--ca-brand) 19%, transparent); }
.ca-ai-avatar svg { display: block; width: 32px; height: 32px; }
.ca-ai-column { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.ca-ai-byline { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; min-height: 28px; color: var(--ca-muted); font-size: 11px; line-height: 1.4; }
.ca-ai-name { color: var(--ca-ink); font-size: 12.3px; font-weight: 660; letter-spacing: -.005em; }
.ca-ai-tag { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 6px; background: color-mix(in srgb, var(--ca-brand) 10%, var(--ca-soft)); color: var(--ca-brand); font-size: 10px; font-weight: 660; line-height: 1; letter-spacing: .02em; white-space: nowrap; }
.ca-ai-tag[data-mode="local"] { background: var(--ca-soft); color: var(--ca-muted); }
.ca-ai-model { max-width: 100%; color: var(--ca-muted); font-size: 10.8px; overflow-wrap: anywhere; }
.ca-thinking { display: inline-flex; align-items: center; gap: 9px; width: fit-content; max-width: 100%; padding: 11px 13px; border: 1px solid var(--ca-line); border-radius: 14px; background: var(--ca-card); color: var(--ca-muted); font-size: 12px; line-height: 1.65; box-shadow: 0 4px 16px color-mix(in srgb, var(--ca-bg) 18%, transparent); }
.ca-thinking .ca-spinner { flex: none; width: 15px; height: 15px; }
.ca-thinking-text { min-width: 0; overflow-wrap: anywhere; }
.ca-thinking-dots { display: inline-flex; gap: 3px; flex: none; margin-left: auto; }
.ca-thinking-dots i { width: 4px; height: 4px; border-radius: 50%; background: var(--ca-brand); opacity: .3; animation: ca-bounce 1.15s ease-in-out infinite; }
.ca-thinking-dots i:nth-child(2) { animation-delay: .15s; }
.ca-thinking-dots i:nth-child(3) { animation-delay: .3s; }
.ca-answer { display: flex; flex-direction: column; gap: 24px; min-width: 0; }
.ca-answer .ca-card { border-radius: 15px; border-color: var(--ca-line); box-shadow: 0 3px 12px color-mix(in srgb, var(--ca-bg) 15%, transparent); }
.ca-answer .ca-report-top-card { gap: 15px; padding: 21px 22px 22px; border-color: color-mix(in srgb, var(--ca-brand) 17%, var(--ca-line)); border-radius: 20px; background: linear-gradient(155deg, color-mix(in srgb, var(--ca-brand) 5%, var(--ca-card)), var(--ca-card) 48%); box-shadow: 0 10px 32px color-mix(in srgb, var(--ca-bg) 25%, transparent); }
.ca-answer .ca-eyebrow { font-size: 11px; font-weight: 650; letter-spacing: .07em; }
.ca-answer .ca-report-title { margin-top: 7px; color: var(--ca-ink); font-size: 24px; font-weight: 680; line-height: 1.4; letter-spacing: -.02em; }
.ca-answer .ca-report-meta { gap: 3px 11px; margin-top: 5px; font-size: 11.3px; }
.ca-answer .ca-report-actions { gap: 7px; }
.ca-answer .ca-report-actions .ca-btn { min-height: 32px; padding: 0 11px; border-radius: 10px; font-size: 11.8px; }
.ca-answer .ca-save { padding: 5px 9px; font-size: 10.6px; }
.ca-answer .ca-headline { color: var(--ca-ink); font-size: 15.5px; font-weight: 610; line-height: 1.75; letter-spacing: -.005em; }
.ca-answer .ca-copy { font-size: 13.2px; line-height: 1.85; }
.ca-answer .ca-stats { grid-template-columns: repeat(auto-fit, minmax(102px, 1fr)); gap: 8px; }
.ca-answer .ca-stat { padding: 11px 12px; border-radius: 13px; border-color: var(--ca-line); background: color-mix(in srgb, var(--ca-soft) 72%, var(--ca-card)); }
.ca-answer .ca-stat-value { font-size: 22px; font-weight: 680; line-height: 1.3; letter-spacing: -.02em; }
.ca-answer .ca-stat-label { margin-top: 1px; font-size: 11px; }
.ca-answer .ca-section { gap: 13px; scroll-margin-top: 18px; }
.ca-answer .ca-section-no { display: inline-block; font-size: 10.5px; letter-spacing: .12em; }
.ca-answer .ca-section-title { color: var(--ca-ink); font-size: 20px; font-weight: 660; line-height: 1.4; letter-spacing: -.015em; }
.ca-answer .ca-section-lede { font-size: 12.6px; line-height: 1.8; }
.ca-answer .ca-module { border-radius: 14px; box-shadow: 0 3px 12px color-mix(in srgb, var(--ca-bg) 13%, transparent); }
.ca-answer .ca-details { border-radius: 15px; }
.ca-answer .ca-diagram-card { border-radius: 16px; }
.ca-answer .ca-lines { border-radius: 15px; box-shadow: 0 3px 12px color-mix(in srgb, var(--ca-bg) 13%, transparent); }
.ca-answer .ca-ai-disclosure { border-radius: 12px; }
.ca-answer .ca-points { border-radius: 12px; }

/* History drawer. */
.ca-overlay { position: absolute; inset: 0; z-index: 40; display: flex; justify-content: flex-end; }
.ca-overlay-backdrop { position: absolute; inset: 0; background: color-mix(in srgb, var(--ca-bg) 70%, transparent); backdrop-filter: blur(2px); animation: ca-fade-in .16s ease-out; }
.ca-history-drawer { position: relative; z-index: 1; display: flex; flex-direction: column; width: min(430px, 100%); height: 100%; border-left: 1px solid var(--ca-line); background: var(--ca-card); box-shadow: -16px 0 44px color-mix(in srgb, var(--ca-bg) 42%, transparent); animation: ca-drawer-in .22s cubic-bezier(.2, .8, .2, 1); }
.ca-drawer-top { display: flex; align-items: center; justify-content: space-between; flex: none; padding: 15px 18px 13px; border-bottom: 1px solid color-mix(in srgb, var(--ca-line) 72%, transparent); }
.ca-drawer-top-brand { display: inline-flex; align-items: center; gap: 8px; color: var(--ca-ink); font-size: 12px; font-weight: 650; letter-spacing: .01em; }
.ca-icon-btn { appearance: none; display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--ca-muted); cursor: pointer; transition: color .15s, background .15s; }
.ca-icon-btn:hover { background: var(--ca-soft); color: var(--ca-ink); }
.ca-history-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 20px 18px 24px; scrollbar-width: thin; scrollbar-color: var(--ca-line-strong) transparent; }
.ca-history-intro { display: flex; align-items: flex-start; gap: 11px; margin-bottom: 16px; }
.ca-history-intro-icon { display: grid; place-items: center; flex: none; width: 38px; height: 38px; border-radius: 12px; background: color-mix(in srgb, var(--ca-brand) 10%, var(--ca-soft)); color: var(--ca-brand); }
.ca-history-eyebrow { color: var(--ca-brand); font-size: 9.8px; font-weight: 680; line-height: 1.4; letter-spacing: .12em; text-transform: uppercase; }
.ca-history-title { margin: 3px 0 0; color: var(--ca-ink); font-size: 21px; font-weight: 680; line-height: 1.3; letter-spacing: -.02em; }
.ca-history-lede { margin: 6px 0 0; color: var(--ca-muted); font-size: 12px; line-height: 1.75; }
.ca-history-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 2px; color: var(--ca-muted); font-size: 10.8px; line-height: 1.6; }
.ca-history-count { font-weight: 620; }
.ca-history-local { display: inline-flex; align-items: center; gap: 4px; }
.ca-history-local svg { width: 13px; height: 13px; color: var(--ca-ok); }
.ca-history-list { display: flex; flex-direction: column; gap: 9px; margin-top: 11px; }
.ca-history-list .ca-saved-item { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px; border-color: var(--ca-line); border-radius: 15px; background: color-mix(in srgb, var(--ca-soft) 29%, var(--ca-card)); transition: border-color .15s, box-shadow .15s; }
.ca-history-list .ca-saved-item:hover { border-color: color-mix(in srgb, var(--ca-brand) 27%, var(--ca-line)); box-shadow: 0 5px 15px color-mix(in srgb, var(--ca-bg) 27%, transparent); }
.ca-history-list .ca-saved-kind { display: inline-flex; align-items: center; flex: none; height: 22px; padding: 0 8px; border: 1px solid color-mix(in srgb, var(--ca-brand) 16%, var(--ca-line)); border-radius: 7px; background: color-mix(in srgb, var(--ca-brand) 8%, var(--ca-soft)); color: var(--ca-brand); font-size: 10px; font-weight: 650; line-height: 1; }
.ca-history-list .ca-saved-main { flex: 1 1 160px; min-width: 0; }
.ca-history-list .ca-saved-title { display: -webkit-box; margin: 0; overflow: hidden; color: var(--ca-ink); font-size: 13px; font-weight: 630; line-height: 1.5; overflow-wrap: anywhere; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.ca-history-list .ca-saved-meta { gap: 2px 9px; margin-top: 3px; color: var(--ca-muted); font-size: 10.5px; line-height: 1.55; }
.ca-history-list .ca-saved-actions { display: flex; align-items: center; gap: 3px; flex-wrap: wrap; margin-left: auto; }
.ca-history-open { appearance: none; display: inline-flex; align-items: center; justify-content: center; min-height: 30px; height: 30px; padding: 0 11px; border: 1px solid color-mix(in srgb, var(--ca-brand) 27%, var(--ca-line)); border-radius: 9px; background: color-mix(in srgb, var(--ca-brand) 8%, var(--ca-card)); color: var(--ca-brand); font-size: 11.2px; font-weight: 620; line-height: 1; white-space: nowrap; cursor: pointer; transition: background .15s, border-color .15s; }
.ca-history-open:hover { border-color: color-mix(in srgb, var(--ca-brand) 45%, var(--ca-line)); background: color-mix(in srgb, var(--ca-brand) 14%, var(--ca-card)); }
.ca-history-list .ca-saved-actions .ca-btn-ghost { min-height: 30px; padding: 0 8px; border-radius: 8px; font-size: 11px; }
.ca-saved-confirm { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; width: 100%; padding-top: 8px; border-top: 1px dashed var(--ca-line); color: var(--ca-ink); font-size: 11px; line-height: 1.6; }
.ca-saved-confirm .ca-btn { min-height: 28px; padding: 0 9px; border-radius: 8px; font-size: 10.8px; }
.ca-history-note { margin: 16px 2px 0; color: var(--ca-muted); font-size: 10.4px; line-height: 1.75; opacity: .9; }
.ca-history-state { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 34px 8px 24px; text-align: center; }
.ca-history-state .ca-busy { width: 100%; }
.ca-history-state-icon { display: grid; place-items: center; width: 50px; height: 50px; margin-bottom: 2px; border-radius: 16px; background: var(--ca-soft); color: var(--ca-muted); }
.ca-history-state-title { margin: 0; color: var(--ca-ink); font-size: 20px; font-weight: 660; line-height: 1.4; }
.ca-history-state-copy { max-width: 290px; margin: 0; color: var(--ca-muted); font-size: 12px; line-height: 1.8; }
.ca-history-state-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 7px; margin-top: 4px; }

@keyframes ca-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
@keyframes ca-bounce { 0%, 60%, 100% { transform: translateY(0); opacity: .28; } 30% { transform: translateY(-3px); opacity: .9; } }
@keyframes ca-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes ca-drawer-in { from { opacity: .5; transform: translateX(24px); } to { opacity: 1; transform: translateX(0); } }

@media (max-width: 620px) {
  .ca-chat-shell { padding: 0 12px; }
  .ca-top { gap: 6px; min-height: 58px; padding: 10px 0 8px; }
  .ca-brand-sub { display: none; }
  .ca-top-status { padding: 0 8px; font-size: 10.4px; }
  .ca-top-btn { padding: 0 8px; }
  .ca-top-btn-label { display: none; }
  .ca-top-btn[aria-haspopup="dialog"] { padding: 0 7px; }
  .ca-welcome { padding-top: 6px; }
  .ca-hero-mark { width: 64px; height: 64px; margin-bottom: 14px; border-radius: 20px; }
  .ca-hero-title { font-size: 27px; }
  .ca-hero-sub { font-size: 12.4px; line-height: 1.8; }
  .ca-starters { grid-template-columns: 1fr; gap: 8px; margin-top: 18px; }
  .ca-starter { padding: 10px 11px; }
  .ca-dock { padding: 4px 0 10px; }
  .ca-composer { gap: 10px; padding: 12px 12px 10px; border-radius: 21px; }
  .ca-compose-hint { display: none; }
  .ca-code-input { min-height: 116px; }
  .ca-project-types { width: 100%; margin-left: 0; }
  .ca-send-btn { min-height: 34px; padding: 0 10px 0 13px; font-size: 11.6px; }
  .ca-compose-privacy { font-size: 10.3px; }
  .ca-turn-ai { grid-template-columns: 27px minmax(0, 1fr); gap: 8px; }
  .ca-ai-avatar { width: 27px; height: 27px; border-radius: 9px; }
  .ca-ai-avatar svg { width: 27px; height: 27px; }
  .ca-user-bubble { padding: 10px 12px 11px; border-radius: 17px 17px 5px 17px; }
  .ca-answer .ca-report-top-card { padding: 17px 15px 18px; border-radius: 18px; }
  .ca-answer .ca-report-title { font-size: 21px; }
  .ca-answer .ca-card { padding: 15px; border-radius: 14px; }
  .ca-answer .ca-section-title { font-size: 18px; }
  .ca-continue { gap: 5px; padding: 7px 8px; border-radius: 16px; }
  .ca-continue-model { margin-left: 4px; }
  .ca-history-scroll { padding-left: 14px; padding-right: 14px; }
}
@media (max-width: 390px) {
  .ca-top-status { padding: 0 7px; gap: 0; }
  .ca-top-status-text { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .ca-starter, .ca-send-btn, .ca-ai-mini-thumb, .ca-history-drawer, .ca-overlay-backdrop, .ca-thinking-dots i, .ca-status-dot[data-state="loading"] { animation: none; transition: none; }
}

/* The right sidebar gets the same dialog design at its own width. */
.ca-page[data-surface="rightbar"] .ca-chat-shell { max-width: none; padding: 0 14px; }
.ca-page[data-surface="rightbar"] .ca-top { gap: 6px; min-height: 58px; padding: 10px 0 8px; }
.ca-page[data-surface="rightbar"] .ca-brand-sub { display: none; }
.ca-page[data-surface="rightbar"] .ca-top-status { padding: 0 8px; font-size: 10.4px; }
.ca-page[data-surface="rightbar"] .ca-top-btn { padding: 0 7px; }
.ca-page[data-surface="rightbar"] .ca-top-btn-label { display: none; }
.ca-page[data-surface="rightbar"] .ca-compose-hint { display: none; }
.ca-page[data-surface="rightbar"] .ca-hero-mark { width: 62px; height: 62px; margin-bottom: 14px; border-radius: 20px; }
.ca-page[data-surface="rightbar"] .ca-hero-title { font-size: 26px; }
.ca-page[data-surface="rightbar"] .ca-hero-sub { font-size: 12px; line-height: 1.75; }
.ca-page[data-surface="rightbar"] .ca-starters { grid-template-columns: 1fr; gap: 8px; margin-top: 17px; }
.ca-page[data-surface="rightbar"] .ca-starter { padding: 10px 11px; }
.ca-page[data-surface="rightbar"] .ca-dock { padding: 4px 0 10px; }
.ca-page[data-surface="rightbar"] .ca-composer { gap: 10px; padding: 12px 12px 10px; border-radius: 21px; }
.ca-page[data-surface="rightbar"] .ca-code-input { min-height: 112px; }
.ca-page[data-surface="rightbar"] .ca-project-types { width: 100%; margin-left: 0; }
.ca-page[data-surface="rightbar"] .ca-compose-privacy { font-size: 10.3px; }
.ca-page[data-surface="rightbar"] .ca-turn-ai { grid-template-columns: 27px minmax(0, 1fr); gap: 8px; }
.ca-page[data-surface="rightbar"] .ca-ai-avatar { width: 27px; height: 27px; border-radius: 9px; }
.ca-page[data-surface="rightbar"] .ca-ai-avatar svg { width: 27px; height: 27px; }
.ca-page[data-surface="rightbar"] .ca-answer .ca-card { padding: 15px; border-radius: 14px; }
.ca-page[data-surface="rightbar"] .ca-answer .ca-report-top-card { padding: 16px 15px 17px; border-radius: 18px; }
.ca-page[data-surface="rightbar"] .ca-answer .ca-report-title { font-size: 20px; }
.ca-page[data-surface="rightbar"] .ca-answer .ca-section-title { font-size: 18px; }
.ca-page[data-surface="rightbar"] .ca-continue { gap: 5px; padding: 7px 8px; border-radius: 16px; }
.ca-page[data-surface="rightbar"] .ca-continue-model { margin-left: 4px; }
.ca-page[data-surface="rightbar"] .ca-history-drawer { width: 100%; border-left: 0; }
.ca-page[data-surface="rightbar"] .ca-history-scroll { padding: 16px 14px 22px; }

.ca-page{container:atlas / inline-size;background:var(--dsw-alias-bg-base);font-size:13px}
.ca-page .ca-chat-shell{max-width:1120px;padding-inline:clamp(16px,4cqi,44px)}
.ca-page .ca-top{padding:22px 0 14px;flex-wrap:wrap;gap:10px}
.ca-page .ca-brand-glyph,.ca-page .ca-hero-mark,.ca-page .ca-hero-chip{display:none}
.ca-page .ca-brand-name{font-size:20px;font-weight:600;line-height:28px}
.ca-page .ca-brand-sub{font-size:12px;letter-spacing:0}
.ca-page .ca-top-btn,.ca-page .ca-top-status{height:32px;border-radius:8px;font-size:12px;box-shadow:none}
.ca-page .ca-welcome{align-items:flex-start;width:min(100%,760px);margin:auto;text-align:left;padding:16px 0}
.ca-page .ca-hero-title{font-size:20px;font-weight:600;letter-spacing:0;line-height:28px;margin:0}
.ca-page .ca-hero-sub{font-size:13px;margin:6px 0 0;line-height:1.7}
.ca-page .ca-starters{width:100%;margin-top:18px;gap:14px}
.ca-page .ca-starter,.ca-page .ca-starter[data-active="true"]{padding:16px;border-radius:12px;box-shadow:none;transform:none;background:var(--dsw-alias-bg-base)}
.ca-page .ca-starter[data-active="true"]{border-color:var(--ca-brand);background:color-mix(in srgb,var(--ca-brand) 5%,var(--dsw-alias-bg-base))}
.ca-page .ca-starter:hover{background:var(--dsw-alias-bg-layer-1);transform:none}
.ca-page .ca-composer{max-width:760px;border-radius:16px;box-shadow:none;padding:14px}
.ca-page .ca-dock{padding:4px 0 16px}
.ca-page .ca-code-shell,.ca-page .ca-project-drop{border-radius:10px}
.ca-page .ca-history-drawer{border-radius:14px}
@container atlas (max-width:630px){.ca-page .ca-starters{grid-template-columns:minmax(0,1fr);gap:8px}.ca-page .ca-top{padding-top:14px}.ca-page .ca-top-actions{flex-wrap:wrap;gap:6px}.ca-page .ca-starter{min-width:0}.ca-page .ca-compose-foot{flex-wrap:wrap}.ca-page .ca-compose-hint{display:none}}

/* Panel rhythm uses DSH theme tokens throughout. */
.ca-page {
  --panel-line:var(--dsw-alias-border-l1);
  --panel-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 3.5%,var(--dsw-alias-bg-base));
  --panel-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-base));
  --panel-muted:var(--dsw-alias-label-secondary);
  --panel-pad:clamp(14px,2.3cqi,22px);
  font-variant-numeric:tabular-nums;
}
.ca-page .panel-utils{display:inline-flex;align-items:center;gap:1px;flex:none;padding:2px;border-radius:10px;background:var(--panel-soft)}
.ca-page .panel-utils>button{background:transparent!important;border-radius:8px!important}
.ca-page .panel-utils>button:hover{color:var(--dsw-alias-label-primary)!important;background:var(--panel-hover)!important}
.ca-page .panel-health{width:min(448px,92vw)!important;max-height:85dvh;overflow:auto;line-height:1.55;overflow-wrap:anywhere;font-size:13px}
.ca-page .panel-health::backdrop{background:color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent)}
.ca-page .panel-health>div:first-child{padding-bottom:10px}
.ca-page .panel-health>div[aria-live] p:first-child{background:var(--panel-soft);padding:9px 12px;border-radius:8px}
.ca-page .panel-health details{padding-block:8px}
.ca-page .panel-health button:not(:disabled):hover{background:var(--panel-hover)!important}
.ca-page .panel-health input{max-width:100%;min-width:0}
.ca-page :where(h1,h2,h3){text-wrap:balance;overflow-wrap:anywhere}
.ca-page :where(button,input,textarea,select,a,summary):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ca-page :where(input[type=text],input[type=password],input[type=search],textarea,select):enabled:hover{border-color:var(--dsw-alias-border-l2)}
.ca-page :where(input,textarea,select){accent-color:var(--dsw-alias-label-primary)}
.ca-page summary::marker{color:var(--panel-muted);font-size:.85em}
@media (prefers-reduced-motion:no-preference){
  .ca-page :where(button,a,input,textarea,select,summary){transition:background-color .14s,border-color .14s,box-shadow .14s,color .14s}
}
.ca-page .ca-top-actions{gap:8px}
.ca-page .ca-welcome{padding:clamp(14px,4cqi,32px) 0}
.ca-page .ca-hero-title{font-size:18px}
.ca-page .ca-starters{gap:12px;margin-top:16px}
.ca-page .ca-starter{border:1px solid var(--panel-line);border-radius:12px;align-items:center}
.ca-page .ca-starter[data-active=true]{border-color:var(--dsw-alias-border-l2);background:var(--panel-soft);box-shadow:inset 0 0 0 .5px var(--dsw-alias-label-secondary)}
.ca-page .ca-starter-icon{border-radius:10px;width:36px;height:36px}
.ca-page .ca-starter[data-active=true] .ca-starter-icon{background:var(--dsw-alias-bg-base)}
.ca-page .ca-starter-desc{font-size:12px;line-height:1.55}
.ca-page .ca-composer{padding:16px;border-radius:14px}
.ca-page .ca-code-chrome{background:var(--panel-soft);border-bottom:1px solid var(--panel-line);padding:8px 12px}
.ca-page .ca-code-shell textarea{line-height:1.75;tab-size:2}
.ca-page .ca-mode-tab{border-radius:7px;font-size:12.5px}
.ca-page .ca-dock{padding-bottom:20px}
@container atlas (max-width:540px){.ca-page .ca-starter,.ca-page .ca-composer{padding:12px}.ca-page .ca-top-actions{flex-wrap:wrap}}

`;

// On load, move any old browser-stored analyses and tombstones to the Host.
// This also removes the legacy keys after a successful migration.
void loadSavedRecords().catch(() => {});

export function createClientPlugin() {
  return {
    inject: ['slots', 'locale', 'layout', 'sidebarRight', 'sidebarRightTabs'],
    apply(ctx) {
        registerLinks(ctx)
      const t = ctx.locale.bind(NS);
      ctx.effect(() => ctx.locale.register(NS, DICT), 'code-atlas: dictionaries');
      ctx.effect(() => () => clearLegacyBrowserKeys(), 'code-atlas: clear legacy browser data on unload');
      const Page = (props) => h(CodeAtlasPage, Object.assign({}, props, { onBack: () => ctx.layout.selectPanel(null) }));
      const RightbarPage = (props) => {
        const tabInfo = typeof props.useTabInfo === 'function' ? props.useTabInfo() : null;
        const leaveRightbar = () => {
          const tabId = tabInfo && tabInfo.tab && tabInfo.tab.id;
          if (tabId && ctx.sidebarRight && typeof ctx.sidebarRight.hide === 'function') {
            // layout.closeRightbar only reports geometry; the sidebar controller owns collapse.
            ctx.sidebarRight.hide(tabId);
          }
        };
        return h(CodeAtlasPage, Object.assign({}, props, { inRightbar: true, onBack: leaveRightbar }));
      };
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: PANEL_ID, locale: NS,
      }, Page));
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id: PANEL_ID, order: 7, label: () => t('entry.label'), locale: NS,
      }, CodeAtlasIcon));
      // The right-sidebar guide (the screen shown when the sidebar is opened
      // from the chat box) is built from registered tab-type guide entries.
      // Registering a real page type gives the card a native tab body to open,
      // rather than only drawing a decorative launcher button.
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: RIGHTBAR_TYPE_ID,
        kind: PANEL_ID,
        priority: 'extension',
        title: () => t('entry.label'),
        guide: [{
          id: 'open',
          order: 25,
          title: () => t('entry.label'),
          description: () => t('rightbar.description'),
          icon: CodeAtlasIcon,
        }],
      }), 'code-atlas: right sidebar guide entry');
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab', key: RIGHTBAR_TYPE_ID, locale: NS,
      }, RightbarPage));
    },
  };
}

export const __clientTest = {
  DICT, NS, PANEL_ID, RIGHTBAR_TYPE_ID, CSS_TEXT, SAMPLE_JS, SAMPLE_PY,
  RichText, fmtNum, fmtDate, fnDisplayName, fnSignature,
  CodeAtlasPage, LegacyCodeAtlasPage, ProjectReportView, ProjectImport, SnippetEditor, SnippetReportView, SavedPanel,
  OverviewDiagram, ModuleCard, CodeAtlasIcon, createClientPlugin,
  ChatComposer, ModelPicker, ChatTopBar, HistoryDrawer, ContinueDock, ReportThread, WelcomeView,
  aiModelChoices, resolveAiModel, aiConnectionState, parseAiModelKey, aiModelKey,
  AiModeBar, AiBriefing, AiReportNote, readAiEnabled, writeAiEnabled, fetchAiStatus, interpretWithAi,
  ingestFileList, readZipArchive, loadSavedRecords, saveReportRecord, deleteReportRecord,
  mergeSavedRecords, readLocalSaved, readLastReportId, rememberLastReport,
};
