function activityController(lightTheme) {
  // Rounded English word counts in thousands. The Journey to the West baseline follows the reference UI.
  const books = [
    ['西游记', 780000], ['战争与和平', 575], ['简·爱', 186], ['傲慢与偏见', 122],
    ['呼啸山庄', 117], ['白鲸', 210], ['远大前程', 185], ['双城记', 136],
    ['小妇人', 186], ['名利场', 303], ['了不起的盖茨比', 48], ['爱玛', 160],
    ['大卫·科波菲尔', 356], ['纯真年代', 102], ['米德尔马契', 318], ['劝导', 83]
  ];
  let index = Math.floor(Math.random()*books.length);
  function mount(surface, composer) {
    const [book, length] = books[index];
    index = (index+1+Math.floor(Math.random()*(books.length-1)))%books.length;
    const perBook = length>1000 ? length : length*1000/0.75;
    const zh = /^zh\b/i.test(document.documentElement.lang || navigator.language);
    const t = (cn,en)=>zh?cn:en;
    const host = document.createElement('section');
    host.dataset.axolotlUsage = '';
    host.setAttribute('aria-label',t('本机 Codex 使用情况','Local Codex usage'));
    const root = host.attachShadow({mode:'open'});
    root.innerHTML = `
      <style>
        :host{position:absolute;z-index:2;font:11px/1.4 system-ui;color:#abb0bd;--tile:#30343c;--ink:#e0e5eb;--base:#20242c;--off:#353942}
        :host(.light){--icon:#596675;--base:#f3f4f7;--tile:#e9ebf0;--ink:#232733;--off:#dce1e9;color:#606a78}
        header{display:flex;align-items:center;gap:9px;margin:0 2px 11px;color:var(--ink);font:550 17px/1.4 system-ui;letter-spacing:-.3px}
        header svg{flex:none;width:19px;height:19px;color:inherit}
        header span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        article{padding:12px 14px 14px;border-radius:12px;background:var(--base);font-variant-numeric:tabular-nums}
        nav,footer,.row{display:flex;align-items:center;justify-content:space-between}
        button{border:0;background:none;color:inherit;font:inherit;cursor:pointer;padding:4px 9px;border-radius:6px}
        button[aria-pressed=true],button:hover{background:var(--tile);color:var(--ink)}
        .metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));min-height:86px;gap:4px;margin:9px 0}
        .metric,.row{background:var(--tile);border-radius:6px;padding:5px 8px}
        b{display:block;color:var(--ink);font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .row{grid-column:1/-1;gap:12px;padding:5px 10px}
        .row b{font-size:13px;flex:1}
        .grid{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:2px}
        i{border-radius:2px;background:var(--off);display:block;height:var(--size)}
        .grid i:hover{outline:1px solid var(--ink)}
        footer{margin-top:10px;font-size:11px;gap:8px}
        :host(.small) .metrics, :host(.small) footer{display:none}
        :host(.models) :is(.metrics,.grid,footer){display:none}
        :host(:not(.models)) .breakdown{display:none}
        .breakdown{margin-top:13px;font-size:10.5px}
        .plot{position:relative;margin:0 5px 28px 34px;height:var(--plot-h,128px);display:flex;align-items:stretch;gap:2px;color:inherit}
        .tick{position:absolute;left:-36px;width:31px;text-align:right;translate:0 50%;opacity:.8}
        .bar{position:relative;flex:1;display:flex;flex-direction:column-reverse;justify-content:flex-start;align-items:center}
        .bar:hover{background:#849aba18}
        .bar div{width:100%;max-width:28px;min-height:1px;border-radius:1px}
        .bar span{position:absolute;top:calc(100% + 5px);white-space:nowrap;opacity:.85}
        .bar:first-of-type span{left:0}
        .bar:last-child span{right:0}
        .legend{max-height:var(--legend-h,144px);overflow:auto;scrollbar-width:thin}
        .entry{display:grid;grid-template-columns:7px minmax(0,1fr) auto 42px;align-items:center;gap:7px;padding:4px 0}
        .entry b{font-size:11px;font-weight:500}
        .entry b:last-child{text-align:right}
        .entry i{width:7px;height:7px}
        :host(.small) .plot{height:var(--plot-h,74px)}
        :host(.small) .legend{max-height:var(--legend-h,66px)}
      </style>
      <header><span></span></header>
      <article><nav><div><button>概览</button><button>模型</button></div>
      <div><button>全部</button><button>30 天</button><button>7 天</button></div></nav>
      <div class="metrics"></div><div class="grid"></div>
      <footer><span></span></footer><div class="breakdown"></div></article>`;
    if(!zh) root.querySelectorAll('nav button').forEach((el,i)=>el.textContent=['Overview','Models','All','30d','7d'][i]);
    surface.append(host);
    const $ = sel => root.querySelector(sel);
    const colors = ['', '#364960','#415e80','#5076a2','#6896c8'];
    let nativeIcon;
    let range = 30, models = false, greeting, previous, columns, bands, dockedGrid, prevGridRows;
    const fmt = n => new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n);
    const dayKey = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
    const palette = ['#81c5ba','#efa661','#c4a4dc','#e886b1','#61becf','#e3867e','#92a9df','#c4bf81'];
    function modelChart(rows,ranking,tokens,dateAt) {
      const area = $('.breakdown');
      area.replaceChildren();
      if(!ranking.length){area.textContent=t('暂无模型用量记录','No model usage in this period');return}
      const usage = new Map(), days = new Map();
      for(const r of rows) {
        if(!r.tokens) continue;
        if(!usage.has(r.model)) usage.set(r.model,{input:0,output:0});
        const u=usage.get(r.model);
        u.input+=r.input; u.output+=r.output;
        if(!days.has(r.day)) days.set(r.day,new Map());
        const d=days.get(r.day);
        d.set(r.model,(d.get(r.model)||0)+r.tokens);
      }
      const dates = range ? Array.from({length:range},(_,i)=>dayKey(dateAt(i+1-range))) : [...days.keys()].sort();
      const stride = Math.ceil(dates.length/36);
      const groups=[];
      let max=1;
      for(let i=0;i<dates.length;i+=stride){
        const values=new Map();
        let sum=0;
        for(const day of dates.slice(i,i+stride)) for(const [name,n] of days.get(day)||[]){
          values.set(name,(values.get(name)||0)+n);
          sum+=n;
        }
        max=Math.max(sum,max);
        groups.push({day:dates[i],end:dates[Math.min(i+stride,dates.length)-1],values,sum});
      }
      const unit=10**Math.floor(Math.log10(max/4));
      const top=Math.ceil(max/(4*unit))*4*unit;
      function el(parent,tag,cls,text=''){
        const node=document.createElement(tag);
        node.className=cls; node.textContent=text; parent.append(node); return node;
      }
      const plot=el(area,'div','plot');
      plot.setAttribute('aria-label',!zh?'Model usage by date':range?'每日模型用量':'每柱汇总 '+stride+' 个活跃日');
      for(let i=0;i<=4;i++) el(plot,'span','tick',fmt(top*i/4)).style.bottom=(25*i)+'%';
      const labels=new Set(Array.from({length:Math.min(4,groups.length)},(_,i)=>Math.round(i*(groups.length-1)/Math.max(1,Math.min(3,groups.length-1)))));
      groups.forEach(({day,end,values,sum},i)=>{
        const bar=el(plot,'div','bar');
        bar.title=day+(day===end?'':' 至 '+end)+' · '+sum.toLocaleString()+' Token';
        ranking.forEach(([name],j)=>{
          const n=values.get(name);
          if(!n)return;
          const part=el(bar,'div','part');
          part.style.height=(100*n/top)+'%';
          part.style.background=palette[j%palette.length];
          part.title=bar.title+'\n'+name+' · '+n.toLocaleString();
        });
        if(labels.has(i))el(bar,'span','date',t(Number(day.slice(5,7))+'月'+Number(day.slice(8))+'日',day.slice(5)));
      });
      const legend=el(area,'div','legend');
      ranking.forEach(([name,count],j)=>{
        const row=el(legend,'div','entry');
        const {input,output}=usage.get(name);
        el(row,'i','dot').style.background=palette[j%palette.length];
        el(row,'b','name',name);
        el(row,'span','io',input+output ? fmt(input)+' in · '+fmt(output)+' out' : fmt(count)+' Token');
        el(row,'b','pct',(count/tokens*100).toFixed(1)+'%');
        row.title=name+t(' · 输入 ',' · Input ')+input.toLocaleString()+t(' · 输出 ',' · Output ')+output.toLocaleString();
      });
    }
    function render() {
      const localRows = zh ? usageRows : usageRows.map(r=>r.model==='未知'?{...r,model:'Unknown'}:r);
      const today = new Date();
      const dateAt = offset => new Date(today.getFullYear(),today.getMonth(),today.getDate()+offset,12);
      const rows = localRows.filter(r => (range===0 || r.day>=dayKey(dateAt(1-range))) && r.day<=dayKey(today) && (r.tokens || r.messages));
      const hours = Array(24).fill(0), byModel = new Map(), bins = new Map();
      let tokens=0, messages=0;
      columns = range===7 ? 28 : range || 27;
      bands = range ? 6 : 7;
      for (const r of rows) {
        hours[r.hour]+=r.tokens;
        tokens+=r.tokens;
        messages+=r.messages;
        if(r.tokens) byModel.set(r.model,(byModel.get(r.model)||0)+r.tokens);
        const key = r.day+'-'+(range ? Math.floor(r.hour/(range===7?1:4)) : 0);
        bins.set(key,(bins.get(key)||0)+r.tokens);
      }
      const ranking = [...byModel].sort((a,b)=>b[1]-a[1]);
      const peak = hours.indexOf(Math.max(...hours));
      root.querySelectorAll('nav button').forEach((btn,i)=>{
        btn.setAttribute('aria-pressed',String(i<2 ? i===Number(models) : range===[0,30,7][i-2]));
        btn.onclick=()=>{if(i<2) models=!!i; else range=[0,30,7][i-2]; render()};
      });
      const metrics = $('.metrics');
      metrics.replaceChildren();
      function metric(label,value,title) {
        const item = document.createElement('div'), strong = document.createElement('b');
        item.className = models?'row':'metric';
        item.title = title || String(value);
        strong.textContent = value;
        if(models) item.append(strong,label);
        else item.append(label,strong);
        metrics.append(item);
      }
      host.classList.toggle('models',models);
      if(models) {
        modelChart(rows,ranking,tokens,dateAt);
        position();
        return;
      } else {
        metric(t('会话数','Sessions'),new Set(rows.map(r=>r.session)).size);
        metric(t('消息数','Messages'),messages,t('本机记录中的用户消息','Local user messages'));
        metric(t('Token 总量','Tokens'),fmt(tokens),tokens.toLocaleString()+t(' Token（含缓存输入）',' tokens including cached input'));
        metric(t('活跃天数','Active days'),new Set(rows.map(r=>r.day)).size);
        metric(t('高峰时段','Peak hour'),tokens?String(peak).padStart(2,'0')+':00':'—',t('按本地时间统计 Token','Tokens by local hour'));
        metric(t('最常用模型','Top model'),ranking[0]?.[0]||'—');
      }
      const grid = $('.grid');
      grid.replaceChildren();
      grid.style.gridTemplateRows = 'repeat('+bands+',auto)';
      const max = Math.max(1,...bins.values());
      const note = $('footer span');
      const copies = tokens/perBook;
      const amount = copies<0.1?'不到 0.1':('约 '+copies.toLocaleString('zh-CN',{maximumFractionDigits:copies<10?1:0}));
      const caption = !zh ? (tokens?'Local Codex · '+tokens.toLocaleString('en')+' tokens':'No local usage in this period') : tokens ? '你的 Token 用量相当于'+amount+' 本《'+book+'》。' : '暂无本机 Codex 用量记录';
      note.title = !zh ? 'Local Codex · Includes cached input' : '本机 Codex · 含缓存输入 · '+(range===30?'每列一天，每格 4 小时':range===7?'每格 1 小时':'近 27 周，每格一天')+' · 按每本约 '+Math.round(perBook).toLocaleString()+' Token 估算';
      note.textContent=caption;
      grid.onmouseleave=()=>note.textContent=caption;
      for(let x=0;x<columns;x++) for(let y=0;y<bands;y++){
        const day = dayKey(dateAt(range===30?x-29:range===7?Math.floor(x/4)-6:(x-26)*7+y-(today.getDay()+6)%7));
        const slot = range===30?y:range===7?(x%4)*6+y:0;
        const count = bins.get(day+'-'+slot)||0;
        const cell = document.createElement('i');
        if(day>dayKey(today)) cell.style.visibility='hidden';
        if(count) cell.style.background=colors[Math.ceil(4*Math.sqrt(count/max))];
        const step = range===30?4:1;
        const label = day+(range?'  '+slot*step+'–'+(slot+1)*step+t(' 时',' h'):'')+'  ·  '+count.toLocaleString()+' Token';
        cell.onmouseenter=()=>{note.textContent=label};
        grid.append(cell);
      }
      position();
    }
    function reset() {
      if(greeting) greeting.style.visibility=previous;
      if(dockedGrid) { dockedGrid.style.gridTemplateRows=prevGridRows; dockedGrid=null; prevGridRows=''; }
    }
    function position() {
      const next = surface.querySelector('[class*="Greeting-"] > div');
      if(next!==greeting){ if(greeting) greeting.style.visibility=previous; greeting=next; previous=next?.style.visibility; }
      const grid = composer.closest('[class*="home-composer-centered"]');
      if(grid!==dockedGrid) {
        if(dockedGrid) dockedGrid.style.gridTemplateRows=prevGridRows;
        dockedGrid=grid;
        prevGridRows=grid ? grid.style.gridTemplateRows : '';
      }
      if(dockedGrid && usageRows.length && greeting && composer.getBoundingClientRect().width>=300) {
        if(dockedGrid.style.gridTemplateRows!=='minmax(0, 1fr) auto 0px 16px')
          dockedGrid.style.gridTemplateRows='minmax(0, 1fr) auto 0px 16px';
      } else if(dockedGrid) {
        dockedGrid.style.gridTemplateRows=prevGridRows;
      }
      host.classList.toggle('light',lightTheme(surface));
      const source = greeting?.querySelector('svg[viewBox="149 149 418 418"]');
      if(nativeIcon!==source) {
        nativeIcon=source;
        $('header svg')?.remove();
        if(source) {
          const icon=source.cloneNode(true);
          icon.removeAttribute('class');
          icon.setAttribute('aria-hidden','true');
          icon.style.color='var(--icon, #aab4c1)';
          $('header').prepend(icon);
        }
      }
      // Only a selected project has a clear action. Ignore the empty selector's placeholder.
      const region = composer.closest('[class*="ComposerRegion-"]') || surface;
      const clear = region.querySelector('[data-clear-selector-available] [data-clear-selector-button]');
      const selected = clear?.previousElementSibling?.textContent?.trim();
      const folder = selected?.split(/[\\/]/).filter(Boolean).pop();
      const title = folder ? t('让我们从 '+folder+' 开始？','Start with '+folder+'?') : "What's up next?";
      const heading = $('header span');
      if(heading.textContent!==title) heading.textContent=heading.title=title;
      const rect = surface.getBoundingClientRect();
      const box = composer.getBoundingClientRect();
      const space = box.top-rect.top-72;
      const aboveMin = models?426:340;
      const w = Math.round(Math.min(412,box.width,Math.max(330,box.width*.62)));
      host.style.left=Math.round(box.left-rect.left)+'px';
      host.style.width=w+'px';
      host.classList.remove('below');
      host.classList.toggle('small',space<aboveMin);
      if(models && space<426) {
        const room = Math.max(0,space-158);
        const plotH = Math.round(Math.max(56,Math.min(128,room*0.5)));
        const legendH = Math.round(Math.max(48,Math.min(144,room-plotH)));
        host.style.setProperty('--plot-h',plotH+'px');
        host.style.setProperty('--legend-h',legendH+'px');
      } else {
        host.style.removeProperty('--plot-h');
        host.style.removeProperty('--legend-h');
      }
      host.style.setProperty('--size',Math.max(4,(($('.grid').clientWidth+2)/columns)-2)+'px');
      const available=space-host.offsetHeight;
      const show = available>=0 && box.width>=300 && !!greeting;
      host.style.visibility=show?'visible':'hidden';
      if(show) greeting.style.visibility='hidden';
      else if(greeting) greeting.style.visibility=previous;
      host.style.top=Math.round(Math.min(44,Math.max(8,space*.055),Math.max(0,available/2)))+'px';
    }
    render();
    const observer = new ResizeObserver(position);
    observer.observe(surface);
    observer.observe(composer);
    observer.observe(host);
    const mutations = new MutationObserver(position);
    mutations.observe(surface,{childList:true,subtree:true,characterData:true,attributes:true,
      attributeFilter:['data-clear-selector-available']});
    const theme = new MutationObserver(position);
    for(const node of [document.documentElement, document.body,surface])
      theme.observe(node,{attributes:true,attributeFilter:['class','style','data-theme']});
    const remove=()=>{ theme.disconnect(); observer.disconnect(); mutations.disconnect(); reset(); host.remove(); };
    remove.refresh=render;
    return remove;
  }
  return {mount};
}
