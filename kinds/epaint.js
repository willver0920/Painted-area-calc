// 江戸川台 建具・鉄部等塗装（主棟9棟＋付属棟）の読み取りと計算。ブラウザ・Node共通。
// 入力は pdf.js の文書だけ。図面の寸法・か所数と、塗装係数表などの設定値から数量を出す。
(function(root){

/* ---------- 文字と線の取り出し（ページ左上原点の pt） ---------- */
// 文字：基準点（x,y）と箱（x0..y1）。影付きで同じ文字が重なるので、2.5pt以内の同じ文字は1つにまとめる
async function pageTexts(page){
  const vp=page.getViewport({scale:1}), tc=await page.getTextContent(), out=[];
  for(const it of tc.items){
    const s=(it.str||'').trim(); if(!s) continue;
    const [a,b,c,d,e,f]=it.transform; const [x,y]=vp.convertToViewportPoint(e,f);
    if(out.some(o=>o.s===s&&Math.abs(o.x-x)<2.5&&Math.abs(o.y-y)<2.5)) continue;
    const h=Math.hypot(c,d), L=Math.hypot(a,b)||1, ux=a/L, uy=b/L, w=it.width||0;
    const pts=[[e,f],[e+ux*w,f+uy*w],[e-uy*h,f+ux*h],[e+ux*w-uy*h,f+uy*w+ux*h]].map(p=>vp.convertToViewportPoint(p[0],p[1]));
    const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]);
    // 画面上の字の向き：h＝横書き、v＝縦（下から上）、o＝斜め（奥行の寸法など）
    const q=vp.convertToViewportPoint(e+a,f+b), ang=Math.atan2(q[1]-y,q[0]-x), sn=Math.abs(Math.sin(ang)), cs=Math.abs(Math.cos(ang));
    const dir=sn<0.17?'h':cs<0.17?'v':'o';
    out.push({s,x:+x.toFixed(1),y:+y.toFixed(1),vert:Math.abs(b)>Math.abs(a),dir,up:q[1]<y,x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys)});
  }
  return out;
}
// 線：stroke された折れ線を線分にする
async function pageSegs(page,OPS){
  const vp=page.getViewport({scale:1}), ol=await page.getOperatorList(), out=[];
  let ctm=[1,0,0,1,0,0], stack=[], lw=1, cur=[];
  const mul=(m,n)=>[m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
  const tp=(x,y)=>{const X=ctm[0]*x+ctm[2]*y+ctm[4], Y=ctm[1]*x+ctm[3]*y+ctm[5]; return vp.convertToViewportPoint(X,Y);};
  const sc=()=>Math.sqrt(Math.abs(ctm[0]*ctm[3]-ctm[1]*ctm[2]));
  for(let i=0;i<ol.fnArray.length;i++){
    const fn=ol.fnArray[i], args=ol.argsArray[i];
    if(fn===OPS.save) stack.push([ctm,lw]);
    else if(fn===OPS.restore){ const t=stack.pop(); if(t){ctm=t[0];lw=t[1];} }
    else if(fn===OPS.transform) ctm=mul(ctm,args);
    else if(fn===OPS.setLineWidth) lw=args[0];
    else if(fn===OPS.constructPath){
      const ops=args[0], a=args[1]; let k=0, poly=null;
      for(const op of ops){
        if(op===OPS.moveTo){ poly=[tp(a[k],a[k+1])]; cur.push(poly); k+=2; }
        else if(op===OPS.lineTo){ if(!poly){poly=[];cur.push(poly);} poly.push(tp(a[k],a[k+1])); k+=2; }
        else if(op===OPS.curveTo){ if(poly) poly.push(tp(a[k+4],a[k+5])); k+=6; }
        else if(op===OPS.curveTo2||op===OPS.curveTo3){ if(poly) poly.push(tp(a[k+2],a[k+3])); k+=4; }
        else if(op===OPS.rectangle){ const [x,y,w,h]=a.slice(k,k+4); cur.push([tp(x,y),tp(x+w,y),tp(x+w,y+h),tp(x,y+h),tp(x,y)]); poly=null; k+=4; }
        else if(op===OPS.closePath){ if(poly&&poly.length) poly.push(poly[0]); }
      }
    }
    else if(fn===OPS.stroke||fn===OPS.closeStroke||fn===OPS.fillStroke||fn===OPS.eoFillStroke||fn===OPS.closeFillStroke||fn===OPS.closeEOFillStroke){
      const w=lw*sc(); for(const p of cur) if(p.length>1) out.push({pts:p,lw:w}); cur=[];
    }
    else if(fn===OPS.endPath||fn===OPS.fill||fn===OPS.eoFill) cur=[];
  }
  const S=[];
  for(const q of out) for(let i=1;i<q.pts.length;i++){ const A=q.pts[i-1],B=q.pts[i]; S.push({x1:A[0],y1:A[1],x2:B[0],y2:B[1],lw:q.lw}); }
  return S;
}

/* ---------- 小さな道具 ---------- */
const NF=s=>String(s).normalize('NFKC').replace(/\s+/g,'');
const num=s=>+String(s).replace(/,/g,'').replace(/[()（）]/g,'');
const inBox=(T,x0,y0,x1,y1)=>T.filter(t=>t.x>=x0&&t.x<=x1&&t.y>=y0&&t.y<=y1);
const find=(T,re,box)=>(box?inBox(T,...box):T).filter(t=>re.test(t.s));
const r2=v=>Math.round((v+1e-9)*100)/100;              // 各行を小数2位で丸めてから足す
const PI=3.14;                                          // 円周率は 3.14 とする
const f=v=>v==null?"（空）":String(+(+v).toFixed(4));   // 式の中の数字（値が空なら「（空）」）
const S=(page,t,label)=>t?{page,box:[t.x0,t.y0,t.x1,t.y1],label:label||t.s}:null;
const srcs=(page,arr)=>arr.filter(Boolean).map(t=>S(page,t));

/* ---------- 塗装係数表（UR様式『塗装係数表』の値。図面には係数が無い） ---------- */
const KEISU={
  doors:[
    {row:25,name:'片開きフラッシュドア／片引きフラッシュドア',k:2.9},
    {row:27,name:'片開きガラスドア',k:1.8},
    {row:29,name:'額入り片開きフラッシュドア（ガラリ付）',k:2.9},
    {row:31,name:'額入り片開きフラッシュドア／額入り片引きフラッシュドア',k:2.5},
    {row:33,name:'額入り両開きフラッシュドア',k:2.2},
    {row:35,name:'両開きフラッシュドア／引違いフラッシュドア',k:2.6},
    {row:7,name:'両開きフラッシュドア（ガラリ付）',k:3.0},
    {row:20,name:'ガラリ',k:4.2},
    {row:5,name:'片引きフラッシュドア（ガラリ付）',k:3.3}],
  rail:{row:18,name:'階段手すり 手すり子',k:2.16}
};
// 建具の名称と姿図のガラリの有無で係数表の行を選ぶ
function doorK(name,garari){
  const pick=re=>KEISU.doors.find(d=>re.test(d.name));
  if(/ガラリ/.test(name)&&!/(ドア|扉|戸)/.test(name)) return pick(/^ガラリ$/);
  if(/額入/.test(name)&&/片開/.test(name)) return garari?pick(/額入り片開きフラッシュドア（ガラリ付）/):pick(/^額入り片開きフラッシュドア／/);
  if(/両開/.test(name)) return garari?pick(/^両開きフラッシュドア（ガラリ付）/):pick(/^両開きフラッシュドア／/);
  if(/片開/.test(name)) return pick(/^片開きフラッシュドア/);
  return null;
}
const KWHY=k=>`塗装係数表（UR様式）${k.row}行「${k.name}」（開口内法面積×係数、両面）。江戸川台の図面に係数は無い`;

/* ---------- 図面の分類（図枠の題・図面番号） ---------- */
function classify(T,W,H){
  const tb=T.filter(t=>t.x>W*0.71&&t.y>H*0.9);
  const title=NF(tb.filter(t=>!/^(縮尺|図面番号|図示)$/.test(t.s)).map(t=>t.s).join(''));
  const dwg=(tb.find(t=>/^[A-Z]-\d+$/.test(t.s))||{}).s||'';
  let cat='その他';
  if(/キープラン.鉄部塗装図/.test(title)) cat='キープラン・鉄部塗装図';
  else if(/建具表/.test(title)) cat='建具表・鉄部塗装図';
  else if(/自転車置場詳細図/.test(title)) cat='自転車置場詳細図';
  else if(/詳細図/.test(title)) cat='詳細図';
  else if(/平面図/.test(title)) cat='平面図';
  else if(/立面図/.test(title)) cat='立面図';
  const bld=(title.match(/受水槽ポンプ室|機械室|管理事務所/)||[])[0]||(/自転車置場/.test(title)?'自転車置場':'');
  return {title,dwg,cat,bld};
}

/* ---------- 主棟：数量表と姿図 ---------- */
function mainPage(T,Sg){
  const out={};
  const heads=find(T,/^\d号棟$/).filter(t=>t.y>620&&t.y<640);
  if(!heads.length) return null;
  const rowsL=[], rowsR=[];
  for(const t of T){ if(t.y<640||t.y>780) continue;
    if(t.x<60){ let sym=t.s; if(sym==='SD'){ const d=T.find(u=>/^\d$/.test(u.s)&&Math.abs(u.x-t.x-1.8)<1&&u.y-t.y>5&&u.y-t.y<9); if(!d) continue; sym='SD/'+d.s; }
      if(/^(SD\/\d|D)$/.test(sym)) rowsL.push({sym,y:sym.startsWith('SD')?t.y+3.8:t.y,t}); }
    else if(t.x>605&&t.x<620&&/^(P|K|M|T)$/.test(t.s)) rowsR.push({sym:t.s,y:t.y,t}); }
  for(const [rows,x0,x1] of [[rowsL,0,600],[rowsR,600,1190]]){
    for(const r of rows){ const L=T.filter(t=>Math.abs(t.y-r.y)<1.5&&t.x>x0&&t.x<x1);
      const nameT=L.find(t=>t.x-x0>65&&t.x-x0<110), dimT=L.find(t=>/×/.test(t.s)&&t.x-x0>160&&t.x-x0<200);
      const faceT=L.find(t=>/面$/.test(t.s.replace(/\s/g,'')));
      let dim=null; if(dimT){ const m=dimT.s.replace(/[W H]/g,'').match(/([\d,]+)×([\d,]+)/); if(m) dim=[num(m[1])/1000,num(m[2])/1000]; }
      for(const h of heads.filter(h=>h.x>x0&&h.x<x1)){ const c=L.find(t=>/^\d+$/.test(t.s)&&Math.abs(t.x-h.x-4.5)<6); const b=h.s.replace('号棟','');
        (out[b]=out[b]||{})[r.sym]={name:nameT?nameT.s:'',dim,face:faceT?faceT.s.replace(/\s/g,''):'',n:c?+c.s:0,src:{n:c,dim:dimT,name:nameT,head:h}}; } } }
  const fig={};
  // SD/3 内面シート（塗装対象外）
  const sh=find(T,/\(\d+×\d+\)×\d+/)[0]; if(sh){ const m=sh.s.match(/\((\d+)×(\d+)\)×(\d+)/); fig.sheet={w:+m[1]/1000,h:+m[2]/1000,n:+m[3],t:sh}; }
  // ガラリの有無：姿図の枠内の横線の本数
  const sdHead=find(T,/^SD$/).filter(t=>t.y<60).sort((a,b)=>a.x-b.x);
  fig.garari={}; sdHead.forEach((h,i)=>{ const x0=h.x+5,x1=(sdHead[i+1]?sdHead[i+1].x:h.x+150)-5;
    const Hs=Sg.filter(s=>Math.abs(s.y1-s.y2)<0.2&&Math.abs(s.x1-s.x2)>1&&Math.min(s.x1,s.x2)>x0&&Math.max(s.x1,s.x2)<x1&&s.y1>65&&s.y1<152); fig.garari['SD/'+(i+1)]=Hs.length; });
  // Ⓟ 便所竪管
  const Ph=find(T,/^P$/).find(t=>t.y<300); const pb=[Ph.x-5,Ph.y,Ph.x+140,Ph.y+165];
  const pn=find(T,/^[\d,]+$/,pb), pL=pn.reduce((a,b)=>num(b.s)>num(a.s)?b:a), pB=pn.reduce((a,b)=>num(b.s)<num(a.s)?b:a), pD=find(T,/^\d+φ$/,pb)[0];
  fig.P={d:num(pD.s.replace('φ',''))/1000,L:num(pL.s)/1000,b:num(pB.s)/1000,src:{d:pD,L:pL,b:pB}};
  // Ⓜ マンホール蓋
  const Mh=find(T,/^M$/).find(t=>t.y>400&&t.y<420); const mb=[Mh.x-10,Mh.y,Mh.x+140,Mh.y+150];
  const mD=find(T,/^\d{3}$/,mb).sort((a,b)=>a.y-b.y)[0]; fig.M={d:num(mD.s)/1000,src:mD};
  // Ⓣ タラップ
  const Th=find(T,/^T$/).find(t=>t.y>400&&t.y<420); const tb=[Th.x-5,Th.y,Th.x+140,Th.y+130];
  const tv=find(T,/^\d+$/,tb).map(t=>({v:+t.s,x:t.x,y:t.y,t}));
  const L1=Math.max(...tv.map(t=>t.v)); const planY=(find(T,/^平面$/,tb)[0]||{y:-1e9}).y;
  const vert=tv.filter(t=>t.y>planY&&t.x>tb[0]+85&&t.x<tb[0]+102&&t.v<L1);   // 姿図の右の寸法列
  const V=Sg.filter(s=>Math.abs(s.x1-s.x2)<0.2&&Math.abs(s.y1-s.y2)>1&&s.x1>tb[0]+40&&s.x1<tb[0]+90&&Math.min(s.y1,s.y2)>tb[1]+60&&Math.max(s.y1,s.y2)<tb[3]);
  const grp={}; for(const s of V){ const k=Math.round(s.x1); (grp[k]=grp[k]||[]).push([Math.min(s.y1,s.y2),Math.max(s.y1,s.y2)]); }
  const spans=Object.entries(grp).map(([x,a])=>{ a.sort((p,q)=>p[0]-q[0]); const m=[]; for(const s of a){ if(m.length&&s[0]<=m[m.length-1][1]+0.6) m[m.length-1][1]=Math.max(m[m.length-1][1],s[1]); else m.push([...s]); } return {x:+x,len:m.reduce((t,s)=>t+s[1]-s[0],0),pieces:m}; });
  const t700=tv.find(t=>t.v===L1); const dl=spans.reduce((a,b)=>Math.abs(b.x-t700.x)<Math.abs(a.x-t700.x)?b:a); const [ya,yb]=dl.pieces[0]; const full=yb-ya; const sc=L1/full;
  for(const g of spans){ g.pieces=g.pieces.map(([a,b])=>[Math.max(a,ya),Math.min(b,yb)]).filter(([a,b])=>b-a>0.3); g.len=g.pieces.reduce((t,p)=>t+p[1]-p[0],0); }
  const right=spans.filter(s=>s.len<full*0.9&&s.pieces.length>=2).sort((a,b)=>b.x-a.x)[0];
  const snapT=v=>vert.reduce((a,c)=>Math.abs(c.v-v)<Math.abs(a.v-v)?c:a);
  const L2p=right.pieces.map(p=>{ const mm=(p[1]-p[0])*sc, s=snapT(mm); return {mm,v:s.v,t:s.t,box:[right.x-1.5,p[0],right.x+1.5,p[1]]}; });
  const rungs=Sg.filter(s=>Math.abs(s.y1-s.y2)<0.2&&Math.abs(s.x1-s.x2)>5&&Math.min(s.x1,s.x2)>tb[0]+60&&Math.max(s.x1,s.x2)<tb[0]+80&&s.y1>tb[1]+60);
  const ry=[...new Set(rungs.map(s=>Math.round(s.y1/2)))].length;
  const tD=find(T,/^\d+φ$/,tb)[0];
  // 平面の図（「平面」の文字より上）：横の寸法＝段の幅、縦の寸法＝段の出
  const planL=find(T,/^平面$/,tb)[0], pv=planL?tv.filter(t=>t.y<planL.y):[];
  const tW=(pv.find(t=>t.t.dir==='h')||{}).t, tP=(pv.find(t=>t.t.dir==='v')||{}).t;
  // 山形鋼の記号（L-50×50×4）：辺の幅
  const tL=find(T,/^L-\d+×\d+/,tb)[0], lm=tL?NF(tL.s).match(/L-(\d+)×(\d+)/):null;
  fig.T={d:num(tD.s.replace('φ',''))/1000,w:tW?num(tW.s)/1000:null,proj:tP?num(tP.s)/1000:null,steps:Math.round(ry/2)||null,L1:L1/1000,L2:L2p.reduce((a,c)=>a+c.v,0)/1000,L2p,sc,
    ang:lm?{a:+lm[1]/1000,t:tL,s:NF(tL.s)}:null,
    src:{d:tD,L1:t700.t,w:tW,proj:tP},rungBox:rungs.length?[Math.min(...rungs.map(s=>Math.min(s.x1,s.x2))),Math.min(...rungs.map(s=>s.y1)),Math.max(...rungs.map(s=>Math.max(s.x1,s.x2))),Math.max(...rungs.map(s=>s.y1))]:null};
  // Ⓚ 階段室手摺
  const Kh=find(T,/^K$/).find(t=>t.y>230&&t.y<250); const kb=[Kh.x+10,Kh.y+20,Kh.x+260,Kh.y+275];
  const kv=find(T,/^[\d,]+$/,kb).map(t=>({v:num(t.s),x:t.x,y:t.y,t}));
  const minY=Math.min(...kv.map(k=>k.y)), maxY=Math.max(...kv.map(k=>k.y));
  const top=kv.filter(t=>Math.abs(t.y-minY)<2).sort((a,b)=>a.x-b.x), bot=kv.filter(t=>Math.abs(t.y-maxY)<2).sort((a,b)=>a.x-b.x);
  const land=find(T,/最上階踊場手摺/)[0]; const lv=kv.filter(t=>t.x>land.x-15&&t.y<land.y&&t.y>land.y-50);
  const lvv=lv.map(t=>t.v), topv=top.map(t=>t.v), botv=bot.map(t=>t.v);
  const vs=kv.filter(t=>t.y>minY+2&&t.y<maxY-2&&!lvv.includes(t.v));
  const cx=(Math.min(...vs.map(t=>t.x))+Math.max(...vs.map(t=>t.x)))/2;
  const panels=[]; const used=new Set();
  for(const a of vs){ if(used.has(a)) continue; const pair=vs.find(b=>b!==a&&!used.has(b)&&Math.abs(b.y-a.y)<3&&(b.x<cx)===(a.x<cx)); used.add(a); if(pair) used.add(pair);
    const lo=pair?(a.v>=pair.v?a:pair):a, sh2=pair?(a.v>=pair.v?pair:a):null;
    panels.push({side:a.x<cx?'左':'右',long:lo.v/1000,short:sh2?sh2.v/1000:0,y:a.y,src:{long:lo.t,short:sh2&&sh2.t}}); }
  panels.sort((a,b)=>(a.side===b.side?a.y-b.y:(a.side==='左'?-1:1)));
  const lw=lv.reduce((a,b)=>b.v<a.v?b:a), lh=lv.reduce((a,b)=>b.v>a.v?b:a);
  fig.K={top:top.map(t=>t.v/1000),topT:top.map(t=>t.t),bot:bot.map(t=>t.v/1000),botT:bot.map(t=>t.t),panels,landing:{w:lw.v/1000,h:lh.v/1000,src:{w:lw.t,h:lh.t}}};
  return {bld:out,fig};
}

/* ---------- 付属棟：建具表・鉄部塗装図のセル ---------- */
function cells(T,syms,{rowH=165,colW=127}={}){ const res={};
  for(const h of T.filter(t=>/^(SD|SG|BB|DB|HB|PM|SC|KC|T)$/.test(t.s))){ const no=T.find(u=>/^\d$/.test(u.s)&&Math.abs(u.x-h.x-1.8)<1.2&&u.y-h.y>2&&u.y-h.y<9); const sym=h.s+(no&&/^(SD|SG)$/.test(h.s)?'/'+no.s:'');
    if(!syms.includes(sym)||res[sym]) continue; const name=T.filter(u=>Math.abs(u.y-h.y-2.5)<3&&u.x>h.x+8&&u.x<h.x+colW-10&&!/^\d$/.test(u.s)).map(u=>u.s).join(''); if(!name) continue;
    const box=[h.x-10,h.y+5,h.x+colW-12,h.y+rowH]; const C=inBox(T,...box); const cnt=T.find(u=>/^\d+$/.test(u.s)&&Math.abs(u.y-h.y-2.5)<3&&u.x>h.x+60&&u.x<h.x+colW);
    res[sym]={name,head:h,items:C,texts:C.map(t=>t.s),paint:(C.find(t=>/塗（/.test(t.s))||{}).s,paintT:C.find(t=>/塗（/.test(t.s)),cnt,count_in_table:cnt?+cnt.s:null}; }
  return res; }
const WHof=c=>{ const v=c.items.filter(t=>/^[\d,]+$/.test(t.s)&&num(t.s)>=100); const H=v.reduce((a,b)=>b.x<a.x?b:a), W=v.reduce((a,b)=>b.y>a.y?b:a); return {W:num(W.s)/1000,H:num(H.s)/1000,src:{W,H}}; };
// 数字の字を1つずつに分ける（「270 20」のように1つの字に2つの寸法が入る場合は、字の位置で箱も分ける）
function numToks(items){ const out=[];
  for(const t of items){ if(!/^[\d,]+(\s+[\d,]+)*$/.test(t.s)) continue; const s=t.s, parts=s.split(/\s+/);
    if(parts.length===1){ out.push({...t,v:num(s)}); continue; }
    let k=0; for(const w of parts){ const i=s.indexOf(w,k); k=i+w.length; const fs=i/s.length, fe=k/s.length; let bx;
      if(t.dir==='h') bx=[t.x0+(t.x1-t.x0)*fs,t.y0,t.x0+(t.x1-t.x0)*fe,t.y1];
      else if(t.dir==='v'&&t.up) bx=[t.x0,t.y1-(t.y1-t.y0)*fe,t.x1,t.y1-(t.y1-t.y0)*fs];
      else if(t.dir==='v') bx=[t.x0,t.y0+(t.y1-t.y0)*fs,t.x1,t.y0+(t.y1-t.y0)*fe];
      else bx=[t.x0,t.y0,t.x1,t.y1];
      out.push({...t,s:w,v:num(w),x0:bx[0],y0:bx[1],x1:bx[2],y1:bx[3],x:(bx[0]+bx[2])/2,y:(bx[1]+bx[3])/2}); } }
  return out; }
// 付属棟の箱：鉄部塗装図の寸法を、字の向きと位置で幅・高さ・奥行に割り当てる
//  1つの図（立体図）：横の寸法・縦の寸法・斜めの寸法。2つの図（正面・側面）：正面と側面の文字の中間で分ける
const BOXROLE={
  '箱':{h:'幅',v:'高さ',o:'奥行'},
  '山形鋼の枠':{h:'幅',v:'高さ',o:'奥行'},
  '楕円の四半分のフード':{h:'出',v:'高さ',o:'幅'}};
const DIRNAME={h:'横の寸法',v:'縦の寸法',o:'斜めの寸法（奥行方向）'};
function boxDims(cell,kind){ const tk=numToks(cell.items).filter(t=>t.v>0), r={};
  if(BOXROLE[kind]){ for(const [d,role] of Object.entries(BOXROLE[kind])){ const t=tk.find(x=>x.dir===d); r[role]={t,how:`立体図の${DIRNAME[d]}`}; } return r; }
  const fr=cell.items.find(t=>t.s==='正面'), sd=cell.items.find(t=>t.s==='側面'); if(!fr||!sd) return r;
  const xm=(fr.x+sd.x)/2, F=tk.filter(t=>t.x<xm), Sd=tk.filter(t=>t.x>=xm);
  const fv=F.filter(t=>t.dir==='v').sort((a,b)=>b.v-a.v), sh=Sd.filter(t=>t.dir==='h').sort((a,b)=>a.y-b.y);
  r['幅']={t:F.find(t=>t.dir==='h'),how:'正面図の横の寸法'};
  r['高さ']={t:fv[0],how:'正面図の縦の寸法（大きい方）'};
  r['天端の立上り']={t:fv[1],how:'正面図の縦の寸法（上に重ねた小さい方）'};
  r['天端の奥行']={t:sh[0],how:'側面図の上の横の寸法（傾いた天端）'};
  r['奥行']={t:sh[1],how:'側面図の下の横の寸法'};
  r['側面の高さ']={t:Sd.find(t=>t.dir==='v'),how:'側面図の縦の寸法'};
  return r; }
function symbols(T){ const out=[];
  for(const t of T){ if(!/^(SD|SG|GB|AG|HB|PM|SC|KC|BB|DB|T|E|F|M|K|P|D|H1|H2)$/.test(t.s)) continue;
    const near=T.filter(u=>/^\d+$/.test(u.s)&&u!==t&&Math.hypot(u.x-t.x,u.y-t.y)<11).sort((a,b)=>Math.hypot(a.x-t.x,a.y-t.y)-Math.hypot(b.x-t.x,b.y-t.y));
    out.push({sym:t.s+(near[0]&&/^(SD|SG|GB|AG)$/.test(t.s)?'/'+near[0].s:''),t}); }
  return out; }

/* ---------- 部材の外周（m） ---------- */
const perim=s=>{ let m; if((m=s.match(/□-(\d+)×(\d+)/))) return 2*(+m[1]+ +m[2])/1000; if((m=s.match(/C-(\d+)×(\d+)×(\d+)/))) return 2*(+m[1]+2*m[2]+2*m[3])/1000; if((m=s.match(/([\d.]+)φ/))) return PI*m[1]/1000; return null; };
const perimNote=s=>{ let m; if((m=s.match(/□-(\d+)×(\d+)/))) return `${s} の外周 (${m[1]}＋${m[2]})×2`; if((m=s.match(/C-(\d+)×(\d+)×(\d+)/))) return `${s} の外周 (${m[1]}＋${m[2]}×2＋${m[3]}×2)×2`; if((m=s.match(/([\d.]+)φ/))) return `${s} の外周 ${m[1]}×3.14`; return s; };

/* ---------- 見積項目の並び（「4.建具･鉄部等塗装工事」の項目順） ---------- */
const SEC='4.建具・鉄部等塗装';
const ITEMS=[
  {key:'SD/1',name:'SD/1 S-UE-B-1塗（3種ケレン・上塗り2回）',unit:'㎡',kind:'calc'},
  {key:'SD/2,SD/3',name:'SD/2,SD/3 S-UE-B-1塗（3種ケレン・上塗り2回）',unit:'㎡',kind:'calc'},
  {key:'建具 S-UE-B-1（付属棟）',name:'建具 S-UE-B-1塗（3種ケレン・上塗り2回）付属棟',unit:'㎡',kind:'calc'},
  {key:'Ⓓ ドレン',name:'Ⓓ ドレン塗装（ノンタールエポキシ樹脂塗料）',unit:'か所',kind:'pick'},
  {key:'Ⓟ 便所竪管',name:'Ⓟ 便所竪管(80φ) S-UE-B-1塗（3種ケレン・上塗り2回）',unit:'㎡',kind:'calc'},
  {key:'Ⓚ,Ⓜ,Ⓣ',name:'Ⓚ,Ⓜ,Ⓣ S-UE-B-1塗（3種ケレン・上塗り2回）',unit:'㎡',kind:'calc'},
  {key:'鉄部 S-LS-2UE-B（付属棟）',name:'鉄部 S-LS-2UE-B塗（3種ケレン・下塗1回・中塗1回・上塗1回）付属棟',unit:'㎡',kind:'calc'},
  {key:'自転車置場 S-LS-2UE-B',name:'自転車置場 S-LS-2UE-B塗（3種ケレン・下塗1回・中塗1回・上塗1回）',unit:'㎡',kind:'calc'},
  {key:'鉄部 S-UE-B-1（付属棟）',name:'鉄部 S-UE-B-1塗（3種ケレン・上塗り2回）付属棟',unit:'㎡',kind:'calc'}
];
const ANC=['受水槽ポンプ室','機械室','管理事務所','自転車置場'];

/* ---------- 計算（read と recompute で共通）----------
   model：どの棟にどの部品があるか（建具の記号・箱の形・自転車置場の型）。値は parts の id で引く */
function calc(R,vals){
  vals=vals||{}; const byId={}; for(const p of R.parts) byId[p.id]=p;
  const per={}; for(const it of ITEMS) per[it.key]=[];
  for(const b of R.blds){ const M=R.model[b]; if(!M) continue;
    const gid=id=>{ if(id in vals&&vals[id]!==''&&vals[id]!=null&&!isNaN(+vals[id])) return +vals[id]; return byId[id]&&byId[id].val!=null?byId[id].val:null; };
    const g=k=>gid(b+'/'+k);
    const u=(...ks)=>ks.map(k=>b+'/'+k);
    // 使う拾い項目に空のものがあれば、その行の値は空（null）
    const rows={}; const add=(item,label,expr,val,uses)=>{ const nul=uses.some(id=>gid(id)==null)||!isFinite(val); (rows[item]=rows[item]||[]).push({label,expr,val:nul?null:r2(val),uses}); };
    if(M.type==='main'){
      // 建具：W×H×係数（1か所）×か所数
      const door=(item,s)=>{ const w=g(s+' 幅'),h=g(s+' 高さ'),k=g(s+' 塗装係数'),n=g(s+' か所数'); const one=r2(w*h*k);
        add(item,s,`${f(w)}×${f(h)}×${f(k)}＝${f(one)} ×${n}か所`,one*n,u(s+' 幅',s+' 高さ',s+' 塗装係数',s+' か所数')); };
      door('SD/1','SD/1'); door('SD/2,SD/3','SD/2'); door('SD/2,SD/3','SD/3');
      { const w=g('SD/3 内面シート 幅'),h=g('SD/3 内面シート 高さ'),c=g('SD/3 内面シート 枚数'),n=g('SD/3 か所数'); const one=r2(w*h*c);
        add('SD/2,SD/3','SD/3 内面シート（塗装対象外）',`−${f(w)}×${f(h)}×${f(c)}＝−${f(one)} ×${n}か所`,-one*n,u('SD/3 内面シート 幅','SD/3 内面シート 高さ','SD/3 内面シート 枚数','SD/3 か所数')); }
      { const n=g('ドレン か所数'); add('Ⓓ ドレン','ドレン',`${n}か所`,n,u('ドレン か所数')); }
      { const d=g('便所竪管 径'),L=g('便所竪管 長さ'),bb=g('便所竪管 横枝の長さ'),n=g('便所竪管 か所数'); const a=r2(d*L*PI), c=r2(d*bb*PI);
        add('Ⓟ 便所竪管','竪管',`${f(d)}×${f(L)}×3.14＝${f(a)} ×${n}か所`,a*n,u('便所竪管 径','便所竪管 長さ','便所竪管 か所数'));
        add('Ⓟ 便所竪管','下端の横枝',`${f(d)}×${f(bb)}×3.14＝${f(c)} ×${n}か所`,c*n,u('便所竪管 径','便所竪管 横枝の長さ','便所竪管 か所数')); }
      { const kk=g('階段手すりの塗装係数'), n=g('階段室手摺 か所数');
        for(const pa of M.panels){ const wk=pa.side==='左'?'階段室手摺 左の幅':pa.short?'階段室手摺 右下の幅':'階段室手摺 右上の幅'; const w=g(wk), L=g(pa.label+' 長辺');
          if(pa.short){ const s=g(pa.label+' 短辺'), one=r2(w*(L+s)/2*kk);   /* 台形 */
            add('Ⓚ,Ⓜ,Ⓣ','Ⓚ '+pa.label,`${f(w)}×(${f(L)}＋${f(s)})÷2×${f(kk)}＝${f(one)} ×${n}か所`,one*n,u(wk,pa.label+' 長辺',pa.label+' 短辺','階段手すりの塗装係数','階段室手摺 か所数')); }
          else { const one=r2(w*L*kk);   /* 平行四辺形 */
            add('Ⓚ,Ⓜ,Ⓣ','Ⓚ '+pa.label+'（平行四辺形）',`${f(w)}×${f(L)}×${f(kk)}＝${f(one)} ×${n}か所`,one*n,u(wk,pa.label+' 長辺','階段手すりの塗装係数','階段室手摺 か所数')); } }
        const lw=g('最上階踊場手摺 幅'), lh=g('最上階踊場手摺 高さ'); const one=r2(lw*lh*kk);
        add('Ⓚ,Ⓜ,Ⓣ','Ⓚ 最上階踊場',`${f(lw)}×${f(lh)}×${f(kk)}＝${f(one)} ×${n}か所`,one*n,u('最上階踊場手摺 幅','最上階踊場手摺 高さ','階段手すりの塗装係数','階段室手摺 か所数')); }
      { const d=g('マンホール蓋 直径'), fc=g('マンホール蓋 塗る面の数'), n=g('マンホール蓋 か所数'); const one=r2((d/2)**2*PI*fc);
        add('Ⓚ,Ⓜ,Ⓣ','Ⓜ マンホール蓋',`(${f(d)}÷2)²×3.14×${f(fc)}面＝${f(one)} ×${n}か所`,one*n,u('マンホール蓋 直径','マンホール蓋 塗る面の数','マンホール蓋 か所数')); }
      { const d=g('タラップ 段の径'),w=g('タラップ 段の幅'),p=g('タラップ 段の出'),st=g('タラップ 段数'),L1=g('タラップ 左の山形鋼の長さ'),L2=g('タラップ 右の山形鋼の長さ'),aw=g('山形鋼 L-50×50×4 の辺の幅'),af=g('山形鋼 L-50×50×4 の塗る面の数'),n=g('タラップ か所数');
        const a=r2(d*PI*(w+2*p)*st), c1=r2(aw*af*L1), c2=r2(aw*af*L2), KA=['山形鋼 L-50×50×4 の辺の幅','山形鋼 L-50×50×4 の塗る面の数'];
        add('Ⓚ,Ⓜ,Ⓣ','Ⓣ 段',`${f(d)}×3.14×(${f(w)}＋${f(p)}×2)×${f(st)}段＝${f(a)} ×${n}か所`,a*n,u('タラップ 段の径','タラップ 段の幅','タラップ 段の出','タラップ 段数','タラップ か所数'));
        add('Ⓚ,Ⓜ,Ⓣ','Ⓣ 左の山形鋼',`${f(aw)}×${f(af)}面×${f(L1)}＝${f(c1)} ×${n}か所`,c1*n,u(...KA,'タラップ 左の山形鋼の長さ','タラップ か所数'));
        add('Ⓚ,Ⓜ,Ⓣ','Ⓣ 右の山形鋼',`${f(aw)}×${f(af)}面×${f(L2)}＝${f(c2)} ×${n}か所`,c2*n,u(...KA,'タラップ 右の山形鋼の長さ','タラップ か所数')); }
    } else {
      // 付属棟の建具：W×H×係数（片面は×½）×か所数
      for(const d of M.doors||[]){ const s=d.sym, w=g(s+' 幅'),h=g(s+' 高さ'),k=g(s+' 塗装係数'),n=g(s+' か所数'); const one=r2(w*h*k*(d.half?0.5:1));
        add('建具 S-UE-B-1（付属棟）',`${s} ${d.name}${d.half?'（片面）':''}`,`${f(w)}×${f(h)}×${f(k)}${d.half?'×½':''}＝${f(one)} ×${n}か所`,one*n,u(s+' 幅',s+' 高さ',s+' 塗装係数',s+' か所数')); }
      if(M.ladder){ const H=g('タラップ 全高'),tp=g('タラップ 上部'),dn=g('タラップ 折り返しの下がり'),bk=g('タラップ 上の折り返し'),w=g('タラップ 段の幅'),pt=g('タラップ 段の間隔'),s1=g('タラップ 壁つなぎの出1'),s2=g('タラップ 壁つなぎの出2'),c40=g('SGP 40A の外周'),c32=g('SGP 32A の外周');
        const N=Math.round((H-tp)/pt), rail=+(H+dn+bk).toFixed(3), st=+(s1+s2).toFixed(3); const IT='鉄部 S-LS-2UE-B（付属棟）';
        add(IT,'Ⓣ 縦材（SGP 40A）',`(${f(H)}＋${f(dn)}＋${f(bk)})×${f(c40)}×2`,rail*c40*2,u('タラップ 全高','タラップ 折り返しの下がり','タラップ 上の折り返し','SGP 40A の外周'));
        add(IT,'Ⓣ 段（SGP 32A）',`${f(w)}×${f(c32)}×${N}段（(${f(H)}−${f(tp)})÷${f(pt)}）`,w*c32*N,u('タラップ 段の幅','SGP 32A の外周','タラップ 全高','タラップ 上部','タラップ 段の間隔'));
        add(IT,'Ⓣ 壁つなぎ（SGP 32A）',`(${f(s1)}＋${f(s2)})×${f(c32)}×2`,st*c32*2,u('タラップ 壁つなぎの出1','タラップ 壁つなぎの出2','SGP 32A の外周')); }
      if(M.boxes){ const IT='鉄部 S-UE-B-1（付属棟）';
        for(const bx of M.boxes){ const s=bx.sym, n=g(s+' か所数'), P=k=>g(s+' '+k), U=(...k)=>u(...k.map(x=>s+' '+x),s+' か所数');
          const R=(label,expr,one,uses)=>add(IT,`${s} ${label}`,`${expr}＝${f(one)} ×${n}か所`,one*n,uses);
          if(bx.kind==='箱'){ const W=P('幅'),H=P('高さ'),D=P('奥行');
            R('正面',`${f(W)}×${f(H)}`,r2(W*H),U('幅','高さ')); R('側面',`(${f(W)}＋${f(H)})×2×${f(D)}`,r2(2*(W+H)*D),U('幅','高さ','奥行')); }
          else if(bx.kind==='傾斜天端の箱'){ const W=P('幅'),H=P('高さ'),t=P('天端の立上り'),Hs=P('側面の高さ'),D=P('奥行'),Dt=P('天端の奥行');
            R('正面',`${f(W)}×(${f(H)}＋${f(t)})`,r2(W*(H+t)),U('幅','高さ','天端の立上り'));
            R('側面',`(${f(W)}＋${f(H)}×2)×${f(D)}`,r2((W+2*H)*D),U('幅','高さ','奥行'));
            R('上部側面',`${f(Dt)}×(${f(Hs)}−${f(H)})×2`,r2(Dt*(Hs-H)*2),U('天端の奥行','側面の高さ','高さ'));
            R('天端',`${f(W)}×${f(Dt)}`,r2(W*Dt),U('幅','天端の奥行')); }
          else if(bx.kind==='山形鋼の枠'){ const W=P('幅'),D=P('奥行'),H=P('高さ'),aw=g('山形鋼 L-40×40 の辺の幅'),af=g('山形鋼 L-40×40 の塗る面の数'); const uk=u('山形鋼 L-40×40 の辺の幅','山形鋼 L-40×40 の塗る面の数'), k=`${f(aw)}×${f(af)}面`;
            R('幅方向',`${f(W)}×${k}×4本`,r2(W*aw*af*4),[...U('幅'),...uk]); R('奥行方向',`${f(D)}×${k}×4本`,r2(D*aw*af*4),[...U('奥行'),...uk]); R('高さ方向',`${f(H)}×${k}×4本`,r2(H*aw*af*4),[...U('高さ'),...uk]); }
          else if(bx.kind==='楕円の四半分のフード'){ const a=P('出'),bb=P('高さ'),W=P('幅'); const per=Math.PI*(3*(a+bb)-Math.sqrt((3*a+bb)*(a+3*bb)));
            R('曲面',`楕円の周長(${f(a)},${f(bb)})＝${f(r2(per))}×¼×${f(W)}`,r2(r2(per)*W*0.25),U('出','高さ','幅'));
            R('側面',`${f(a)}×${f(bb)}×3.14÷4×2`,r2(a*bb*PI/4*2),U('出','高さ'));   /* 楕円の四半分の面積×両側 */ } }
        if(M.toikan){ const d=g('樋管の径'), Lh=g('樋管 横の長さ'), Lv=g('樋管 縦の長さ'), n=g('樋管 か所数'); const one=r2(d*(Lh+Lv)*PI);
          add(IT,'樋管',`${f(d)}×(${f(Lh)}＋${f(Lv)})×3.14＝${f(one)} ×${n}か所`,one*n,u('樋管の径','樋管 横の長さ','樋管 縦の長さ','樋管 か所数')); } }
      if(M.types){ const IT='自転車置場 S-LS-2UE-B';
        const c=g('柱の外周'),bm=g('梁の外周'),kt=g('桁の外周'),db=g('胴縁の外周'),hp=g('補強桟の外周'),hr=g('補強桟の塗る割合'),ct=g('車止めの外周');
        const pf=g('壁パネルの塗る面の数'),Hf=g('柱の高さ（前）'),Hb=g('柱の高さ（後）'),D=g('奥行'),pH=g('壁パネルの高さ'),ko=g('桁の出'),dn=g('胴縁の段数');
        for(const sp of M.types){ const K=sp+'スパン', W=g(K+' 間口'), span=g(K+' スパン数'), n=g(K+' か所数'), cols=span+1;
          const UU=(...k)=>u(...k,K+' か所数');
          const L=[
            ['柱（前）',`${f(c)}×${f(Hf)}×(${f(span)}＋1)`,c*Hf*cols,UU('柱の外周','柱の高さ（前）',K+' スパン数')],
            ['柱（後）',`${f(c)}×${f(Hb)}×(${f(span)}＋1)`,c*Hb*cols,UU('柱の外周','柱の高さ（後）',K+' スパン数')],
            ['桁',`(${f(W)}＋${f(ko)}×2)×${f(kt)}×2`,(W+2*ko)*kt*2,UU(K+' 間口','桁の出','桁の外周')],
            ['梁',`${f(D)}×${f(bm)}×(${f(span)}＋1)`,D*bm*cols,UU('奥行','梁の外周',K+' スパン数')],
            ['側面胴縁',`${f(D)}×${f(db)}×${f(dn)}段×2面`,D*db*dn*2,UU('奥行','胴縁の外周','胴縁の段数')],
            ['背面胴縁',`${f(W)}×${f(db)}×${f(dn)}段`,W*db*dn,UU(K+' 間口','胴縁の外周','胴縁の段数')],
            ['補強桟',`(${f(W)}＋${f(D)}×2)×${f(hp)}×${f(hr)}`,(W+2*D)*hp*hr,UU(K+' 間口','奥行','補強桟の外周','補強桟の塗る割合')],
            ['車止め',`${f(W)}×${f(ct)}`,W*ct,UU(K+' 間口','車止めの外周')],
            ['壁パネル（側面）',`${f(D)}×${f(pH)}×2×${f(pf)}面`,D*pH*2*pf,UU('奥行','壁パネルの高さ','壁パネルの塗る面の数')],
            ['壁パネル（背面）',`${f(W)}×${f(pH)}×${f(pf)}面`,W*pH*pf,UU(K+' 間口','壁パネルの高さ','壁パネルの塗る面の数')]];
          for(const [lab,ex,v,us] of L){ const one=r2(v); add(IT,`${K} ${lab}`,`${ex}＝${f(one)} ×${n}か所`,one*n,us); } } }
    }
    for(const it in rows){ const rs=rows[it]; per[it].push({bld:b,qty:rs.some(r=>r.val==null)?null:r2(rs.reduce((a,r)=>a+r.val,0)),rows:rs}); }
  }
  return ITEMS.filter(it=>per[it.key].length).map(it=>({key:it.key,sec:SEC,grp:/^(SD|建具)/.test(it.key)?'建具':'鉄部',name:it.name,unit:it.unit,kind:it.kind,per:per[it.key]}));
}

/* ---------- まとめて読む ---------- */
async function read(doc,OPS,progress){
  const prog=progress||(()=>{});
  const N=doc.numPages, PG=[];
  for(let i=1;i<=N;i++){ prog(i-1,N+4,`図面を読んでいます（${i}／${N}ページ）`);
    const page=await doc.getPage(i); const vp=page.getViewport({scale:1}); const T=await pageTexts(page);
    PG.push({no:i,page,T,...classify(T,vp.width,vp.height)}); }
  const parts=[], pages=[], model={}, usedPages=new Map();
  const use=(p,blds)=>{ const e=usedPages.get(p.no)||{no:p.no,cat:p.cat,dwg:p.dwg,blds:[]}; for(const b of blds) if(!e.blds.includes(b)) e.blds.push(b); usedPages.set(p.no,e); };
  const add=(bld,key,o)=>parts.push({id:bld+'/'+key,key,bld,name:o.name||key,unit:o.unit??'m',val:o.val,how:o.how,src:(o.src||[]).filter(Boolean),note:o.note||'',why:o.why||''});

  // ---- 主棟（キープラン・鉄部塗装図の数量表と姿図） ----
  prog(N,N+4,'主棟の数量表と姿図を読んでいます');
  const mainBlds=[];
  for(const p of PG.filter(p=>p.cat==='キープラン・鉄部塗装図')){
    if(!find(p.T,/^\d号棟$/).some(t=>t.y>620&&t.y<640)) continue;
    const Sg=await pageSegs(p.page,OPS); const r=mainPage(p.T,Sg); if(!r) continue;
    const F=r.fig, pn=p.no, w=`${p.dwg} 数量表`;
    for(const [bn,P] of Object.entries(r.bld).sort((a,b)=>+a[0]-+b[0])){
      const B=bn+'号棟'; mainBlds.push(B); use(p,[B]);
      for(const s of ['SD/1','SD/2','SD/3']){ const d=P[s]; if(!d) continue; const gl=F.garari[s]||0, kk=doorK(d.name,gl>20);
        add(B,s+' か所数',{unit:'か所',val:d.n,how:'dim',src:[S(pn,d.src.n)],note:`${w} ${B}の列`});
        add(B,s+' 幅',{val:d.dim[0],how:'dim',src:[S(pn,d.src.dim)],note:`${w} 寸法(W×H) ${d.src.dim.s}`});
        add(B,s+' 高さ',{val:d.dim[1],how:'dim',src:[S(pn,d.src.dim)],note:`${w} 寸法(W×H) ${d.src.dim.s}`});
        add(B,s+' 塗装係数',{unit:'',val:kk.k,how:'rule',src:[S(pn,d.src.name)],note:`名称「${d.name}」・${d.face}、姿図の横線${gl}本（${gl>20?'ガラリ付き':'ガラリなし'}）→ ${kk.name}`,why:KWHY(kk)}); }
      add(B,'SD/3 内面シート 幅',{val:F.sheet.w,how:'dim',src:[S(pn,F.sheet.t)],note:`姿図 ${F.sheet.t.s}（備考「内面シート面除く」）`});
      add(B,'SD/3 内面シート 高さ',{val:F.sheet.h,how:'dim',src:[S(pn,F.sheet.t)],note:`姿図 ${F.sheet.t.s}`});
      add(B,'SD/3 内面シート 枚数',{unit:'枚',val:F.sheet.n,how:'dim',src:[S(pn,F.sheet.t)],note:`姿図 ${F.sheet.t.s}`});
      add(B,'ドレン か所数',{unit:'か所',val:P.D.n,how:'dim',src:[S(pn,P.D.src.n)],note:`${w} ${B}の列`});
      add(B,'便所竪管 か所数',{unit:'か所',val:P.P.n,how:'dim',src:[S(pn,P.P.src.n)],note:`${w} ${B}の列`});
      add(B,'便所竪管 径',{val:F.P.d,how:'dim',src:[S(pn,F.P.src.d)],note:'Ⓟ の姿図'});
      add(B,'便所竪管 長さ',{val:F.P.L,how:'dim',src:[S(pn,F.P.src.L)],note:'Ⓟ の姿図（縦の寸法）'});
      add(B,'便所竪管 横枝の長さ',{val:F.P.b,how:'dim',src:[S(pn,F.P.src.b)],note:'Ⓟ の姿図（下端の横枝）。竪管と同じく径×3.14×長さ'});
      add(B,'階段室手摺 か所数',{unit:'か所',val:P.K.n,how:'dim',src:[S(pn,P.K.src.n)],note:`${w} ${B}の列（階段室の数）`});
      add(B,'階段室手摺 左の幅',{val:F.K.top[0],how:'dim',src:[S(pn,F.K.topT[0])],note:'Ⓚ の姿図 上の寸法列の左'});
      add(B,'階段室手摺 右上の幅',{val:F.K.top[F.K.top.length-1],how:'dim',src:[S(pn,F.K.topT[F.K.topT.length-1])],note:'Ⓚ の姿図 上の寸法列の右。右の最上段（平行四辺形）の幅'});
      add(B,'階段室手摺 右下の幅',{val:F.K.bot[F.K.bot.length-1],how:'dim',src:[S(pn,F.K.botT[F.K.botT.length-1])],note:'Ⓚ の姿図 下の寸法列の右。右の台形の幅'});
      const cnt={左:0,右:0}; const panels=[];
      for(const pa of F.K.panels){ const label=`階段室手摺 ${pa.side}${++cnt[pa.side]}`; panels.push({side:pa.side,label,short:pa.short>0});
        add(B,label+' 長辺',{val:pa.long,how:'dim',src:[S(pn,pa.src.long)],note:pa.short>0?'同じ高さに並ぶ2つの縦寸法の長い方（台形）':'相手の無い縦寸法。姿図では左右の辺が同じ長さの平行四辺形'});
        if(pa.short>0) add(B,label+' 短辺',{val:pa.short,how:'dim',src:[S(pn,pa.src.short)],note:'同じ高さに並ぶ2つの縦寸法の短い方（台形）'}); }
      add(B,'最上階踊場手摺 幅',{val:F.K.landing.w,how:'dim',src:[S(pn,F.K.landing.src.w)],note:'Ⓚ の姿図「最上階踊場手摺」'});
      add(B,'最上階踊場手摺 高さ',{val:F.K.landing.h,how:'dim',src:[S(pn,F.K.landing.src.h)],note:'Ⓚ の姿図「最上階踊場手摺」'});
      add(B,'階段手すりの塗装係数',{unit:'',val:KEISU.rail.k,how:'rule',note:'手すり面積（見付）×係数',why:`塗装係数表（UR様式）${KEISU.rail.row}行「${KEISU.rail.name}」。江戸川台の図面に係数は無い`});
      add(B,'マンホール蓋 か所数',{unit:'か所',val:P.M.n,how:'dim',src:[S(pn,P.M.src.n)],note:`${w} ${B}の列`});
      add(B,'マンホール蓋 直径',{val:F.M.d,how:'dim',src:[S(pn,F.M.src)],note:'Ⓜ の姿図'});
      add(B,'マンホール蓋 塗る面の数',{unit:'面',val:null,how:'input',note:'蓋の面積（円）×塗る面の数',why:'図面に記載がない値です。現場の条件や別の資料で確かめて入れてください（蓋の表だけか、裏も塗るかを確かめる）'});
      add(B,'タラップ か所数',{unit:'か所',val:P.T.n,how:'dim',src:[S(pn,P.T.src.n)],note:`${w} ${B}の列`});
      add(B,'タラップ 段の径',{val:F.T.d,how:'dim',src:[S(pn,F.T.src.d)],note:'Ⓣ の姿図'});
      add(B,'タラップ 段の幅',{val:F.T.w,how:'dim',src:[S(pn,F.T.src.w)],note:'Ⓣ の平面の図の横の寸法（U字の段の幅）'});
      add(B,'タラップ 段の出',{val:F.T.proj,how:'dim',src:[S(pn,F.T.src.proj)],note:'Ⓣ の平面の図の縦の寸法（壁からの段の出）'});
      add(B,'タラップ 段数',{unit:'段',val:F.T.steps,how:'dim',src:F.T.rungBox?[{page:pn,box:F.T.rungBox,label:`段 ${F.T.steps}`}]:[],note:'姿図の段の横線（2本で1段）を数えた'});
      add(B,'タラップ 左の山形鋼の長さ',{val:F.T.L1,how:'dim',src:[S(pn,F.T.src.L1)],note:'Ⓣ の姿図の縦の寸法（いちばん大きい値）'});
      add(B,'タラップ 右の山形鋼の長さ',{val:F.T.L2,how:'scale',src:F.T.L2p.map(q=>({page:pn,box:q.box,label:String(q.v)})),
        note:`右の山形鋼の実線を縮尺 ${F.T.sc.toFixed(2)}mm/pt（寸法「${Math.round(F.T.L1*1000)}」から）で測り、近い寸法に寄せた：`+F.T.L2p.map(q=>`${q.mm.toFixed(0)}→${q.v}`).join('、')+'（間の空きは数えない）'});
      add(B,'山形鋼 L-50×50×4 の辺の幅',{val:F.T.ang?F.T.ang.a:null,how:'dim',src:F.T.ang?[S(pn,F.T.ang.t)]:[],note:F.T.ang?`Ⓣ の姿図の部材記号 ${F.T.ang.s} の辺の幅`:'部材記号が見つからない'});
      add(B,'山形鋼 L-50×50×4 の塗る面の数',{unit:'面',val:null,how:'input',note:'長さあたりの塗装面積＝辺の幅×塗る面の数（壁に付く面は除く）',why:'図面に記載がない値です。現場の条件や別の資料で確かめて入れてください（タラップの山形鋼が壁に付く面を現場で確かめる）'});
      model[B]={type:'main',panels};
    }
  }

  // ---- 付属棟 ----
  prog(N+1,N+4,'付属棟の建具表・鉄部塗装図を読んでいます');
  const anc=[];
  const doorParts=(bld,pn,c,s,nSrc,nHow,nNote,n)=>{ const d=c[s]; const wh=WHof(d), half=/片面/.test(d.paint||''), kk=doorK(d.name,false);
    add(bld,s+' 幅',{val:wh.W,how:'dim',src:[S(pn,wh.src.W)],note:`建具表 ${s}「${d.name}」の姿図 下の寸法`});
    add(bld,s+' 高さ',{val:wh.H,how:'dim',src:[S(pn,wh.src.H)],note:`建具表 ${s} の姿図 左の縦の寸法`});
    add(bld,s+' か所数',{unit:'か所',val:n,how:nHow,src:nSrc,note:nNote});
    add(bld,s+' 塗装係数',{unit:'',val:kk.k,how:'rule',src:[S(pn,d.paintT)],note:`名称「${d.name}」・${half?'片面（係数の½）':'両面'} → ${kk.name}`,why:KWHY(kk)});
    return {sym:s,name:d.name,half}; };
  // 受水槽ポンプ室：建具表（SD/1・SD/3・T）のあるページ
  { const B='受水槽ポンプ室'; let hit=null;
    for(const p of PG.filter(p=>p.bld===B)){ const c=cells(p.T,['SD/1','SD/3','T'],{colW:113,rowH:200}); if(c['SD/1']&&c['SD/3']&&c['T']){ hit={p,c}; break; } }
    if(hit){ const {p,c}=hit, pn=p.no; anc.push(B); use(p,[B]); if(p.cat==='その他') usedPages.get(pn).cat='建具表';
      const doors=['SD/1','SD/3'].map(s=>doorParts(B,pn,c,s,[S(pn,c[s].cnt)],'dim',`建具表 ${s} の見出しの数`,c[s].count_in_table));
      // Ⓣ の姿図は左が側面、右が正面。寸法の字の向きと位置で割り当てる
      const tn=numToks(c.T.items), Ht=tn.filter(t=>t.dir==='v').reduce((a,b)=>b.v>a.v?b:a);
      const hz=tn.filter(t=>t.dir==='h').sort((a,b)=>a.y-b.y), topY=hz.length?hz[0].y:0;
      const top=hz.filter(t=>Math.abs(t.y-topY)<3).sort((a,b)=>a.x-b.x), mid=hz.filter(t=>t.y>topY+10);
      const vt=tn.filter(t=>t.dir==='v'&&t!==Ht), chain=vt.filter(t=>Math.abs(t.x-Ht.x)<20).sort((a,b)=>a.y-b.y), left=vt.filter(t=>t.x<Ht.x-40);
      const dl=(key,t,note)=>add(B,key,{val:t?t.v/1000:null,how:'dim',src:t?[S(pn,t)]:[],note:t?note:note+'（寸法が見つからない）'});
      dl('タラップ 全高',Ht,'建具表 Ⓣ の正面の右の縦の寸法（全体）');
      dl('タラップ 上部',chain[0],'正面の右の寸法列のいちばん上（段の無い上部）');
      dl('タラップ 段の間隔',chain[1],'正面の右の寸法列の上から2つ目（段の間隔）');
      dl('タラップ 段の幅',top[top.length-1],'正面の上の横の寸法（段の幅）');
      dl('タラップ 上の折り返し',top.length>1?top[0]:null,'側面の上の横の寸法（上端で折り返す部分）');
      dl('タラップ 折り返しの下がり',left[0],'側面の左の縦の寸法（折り返して下がる部分）');
      dl('タラップ 壁つなぎの出1',mid[0],'側面の中ほどの横の寸法（上の壁つなぎ）');
      dl('タラップ 壁つなぎの出2',mid[1],'側面の中ほどの横の寸法（下の壁つなぎ）');
      const sgp=(re,d)=>c.T.items.find(t=>re.test(NF(t.s)));
      add(B,'SGP 40A の外周',{unit:'㎡/m',val:+(0.0486*PI).toFixed(3),how:'rule',src:[S(pn,sgp(/40A/))],note:'縦材 SGP 40A：外径 48.6mm×3.14',why:'配管用炭素鋼鋼管の規格（JIS G 3452）の寸法表 呼び径40Aの行（外径48.6mm）。図面は呼び径だけ'});
      add(B,'SGP 32A の外周',{unit:'㎡/m',val:+(0.0427*PI).toFixed(3),how:'rule',src:[S(pn,sgp(/32A/))],note:'段・壁つなぎ SGP 32A：外径 42.7mm×3.14',why:'配管用炭素鋼鋼管の規格（JIS G 3452）の寸法表 呼び径32Aの行（外径42.7mm）。図面は呼び径だけ'});
      model[B]={type:'anc',doors,ladder:true}; } }
  // 機械室・管理事務所：建具表・鉄部塗装図のセル＋平面図・立面図の記号の数
  // 箱の形（どの式で面積を出すか）。寸法の値は鉄部塗装図から読む
  const boxSpec={
    BB:{kind:'箱',name:'ベルBOX',roles:['幅','高さ','奥行']},
    DB:{kind:'傾斜天端の箱',name:'電気BOX',roles:['幅','高さ','天端の立上り','側面の高さ','奥行','天端の奥行']},
    HB:{kind:'傾斜天端の箱',name:'保安器箱',roles:['幅','高さ','天端の立上り','側面の高さ','奥行','天端の奥行']},
    PM:{kind:'傾斜天端の箱',name:'電力計箱',roles:['幅','高さ','天端の立上り','側面の高さ','奥行','天端の奥行']},
    SC:{kind:'山形鋼の枠',name:'室外機カバー',roles:['幅','奥行','高さ']},
    KC:{kind:'楕円の四半分のフード',name:'換気扇カバー',roles:['出','高さ','幅']}};
  for(const [B,doorSyms,boxSyms,colW] of [['機械室',['SD/1','SG/1','SG/2','SG/3','SG/4'],['BB','DB'],127],['管理事務所',['SD/1','SD/2'],['HB','PM','SC','KC'],153]]){
    const cand=PG.filter(p=>p.bld===B); let hit=null;
    for(const p of cand){ const c=cells(p.T,[...doorSyms,...boxSyms],{colW,rowH:200}); if([...doorSyms,...boxSyms].every(s=>c[s])){ hit={p,c}; break; } }
    if(!hit) continue;
    const {p,c}=hit, pn=p.no; anc.push(B); use(p,[B]); if(p.cat==='その他') usedPages.get(pn).cat='建具表・鉄部塗装図';
    const planP=cand.filter(q=>q!==p&&(q.cat==='平面図'||q.cat==='立面図'));
    const SY=[]; for(const q of planP){ const sy=symbols(q.T); if(sy.some(x=>doorSyms.includes(x.sym)||boxSyms.includes(x.sym))){ use(q,[B]); for(const x of sy) SY.push({...x,page:q.no}); } }
    const cnt=s=>SY.filter(x=>x.sym===s), dw=[...new Set(planP.filter(q=>usedPages.has(q.no)).map(q=>q.dwg))].join('・');
    const doors=doorSyms.map(s=>{ const L=cnt(s); return doorParts(B,pn,c,s,L.map(x=>S(x.page,x.t,s)),'other',`${dw} の平面図・立面図の記号 ${s} の数`,L.length); });
    const boxes=[];
    for(const s of boxSyms){ const sp=boxSpec[s], cell=c[s], L=cnt(s);
      add(B,s+' か所数',{unit:'か所',val:L.length,how:'other',src:L.map(x=>S(x.page,x.t,s)),note:`${dw} の平面図・立面図の記号 ${s} の数`});
      const dm=boxDims(cell,sp.kind);
      for(const k of sp.roles){ const e=dm[k]||{}, t=e.t;
        add(B,`${s} ${k}`,{val:t?t.v/1000:null,how:'dim',src:t?[S(pn,t)]:[],note:t?`${sp.name}（${s}）の鉄部塗装図 ${e.how}`:`${sp.name}（${s}）の鉄部塗装図に ${k} の寸法が見つからない`}); }
      boxes.push({sym:s,kind:sp.kind}); }
    if(boxSyms.includes('SC')){ const t=c.SC.items.find(x=>/L-\d+×\d+/.test(NF(x.s))), m=t?NF(t.s).match(/L-(\d+)×(\d+)/):null;
      add(B,'山形鋼 L-40×40 の辺の幅',{val:m?+m[1]/1000:null,how:'dim',src:[S(pn,t)],note:m?`室外機カバーの枠の部材記号 ${NF(t.s)} の辺の幅`:'部材記号が見つからない'});
      add(B,'山形鋼 L-40×40 の塗る面の数',{unit:'面',val:null,how:'input',note:'長さあたりの塗装面積＝辺の幅×塗る面の数',why:'図面に記載がない値です。現場の条件や別の資料で確かめて入れてください（室外機カバーの枠の山形鋼のうち塗る面を現場で確かめる）'}); }
    let toikan=false;
    if(B==='管理事務所'){
      // 「軒樋、竪樋 撤去・新設」の図：樋管は壁から出て竪樋の上端へ曲がる管。横の寸法と縦の寸法、径は竪樋の「100φ」、か所数は数量表の 100φ の箇所
      const lab=p.T.find(t=>/^樋管$/.test(t.s));
      if(lab){ toikan=true;
        const near=numToks(p.T.filter(t=>t.x>lab.x-60&&t.x<lab.x+5&&t.y>lab.y-15&&t.y<lab.y+30));
        const th=near.find(t=>t.dir==='h'), tv=near.find(t=>t.dir==='v');
        const td=p.T.filter(t=>/竪樋\s*\d+φ/.test(t.s)&&Math.abs(t.x-lab.x)<40&&t.y>lab.y).sort((a,b)=>a.y-b.y)[0];
        const dmm=td?+NF(td.s).match(/(\d+)φ/)[1]:null;
        const hd=dmm?p.T.find(t=>NF(t.s)===dmm+'φ'&&t.y>lab.y):null, rw=p.T.find(t=>/^箇所$/.test(t.s)&&hd&&t.y>hd.y);
        const tn=hd&&rw?p.T.find(t=>/^\d+$/.test(t.s)&&Math.abs(t.y-rw.y)<2&&Math.abs(t.x-hd.x)<12):null;
        add(B,'樋管の径',{val:null,how:'input',src:[S(pn,td)],note:'樋管の外周＝径×3.14',why:'図面に記載がない値です。現場の条件や別の資料で確かめて入れてください（樋管そのものの径。図にはつながる竪樋の径だけがある）'});
        add(B,'樋管 横の長さ',{val:th?th.v/1000:null,how:'dim',src:[S(pn,th)],note:'樋管の図の上の横の寸法（壁から竪樋の中心まで）'});
        add(B,'樋管 縦の長さ',{val:tv?tv.v/1000:null,how:'dim',src:[S(pn,tv)],note:'樋管の図の左の縦の寸法（横の管の中心から竪樋の上端まで）'});
        add(B,'樋管 か所数',{unit:'か所',val:tn?+tn.s:null,how:'dim',src:[S(pn,tn)],note:'数量表 ⑦竪樋撤去・新設 100φ の箇所（竪樋1本に樋管1つ）'}); } }
    model[B]={type:'anc',doors,boxes,toikan};
  }
  // 自転車置場：詳細図の間口寸法表・寸法・部材記号
  prog(N+2,N+4,'自転車置場の詳細図を読んでいます');
  { const B='自転車置場'; const p=PG.find(p=>p.cat==='自転車置場詳細図');
    if(p){ const T=p.T, pn=p.no; anc.push(B); use(p,[B]);
      const tab=T.filter(t=>t.x>990&&t.x<1000&&/^\d$/.test(t.s)).map(t=>{ const w=T.find(u=>Math.abs(u.y-t.y)<1&&u.x>1030&&u.x<1050); return w?{span:+t.s,W:num(w.s)/1000,t,w}:null; }).filter(Boolean);
      const types={}; for(const r of tab){ (types[r.span]=types[r.span]||{span:r.span,W:r.W,rows:[]}).rows.push(r); }
      const order=Object.values(types);
      for(const ty of order){ const K=ty.span+'スパン';
        add(B,K+' スパン数',{unit:'スパン',val:ty.span,how:'dim',src:[S(pn,ty.rows[0].t)],note:'間口寸法表のスパン数'});
        add(B,K+' 間口',{val:ty.W,how:'dim',src:[S(pn,ty.rows[0].w)],note:'間口寸法表の間口W'});
        add(B,K+' か所数',{unit:'か所',val:ty.rows.length,how:'dim',src:ty.rows.map(r=>S(pn,r.t,`${r.span}スパン`)),note:`間口寸法表で ${ty.span}スパンの行の数`}); }
      const mem=re=>T.find(t=>re.test(NF(t.s)));
      for(const [k,re] of [['柱の外周',/^柱(前)?[:：]/],['梁の外周',/^梁[:：]/],['桁の外周',/^桁[:：]/],['胴縁の外周',/胴縁[:：]/],['車止めの外周',/車止め.*[:：]/]]){
        const t=mem(re); const sec=t?NF(t.s).split(/[:：]/)[1]:''; add(B,k,{unit:'㎡/m',val:t?perim(sec):null,how:'dim',src:[S(pn,t)],note:t?perimNote(sec):'部材記号が見つからない'}); }
      { const t=mem(/補強桟[:：]/), sec=t?NF(t.s).split(/[:：]/)[1]:'';
        add(B,'補強桟の外周',{unit:'㎡/m',val:t?perim(sec):null,how:'dim',src:[S(pn,t)],note:t?perimNote(sec):'部材記号が見つからない'});
        add(B,'補強桟の塗る割合',{unit:'',val:null,how:'input',note:'補強桟の外周のうち塗る割合（壁パネルに接する側は除く）',why:'図面に記載がない値です。現場の条件や別の資料で確かめて入れてください（補強桟が壁パネルに接する範囲を現場で確かめる）'}); }
      // 側面図：「側面図」の題の上の範囲。下の横の寸法＝奥行、左の縦の寸法の大きい方＝前の柱、小さい方＝壁パネル、右の縦の寸法＝後の柱
      const sideL=T.find(t=>NF(t.s)==='側面図'), aL=T.find(t=>NF(t.s)==='a部詳細図');
      const SV=sideL?numToks(T.filter(t=>t.x>sideL.x-150&&t.x<sideL.x+170&&t.y>sideL.y-230&&t.y<sideL.y)):[];
      const sL=sideL?SV.filter(t=>t.dir==='v'&&t.x<sideL.x).sort((a,b)=>b.v-a.v):[], sR=sideL?SV.filter(t=>t.dir==='v'&&t.x>sideL.x):[];
      const sD=SV.filter(t=>t.dir==='h').sort((a,b)=>b.y-a.y)[0];
      const AV=aL?numToks(T.filter(t=>Math.abs(t.x-aL.x)<100&&t.y>aL.y-170&&t.y<aL.y)).filter(t=>t.dir==='h').sort((a,b)=>b.y-a.y):[];
      const dl=(key,t,note)=>add(B,key,{val:t?t.v/1000:null,how:'dim',src:t?[S(pn,t)]:[],note:t?note:note+'（寸法が見つからない）'});
      dl('柱の高さ（前）',sL[0],'側面図の左の縦の寸法（大きい方。屋根の高い側の柱）');
      dl('柱の高さ（後）',sR[0],'側面図の右の縦の寸法（屋根の低い側の柱）');
      dl('奥行',sD,'側面図の下の横の寸法');
      dl('壁パネルの高さ',sL[1],'側面図の左の縦の寸法（小さい方。壁パネル）');
      add(B,'壁パネルの塗る面の数',{unit:'面',val:null,how:'input',note:'壁パネル（塩ビ鋼板）の面積×塗る面の数',why:'図面に記載がない値です。現場の条件や別の資料で確かめて入れてください（塩ビ鋼板の壁パネルを塗るか、内外のどちらを塗るか）'});
      dl('桁の出',AV[0],'a部詳細図の下の横の寸法（柱から桁の端まで）');
      { const L=sideL?T.filter(t=>/^側面胴縁/.test(NF(t.s))&&t.x>sideL.x-150&&t.x<sideL.x+170&&t.y>sideL.y-230&&t.y<sideL.y):[];
        add(B,'胴縁の段数',{unit:'段',val:L.length||null,how:'dim',src:L.map(t=>S(pn,t)),note:'側面図の「側面胴縁」の引出しの数（上下の2段）'}); }
      model[B]={type:'anc',types:order.map(t=>t.span)}; } }

  prog(N+3,N+4,'見積数量を計算しています');
  const blds=[...mainBlds,...ANC.filter(b=>anc.includes(b))];
  const R={title:'江戸川台 建具・鉄部等塗装（主棟9棟＋付属棟）',blds,pages:[...usedPages.values()].sort((a,b)=>a.no-b.no),parts,items:[],model};
  R.items=calc(R,{});
  prog(N+4,N+4,'完了');
  return R;
}

// 拾い項目の値を直したときの計算し直し。vals＝{ 'part の id': 新しい数値 }。返すのは RESULT.items と同じ形
function recompute(R,vals){ return calc(R,vals||{}); }

const K={id:'epaint',label:'江戸川台 塗装',hint:'キープラン・鉄部塗装図（数量表・姿図）、付属棟の建具表・鉄部塗装図・平面図・立面図、自転車置場詳細図を含む設計図',read,recompute,KEISU};
root.KINDS=root.KINDS||{}; root.KINDS.epaint=K; if(typeof module!=='undefined'&&module.exports) module.exports=K;
})(typeof self!=='undefined'?self:this);
