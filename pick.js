// 図面横断の拾い（4工種共通の画面）。各工種の読み取りと計算は kinds\*.js（KINDS）にある。
// 御社の数量は持たない。図面は利用者がその場で読み込む。
(function(){
const HOW={dim:['図面の寸法','#0050A2','#EEF6FF'],other:['他の図面','#00866F','#E6F6F3'],scale:['縮尺で計測','#D97A00','#FFF1DE'],
  rule:['設定値','#5A636D','#EEF2F5'],input:['入力','#C8323C','#FDECEE']};
const KN={pick:'拾い',calc:'計算のみ',same:'他項目と同じ'}, KS={pick:'拾い',calc:'計算',same:'同じ'};
const STEPS=['図面','図面の拾い','数量の確認・転記'];

window.PICKUI=function(env){
const {main,nav,esc,renderCanvas,tick}=env;
const f2=v=>v==null||isNaN(v)?'—':Number(v).toLocaleString('ja-JP',{minimumFractionDigits:2,maximumFractionDigits:2});
const fv=(v,u)=>v==null||v===''?'—':(typeof v==='string'&&isNaN(v))?v:isNaN(v)?'—':(u==='か所'||u==='本'||u==='枚'||u==='戸'||u==='棟')?String(+v):String(+(+v).toFixed(3));
const S={};
let K=null, s=null;
const st=id=>S[id]||(S[id]={grp:null,step:-1,res:null,doc:null,thumbs:[],cache:new Map(),bld:null,view:'items',sel:null,vpage:null,vals:{},ai:{},ok:{},drawer:true,written:false,xt:'p'});

/* ---------- 入口 ---------- */
function enter(id,grp){ K=window.KINDS[id]; s=st(id); setGrp(grp); if(s.res) go(s.step); else { nav.innerHTML=''; env.fail(); } }
function load(id,file,grp){ K=window.KINDS[id]; s=st(id); s.grp=grp||null; nav.innerHTML=''; run(file); }
function setGrp(g){ g=g||null; if(s.grp===g) return; s.grp=g; s.sel=null; if(s.res&&IT().length) s.sel={t:'i',k:IT()[0].key}; }
// 画面を出さずに読んでおく（同じ図面の別の区分を、後で開くため）
const PEND={};
function preload(id,file){ const KK=window.KINDS[id], ss=st(id);
  return PEND[id]=(async()=>{ ss.doc=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise; ss.thumbs=[]; ss.cache.clear();
    for(let n=1;n<=ss.doc.numPages;n++){ ss.thumbs.push(await renderCanvas(await ss.doc.getPage(n),0.11)); await tick(); }
    const res=await KK.read(ss.doc,pdfjsLib.OPS,()=>{}); if(!res||!res.items||!res.items.length) throw new Error('この工種の図面が見つかりません');
    init(ss,res,KK.id); ss.step=0; return res; })().finally(()=>{ delete PEND[id]; }); }
async function wait(id,grp){ K=window.KINDS[id]; s=st(id); setGrp(grp); if(s.res){ go(s.step<0?0:s.step); return; }
  if(!PEND[id]){ nav.innerHTML=''; env.fail(); return; }
  nav.innerHTML=''; main.innerHTML='<div class="start"><div class="load"><div class="n">読み取り中</div><div style="font-size:13px;color:var(--sub);margin-top:8px">'+esc(K.label)+'を読んでいます</div></div></div>';
  const me=s; try{ await PEND[id]; }catch(e){ console.error(e); env.fail('読み取れませんでした：'+e.message); return; } if(s===me) { setGrp(grp); go(0); } }
const PUB=p=>/塗装係数表|JIS|規格|基準/.test(p.why||'')&&!/前提として設定/.test(p.why||'');
function init(ss,res,id){ ss.res=res; ss.bld=res.blds[0]; ss.vals={}; ss.ok={}; ss.written=false; ss.ai={};
  for(const p of res.parts){ if(p.how==='input'||(p.how==='rule'&&!PUB(p))){ p.manual=true; p.how='input';
      if(!p.why||/前提として設定/.test(p.why)) p.why='図面に記載がない値です。現場の条件や別の資料で確かめて入れてください'; } }
  for(const p of res.parts) ss.ai[p.id]=p.manual?'':p.val;
  const it=res.items.filter(x=>!ss.grp||x.grp===ss.grp); ss.sel={t:'i',k:(it[0]||res.items[0]).key};
  window.__pick=window.__pick||{}; window.__pick[id]=res; }
function go(i){ s.step=i; drawNav(); [p1,p2,p3][i](); }
function drawNav(){ nav.innerHTML=STEPS.map((t,i)=>`${i?'<i></i>':''}<button role="tab" aria-selected="${i===s.step}" data-i="${i}"><b>${i+1}</b><span>${t}</span></button>`).join('');
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>go(+b.dataset.i)); }

function start(msg){
  main.innerHTML=`<div class="start"><label class="drop" id="dp"><svg width="56" height="64" viewBox="0 0 40 48" aria-hidden="true"><path d="M4 2h22l10 10v34H4z" fill="#fff" stroke="#0050A2" stroke-width="2"/><path d="M26 2v10h10" fill="none" stroke="#0050A2" stroke-width="2"/><text x="20" y="36" text-anchor="middle" font-size="10" font-weight="700" fill="#0050A2">PDF</text></svg>
  <span class="btn">${esc(K.label)}の設計図PDFを選択</span><span style="font-size:13px;color:var(--sub)">${esc(K.hint||'')}</span><input type="file" accept="application/pdf" id="fi" hidden>${msg?`<span class="err">${esc(msg)}</span>`:''}</label></div>`;
  const fi=document.getElementById('fi'), dp=document.getElementById('dp');
  fi.onchange=()=>fi.files[0]&&run(fi.files[0]);
  dp.ondragover=e=>{e.preventDefault();dp.classList.add('over');}; dp.ondragleave=()=>dp.classList.remove('over');
  dp.ondrop=e=>{e.preventDefault();dp.classList.remove('over'); const f=e.dataTransfer.files[0]; if(f) run(f);};
}
async function run(file){
  main.innerHTML=`<div class="start"><div class="load"><div class="n" id="ln">0<small>/ — ページ</small></div><div class="prog"><i id="lp"></i></div><div id="lm" style="font-size:13px;color:var(--sub);margin-top:8px"></div></div></div>`;
  const ln=document.getElementById('ln'), lp=document.getElementById('lp'), lm=document.getElementById('lm');
  try{
    s.doc=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
    const N=s.doc.numPages; s.thumbs=[]; s.cache.clear();
    for(let n=1;n<=N;n++){ s.thumbs.push(await renderCanvas(await s.doc.getPage(n),0.11));
      ln.innerHTML=`${n}<small>/ ${N} ページ</small>`; lp.style.width=(n/N*30)+'%'; await tick(); }
    const res=await K.read(s.doc,pdfjsLib.OPS,(a,b,t)=>{ lp.style.width=(30+70*(b?a/b:0))+'%'; if(t) lm.textContent=t; });
    if(!res||!res.items||!res.items.length) throw new Error('この工種の図面が見つかりません');
    init(s,res,K.id); go(0);
  }catch(e){ console.error(e); s.res=null; env.fail('読み取れませんでした：'+e.message); }
}

/* ---------- 値の参照 ---------- */
const P=()=>s.grp?s.res.blds.flatMap(b=>partsG(b)):s.res.parts;
const partById=id=>s.res.parts.find(p=>p.id===id);
const partsOf=b=>s.res.parts.filter(p=>p.bld===b);
const itemOf=k=>s.res.items.find(x=>x.key===k);
const perOf=(x,b)=>(x.per||[]).find(q=>q.bld===b);
const valOf=p=>s.vals[p.id]!==undefined?s.vals[p.id]:(p.manual?'':p.val);
const missing=p=>!!p&&p.manual&&(s.vals[p.id]===undefined||s.vals[p.id]==='');
const changed=p=>s.vals[p.id]!==undefined&&String(s.vals[p.id])!==String(s.ai[p.id]);
const needs=p=>missing(p);
// 数量：手で入れる値が空のものを使う欄は「入力待ち」（null）
const qty=(x,b)=>{ const q=perOf(x,b); if(!q) return undefined; return (q.qty==null||isNaN(q.qty)||usesOf(x,b).some(missing))?null:q.qty; };
const rowWait=r=>r.val==null||(r.uses||[]).some(id=>missing(partById(id)));
const fq=v=>v===null?'入力待ち':f2(v);
const rowCells=r=>rowWait(r)?['（入力待ち）','—']:[r.expr||'',f2(r.val)];
function usesOf(x,b){ const q=perOf(x,b); if(!q) return []; const ids=new Set(); for(const r of q.rows||[]) for(const u of r.uses||[]) ids.add(u);
  if(x.kind==='same'&&x.same){ const y=itemOf(x.same); if(y&&y!==x) usesOf(y,b).forEach(i=>ids.add(i)); } return [...ids].map(partById).filter(Boolean); }
const itemsUsing=p=>s.res.items.filter(x=>{ const q=perOf(x,p.bld); return q&&(q.rows||[]).some(r=>(r.uses||[]).includes(p.id)); });
function recompute(){ if(!K.recompute) return; const v={}; for(const [id,val] of Object.entries(s.vals)) if(val!==''&&!isNaN(val)) v[id]=+val;
  try{ const g={}; s.res.items.forEach(x=>g[x.key]=x.grp); s.res.items=K.recompute(s.res,v); s.res.items.forEach(x=>{ if(x.grp==null&&g[x.key]!=null) x.grp=g[x.key]; }); }catch(e){ console.error(e); } }
const IT=()=>s.res.items.filter(x=>!s.grp||x.grp===s.grp);
// 区分で絞るときは、その区分の計算に使う値と、同じ記号の拾い（仕様など、計算には入らないが記号ごとに読む値）を出す
const headOf=p=>{ const i=String(p.key||'').indexOf('：'); return i>0?p.key.slice(0,i):null; };
const partsG=b=>{ const ps=partsOf(b); if(!s.grp) return ps; const u=new Set(); for(const x of IT()){ const q=perOf(x,b); if(q) for(const r of q.rows||[]) for(const id of r.uses||[]) u.add(id); }
  const hd=new Set(ps.filter(p=>u.has(p.id)).map(headOf).filter(Boolean)); return ps.filter(p=>u.has(p.id)||hd.has(headOf(p))); };
const remain=b=>partsG(b).filter(needs).length;
const pageInfo=n=>(s.res.pages||[]).find(p=>p.no===n)||{no:n,cat:''};
const pgName=n=>{ const p=pageInfo(n); return `${p.cat||'図面'}${p.dwg?' '+p.dwg:''}（p.${n}）`; };

/* ---------- 図面の拾い箇所（図面の同じ場所は1つにまとめる） ---------- */
const DRAW=new Set(['dim','other','scale']);
const bkey=(pg,b)=>pg+'|'+b.map(v=>Math.round(v*2)/2).join(',');
let SPC=null;
function spots(){
  if(SPC&&SPC.s===s&&SPC.res===s.res&&SPC.grp===s.grp) return SPC.list;
  const m=new Map();
  for(const p of P()){ if(!DRAW.has(p.how)) continue;
    const bx=[...new Map((p.src||[]).filter(r=>r.box).map(r=>[bkey(r.page,r.box),{page:r.page,box:r.box}])).entries()].sort((a,b)=>a[0]<b[0]?-1:1);
    if(!bx.length) continue; const k=bx.map(e=>e[0]).join(';'); let sp=m.get(k);
    if(!sp){ const boxes=bx.map(e=>e[1]), cnt={}; boxes.forEach(b=>cnt[b.page]=(cnt[b.page]||0)+1);
      const page=+Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0], on=boxes.filter(b=>b.page===page);
      sp={k,page,boxes,pages:Object.keys(cnt).map(Number),box:[Math.min(...on.map(b=>b.box[0])),Math.min(...on.map(b=>b.box[1])),Math.max(...on.map(b=>b.box[2])),Math.max(...on.map(b=>b.box[3]))],label:((p.src||[])[0]||{}).label||'',parts:[]}; m.set(k,sp); }
    sp.parts.push(p); }
  // 同じものの幅と高さ、仕上げと塗装範囲は、1つの拾いにまとめて並べて出す
  const par=new Map(), uf=new Map(), find=k=>{ while(uf.get(k)!==k) k=uf.get(k); return k; };
  for(const sp of m.values()){ uf.set(sp.k,sp.k); for(const p of sp.parts){ const q=pairOf(p.name); if(!q) continue; const pk=p.bld+'|'+q.kind+'|'+q.pre+'|'+sp.page; if(!par.has(pk)) par.set(pk,new Map()); par.get(pk).set(q.r,sp.k); } }
  for(const g of par.values()) if(g.size>1){ const ks=[...g.values()]; for(const k of ks.slice(1)){ const a=find(ks[0]), b=find(k); if(a!==b) uf.set(b,a); } }
  for(const sp of [...m.values()]){ const r=find(sp.k); if(r===sp.k) continue; const t=m.get(r);
    for(const b of sp.boxes) if(!t.boxes.some(x=>x.page===b.page&&bkey(x.page,x.box)===bkey(b.page,b.box))) t.boxes.push(b);
    t.parts.push(...sp.parts); t.pages=[...new Set([...t.pages,...sp.pages])]; t.pair=true; m.delete(sp.k); }
  for(const sp of m.values()) if(sp.pair){ const on=sp.boxes.filter(b=>b.page===sp.page);
    sp.box=[Math.min(...on.map(b=>b.box[0])),Math.min(...on.map(b=>b.box[1])),Math.max(...on.map(b=>b.box[2])),Math.max(...on.map(b=>b.box[3]))];
    const rk=p=>{ const q=pairOf(p.name); return q?q.r:9; }; sp.parts.sort((a,b)=>rk(a)-rk(b)); }
  const list=[...m.values()].sort((a,b)=>a.page-b.page||a.box[1]-b.box[1]||a.box[0]-b.box[0]);
  list.forEach((sp,i)=>sp.no=i+1);
  SPC={s,res:s.res,grp:s.grp,list}; return list;
}
// 幅と高さ／仕上げ（仕様）と塗装範囲の組。pre＝名前の前の部分、r＝並べる順
function pairOf(n){ let m=String(n).match(/^(.*?)(?:の)?(幅|高さ)$/); if(m) return {kind:'wh',pre:m[1].replace(/[\s：]+$/,''),r:m[2]==='幅'?0:1};
  m=String(n).match(/^(.*?)(仕様|塗装範囲)$/); if(m) return {kind:'sp',pre:m[1].replace(/[\s：]+$/,''),r:m[2]==='仕様'?0:1}; return null; }
// 拾いの名前：同じものの値は「SD-1 鋼製片開き扉 幅・高さ」のように頭をそろえる
function spotPre(sp){ const ns=groupsOf(sp).map(x=>x.name); if(ns.length<2) return '';
  let i=0; while(i<ns[0].length&&ns.every(n=>n[i]===ns[0][i])) i++;
  const pre=ns[0].slice(0,i), cut=Math.max(pre.lastIndexOf(' '),pre.lastIndexOf('：'),pre.lastIndexOf('の'));
  return cut>=0&&ns.every(n=>n.length>cut+1)?pre.slice(0,cut+1):''; }
function spotName(sp){ const ns=groupsOf(sp).map(x=>x.name), pre=spotPre(sp); return pre?pre+ns.map(n=>n.slice(pre.length)).join('・'):ns.join('・'); }
const subName=(sp,x)=>x.name.slice(spotPre(sp).length);
const spotVal=sp=>{ const g=groupsOf(sp);
  if(g.length===1) return uniform(g[0].parts)?`${esc(fv(valOf(g[0].parts[0]),g[0].unit))}<small>${esc(g[0].unit||'')}</small>`:'<small>棟で異なる</small>';
  if(side(sp)&&g.every(x=>uniform(x.parts))){ const wh=g.length===2&&g[0].unit===g[1].unit&&/幅/.test(subName(sp,g[0]))&&/高さ/.test(subName(sp,g[1]));
    const tx=x=>{ const q=pairOf(x.name), p=x.parts[0], lb=((p.src||[])[0]||{}).label; return q&&q.kind==='sp'&&q.r===1&&lb&&!changed(p)?lb:fv(valOf(p),x.unit); };
    return wh?g.map(x=>esc(tx(x))).join(' × ')+`<small>${esc(g[0].unit||'')}</small>`:g.map(x=>esc(tx(x))+(x.unit&&tx(x)===fv(valOf(x.parts[0]),x.unit)?`<small>${esc(x.unit)}</small>`:'')).join('・'); }
  return `<small>${g.length}項目</small>`; };
// 横に並べて出す拾い：幅と高さなどの組、または同じ場所から拾った同じものの値（2〜3）
const side=sp=>{ const n=groupsOf(sp).length; return n>1&&n<=3&&(sp.pair||spotPre(sp)!==''); };
const spotOf=k=>spots().find(sp=>sp.k===k);
const spotsOfPart=p=>spots().filter(sp=>sp.parts.includes(p));
// 同じ場所から取った値を、名前ごとにまとめる
function groupsOf(sp){ const g=new Map();
  for(const p of sp.parts){ const k=p.name+'|'+p.how; if(!g.has(k)) g.set(k,{name:p.name,how:p.how,unit:p.unit,note:p.note,parts:[]}); g.get(k).parts.push(p); }
  return [...g.values()]; }
const uniform=ps=>new Set(ps.map(p=>String(valOf(p)))).size===1;
const bldsText=ps=>{ const b=[...new Set(ps.map(p=>p.bld))]; return b.length===s.res.blds.length&&b.length>1?`すべての棟（${b.length}）`:b.join('、'); };
const visSpots=()=>spots().filter(sp=>s.f2==='*'||sp.parts.some(p=>p.bld===s.f2));
const needAll=()=>setVals().filter(g=>g.parts.some(missing)).length;

/* ---------- 1 図面 ---------- */
function p1(){
  const used={}; for(const sp of spots()) for(const p of sp.pages) used[p]=(used[p]||0)+1;
  const cats={}; for(const p of s.res.pages||[]) cats[p.cat||'その他']=(cats[p.cat||'その他']||0)+1;
  const byHow={}; for(const p of P()) byHow[p.how]=(byHow[p.how]||0)+1;
  main.innerHTML=`<div class="tally"><div><strong>${s.doc.numPages}</strong>ページ</div>
  ${Object.entries(cats).map(([c,n])=>`<div><i style="border-color:var(--blue)"></i>${esc(c)} <strong style="font-size:28px">${n}</strong></div>`).join('')}
  <div><i style="border-color:var(--blue)"></i>図面の拾い <strong style="font-size:28px">${spots().length}</strong>か所</div>
  <span class="sp"></span><button class="btn" id="nx">図面の拾い →</button></div>
  <div class="pkhow">${Object.keys(HOW).map(h=>`<span><i style="background:${HOW[h][1]}"></i>${HOW[h][0]} <b>${byHow[h]||0}</b></span>`).join('')}<span class="sp"></span><span>${esc(s.res.title||'')}　棟 ${s.res.blds.length}</span></div>
  <div class="pdf" id="pd"></div>`;
  const pd=document.getElementById('pd');
  s.thumbs.forEach((t,i)=>{ const n=i+1, on=used[n], pi=pageInfo(n); const el=document.createElement('div'); el.className='pg'+(on?' on':'');
    el.title=`p.${n} ${pi.cat||''}${pi.dwg?' '+pi.dwg:''}${on?`（拾い ${on}か所）`:''}`;
    const c=document.createElement('canvas'); c.width=t.width; c.height=t.height; c.getContext('2d').drawImage(t,0,0); el.appendChild(c);
    el.onclick=()=>sheet(n,spots().filter(sp=>sp.pages.includes(n))); pd.appendChild(el); });
  document.getElementById('nx').onclick=()=>go(1);
}

/* ---------- 2 図面の拾い ---------- */
function p2(){
  if(!s.f2) s.f2='*';
  main.innerHTML=`<div class="pktop" id="tp"></div><div class="rv"><div class="list" id="ls"></div>
  <div class="view"><div class="vbar" id="vb"></div><div class="vbody"><div class="canvasbox" id="cb"><div class="stage" id="st" title="クリックで図面全体"></div></div><div class="drawer ${s.drawer?'open':''}" id="dr"></div></div></div></div>`;
  top(); list(); show(true);
}
function top(){
  const tp=document.getElementById('tp'), vs=visSpots();
  tp.innerHTML=`<label>棟 <select id="bs"><option value="*" ${s.f2==='*'?'selected':''}>すべての棟</option>${s.res.blds.map(b=>`<option ${b===s.f2?'selected':''}>${esc(b)}</option>`).join('')}</select></label>
  <span>図面から拾った場所 <b style="color:var(--ink);font-size:16px">${vs.length}</b> か所（同じ場所は1つにまとめています）</span>
  <span class="sp"></span><button class="btn sec" id="gx">数量の確認・転記 →</button>`;
  document.getElementById('bs').onchange=e=>{ s.f2=e.target.value; fixSel(); top(); list(); show(true); };
  document.getElementById('gx').onclick=()=>go(2);
}
function fixSel(){ const vs=visSpots(); if(!vs.some(sp=>sp.k===s.sp)) s.sp=(vs[0]||{}).k||null; }
function list(){
  fixSel(); const ls=document.getElementById('ls'), vs=visSpots();
  if(!vs.length){ ls.innerHTML='<p class="note2" style="padding:12px">図面から拾った値はありません</p>'; return; }
  const pages=[...new Set(vs.map(sp=>sp.page))];
  ls.innerHTML=pages.map(pg=>`<h4>${esc(pgName(pg))}</h4>`+vs.filter(sp=>sp.page===pg).map(sp=>{ const g=groupsOf(sp), c=HOW[g[0].how][1], val=spotVal(sp), nm=spotName(sp);
    const ch=sp.parts.some(changed);
    const bl=[...new Set(sp.parts.map(p=>p.bld))], bt=s.f2==='*'&&bl.length===1&&s.res.blds.length>1?`<small class="bt">${esc(bl[0])}</small>`:'';
    return `<button class="row pkr ${sp.k===s.sp?'cur':''}" data-s="${esc(sp.k)}"><span class="sn" style="background:${c}">${sp.no}</span><span class="nm" title="${esc(nm)}">${esc(nm)}${bt}</span><span class="q ${ch?'chq':''}">${val}</span></button>`; }).join('')).join('');
  ls.querySelectorAll('.row').forEach(b=>b.onclick=()=>{ s.sp=b.dataset.s; mark(); show(true); });
}
function mark(){ document.querySelectorAll('#ls .row').forEach(b=>{ const on=b.dataset.s===s.sp; b.classList.toggle('cur',on); if(on) b.scrollIntoView({block:'nearest'}); }); }
function show(fresh){
  const sp=spotOf(s.sp); if(sp&&(fresh||!sp.pages.includes(s.vpage))) s.vpage=sp.page; bar(sp); stage(sp); if(fresh) panel(sp);
}
function bar(sp){
  const vb=document.getElementById('vb');
  if(!sp){ vb.innerHTML=''; return; }
  const g=groupsOf(sp);
  vb.innerHTML=`<b>No.${sp.no}　${esc(spotName(sp))}</b>${[...new Set(g.map(x=>x.how))].map(h=>`<span class="hw" style="--c:${HOW[h][1]};--b:${HOW[h][2]}">${HOW[h][0]}</span>`).join('')}<span class="sp"></span>
   ${sp.pages.length>1?sp.pages.map(p=>`<button class="pgc" aria-pressed="${p===s.vpage}" data-p="${p}">${esc(pgName(p))}</button>`).join(''):`<span class="pgn">${esc(pgName(sp.page))}</span>`}
   <button class="btn sec" id="ob" title="この図面の原本を開く">原本</button>
   <button class="btn ${s.drawer?'on':''}" id="rb" aria-expanded="${s.drawer}">取得結果</button>`;
  document.querySelectorAll('#vb .pgc').forEach(b=>b.onclick=()=>{ s.vpage=+b.dataset.p; bar(sp); stage(sp); });
  document.getElementById('ob').onclick=()=>original(s.vpage||sp.page);
  document.getElementById('rb').onclick=()=>{ s.drawer=!s.drawer; document.getElementById('dr').classList.toggle('open',s.drawer); bar(sp); setTimeout(()=>stage(spotOf(s.sp)),270); };
}
async function bigPage(n){ if(s.cache.has(n)) return s.cache.get(n); const c=await renderCanvas(await s.doc.getPage(n),3); s.cache.set(n,c); if(s.cache.size>5) s.cache.delete(s.cache.keys().next().value); return c; }

// 拾った箇所の形を図面から見分けて、囲い方をそろえる
//  文字：文字にぴったりの枠（余白・線の太さはどこでも同じ）
//  線　：線そのものに沿って蛍光ペンのように塗る
//  矩形：図面に描かれた四角の線に合わせて囲う
const SNAP=new Map();
function snap(big,pg,b){
  const key=K.id+'|'+bkey(pg,b); if(SNAP.has(key)) return SNAP.get(key);
  const SC=3, e=2.5; let out={t:'text',b};
  try{
    const X0=Math.max(0,Math.floor((b[0]-e)*SC)), Y0=Math.max(0,Math.floor((b[1]-e)*SC)), X1=Math.min(big.width,Math.ceil((b[2]+e)*SC)), Y1=Math.min(big.height,Math.ceil((b[3]+e)*SC));
    const W=X1-X0, H=Y1-Y0, bw=b[2]-b[0], bh=b[3]-b[1];
    if(W>3&&H>3&&W*H<8e6){
      const d=big.getContext('2d',{willReadFrequently:true}).getImageData(X0,Y0,W,H).data, dark=new Uint8Array(W*H), rowN=new Uint32Array(H), colN=new Uint32Array(W);
      for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const i=(y*W+x)*4; if(d[i+3]>128&&(d[i]*0.3+d[i+1]*0.59+d[i+2]*0.11)<175){ dark[y*W+x]=1; rowN[y]++; colN[x]++; } }
      const P=v=>v/SC;
      // 線：細長い枠の中を、ほぼ端から端まで通る1本の線
      const thin=Math.min(bw,bh)<=18&&Math.max(bw,bh)>=Math.max(20,3*Math.min(bw,bh));
      if(thin){
        // 文字の高さほどの枠（5pt 以上）で、線のほかにインクが多いものは文字（表の罫線に引かれない）
        const tot=rowN.reduce((a,v)=>a+v,0), rest=(arr,i)=>Math.min(bw,bh)<5?0:tot-[i-2,i-1,i,i+1,i+2].reduce((a,j)=>a+(arr[j]||0),0);
        if(bh>=bw){ let c=0; for(let x=1;x<W;x++) if(colN[x]>colN[c]) c=x;
          if(colN[c]>=0.4*bh*SC&&rest(colN,c)<colN[c]){ let a=-1,z=-1; for(let y=0;y<H;y++) if(dark[y*W+c]){ if(a<0)a=y; z=y; }
            const x=P(X0+c+0.5); out={t:'line',seg:[x,P(Y0+a),x,P(Y0+z+1)],b:[x-1,P(Y0+a),x+1,P(Y0+z+1)]}; } }
        else { let r=0; for(let y=1;y<H;y++) if(rowN[y]>rowN[r]) r=y;
          if(rowN[r]>=0.4*bw*SC&&rest(rowN,r)<rowN[r]){ let a=-1,z=-1; for(let x=0;x<W;x++) if(dark[r*W+x]){ if(a<0)a=x; z=x; }
            const y=P(Y0+r+0.5); out={t:'line',seg:[P(X0+a),y,P(X0+z+1),y],b:[P(X0+a),y-1,P(X0+z+1),y+1]}; } }
      }
      if(out.t==='text'&&Math.min(bw,bh)>=24){
        // 矩形：枠の縁の近くに、辺の長さの大半を通る線が上下左右にあるもの
        const near=(arr,from,to,len)=>{ let best=-1; for(let i=Math.max(0,from);i<=Math.min(arr.length-1,to);i++) if(arr[i]>=0.7*len&&(best<0||arr[i]>arr[best])) best=i; return best; };
        const e2=Math.round((e+2)*SC), top=near(rowN,0,e2,bw*SC), bot=near(rowN,H-1-e2,H-1,bw*SC), lef=near(colN,0,e2,bh*SC), rig=near(colN,W-1-e2,W-1,bh*SC);
        if(top>=0&&bot>=0&&lef>=0&&rig>=0) out={t:'rect',b:[P(X0+lef),P(Y0+top),P(X0+rig+1),P(Y0+bot+1)]};
        else out={t:'area',b};   // 図面の線と合わない広い範囲は、そのままの範囲を囲う
      }
      if(out.t==='text'){
        // 文字：インクのある範囲に縮める（表の罫線は除く）
        let x0=W,y0=H,x1=-1,y1=-1;
        for(let y=0;y<H;y++){ if(rowN[y]>W*0.8) continue; for(let x=0;x<W;x++){ if(!dark[y*W+x]||colN[x]>H*0.8) continue; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } }
        if(x1>=0){ const nb=[P(X0+x0),P(Y0+y0),P(X0+x1+1),P(Y0+y1+1)], nw=nb[2]-nb[0], nh=nb[3]-nb[1];
          if(nw>=Math.min(bw*0.25,3)&&nh>=Math.min(bh*0.25,3)) out={t:'text',b:nb}; }
      }
    }
  }catch(err){ console.error(err); }
  SNAP.set(key,out); return out;
}
// 描く：k＝ページ1ptあたりの描画単位、u＝画面1pxあたりの描画単位（線の太さ・余白を画面上でそろえる）
function overlay(list,ox,oy,k,u){
  const X=v=>(v-ox)*k, Y=v=>(v-oy)*k, r=11*u;
  return list.map(({s:sh,n,how,dim})=>{ const c=HOW[how][1], sw=(dim?1:2)*u; let g='', mx, my;
    if(sh.t==='line'){ const [a,b2,c2,d2]=sh.seg;
      g=`<line x1="${X(a)}" y1="${Y(b2)}" x2="${X(c2)}" y2="${Y(d2)}" style="stroke:${c};stroke-opacity:${dim?.18:.32};stroke-width:${(dim?6:10)*u};stroke-linecap:round"/><line x1="${X(a)}" y1="${Y(b2)}" x2="${X(c2)}" y2="${Y(d2)}" style="stroke:${c};stroke-width:${sw}"/>`;
      mx=Math.max(X(a),X(c2))+r*0.9; my=Math.min(Y(b2),Y(d2))-r*0.2; }
    else { const p=(sh.t==='text'?3:sh.t==='rect'?1.5:0)*u, [b0,b1,b2,b3]=sh.b, x=X(b0)-p, y=Y(b1)-p, w=X(b2)-X(b0)+2*p, h=Y(b3)-Y(b1)+2*p;
      g=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${2*u}" style="stroke:${c};stroke-width:${sw};fill:${dim?'none':c+(sh.t==='text'?'18':'14')};${sh.t==='area'?`stroke-dasharray:${6*u} ${4*u}`:''}"/>`;
      mx=x+w+r*0.7; my=y-r*0.5; }
    return g+(n!==''?`<g class="mk"><circle cx="${mx}" cy="${my}" r="${r}" style="fill:${c}"/><text x="${mx}" y="${my}" style="font-size:${r*1.15}px">${n}</text></g>`:''); }).join(''); }
let tok=0;
async function stage(sp){
  const stg=document.getElementById('st'), cb=document.getElementById('cb'); if(!stg) return; const t=++tok;
  if(!sp){ stg.style.width='auto'; stg.style.height='auto'; stg.onclick=null; stg.innerHTML=''; return; }
  const pg=s.vpage||sp.page, big=await bigPage(pg); if(t!==tok) return;
  const mine=sp.boxes.filter(e=>e.page===pg).map(e=>snap(big,pg,e.box)); if(!mine.length) return;
  let x0=Math.min(...mine.map(m=>m.b[0])),y0=Math.min(...mine.map(m=>m.b[1])),x1=Math.max(...mine.map(m=>m.b[2])),y1=Math.max(...mine.map(m=>m.b[3])); const pad=40, mw=340, mh=230; x0-=pad; y0-=pad; x1+=pad; y1+=pad;
  if(x1-x0<mw){ const c=(x0+x1)/2; x0=c-mw/2; x1=c+mw/2; } if(y1-y0<mh){ const c=(y0+y1)/2; y0=c-mh/2; y1=c+mh/2; }
  const SC=3, pw=big.width/SC, ph=big.height/SC; x0=Math.max(0,x0); y0=Math.max(0,y0); x1=Math.min(pw,x1); y1=Math.min(ph,y1);
  const c=document.createElement('canvas'); c.width=Math.round((x1-x0)*SC); c.height=Math.round((y1-y0)*SC);
  c.getContext('2d').drawImage(big,x0*SC,y0*SC,c.width,c.height,0,0,c.width,c.height);
  // 切り抜きには、選んだ拾いだけを出す（他の拾いは図面全体で見る）
  const hw=groupsOf(sp)[0].how, list=mine.map((m,i)=>({s:m,n:i?'':sp.no,how:hw}));
  const box=cb.getBoundingClientRect(), k=Math.min((box.width-28)/c.width,(box.height-28)/c.height);
  stg.style.width=c.width*k+'px'; stg.style.height=c.height*k+'px'; stg.innerHTML=''; stg.appendChild(c);
  stg.insertAdjacentHTML('beforeend',`<svg viewBox="0 0 ${c.width} ${c.height}" preserveAspectRatio="none" aria-hidden="true">${overlay(list,x0,y0,SC,1/k)}</svg>`);
  stg.onclick=()=>sheet(pg,visSpots().filter(o=>o.pages.includes(pg)),sp.k);
}
// 幅・高さなどの組は、1枚の札に値を横に並べる
// 幅×高さの組には、開口面積と、同じ記号に塗装係数があれば1か所の塗装面積を添える（計算は見積の計算と同じ：W×H×係数×塗装範囲、小数2位で丸め）
function areaLine(sp,g){
  if(g.length!==2||g[0].unit!=='m'||g[1].unit!=='m'||!/幅/.test(subName(sp,g[0]))||!/高さ/.test(subName(sp,g[1]))) return '';
  const r2=v=>Math.round(v*100)/100, num=v=>v===''||v==null||isNaN(v)?null:+v;
  const out=new Map();
  for(const w of g[0].parts){ const h=g[1].parts.find(p=>p.bld===w.bld); if(!h) continue;
    const W=num(valOf(w)), H=num(valOf(h)); if(W==null||H==null) continue;
    const hd=headOf(w), fit=k=>hd?s.res.parts.find(p=>p.bld===w.bld&&p.key===hd+'：'+k):null, cp=fit('塗装係数'), rp=fit('塗装範囲');
    const c=cp?num(valOf(cp)):null, r=rp?num(valOf(rp)):1, A=r2(W*H);
    let t=`開口面積　${fv(W,'m')} × ${fv(H,'m')} ＝ <b>${f2(A)}㎡</b>`;
    if(cp&&c!=null&&r!=null) t+=`<br>1か所の塗装面積　${f2(A)} × ${c.toFixed(1)}（塗装係数）${r===1?'':' × '+r+'（片面）'} ＝ <b>${f2(r2(W*H*c*r))}㎡</b>`;
    else if(cp||fit('1か所の面積')) t+='<br>1か所の塗装面積　塗装係数表に当てはまる行がないため、数量の確認画面で入力';
    out.set(t,(out.get(t)||[]).concat(w.bld)); }
  if(!out.size) return '';
  return `<div class="pka">${[...out].map(([t,b])=>(out.size>1?`<span class="bn">${esc(b.join('、'))}</span>`:'')+`<p>${t}</p>`).join('')}</div>`; }
function pairCard(sp,g){ const hs=[...new Set(g.map(x=>x.how))], bl=[...new Set(g.map(x=>bldsText(x.parts)))];
  const inp=(ps,x,lab)=>`<input type="${isNaN(valOf(ps[0]))?'text':'number'}" step="any" data-ids="${esc(ps.map(p=>p.id).join('\n'))}" value="${esc(valOf(ps[0])??'')}" class="${ps.some(changed)?'chg':''}" aria-label="${esc(lab)}"><em>${esc(x.unit||'')}</em>`;
  return `<div class="pkg"><div class="t"><b>${esc(spotName(sp))}</b>${hs.map(h=>`<span class="hw" style="--c:${HOW[h][1]};--b:${HOW[h][2]}">${HOW[h][0]}</span>`).join('')}</div>
  <div class="pkw" style="--n:${g.length}">${g.map(x=>{ const sub=subName(sp,x);
    return `<div><span class="sl">${esc(sub)}</span>${uniform(x.parts)?`<div class="iv">${inp(x.parts,x,x.name)}</div>`:x.parts.map(p=>`<div class="iv"><span class="bn">${esc(p.bld)}</span>${inp([p],x,p.bld+' '+x.name)}</div>`).join('')}${x.note?`<small>${esc(x.note)}</small>`:''}</div>`; }).join('')}</div>
  ${areaLine(sp,g)}
  ${bl.length===1&&g.every(x=>uniform(x.parts))?`<small>${esc(bl[0])}</small>`:''}</div>`; }
function panel(sp){
  const dr=document.getElementById('dr');
  if(!sp){ dr.innerHTML=''; return; }
  const g=groupsOf(sp), its=[...new Map(sp.parts.flatMap(p=>itemsUsing(p)).map(x=>[x.key,x])).values()];
  dr.innerHTML=`<div><div class="rh"><b>図面の拾い No.${sp.no}</b><span>${esc(sp.pages.map(pgName).join('、'))}</span></div>${sp.boxes.length>1?`<p class="note2">図面の${sp.boxes.length}か所から拾っています</p>`:''}
  ${sp.label&&!sp.pair?`<p class="note2">${esc(sp.label)}</p>`:''}
  ${side(sp)?pairCard(sp,g):g.map(x=>{ const h=HOW[x.how], one=uniform(x.parts);
    return `<div class="pkg"><div class="t"><b>${esc(x.name)}</b><span class="hw" style="--c:${h[1]};--b:${h[2]}">${h[0]}</span></div>
    ${x.note?`<small>${esc(x.note)}</small>`:''}
    ${one?`<div class="iv"><input type="${isNaN(valOf(x.parts[0]))?'text':'number'}" step="any" data-ids="${esc(x.parts.map(p=>p.id).join('\n'))}" value="${esc(valOf(x.parts[0])??'')}" class="${x.parts.some(changed)?'chg':''}" aria-label="${esc(x.name)}"><em>${esc(x.unit||'')}</em><span class="bl">${esc(bldsText(x.parts))}</span></div>`
      :x.parts.map(p=>`<div class="iv"><span class="bn">${esc(p.bld)}</span><input type="number" step="any" data-ids="${esc(p.id)}" value="${esc(valOf(p)??'')}" class="${changed(p)?'chg':''}" aria-label="${esc(p.bld+' '+x.name)}"><em>${esc(x.unit||'')}</em></div>`).join('')}
    </div>`; }).join('')}
  <h5>この値を使う見積項目（${its.length}）</h5><div class="pkuse">${its.map(x=>`<a href="#" data-it="${esc(x.key)}">${esc(x.name)}<span>${esc(x.unit)}</span></a>`).join('')||'<p class="note2">なし</p>'}</div></div>`;
  dr.querySelectorAll('input[data-ids]').forEach(inp=>inp.onchange=()=>{ for(const id of inp.dataset.ids.split('\n')){ if(inp.value==='') delete s.vals[id]; else s.vals[id]=inp.value; }
    recompute(); list(); panel(spotOf(s.sp)); });
  dr.querySelectorAll('[data-it]').forEach(a=>a.onclick=e=>{ e.preventDefault(); const x=itemOf(a.dataset.it), b=sp.parts.map(p=>p.bld).find(b=>perOf(x,b))||s.res.blds[0]; s.xt='i'; s.cell={k:x.key,b}; go(2); });
}
// 図面全体（拾い箇所の枠つき）
async function sheet(no,sps,selK){
  const m=document.createElement('div'); m.className='modal'; m.innerHTML=`<div class="sheet"><div class="h"><b>${esc(pgName(no))}</b><button class="btn sec" id="og">原本</button><button class="btn sec" id="cl">閉じる</button></div><div class="b" id="sb"></div></div>`;
  document.body.appendChild(m); m.onclick=e=>{ if(e.target===m) m.remove(); }; m.querySelector('#cl').onclick=()=>m.remove();
  m.querySelector('#og').onclick=()=>{ m.remove(); original(no); };
  const pg=await s.doc.getPage(no), vp0=pg.getViewport({scale:1}), k=Math.min((window.innerWidth-60)/vp0.width,(window.innerHeight-110)/vp0.height);
  const c=await renderCanvas(pg,k*(window.devicePixelRatio||1)); c.style.width=vp0.width*k+'px'; c.style.height=vp0.height*k+'px';
  const sb=m.querySelector('#sb'); sb.appendChild(c);
  const big=await bigPage(no);
  const list=sps.flatMap(sp=>sp.boxes.filter(e=>e.page===no).map((e,i)=>({s:snap(big,no,e.box),n:i?'':sp.no,how:groupsOf(sp)[0].how,dim:!!selK&&sp.k!==selK})));
  if(list.length) sb.insertAdjacentHTML('beforeend',`<svg width="${vp0.width*k}" height="${vp0.height*k}">${overlay(list,0,0,k,0.8)}</svg>`);
}
// 原本：枠を付けずに、図面をそのまま大きく見る（クリックで拡大・縮小）
async function original(no){
  const m=document.createElement('div'); m.className='modal'; m.innerHTML=`<div class="sheet orig"><div class="h"><b>原本　${esc(pgName(no))}</b><span style="font-size:12px;color:var(--sub)">図面をクリックで拡大／縮小</span><button class="btn sec" id="cl">閉じる</button></div><div class="b" id="sb"></div></div>`;
  document.body.appendChild(m); m.onclick=e=>{ if(e.target===m) m.remove(); }; m.querySelector('#cl').onclick=()=>m.remove();
  const pg=await s.doc.getPage(no), vp0=pg.getViewport({scale:1}), fit=Math.min((window.innerWidth-60)/vp0.width,(window.innerHeight-110)/vp0.height);
  const sb=m.querySelector('#sb'); let z=1; const dpr=window.devicePixelRatio||1;
  const c=await renderCanvas(pg,Math.min(4,fit*2.5*dpr)); const setZ=()=>{ c.style.width=vp0.width*fit*z+'px'; c.style.height=vp0.height*fit*z+'px'; c.style.cursor=z>1?'zoom-out':'zoom-in'; };
  setZ(); sb.appendChild(c); sb.style.maxWidth=(window.innerWidth-60)+'px'; sb.style.maxHeight=(window.innerHeight-110)+'px';
  c.onclick=e=>{ const r=c.getBoundingClientRect(), fx=(e.clientX-r.left)/r.width, fy=(e.clientY-r.top)/r.height; z=z>1?1:2.5; setZ();
    if(z>1){ sb.scrollLeft=fx*c.offsetWidth-sb.clientWidth/2; sb.scrollTop=fy*c.offsetHeight-sb.clientHeight/2; } };
}

/* ---------- 3 数量の確認・転記 ---------- */
// 図面にない値（設定値・入力）は、名前と初めの値が同じものを1行にまとめる
function setVals(){ const g=new Map();
  for(const p of P()){ if(DRAW.has(p.how)) continue; const k=p.name+'|'+p.how+'|'+String(p.manual?p.val:s.ai[p.id]); if(!g.has(k)) g.set(k,{name:p.name,how:p.how,unit:p.unit,why:p.why,parts:[]}); g.get(k).parts.push(p); }
  return [...g.values()].sort((a,b)=>(a.how==='input'?0:1)-(b.how==='input'?0:1)); }
function p3(){
  if(!['i','v','c','d'].includes(s.xt)) s.xt='i';
  main.innerHTML=`<div class="pktop"><div class="kind" role="group" aria-label="表">${[['i','見積項目表'],['v','図面にない値'],['c','計算書'],['d','図面の拾い一覧']].map(([k,l])=>`<button data-x="${k}" aria-pressed="${k===s.xt}">${l}</button>`).join('')}</div>
  <span class="sp"></span><span class="pkc"><b>${needAll()}</b>未入力（図面にない値）</span><button class="btn" id="dl">Excelを保存</button></div>
  <div class="x3 ${s.xt==='i'?'':'one'}"><div class="xl" id="xl"></div>${s.xt==='i'?'<div class="xd" id="xd"></div>':''}</div>
  <div class="keys">${Object.keys(HOW).map(h=>`<span><i style="background:${HOW[h][2]};border-color:${HOW[h][1]}"></i>${HOW[h][0]}</span>`).join('')}<span><i style="background:#FFF6EA"></i>直した値</span></div>`;
  main.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{ s.xt=b.dataset.x; p3(); });
  document.getElementById('dl').onclick=download;
  const xl=document.getElementById('xl'), B=s.res.blds;
  if(s.xt==='i'){
    if(!s.cell||!itemOf(s.cell.k)||!perOf(itemOf(s.cell.k),s.cell.b)){ const x=IT().find(x=>(x.per||[]).length); s.cell=x?{k:x.key,b:x.per[0].bld}:null; }
    const secs=[...new Set(IT().map(x=>x.sec||''))];
    xl.innerHTML=`<table><thead><tr><th>見積項目</th><th>単位</th><th>種類</th>${B.map(b=>`<th>${esc(b)}</th>`).join('')}<th>計</th></tr></thead><tbody>`+
      secs.map(sec=>`<tr class="sec"><td colspan="${B.length+4}">${esc(sec)}</td></tr>`+IT().filter(x=>(x.sec||'')===sec).map(x=>{ const v=B.map(b=>qty(x,b));
        return `<tr><td class="nmc" title="${esc(x.name)}">${esc(x.name)}</td><td>${esc(x.unit)}</td><td><span class="kd kd-${x.kind}">${KS[x.kind]}</span></td>${B.map((b,i)=>v[i]===undefined?'<td></td>':`<td class="n cell ${s.cell&&s.cell.k===x.key&&s.cell.b===b?'sel':''} ${v[i]===null?'wait':''}" data-k="${esc(x.key)}" data-b="${esc(b)}">${fq(v[i])}</td>`).join('')}<td class="n"><b>${v.some(q=>q===null)?(v.some(q=>q!=null)?f2(v.reduce((a,b)=>a+(b||0),0))+'<small class="wt">＋入力待ち</small>':'入力待ち'):f2(v.reduce((a,b)=>a+(b||0),0))}</b></td></tr>`; }).join('')).join('')+`</tbody></table>`;
    xl.querySelectorAll('td.cell').forEach(td=>td.onclick=()=>{ s.cell={k:td.dataset.k,b:td.dataset.b}; xl.querySelectorAll('td.sel').forEach(e=>e.classList.remove('sel')); td.classList.add('sel'); cellPanel(); });
    cellPanel();
  } else if(s.xt==='v'){
    const g=setVals();
    xl.innerHTML=`<table><thead><tr><th>項目</th><th>値</th><th>単位</th><th>取り方</th><th>使う棟</th><th>理由</th><th>状態</th></tr></thead><tbody>`+
      g.map((x,i)=>{ const h=HOW[x.how]; return `<tr><td>${esc(x.name)}</td><td><input type="number" step="any" class="vin ${x.parts.some(changed)?'chg':''}" data-g="${i}" value="${esc(valOf(x.parts[0])??'')}"></td><td>${esc(x.unit||'')}</td><td style="background:${h[2]}">${h[0]}</td><td class="wr">${esc(bldsText(x.parts))}</td><td class="wr">${esc(x.why||'')}</td><td>${x.how==='input'?(x.parts.some(missing)?'<span style="color:#C8323C">未入力</span>':'入力済み'):''}</td></tr>`; }).join('')+`</tbody></table>`;
    xl.querySelectorAll('input.vin').forEach(inp=>inp.onchange=()=>{ for(const p of g[+inp.dataset.g].parts){ if(inp.value==='') delete s.vals[p.id]; else s.vals[p.id]=inp.value; } recompute(); p3(); });
    xl.querySelectorAll('input[data-ok]').forEach(cb=>cb.onchange=()=>{ for(const p of g[+cb.dataset.ok].parts) s.ok[p.id]=cb.checked; p3(); });
  } else if(s.xt==='c'){
    xl.innerHTML=`<table><thead><tr><th>棟</th><th>見積項目</th><th>行</th><th>式</th><th>計</th></tr></thead><tbody>`+
      B.map(b=>IT().map(x=>{ const q=perOf(x,b); if(!q) return ''; return `<tr class="est"><td>${esc(b)}</td><td colspan="3">${esc(x.name)}（${esc(x.unit)}）</td><td class="n">${fq(qty(x,b))}</td></tr>`+
        (q.rows||[]).map(r=>{ const [e,v]=rowCells(r); return `<tr><td></td><td></td><td>${esc(r.label||'')}</td><td>${esc(e)}</td><td class="n">${v}</td></tr>`; }).join(''); }).join('')).join('')+`</tbody></table>`;
  } else {
    xl.innerHTML=`<table><thead><tr><th>No.</th><th>図面</th><th>拾い項目</th><th>値</th><th>単位</th><th>取り方</th><th>使う棟</th></tr></thead><tbody>`+
      spots().flatMap(sp=>groupsOf(sp).map((x,j)=>`<tr><td>${j?'':sp.no}</td><td>${j?'':esc(pgName(sp.page))}</td><td>${esc(x.name)}</td><td class="n ${x.parts.some(changed)?'ed2':''}">${uniform(x.parts)?esc(fv(valOf(x.parts[0]),x.unit)):'棟で異なる'}</td><td>${esc(x.unit||'')}</td><td style="background:${HOW[x.how][2]}">${HOW[x.how][0]}</td><td>${esc(bldsText(x.parts))}</td></tr>`)).join('')+`</tbody></table>`;
    xl.querySelectorAll('tbody tr').forEach(tr=>tr.style.cursor='default');
  }
}
// 選んだ欄の計算：図面から拾った値と、それに足した計算式
function cellPanel(){
  const xd=document.getElementById('xd'); if(!xd) return;
  if(!s.cell){ xd.innerHTML=''; return; }
  const x=itemOf(s.cell.k), b=s.cell.b, q=perOf(x,b), ps=usesOf(x,b);
  const dp=ps.filter(p=>DRAW.has(p.how)), np=ps.filter(p=>!DRAW.has(p.how));
  xd.innerHTML=`<div class="rh"><b>${esc(x.name)}</b><span>${esc(b)}</span><span class="kd kd-${x.kind}">${KN[x.kind]}</span></div>
  ${x.kind==='same'&&x.same?`<p class="note2">「${esc((itemOf(x.same)||{}).name||x.same)}」と同じ数量です</p>`:''}
  <h5>計算式</h5><div class="pkrows">${(q.rows||[]).map(r=>{ const [e,v]=rowCells(r); return `<div><span class="l">${esc(r.label||'')}</span><span class="e">${esc(e)}</span><span class="o">${v}</span></div>`; }).join('')||'<p class="note2">拾った値をそのまま数量にします</p>'}</div>
  <div class="res2"><div class="r">${qty(x,b)===null?'入力待ち':f2(q.qty)+'<small>'+esc(x.unit)+'</small>'}</div>${qty(x,b)===null?'<p class="note2">下の「図面にない値」を入れると計算します</p>':''}</div>
  <h5>図面から拾った値（${dp.length}）</h5>${dp.map(p=>{ const sp=spotsOfPart(p)[0], h=HOW[p.how];
    return `<div class="pkp"><b style="background:${h[1]}">${sp?sp.no:'—'}</b><div class="nm">${sp?`<a href="#" data-sp="${esc(sp.k)}">${esc(p.name)}</a>`:esc(p.name)}<small>${sp?esc(pgName(sp.page)):''}</small></div><span class="v ${changed(p)?'chq':''}">${esc(fv(valOf(p),p.unit))}</span><em>${esc(p.unit||'')}</em><span class="hw" style="--c:${h[1]};--b:${h[2]}">${h[0]}</span></div>`; }).join('')||'<p class="note2">なし</p>'}
  <h5>図面にない値（${np.length}）</h5>${np.map(p=>{ const h=HOW[p.how];
    return `<div class="pkp ${needs(p)?'need':''}"><b style="background:${h[1]}">—</b><div class="nm">${esc(p.name)}<small>${esc(p.why||'')}</small></div><input type="number" step="any" data-id="${esc(p.id)}" value="${esc(valOf(p)??'')}" class="${changed(p)?'chg':''}" aria-label="${esc(p.name)}"><em>${esc(p.unit||'')}</em><span class="hw" style="--c:${h[1]};--b:${h[2]}">${h[0]}</span></div>`; }).join('')||'<p class="note2">なし</p>'}`;
  xd.querySelectorAll('input[data-id]').forEach(inp=>inp.onchange=()=>{ const id=inp.dataset.id; if(inp.value==='') delete s.vals[id]; else s.vals[id]=inp.value; recompute(); p3(); });
  xd.querySelectorAll('[data-sp]').forEach(a=>a.onclick=e=>{ e.preventDefault(); s.sp=a.dataset.sp; s.f2='*'; go(1); });
}
async function download(){
  const wb=new ExcelJS.Workbook(); wb.creator='AITech 図面積算AI'; const B=s.res.blds, T=`${s.res.title||K.label}${s.grp?'　'+s.grp+'塗装':''}`;
  const font={name:'Meiryo UI',size:10}, head={type:'pattern',pattern:'solid',fgColor:{argb:'FFEEF2F5'}}, edc={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFF6EA'}};
  const bd={style:'thin',color:{argb:'FFC7CFD7'}}, border={top:bd,left:bd,bottom:bd,right:bd};
  const sheetOf=(name,title,cols,rows,widths)=>{ const ws=wb.addWorksheet(name,{views:[{state:'frozen',ySplit:3}]});
    ws.getCell('A1').value=title; ws.getCell('A1').font={...font,size:14,bold:true};
    ws.getRow(3).values=cols; ws.getRow(3).eachCell(c=>{c.fill=head;c.font={...font,bold:true};c.border=border;});
    rows.forEach((r,i)=>{ const row=ws.getRow(4+i); row.values=r.v; row.eachCell({includeEmpty:true},(c,k)=>{ if(k<=cols.length){ c.font=font; c.border=border; } }); if(r.ed) r.ed.forEach(k=>row.getCell(k).fill=edc); });
    widths.forEach((w,i)=>ws.getColumn(i+1).width=w); return ws; };
  const num=v=>v==null||v===''||isNaN(v)?null:+v;
  sheetOf('見積項目表',`${T}　見積項目表`,['区分','見積項目','単位','種類',...B,'計'],
    IT().map(x=>{ const v=B.map(b=>qty(x,b)); return {v:[x.sec||'',x.name,x.unit,KN[x.kind],...v.map(q=>q===null?'入力待ち':q??null),v.some(q=>q===null)?'入力待ちを含む':Math.round(v.reduce((a,b)=>a+(b||0),0)*100)/100]}; }),[14,34,6,10,...B.map(()=>10),12]);
  const rows=[]; for(const b of B) for(const x of IT()){ const q=perOf(x,b); if(!q) continue; const qq=qty(x,b); rows.push({v:[b,x.name,'','',qq===null?'入力待ち':qq]}); for(const r of q.rows||[]){ const w=rowWait(r); rows.push({v:['','',r.label||'',w?'（入力待ち）':r.expr||'',w?null:r.val]}); } }
  sheetOf('計算書',`${T}　計算書`,['棟','見積項目','行','式','計'],rows,[10,34,24,44,12]);
  sheetOf('図面の拾い',`${T}　図面の拾い`,['No.','図面','拾い項目','値','単位','取り方','使う棟'],
    spots().flatMap(sp=>groupsOf(sp).map((x,j)=>({v:[j?null:sp.no,j?'':pgName(sp.page),x.name,uniform(x.parts)?num(valOf(x.parts[0])):'棟で異なる',x.unit||'',HOW[x.how][0],bldsText(x.parts)],ed:x.parts.some(changed)?[4]:[]}))),[6,26,30,10,6,12,30]);
  sheetOf('図面にない値',`${T}　図面にない値`,['項目','値','単位','取り方','使う棟','理由','状態'],
    setVals().map(x=>({v:[x.name,num(valOf(x.parts[0])),x.unit||'',HOW[x.how][0],bldsText(x.parts),x.why||'',x.how==='input'?(x.parts.some(missing)?'未入力':'入力済み'):''],ed:x.parts.some(changed)?[2]:[]})),[30,10,6,10,30,50,10]);
  const buf=await wb.xlsx.writeBuffer(), blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const t=new Date(), stamp=`${t.getFullYear()}${String(t.getMonth()+1).padStart(2,'0')}${String(t.getDate()).padStart(2,'0')}`;
  window.__xlsx=buf;
  try{ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`${K.label}${s.grp?'_'+s.grp:''}_数量_${stamp}.xlsx`; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},2000); }catch(e){ console.error(e); }
}
window.addEventListener('resize',()=>{ if(s&&s.step===1&&s.res&&document.getElementById('st')) stage(spotOf(s.sp)); });
return {enter,load,preload,wait};
};
})();
