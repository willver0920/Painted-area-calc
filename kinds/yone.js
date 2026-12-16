// 米本団地 屋根断熱防水（14棟）：撤去屋根伏図・部分詳細図・特記仕様書 → 拾い項目 → 見積数量。ブラウザ・Node共通。
// pdf.js の文書オブジェクトだけを受け取る。見積の数量も、図面に無い前提の値も持たない（前提の値は空で返し、利用者が入れる）。
// 元の処理：ur_takeoff\cross\reader.mjs（図面の読み方）・engine.mjs（計算の前提）。数量は「図面どおり」の計算。
(function(root){
const NF=s=>String(s).normalize('NFKC').replace(/\s+/g,' ').trim();
const mm=s=>{ const t=NF(s); return /^\d{1,2},\d{3}$|^\d{3,4}$/.test(t)?+t.replace(',',''):null; };
const cx=t=>(t.x0+t.x1)/2, cy=t=>(t.y0+t.y1)/2;
const bx=t=>t?[t.x0,t.y0,t.x1,t.y1].map(v=>Math.round(v*10)/10):null;
const fmt=v=>v>=1000?String(v).replace(/\B(?=(\d{3})+(?!\d))/g,','):String(v);
const TOT=new Set([9830,7630,10145,7945,10290,8090]);   // パネルの全長・内法（庇の長さではない）

/* ---------- 文字と線の取り出し（index.html の ZR.texts / ZR.paths と同じ座標系） ---------- */
async function texts(page){
  const vp=page.getViewport({scale:1}), tc=await page.getTextContent(), out=[];
  for(const it of tc.items){
    const s=(it.str||'').trim(); if(!s) continue;
    const [a,b,c,d,e,f]=it.transform, h=Math.hypot(c,d), L=Math.hypot(a,b)||1;
    const ux=a/L, uy=b/L, w=it.width;
    const pts=[[e,f],[e+ux*w,f+uy*w],[e-uy*h,f+ux*h],[e+ux*w-uy*h,f+uy*w+ux*h]].map(p=>vp.convertToViewportPoint(p[0],p[1]));
    const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]);
    const p0=pts[0], p1=pts[1], vert=Math.abs(p1[1]-p0[1])>Math.abs(p1[0]-p0[0]);
    out.push({s, x0:Math.min(...xs), y0:Math.min(...ys), x1:Math.max(...xs), y1:Math.max(...ys), vert});
  }
  return out;
}
async function paths(page,OPS){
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
      const w=lw*sc(); for(const p of cur) if(p.length>1) out.push({pts:p, lw:w}); cur=[];
    }
    else if(fn===OPS.endPath||fn===OPS.fill||fn===OPS.eoFill) cur=[];
  }
  for(const p of out){ const xs=p.pts.map(q=>q[0]), ys=p.pts.map(q=>q[1]); p.x0=Math.min(...xs);p.x1=Math.max(...xs);p.y0=Math.min(...ys);p.y1=Math.max(...ys); }
  return out;
}

/* ---------- ページの分類（図枠の文字） ---------- */
function titleOf(T,H){ return NF(T.filter(t=>t.y0>H-75).map(t=>t.s).join(' ')); }
function pageInfo(T,H){
  const tb=titleOf(T,H);
  const b=tb.match(/】\s*([\d\-]+)号棟/); return {bld:b?b[1]:null, removal:/撤去/.test(tb), plan:/屋根伏図/.test(tb)};
}
function classify(T,H){
  const tb=titleOf(T,H), dwg=(tb.match(/A-\d+/)||[''])[0];
  const m=tb.match(/部分詳細図\s*(\d+)/);
  if(m) return {cat:'部分詳細図'+m[1],det:+m[1],dwg};
  if(/屋根伏図/.test(tb)) return {cat:/撤去/.test(tb)?'撤去・改修屋根伏図':'屋根伏図',dwg};
  const s=tb.match(/特記仕様書\s*\(\s*\d+\s*\)|特記仕様書/); if(s) return {cat:s[0].replace(/\s/g,''),dwg};
  return {cat:'',dwg};
}

/* ---------- 撤去屋根伏図 1ページ分（reader.mjs の readPage。拾った箇所の箱を残す） ---------- */
function readPage(T,HS,H){
  const ttl=T.filter(t=>NF(t.s)==='撤去'&&T.some(u=>/屋根伏図/.test(NF(u.s))&&Math.abs(cy(u)-cy(t))<4&&u.x0>t.x0)&&T.some(u=>/^1\/\d+$/.test(NF(u.s))&&Math.abs(cy(u)-cy(t))<4&&u.x0>t.x0)&&t.y0<H-80).sort((a,b)=>a.y0-b.y0)[0];
  const kai=T.some(t=>NF(t.s)==='改修'&&T.some(u=>/屋根伏図/.test(NF(u.s))&&Math.abs(cy(u)-cy(t))<4&&u.x0>t.x0)&&t.y0<H-80);
  const yMax=(kai&&ttl)?ttl.y0:H-64, Tz=T.filter(t=>t.y1<yMax);
  const tableRows=Tz.filter(t=>/ヶ所|―/.test(NF(t.s)));
  const tableBottom=tableRows.length?Math.max(...tableRows.filter(t=>t.y0<yMax*0.4).map(t=>t.y1),0):0;
  const out={panels:[],key:[],table:{},tbox:{},walls:[],marks:{}};
  const rowOf=re=>{ const l=Tz.find(t=>re.test(NF(t.s))&&t.y0<=tableBottom+2); if(!l) return null; const cs=Tz.filter(t=>Math.abs(cy(t)-cy(l))<3&&t.x0>l.x1-1&&t.x0<l.x1+260).sort((a,b)=>a.x0-b.x0);
    const s=cs.map(t=>NF(t.s)).join(' '); return {s,box:[l.x0,l.y0,Math.max(l.x1,...cs.map(t=>t.x1)),Math.max(l.y1,...cs.map(t=>t.y1))]}; };
  const num=(r,re)=>{ const m=r&&r.s.match(re); return m?+m[1]:null; };
  const dr=rowOf(/^ルーフドレイン/), tv=rowOf(/^TV配線管立上り基礎$/), mh=rowOf(/^マンホール$/), an=rowOf(/^旧アンテナ架台$/), tvm=rowOf(/メッセンジャー支持金物\(A\)/);
  out.table={drainN:num(dr,/北側\s*[:：]\s*(\d+)/),drainS:num(dr,/南側\s*[:：]\s*(\d+)/),drainH:num(dr,/庇\s*[:：]\s*(\d+)/),
    tvAll:num(tv,/(\d+)\s*ヶ所/),tvC:num(tv,/中央\s*[:：]\s*(\d+)/),tvG:num(tv,/妻面\s*[:：]\s*(\d+)/),mh:num(mh,/(\d+)\s*ヶ所/),antenna:num(an,/(\d+)\s*ヶ所/),tvm:num(tvm,/(\d+)\s*ヶ所/)};
  out.tbox={drain:dr&&dr.box,mh:mh&&mh.box,antenna:an&&an.box};
  const labs=Tz.filter(t=>/^【(BL|S)-\d+】$/.test(NF(t.s)));
  const Xs=Tz.filter(t=>/^X\d$/.test(NF(t.s)));
  for(const l of labs){
    const row=Xs.filter(x=>cy(x)<cy(l)&&cy(l)-cy(x)<30);
    if(row.length<2){
      const ty=Tz.filter(t=>/^\d[A-Z]-\d$/.test(NF(t.s))&&cy(t)<cy(l)&&cy(l)-cy(t)<60&&Math.abs(cx(t)-cx(l))<40).sort((a,b)=>Math.hypot(cx(a)-cx(l),cy(a)-cy(l))-Math.hypot(cx(b)-cx(l),cy(b)-cy(l)))[0];
      out.key.push({lab:NF(l.s),type:ty?NF(ty.s):null,box:ty?[Math.min(ty.x0,l.x0),ty.y0,Math.max(ty.x1,l.x1),l.y1]:bx(l)}); continue; }
    const ry=cy(row.sort((a,b)=>Math.abs(cx(a)-cx(l))-Math.abs(cx(b)-cx(l)))[0]);
    let xs=Xs.filter(x=>Math.abs(cy(x)-ry)<4).sort((a,b)=>cx(a)-cx(b));
    const starts=xs.filter(x=>NF(x.s)==='X1'&&cx(x)<=cx(l)+5); const st=starts.sort((a,b)=>cx(b)-cx(a))[0]; if(!st) continue;
    const seq=[st]; for(const x of xs){ if(cx(x)<=cx(seq[seq.length-1])) continue; if(NF(x.s)==='X1') break; if(cx(x)-cx(seq[seq.length-1])>110) break; seq.push(x); }
    out.panels.push({lab:NF(l.s),x0:cx(seq[0]),x1:cx(seq[seq.length-1]),ry,ly:cy(l)});
  }
  const Ys=Tz.filter(t=>/^Y[12]$/.test(NF(t.s)));
  const dims=Tz.map(t=>({...t,v:mm(t.s)})).filter(t=>t.v!=null);
  for(const p of out.panels){ const yy=Ys.filter(y=>cy(y)<p.ry&&p.ry-cy(y)<260&&((cx(y)<p.x0&&p.x0-cx(y)<160)||(cx(y)>p.x1&&cx(y)-p.x1<160))); p._y2=yy.length?Math.min(...yy.map(cy)):null; p._y1=yy.length?Math.max(...yy.map(cy)):null; }
  for(const p of out.panels) if(p._y2==null){ const q=out.panels.find(q=>q._y2!=null&&Math.abs(q.ry-p.ry)<6); if(q){p._y2=q._y2;p._y1=q._y1;} }
  for(const p of out.panels){
    const yy=Ys.filter(y=>cy(y)<p.ry&&p.ry-cy(y)<260&&((cx(y)<p.x0&&p.x0-cx(y)<160)||(cx(y)>p.x1&&cx(y)-p.x1<160)));
    p.y2=p._y2!=null?p._y2:Math.min(...yy.map(cy)); p.y1=p._y1!=null?p._y1:Math.max(...yy.map(cy));
    const chain=dims.filter(d=>!d.vert&&cy(d)>p.y1+20&&cy(d)<p.ry-8&&cx(d)>p.x0-75&&cx(d)<p.x1+75);
    const six=chain.filter(d=>d.v===650).sort((a,b)=>cx(a)-cx(b));
    if(six.length>=2){ const L=cx(six[0]), R=cx(six[six.length-1]); p.edgeL=L; p.edgeR=R;
      const ry0=cy(six[0]); const row=chain.filter(d=>Math.abs(cy(d)-ry0)<16&&d.v!==650&&d.v<=3000&&d.v>=300);
      const pick=a=>{ const has=a.some(d=>d.v===1160); return a.filter(d=>!(has&&d.v===2000)); };
      p.leftD=pick(row.filter(d=>cx(d)<L-2&&cx(d)>L-50)); p.rightD=pick(row.filter(d=>cx(d)>R+2&&cx(d)<R+50));
      p.left=p.leftD.map(d=>d.v); p.right=p.rightD.map(d=>d.v);
      // 縮尺の確かめ：650 と 650 の文字の中心間＝間の寸法の和＋650（両端の 650 の半分ずつ）
      const mid=chain.filter(d=>Math.abs(cy(d)-ry0)<4&&cx(d)>L+2&&cx(d)<R-2&&d.v>=3000);
      if(mid.length) p.scl={S:(R-L)/(mid.reduce((a,d)=>a+d.v,0)+650),ds:[six[0],...mid,six[six.length-1]]}; }
    else { p.left=[]; p.right=[]; p.leftD=[]; p.rightD=[]; }
    const cols=(lo,hi)=>{ const v=dims.filter(d=>d.vert&&cx(d)>lo&&cx(d)<hi&&cy(d)>p.y2-45&&cy(d)<p.y1+45&&d.v!==270); const g=[];
      for(const d of v.sort((a,b)=>cx(a)-cx(b))){ const c=g.find(c=>Math.abs(c.x-cx(d))<4); if(c) c.d.push(d); else g.push({x:cx(d),d:[d]}); }
      return g.map(c=>({x:c.x,ds:c.d.sort((a,b)=>cy(a)-cy(b)),vals:c.d.map(d=>d.v)})).filter(c=>{ const s=c.vals.reduce((a,b)=>a+b,0); return c.vals.length>=2&&!c.vals.some(v=>TOT.has(v))&&s>=8400&&s<=10300; }); };
    const oL=p.leftD.length?Math.min(...p.leftD.map(cx)):p.x0, oR=p.rightD.length?Math.max(...p.rightD.map(cx)):p.x1;
    const cl=cols(oL-70,oL-3).sort((a,b)=>b.x-a.x), cr=cols(oR+3,oR+70).sort((a,b)=>a.x-b.x);
    const S=0.014173;
    let last=null;
    const lenOf=(col,xa,xb)=>{ if(!col) return []; const lo=Math.min(xa,xb), hi=Math.max(xa,xb);
      const hit=y=>(HS||[]).some(h=>Math.abs(h.y-y)<1.6&&Math.min(h.xb,hi)-Math.max(h.xa,lo)>(hi-lo)*0.6);
      const ok=col.ds.filter(d=>d.v>=3000&&hit(cy(d)-d.v*S/2)&&hit(cy(d)+d.v*S/2));
      const best=(ok.length?ok:col.ds).sort((a,b)=>b.v-a.v)[0]; last=best; return [best.v]; };
    const dep=a=>a&&a.length?Math.max(...a.map(d=>d.v)):0;
    last=null; p.sideL=lenOf(cl[0],p.edgeL!=null?p.edgeL:p.x0,(p.edgeL!=null?p.edgeL:p.x0)-dep(p.leftD)*S); p.sideLd=last;
    last=null; p.sideR=lenOf(cr[0],p.edgeR!=null?p.edgeR:p.x1,(p.edgeR!=null?p.edgeR:p.x1)+dep(p.rightD)*S); p.sideRd=last;
    const eL=p.x0-650*S, eR=p.x1+650*S;
    const outLines=(side,lo,hi)=>(HS||[]).filter(h=>h.y>p.y2-2&&h.y<p.y1+2&&(side==='L'?Math.abs(h.xb-eL)<1.5&&(eL-h.xa)/S>=lo&&(eL-h.xa)/S<=hi:Math.abs(h.xa-eR)<1.5&&(h.xb-eR)/S>=lo&&(h.xb-eR)/S<=hi)).sort((a,b)=>a.y-b.y);
    const two=Tz.filter(t=>NF(t.s)==='2,000'&&!t.vert&&cy(t)>p.y2-5&&cy(t)<p.y1+25);
    for(const side of ['L','R']){
      const ch=side==='L'?p.left:p.right;
      const t2=two.find(t=>{ const d=side==='L'?p.x0-cx(t):cx(t)-p.x1; return d>=14&&d<=21; });
      const ex=!!t2||(ch.includes(1160)&&outLines(side,520,560).length>0);
      p['expj'+side]=ex; p['expj'+side+'d']=t2||((side==='L'?p.leftD:p.rightD).find(d=>d.v===1160)||null);
      // EXPJ庇の出：輪郭線（パネル外面の線から外へ伸びる横線）の長さを、上で確かめた縮尺で測る
      if(ex&&p.scl){ const ls=outLines(side,500,580); if(ls.length) p['xw'+side]={mm:ls.map(h=>(h.xb-h.xa)/p.scl.S),boxes:ls.map(h=>[h.xa,h.y-1,h.xb,h.y+1]),scl:p.scl}; }
      if(ex&&!ch.includes(1160)){
        const c=side==='L'?cols(p.x0-80,p.x0-3).sort((a,b)=>b.x-a.x):cols(p.x1+3,p.x1+80).sort((a,b)=>a.x-b.x);
        last=null; const v=lenOf(c[0],side==='L'?p.x0:p.x1,(side==='L'?p.x0:p.x1)+(side==='L'?-1:1)*1160*S);
        if(v.length){ p['side'+side]=v; p['side'+side+'d']=last; } }
      if(ex&&!(p['side'+side]&&p['side'+side].length)){
        const L5=outLines(side,520,560).map(h=>h.y);
        const c=dims.filter(d=>d.vert&&d.v>=3000&&d.v<=7500&&(side==='L'?cx(d)<p.x0-3&&cx(d)>p.x0-80:cx(d)>p.x1+3&&cx(d)<p.x1+80)&&cy(d)>p.y2-10&&cy(d)<p.y1+10);
        const hit=d=>[cy(d)-d.v*S/2,cy(d)+d.v*S/2].every(y=>L5.some(z=>Math.abs(z-y)<2));
        const b=c.filter(hit)[0]||c.sort((a,b)=>b.v-a.v)[0]; if(b){ p['side'+side]=[b.v]; p['side'+side+'d']=b; } }
      const ls=outLines(side,575,640); let sm=null;
      for(let i=0;i+1<ls.length&&!sm;i++){ const dmm=(ls[i+1].y-ls[i].y)/S; if(dmm<1000||dmm>3000) continue;
        const cand=dims.filter(d=>d.vert&&d.v>=1000&&d.v<=3000&&(side==='L'?cx(d)<p.x0&&cx(d)>p.x0-110:cx(d)>p.x1&&cx(d)<p.x1+110)&&cy(d)>ls[i].y-3&&cy(d)<ls[i+1].y+3&&(Math.abs(d.v-dmm)<80||Math.abs(d.v-(dmm-540))<80));
        sm={W:cand.length?cand[0].v:Math.round((dmm-540)/50)*50,D:600,box:cand[0]?bx(cand[0]):null,how:'線の対',lineBox:[side==='L'?eL-640*S:eR,ls[i].y-1,side==='L'?eL:eR+640*S,ls[i+1].y+1]}; }
      const o=(side==='L'?p.leftD:p.rightD).find(d=>d.v>=300&&d.v<500);
      if(!sm&&o){ const cand=dims.filter(d=>d.vert&&d.v>=1000&&d.v<=3000&&(side==='L'?cx(d)<p.x0&&cx(d)>p.x0-110:cx(d)>p.x1&&cx(d)<p.x1+110)&&cy(d)>p.y2&&cy(d)<p.y1);
        if(cand.length) sm={W:cand[0].v,D:o.v+270,box:bx(cand[0]),ob:bx(o),o:o.v}; }
      p['small'+side]=sm; }
  }
  out.opens=[];
  for(const d of dims.filter(d=>d.vert&&d.v>=380&&d.v<=950&&d.v!==850)){
    let best=null;
    for(const p of out.panels){ if(!(cy(d)>p.y2+2&&cy(d)<p.y1)) continue;
      const dl=p.x0-cx(d), dr=cx(d)-p.x1;
      for(const [side,dd] of [['L',dl],['R',dr]]) if(dd>=10&&dd<=95&&(!best||dd<best.dd)) best={lab:p.lab,side,dd}; }
    if(best) out.opens.push({lab:best.lab,side:best.side,v:d.v,x:cx(d),y:cy(d),box:bx(d)}); }
  for(const t of dims.filter(d=>(d.v===300||d.v===260)&&!d.vert)){ const w=dims.filter(d=>d.vert&&d.v>=3000&&d.v<=6500&&Math.abs(cy(d)-cy(t))<12&&Math.abs(cx(t)-cx(d))<48)[0]; if(w) out.walls.push({W:w.v/1000,x:cx(t),y:cy(t),box:bx(w),tbox:bx(t),tv:t.v}); }
  out.marks.mh=Tz.filter(t=>(NF(t.s)==='①'||NF(t.s)==='1')&&t.y0>tableBottom+2).map(t=>({x:cx(t),y:cy(t)}));
  out.marks.tv=Tz.filter(t=>(NF(t.s)==='⑤'||NF(t.s)==='5')&&t.y0>tableBottom+2).map(t=>({x:cx(t),y:cy(t),box:bx(t)}));
  out.yMax=yMax; out.dims=dims;
  return out;
}

// マンホールの型：円（直径約10pt・内側約6.7pt）のまわりに縦横の線が合計10pt以上 → 角型(A)
function manholes(P,yMax){
  const out=[]; if(!P) return out;
  const arcs=P.filter(p=>p.pts.length===5&&p.y1<yMax&&(p.x1-p.x0)>8.8&&(p.x1-p.x0)<12.8&&p.lw>0.35&&p.lw<0.5);
  for(const a of arcs){ const c=[(a.x0+a.x1)/2,a.y1];
    if(!P.some(p=>p.pts.length===5&&(p.x1-p.x0)>5.6&&(p.x1-p.x0)<7.4&&Math.hypot((p.x0+p.x1)/2-c[0],p.y1-c[1])<1)) continue;
    if(out.some(o=>Math.hypot(o.x-c[0],o.y-c[1])<3)) continue;
    let len=0; for(const p of P){ if(p.pts.length!==2||p.lw<0.35||p.lw>0.5) continue; const [u,v]=p.pts;
      if(Math.abs(u[1]-v[1])<0.3){ const off=Math.abs(u[1]-c[1]); const lo=Math.max(Math.min(u[0],v[0]),c[0]-6), hi=Math.min(Math.max(u[0],v[0]),c[0]+6); if(off>4.5&&off<5.7&&hi>lo) len+=hi-lo; }
      else if(Math.abs(u[0]-v[0])<0.3){ const off=Math.abs(u[0]-c[0]); const lo=Math.max(Math.min(u[1],v[1]),c[1]-6), hi=Math.min(Math.max(u[1],v[1]),c[1]+6); if(off>4.5&&off<5.7&&hi>lo) len+=hi-lo; } }
    out.push({x:c[0],y:c[1],type:len>=10?'A':'B',box:[a.x0-1,c[1]-a.x1+a.x0-1,a.x1+1,a.y1+1].map(v=>Math.round(v*10)/10)}); }
  return out;
}

// 棟の部品表（reader.mjs の toParts。拾った箇所 src を足した）
function toParts(pages){
  const key=new Map(), keyBox=new Map(), panels=[], walls=[], marks={mh:[],tv:[]}, opens=[]; const table={}, tbox={};
  for(const pg of pages){ for(const k of pg.key) if(k.type&&!key.has(k.lab)){ key.set(k.lab,k.type); keyBox.set(k.lab,{page:pg.n,box:k.box,label:k.type+' '+k.lab}); }
    for(const p of pg.panels) if(!panels.some(q=>q.lab===p.lab)) panels.push({...p,pg:pg.n});
    for(const o of pg.opens||[]) if(!opens.some(q=>q.pg===pg.n&&Math.abs(q.x-o.x)<2&&Math.abs(q.y-o.y)<2)) opens.push({...o,pg:pg.n});
    walls.push(...pg.walls.map(w=>({...w,pg:pg.n}))); marks.mh.push(...pg.marks.mh.map(m=>({...m,pg:pg.n}))); marks.tv.push(...pg.marks.tv.map(m=>({...m,pg:pg.n})));
    for(const [k,v] of Object.entries(pg.table)) if(v!=null) table[k]=(table[k]!=null?table[k]:0)+v;
    for(const [k,b] of Object.entries(pg.tbox)) if(b) (tbox[k]=tbox[k]||[]).push({page:pg.n,box:bx({x0:b[0],y0:b[1],x1:b[2],y1:b[3]})}); }
  const typeOf=lab=>key.get(lab)||null;
  const cnt={}, cntSrc={}; for(const [lab,t] of key){ cnt[t]=(cnt[t]||0)+1; (cntSrc[t]=cntSrc[t]||[]).push(keyBox.get(lab)); }
  const blocks=Object.entries(cnt).map(([type,count])=>({type,count,src:cntSrc[type]}));
  const hisashi=[], expj=[];
  const S1=(pg,d,label)=>d?{page:pg,box:Array.isArray(d)?d:bx(d),label:label!=null?label:(d.v!=null?fmt(d.v):NF(d.s))}:null;
  const pushH=(W,D,on,src)=>{ const h=hisashi.find(h=>h.W===W&&h.D===D&&h.on===on); if(h){ h.count++; h.src.push(...src); } else hisashi.push({W,D,count:1,on,src:[...src]}); };
  const halves=[];
  const ord=lab=>(/^【S/.test(lab)?100:0)+ +lab.replace(/\D/g,'');
  for(const p of [...panels].sort((a,b)=>ord(a.lab)-ord(b.lab))){ const on=typeOf(p.lab);
    for(const [side,vals,cands] of [['L',p.left,p.sideL],['R',p.right,p.sideR]]){
      const W=cands&&cands.length?Math.max(...cands)/1000:null, Wd=p['side'+side+'d'], Ds=side==='L'?p.leftD:p.rightD;
      if(p['expj'+side]){ if(W) halves.push({lab:p.lab,side,W,on,src:[S1(p.pg,Wd),S1(p.pg,p['expj'+side+'d'])].filter(Boolean)}); }
      vals.forEach((v,i)=>{
        if(v>=1500&&v<=3000&&W) pushH(W,v/1000,on,[S1(p.pg,Wd),S1(p.pg,Ds[i])].filter(Boolean));
      });
      const sm=p['small'+side]; if(sm) pushH(sm.W/1000,sm.D/1000,on,[sm.box&&{page:p.pg,box:sm.box,label:fmt(sm.W)},sm.ob&&{page:p.pg,box:sm.ob,label:fmt(sm.o)+'（＋270＝600）'},sm.lineBox&&{page:p.pg,box:bx({x0:sm.lineBox[0],y0:sm.lineBox[1],x1:sm.lineBox[2],y1:sm.lineBox[3]}),label:'出 600 の輪郭線'}].filter(Boolean));
    } }
  for(const h of halves){ const e=expj.find(e=>e.W===h.W&&e.on===h.on); if(e){e.count++;e.src.push(...h.src);} else expj.push({W:h.W,count:1,on:h.on,src:[...h.src]}); }
  const open=[]; for(const o of opens){ const p=panels.find(p=>p.lab===o.lab); const on=typeOf(o.lab); const ex=((o.side==='L'?p&&p.left:p&&p.right)||[]).includes(1160);
    const s={page:o.pg,box:o.box,label:fmt(o.v)};
    const e=open.find(e=>e.w===o.v/1000&&e.on===on&&e.expj===ex); if(e){ e.count++; e.src.push(s); } else open.push({w:o.v/1000,count:1,on,expj:ex,src:[s]}); }
  const W=[]; for(const w of walls){ const p=panels.find(p=>p.pg===w.pg&&w.x>p.x0-160&&w.x<p.x1+160&&w.y>p.y2-30&&w.y<p.y1+30); const on=p?typeOf(p.lab):null;
    const s=[{page:w.pg,box:w.box,label:fmt(w.W*1000)},{page:w.pg,box:w.tbox,label:String(w.tv)}];
    const e=W.find(e=>e.W===w.W&&e.on===on); if(e){ e.count++; e.src.push(...s); } else W.push({W:w.W,count:1,on,src:s}); }
  const tv={center:{},gable:{}}, tvSrc={center:{},gable:{}};
  for(const m of marks.tv){ const p=panels.find(p=>p.pg===m.pg&&m.x>p.x0-40&&m.x<p.x1+40&&m.y>p.y2-40&&m.y<p.y1+40); if(!p) continue; const t=typeOf(p.lab);
    const mid=(p.x0+p.x1)/2, isC=/-2$/.test(t||'')&&Math.abs(m.x-mid)<(p.x1-p.x0)*0.25; const g=isC?'center':'gable';
    tv[g][t]=(tv[g][t]||0)+1; (tvSrc[g][t]=tvSrc[g][t]||[]).push({page:m.pg,box:m.box,label:'⑤'}); }
  const manholesAll={}, mhSrc={}; const want=table.mh||null;
  const cand=[]; for(const pg of pages) for(const m of pg.mh||[]){ const d=Math.min(...(pg.marks.mh.length?pg.marks.mh.map(k=>Math.hypot(k.x-m.x,k.y-m.y)):[999])); cand.push({...m,d,pg:pg.n}); }
  cand.sort((a,b)=>a.d-b.d); for(const m of (want?cand.slice(0,want):cand)){ manholesAll[m.type]=(manholesAll[m.type]||0)+1; (mhSrc[m.type]=mhSrc[m.type]||[]).push({page:m.pg,box:m.box,label:m.type==='A'?'角型':'丸型'}); }
  const exw=[]; for(const p of panels) for(const side of ['L','R']) if(p['expj'+side]&&p['xw'+side]) exw.push({...p['xw'+side],pg:p.pg,lab:p.lab,side});
  return {blocks,hisashi,expj,exw,open,walls:W,tv,tvSrc,manholes:Object.keys(manholesAll).length?manholesAll:null,mhSrc,table,tbox,
    drains:{N:table.drainN||0,S:table.drainS||0,H:table.drainH||0}};
}

// 旧アンテナ架台の型：部分詳細図4「④旧アンテナ架台廻り 現況図」の見出し「3-7号棟【BL-01 A】」と、その下の横寸法（外形 900／800、ベースプレート 700）
function antennaTypes(T,page){
  const hd=T.filter(t=>t.y0<70&&t.x0>300&&!t.vert&&/号棟|【|】/.test(NF(t.s))).sort((a,b)=>a.x0-b.x0);
  const cols=[]; for(const t of hd){ const c=cols[cols.length-1]; if(!c||t.x0-c.xe>100) cols.push({xs:t.x0,xe:t.x1,s:NF(t.s),b:[t]}); else { c.xe=t.x1; c.s+=NF(t.s); c.b.push(t); } }
  const out={};
  cols.forEach((c,i)=>{ const xe=i+1<cols.length?cols[i+1].xs-30:1e9; const ts=T.filter(t=>!t.vert&&t.y0>75&&t.y0<110&&cx(t)>c.xs-30&&cx(t)<xe&&mm(t.s)!=null); const ds=ts.map(t=>mm(t.s));
    const a=Math.max(...ds), f=ds.includes(700)&&a>700?(a-700)/2:0;
    const ta=ts.find(t=>mm(t.s)===a), t7=ts.find(t=>mm(t.s)===700);
    const hb={x0:Math.min(...c.b.map(t=>t.x0)),y0:Math.min(...c.b.map(t=>t.y0)),x1:Math.max(...c.b.map(t=>t.x1)),y1:Math.max(...c.b.map(t=>t.y1))};
    for(const m of c.s.matchAll(/(\d-\d+)号棟\s*【\s*(BL-\d+)/g)) (out[m[1]]=out[m[1]]||[]).push({bl:m[2],a:a/1000,f:f/1000,
      srcA:[{page,box:bx(hb),label:NF(c.s)},ta&&{page,box:bx(ta),label:fmt(a)}].filter(Boolean),srcF:[ta&&{page,box:bx(ta),label:fmt(a)},t7&&{page,box:bx(t7),label:'700'}].filter(Boolean)}); });
  return out;
}

// 特記仕様書：不陸調整の数量（roof.js と同じ探し方）
function spec(T){
  const L=T.filter(t=>/不陸調整/.test(NF(t.s))); if(!L.length) return null;
  const Q=T.filter(t=>/^\d+(\.\d+)?\s*(㎡|m2)$/.test(NF(t.s)));
  let best=null,bd=1e9;
  for(const q of Q) for(const l of L){ if(q.y0<l.y0-2) continue; const d=Math.hypot(cx(q)-cx(l),cy(q)-cy(l)); if(d<bd&&d<120){bd=d;best=q;} }
  return best?{v:parseFloat(NF(best.s)),box:bx(best),label:NF(best.s)}:null;
}

// 部分詳細図（ルーフドレイン廻り）の撤去範囲。見出し「…現況図・撤去図」の列ごとに、撤去範囲の外側の寸法を2つ足す。
//   横：横書きの 500 と、その左隣の寸法（ブロック 180、成形板 450・50）。縦：縦書きの 500 と、その上の寸法（コーナー部 240・250）
function drainDims(p){
  const hs=p.T.filter(t=>/現況図/.test(NF(t.s))&&t.y0<80).sort((a,b)=>a.x0-b.x0);
  const col=re=>{ const i=hs.findIndex(t=>re.test(NF(t.s))); if(i<0) return null; const x0=hs[i].x0-5, x1=i+1<hs.length?hs[i+1].x0-5:1e9;
    const m2=s=>{ const u=NF(s); return /^\d{1,3}(,\d{3})?$/.test(u)?+u.replace(",",""):null; };   // 50 などの2けたも読む
    return p.T.filter(t=>cx(t)>x0&&cx(t)<x1&&t.y0>hs[i].y1&&m2(t.s)!=null).map(t=>({...t,v:m2(t.s)})); };
  const box=(d)=>({page:p.n,box:bx(d),label:fmt(d.v)});
  const hpair=D=>{ if(!D) return null; const f=D.find(d=>!d.vert&&d.v===500&&D.some(e=>!e.vert&&e!==d&&Math.abs(cy(e)-cy(d))<2&&cx(e)<cx(d)));
    if(!f) return null; const l=D.filter(e=>!e.vert&&e!==f&&Math.abs(cy(e)-cy(f))<2&&cx(e)<cx(f)).sort((a,b)=>cx(b)-cx(a))[0];
    return {v:(l.v+f.v)/1000,src:[box(l),box(f)],txt:fmt(l.v)+'＋'+fmt(f.v)}; };
  const vpair=D=>{ if(!D) return null; for(const f of D.filter(d=>d.vert&&d.v===500)){ const u=D.filter(e=>e.vert&&e!==f&&Math.abs(cx(e)-cx(f))<2&&cy(e)<cy(f)).sort((a,b)=>cy(b)-cy(a))[0];
      if(u&&u.v!==500) return {v:(u.v+f.v)/1000,src:[box(u),box(f)],txt:fmt(u.v)+'＋'+fmt(f.v)}; } return null; };
  // 縦の並び：ドレンの上下にある縦の寸法 500 が2つ（同じ x）＝撤去範囲の長さ
  const vstack=D=>{ if(!D) return null; const f=D.filter(d=>d.vert&&d.v===500).sort((a,b)=>cy(a)-cy(b));
    for(let i=0;i<f.length;i++) for(let j=i+1;j<f.length;j++){ const a=f[i], b=f[j]; const dy=cy(b)-cy(a);
      if(Math.abs(cx(a)-cx(b))<3&&dy>20&&dy<90&&!D.some(e=>e.vert&&e!==a&&e!==b&&Math.abs(cx(e)-cx(a))<3&&cy(e)>cy(a)&&cy(e)<cy(b))) return {v:(a.v+b.v)/1000,src:[box(a),box(b)],txt:fmt(a.v)+'＋'+fmt(b.v)}; }
    return null; };
  const S=col(/^南側庇廻り/), N=col(/^北側庇廻り/), C=col(/コーナー部/);
  const c450=C&&C.find(d=>d.vert&&d.v===450);
  return {south:hpair(S),north:hpair(N),cornerW:hpair(C),cornerL:vpair(C),len:vstack(S),lenN:vstack(N),corner450:c450?{v:0.45,src:[box(c450)],txt:'450'}:null};
}

/* ---------- 計算の前提（engine.mjs と同じ定数） ---------- */
// ブロック型ごとの標準寸法（外形 X,Y／内法 Xi,Yi）と仕上げ
const TYPES={
  '3E-1':{X:7.52, Y:10.29, Xi:6.22, Yi:8.09, fin:'block'},
  '3E-2':{X:13.74,Y:10.29, Xi:12.44,Yi:8.09, fin:'block'},
  '2B-2':{X:11.56,Y:9.83,  Xi:10.26,Yi:7.63, fin:'block'},
  '3D-1':{X:7.475,Y:10.145,Xi:6.175,Yi:7.945,fin:'panel'},
  '3D-2':{X:13.65,Y:10.145,Xi:12.35,Yi:7.945,fin:'panel'},
};
// 定数：[記号, 値, 名前, 取り方, 探し方]。det＝部分詳細図の番号（roof.js と同じ）、plan＝伏図の文字、
//   drain＝部分詳細図のルーフドレイン廻り（drainDims）、exw＝伏図の EXPJ庇の輪郭線を縮尺で測る、
//   rule＝見積項目の規格に書かれた値、input＝図面に無い値（空で返し、利用者が入れる）。図面で見つからないときも空で返す
const INPUT_WHY='図面に記載がない値です。現場の条件や別の資料で確かめて入れてください';
const CONST=[
 ['T',0.27,'パラペットの厚さ','plan',{mm:270,vert:true}],['S30',0.30,'段差部の壁の厚さ','plan',{mm:300,vert:false}],
 ['D45',0.45,'3D型 ドレン廻りの幅','drain',{fin:'panel',k:'corner450',col:'②北側ルーフドレイン(コーナー部)',what:'縦の寸法'}],
 ['a02',0.02,'詳細寸法 20','det',{mm:20,pg:2}],['a03',0.03,'詳細寸法 30','det',{mm:30,pg:2}],['a04',0.04,'詳細寸法 40','det',{mm:40,pg:1}],['a06',0.06,'詳細寸法 60','det',{mm:60,pg:1}],
 ['a08',0.08,'詳細寸法 80','det',{mm:80,pg:2}],['a10',0.10,'詳細寸法 100','det',{mm:100,pg:2}],['a11',0.11,'詳細寸法 110','det',{mm:110,pg:1}],['a12',0.12,'詳細寸法 120','det',{mm:120,pg:7}],
 ['a13',0.13,'詳細寸法 130','det',{mm:130,pg:2}],['a14',0.14,'詳細寸法 140','det',{mm:140,pg:2}],['a15',0.15,'立上り・押え 150','det',{mm:150,pg:2}],['a16',0.16,'詳細寸法 160','det',{mm:160,pg:2}],
 ['a17',0.17,'立上り（内）170','det',{mm:170,pg:2}],['a20',0.20,'増し張り 200','det',{mm:200,pg:2}],['a23',0.23,'平場に足す 230','det',{mm:230,pg:2}],['a25',0.25,'詳細寸法 250','det',{mm:250,pg:2}],
 ['a26',0.26,'詳細寸法 260','det',{mm:260,pg:2}],['a29',0.29,'TV配線管 290','det',{mm:290,pg:5}],['a35',0.35,'詳細寸法 350','det',{mm:350,pg:2}],['a47',0.47,'マンホール 470','det',{mm:470,pg:3}],
 ['a66',0.66,'詳細寸法 660','det',{mm:660,pg:2}],['a70',0.70,'詳細寸法 700','det',{mm:700,pg:2}],['a75',0.75,'マンホール 750','det',{mm:750,pg:3}],
 ['a76',0.76,'詳細寸法 760','det',{mm:760,pg:1}],['a110',1.10,'TV配線管基礎 1,100','det',{mm:1100,pg:5}],
 // 部分詳細図4（旧アンテナ架台）：立上りの縦の並び 270・60、増張りの端の 20
 ['b27',0.27,'旧アンテナ架台 立上り 270','det',{mm:270,pg:4,near:{mm:60,dx:[-4,4],dy:[6,22]}}],['b06',0.06,'旧アンテナ架台 立上り 60','det',{mm:60,pg:4,near:{mm:270,dx:[-4,4],dy:[-22,-6]}}],
 ['b02',0.02,'旧アンテナ架台 増張りの端 20','det',{mm:20,pg:4}],
 // 部分詳細図5（TV配線管立上り基礎 改修図(中央部)）：ブロックの立上り 350、増張りの端 20
 ['c35',0.35,'TV基礎 ブロックの立上り 350','det',{mm:350,pg:5,under:/改修図\(中央部\)/}],['c02',0.02,'TV基礎 増張りの端 20','det',{mm:20,pg:5,under:/改修図\(中央部\)/}],
 // 部分詳細図7（EXP.J詳細）：EXPJ庇の立上りの縦 660 と、その両側の 150
 ['E66',0.66,'EXPJ庇 立上り 660','det',{mm:660,pg:7}],['E15',0.15,'EXPJ庇 立上りの脇 150','det',{mm:150,pg:7,near:{mm:660,dx:[25,50],dy:[-8,8]}}],
 ['EXW',null,'EXPJ庇の出','exw',{}],
 ['SP',null,'足場1スパンの長さ','input',{why:INPUT_WHY+'。足場1スパンの長さを、現場説明書や仮設の計画で確かめる',note:'特記仕様書は仮設の詳細を現場説明書によるとしており、図面に足場の寸法は無い'}],
 ['HT',null,'足場の高さ','input',{why:INPUT_WHY+'。足場の高さを、建物の高さ（立面図・断面図など）で確かめる',note:'特記仕様書の建物の表は「5階」。この図面一式に立面図・断面図は無く、建物の高さの寸法は無い'}],
 ['FW',0.6,'足場の幅（妻側）','rule',{why:'見積項目に書かれた規格「枠組本足場 W600」の幅 600',note:'枠組本足場 W600（建枠の幅 600）'}],
 ['NH',1.8,'金網式養生枠の高さ','rule',{why:'見積項目に書かれた規格「金網式養生枠 H=1.8m」の高さ',note:'金網式養生枠 H=1.8m'}],
 ['RLB',1.0,'3E・2B型 ドレン廻りの撤去長さ','drain',{fin:'block',k:'len',also:['lenN'],col:'南側庇廻り及びルーフドレイン',what:'撤去範囲の縦の並びの寸法（北側も同じ）'}],
 ['RLP',1.0,'3D型 南ドレン廻りの撤去長さ','drain',{fin:'panel',k:'len',col:'南側庇廻り及びルーフドレイン',what:'撤去範囲の縦の並びの寸法'}],
 // 図面にも公開の表にも無い値（棟に使う所があるときだけ出す）
 ['EPX',null,'EXPJ庇 端部押え金物のX方向の長さ（半分ごと）','input',{need:'expj',why:INPUT_WHY+'。EXPJ庇の端部押え金物をX方向に回す長さを、納まり図や現場で確かめる'}],
 ['BX',null,'コンクリートブロック撤去 平場X方向の端で引く長さ（片側）','input',{need:'block',why:INPUT_WHY+'。ブロックの撤去範囲がパラペットの際からどれだけ離れるかを、現場で確かめる'}],
 ['HZ',null,'庇の平場の奥行きに足す長さ','input',{need:'hisashi',why:INPUT_WHY+'。庇の平場の奥行きが庇の出からどれだけ増えるかを、庇の詳細図や現場で確かめる'}],
 ['CA',null,'足場廻りの整理清掃の面積','input',{unit:'㎡',why:INPUT_WHY+'。足場の足元で整理清掃する範囲の面積を、仮設の計画で確かめる'}],
 ['R1',0.95,'3D型 南ドレン廻りの撤去幅','drain',{fin:'panel',k:'south',col:'南側庇廻り及びルーフドレイン',what:'撤去範囲の横の寸法'}],
 ['R2',0.74,'3E-1 コーナー部ドレン廻りの撤去長さ','drain',{fin:'block',k:'cornerL',col:'②北側ルーフドレイン(コーナー部)',what:'撤去範囲の縦の寸法'}],
 ['R3',0.68,'3E・2B型 ドレン廻りの撤去幅','drain',{fin:'block',k:'south',also:['north','cornerW'],col:'南側庇廻り及びルーフドレイン',what:'撤去範囲の横の寸法（北側・コーナー部も同じ）'}],
 ['RC1',0.75,'3D型 コーナー部ドレン廻りの撤去長さ','drain',{fin:'panel',k:'cornerL',col:'②北側ルーフドレイン(コーナー部)',what:'撤去範囲の縦の寸法'}],
 ['RC2',0.55,'3D型 コーナー部ドレン廻りの撤去幅','drain',{fin:'panel',k:'cornerW',col:'②北側ルーフドレイン(コーナー部)',what:'撤去範囲の横の寸法'}],
];

/* ---------- 見積項目（見積の項目順・項目名） ---------- */
const ITEMS=[
 ['枠組本足場','1 仮設工事','枠組本足場 W600 12m≦H＜22m','㎡','calc'],
 ['安全手摺','1 仮設工事','安全手摺 枠組足場用W600','m','calc'],
 ['金網式養生枠','1 仮設工事','金網式養生枠 H=1.8m','㎡','calc'],
 ['ガードポスト','1 仮設工事','ガードポスト','m','calc'],
 ['ネット状養生シート','1 仮設工事','ネット状養生シート張','㎡','calc'],
 ['整理清掃（防水面）','1 仮設工事','整理清掃後片付け 防水面','㎡','calc'],
 ['整理清掃（足場廻り）','1 仮設工事','整理清掃後片付け 足場廻り','㎡','calc'],
 ['既存防水層撤去','2 撤去工事','既存防水層撤去 端部押え金物・シーリング共（アスベスト含有材を含む）','㎡','calc'],
 ['コンクリートブロック撤去','2 撤去工事','コンクリートブロック撤去','㎡','calc'],
 ['縁石撤去','2 撤去工事','縁石撤去','m','calc'],
 ['アスファルト成型板撤去','2 撤去工事','アスファルト成型板撤去 断熱材共・発生材処理共（アスベスト含有材を含む）','㎡','calc'],
 ['ドレン上皿・ストレーナー撤去','2 撤去工事','ドレン上皿・ストレーナー等撤去 廃材処分共','か所','pick'],
 ['ドレン廻り勾配等処理','3 左官工事','ドレン廻り勾配等処理','か所','pick'],
 ['不陸調整','3 左官工事','不陸調整 メンテモルタル塗 t15程度','㎡','pick'],
 ['断熱部防水','4 防水工事','全面修繕1回目 断熱部防水 断熱材の設置手間共','㎡','calc'],
 ['断熱材材料費','4 防水工事','断熱材材料費 硬質ウレタンフォーム2種 厚50','㎡','same','断熱部防水'],
 ['非断熱部防水','4 防水工事','平場 非断熱部防水 増張用シート・下地活性剤・水抜シート共','㎡','calc'],
 ['立上り部防水','4 防水工事','立上り部防水 増張用シート・端部シール共','㎡','calc'],
 ['増し張り用シート','4 防水工事','架台等 増し張り用シート（撤去方式）','㎡','calc'],
 ['改質アスファルト塗膜防水','4 防水工事','架台等 改質アスファルト塗膜防水 常温反応型','㎡','calc'],
 ['端部押え金物設置','5 金属・その他工事','端部押え金物設置 アルミ製 L-100*40*1.7','m','calc'],
 ['改修用ドレン設置','5 金属・その他工事','改修用ドレン設置 縦型 100φ','か所','pick'],
];

/* ---------- 計算（engine.mjs の compute と同じ式・同じ順番） ---------- */
const r2=v=>Math.round((Math.abs(v)+1e-9)*100)/100*Math.sign(v);
const fnCache={};
const idsOf=e=>e.match(/[A-Za-z_]\w*/g)||[];
function evalExpr(e,names,vals){ const k=names.join(',')+'|'+e; const f=fnCache[k]||(fnCache[k]=new Function(...names,'return ('+e+');')); return f(...vals); }
const num=v=>v==null?'［未入力］':String(+(+v).toFixed(4));
const isNull=v=>v==null||(typeof v==='number'&&isNaN(v));
// 1棟分。parts（この棟の拾い項目、g/gi/f で組み立てを持つ）と vals（直した値）から見積項目を作る
function computeBld(bld,parts,vals){
  const V={}, ID={};  // 拾い項目 key → 値・id
  for(const p of parts){ const v=vals&&vals[p.id]!=null&&vals[p.id]!==''&&!isNaN(+vals[p.id])?+vals[p.id]:p.val; V[p.key]=v; ID[p.key]=p.id; }
  const G={}; for(const p of parts) if(p.g==='const') G[p.f]=p.key;
  const grp=g=>{ const m=new Map(); for(const p of parts.filter(p=>p.g===g)){ if(!m.has(p.gi)) m.set(p.gi,{on:p.on,k:{}}); m.get(p.gi).k[p.f]=p.key; } return [...m.values()]; };
  const B=grp('type').map(x=>({...x,type:x.on,fin:TYPES[x.on].fin}));
  const H=grp('hisashi'), E=grp('expj'), W=grp('wall'), O=grp('open'), A=grp('ant');
  const tvP=parts.filter(p=>p.g==='tv');
  const mhKey=f=>{ const p=parts.find(p=>p.g==='mh'&&p.f===f); return p?p.key:null; };
  const drKey=f=>{ const p=parts.find(p=>p.g==='drain'&&p.f===f); return p?p.key:null; };
  const flKey=(parts.find(p=>p.g==='fl')||{}).key;
  const rows={};
  // factors：式の文字列。loc：式の中の記号 → 拾い項目の key（または数値）
  const add=(item,label,factors,loc)=>{ loc=loc||{};
    let v=1, empty=false; const txt=[], uses=[];
    for(const e of factors){ const ids=[...new Set(idsOf(e))];
      const vs=ids.map(n=>{ const r=loc[n]!=null?loc[n]:G[n]; if(typeof r==='number') return r; if(r==null||!(r in V)) throw new Error('記号が無い '+n+' in '+e); if(!uses.includes(ID[r])) uses.push(ID[r]); return V[r]; });
      if(vs.some(isNull)) empty=true; else v=v*evalExpr(e,ids,vs);
      let t=e.replace(/[A-Za-z_]\w*/g,n=>num(vs[ids.indexOf(n)]));
      if(/[+\-]/.test(t.replace(/^-/,''))&&factors.length>1&&!/^\(.*\)$/.test(t)) t='('+t+')';
      txt.push(t); }
    let ex=txt.filter((t,i)=>!(t==='-1'&&i===0)).join('×').replace(/\*/g,'×').replace(/-/g,'−'); if(txt[0]==='-1') ex='−'+ex;
    (rows[item]=rows[item]||[]).push({label,expr:ex,val:empty?null:r2(v),uses}); };
  const sumIds=(list)=>list.length?list.map((p,i)=>'t'+i).join('+'):'0';
  const sumLoc=(list)=>Object.fromEntries(list.map((p,i)=>['t'+i,p.key]));
  const tvOf=(g,t)=>{ const p=tvP.find(p=>p.f===g&&p.on===t); return p?p.key:0; };
  const tvC=tvP.filter(p=>p.f==='center'), tvG=tvP.filter(p=>p.f==='gable');
  const onFin=(list,fin)=>list.filter(p=>TYPES[p.on]&&TYPES[p.on].fin===fin);

  // ---- 仮設 ----
  add('枠組本足場','外部足場',['SP','HT']);
  add('安全手摺','正面',['SP']); add('安全手摺','妻側',['FW','2']);
  add('金網式養生枠','正面',['SP','NH']); add('金網式養生枠','妻側',['FW','NH','2']);
  const perim=[];
  for(const b of B){ const l={X:b.k.X,Y:b.k.Y,c:b.k.n}; perim.push(['外周 '+b.type,['X','2','c'],l],['外周 '+b.type,['Y','2','c'],l]); }
  for(const h of H){ const l={W:h.k.W,D:h.k.D,c:h.k.n}; perim.push(['庇 重複分',['-1','W+2*T','c'],l],['庇 X方向',['2','D','c'],l],['庇 Y方向',['W+2*T','c'],l]); }
  for(const e of E){ const l={W:e.k.W,c:e.k.n,x:e.k.x}; perim.push(['EXPJ庇 重複分',['-1','W+2*T','c'],l],['EXPJ庇 X方向',['2','EXW','x'],l]); }
  for(const w of W){ const l={W:w.k.W,c:w.k.n}; perim.push(['壁面 重複分',['-1','W','c'],l]); }
  for(const [lb,f,l] of perim) add('ガードポスト',lb,f,l);
  add('ガードポスト','足場部分',['-1','SP']);
  for(const [lb,f,l] of perim) if(!/^EXPJ/.test(lb)) add('端部押え金物設置',lb,f,l);
  for(const e of E){ const l={W:e.k.W,c:e.k.n}; add('端部押え金物設置','EXPJ庇 重複分',['-1','W+2*T','c'],l); add('端部押え金物設置','EXPJ庇 X方向',['2','EPX','c'],l); add('端部押え金物設置','EXPJ庇 Y方向',['W+2*T','c'],l); }

  // ---- 平場 ----
  for(const b of B){ const l={Xi:b.k.Xi,Yi:b.k.Yi,c:b.k.n}; add('断熱部防水','平場 '+b.type,['Xi+2*a23',b.fin==='panel'?'Yi+2*T':'Yi+2*a17','c'],l); }
  add('断熱部防水','TV基礎(中央)',['-1','a110','S30',sumIds(tvC)],sumLoc(tvC));
  add('断熱部防水','TV基礎(妻面)',['-1','a110','S30+a12',sumIds(tvG)],sumLoc(tvG));
  for(const w of W) add('断熱部防水','壁面 重複分',['-1','W','S30','c'],{W:w.k.W,c:w.k.n});
  for(const o of O) add('断熱部防水','開口 重複分',['-1','w','a25','c'],{w:o.k.w,c:o.k.n});
  for(const b of B.filter(b=>b.fin==='panel')){ const l={Xi:b.k.Xi,Yi:b.k.Yi,c:b.k.n,g:tvOf('gable',b.type),cc:tvOf('center',b.type)};
    add('アスファルト成型板撤去','平場 '+b.type,['Xi+2*a23','Yi+a13+a08','c'],l);
    add('アスファルト成型板撤去','TV基礎(妻面)',['-1','a110','S30+a12','g'],l);
    add('アスファルト成型板撤去','TV基礎(中央)',['-1','a110','S30','cc'],l); }
  for(const b of B.filter(b=>b.fin==='block')){ const l={Xi:b.k.Xi,Yi:b.k.Yi,c:b.k.n,g:tvOf('gable',b.type),cc:tvOf('center',b.type)};
    add('コンクリートブロック撤去','平場 '+b.type,['Xi-2*BX','Yi+a06+a11','c'],l);
    add('コンクリートブロック撤去','TV基礎(妻面)',['-1','a110','S30+a12','g'],l);
    add('コンクリートブロック撤去','TV基礎(中央)',['-1','a110','S30','cc'],l);
    add('縁石撤去','X方向 '+b.type,['Xi+2*a13','2','c'],l);
    add('縁石撤去','Y方向 '+b.type,['Yi+a03','2','c'],l); }
  for(const w of onFin(W,'block')){ const l={W:w.k.W,c:w.k.n}; add('コンクリートブロック撤去','壁面 重複分',['-1','W','S30','c'],l); add('縁石撤去','壁面 重複分',['-1','W','c'],l); }
  for(const o of onFin(O,'block')) add('コンクリートブロック撤去','開口 重複分',['-1','w','a25','c'],{w:o.k.w,c:o.k.n});
  for(const w of onFin(W,'panel')) add('アスファルト成型板撤去','壁面 重複分',['-1','W','S30','c'],{W:w.k.W,c:w.k.n});
  for(const o of onFin(O,'panel')) add('アスファルト成型板撤去','開口 重複分',['-1','w','a25','c'],{w:o.k.w,c:o.k.n});
  for(const b of B){ const l={Xi:b.k.Xi,c:b.k.n};
    if(b.fin==='panel'){ add('非断熱部防水','立上り際 '+b.type,['Xi+2*a23','a66','c'],l); add('非断熱部防水','平場 '+b.type,['Xi+2*a23','a16','c'],l); add('非断熱部防水','ドレン廻り',['D45','a15','c'],l); }
    else { add('非断熱部防水','立上り際 '+b.type,['Xi+2*a23','a76','c'],l); add('非断熱部防水','平場 '+b.type,['Xi+2*a23','a26','c'],l); } }
  for(const h of H) add('非断熱部防水','庇 平場',['D+HZ-2*a15','W-2*a15','c'],{W:h.k.W,D:h.k.D,c:h.k.n});
  for(const e of E) add('非断熱部防水','EXPJ庇 平場',['E15+E66+E15-2*a15','W-2*a15','c'],{W:e.k.W,c:e.k.n});

  // ---- 天端・立上り ----
  const up=[], upR=[], upT=[];
  for(const b of B){ const l={X:b.k.X,Y:b.k.Y,Xi:b.k.Xi,Yi:b.k.Yi,c:b.k.n}, yx='Y-2*(T+a15)', two=/-2$/.test(b.type);
    up.push(['天端 Y1・Y2 '+b.type,['X','T+a15','2','c'],l],['立上り(外) Y '+b.type,['Xi+2*(a13+a10+a15)','a15','2','c'],l]);
    upR.push(['天端 X1 '+b.type,[yx,'T+a15','2','c'],l],['立上り(内) Y '+b.type,['Xi+2*(a13+a10)','a17','2','c'],l]);
    const yxR=two?'Yi-2*(T+a15)':yx; upR.push(['立上り(外) X '+b.type,[yxR,'a15','2','c'],l],['立上り(内) X '+b.type,[yxR,'a17','2','c'],l]);
    upT.push(['天端 X1 '+b.type,[b.type==='3D-2'?'X-2*(T+a15)':yx,'T+a15','2','c'],l],['立上り(内) Y '+b.type,[two?'Xi+2*(a13+a10+a15)':'Xi+2*(a13+a10)','a17','2','c'],l],
      ['立上り(外) X '+b.type,[yx,'a15','2','c'],l],['立上り(内) X '+b.type,[yx,'a17','2','c'],l]); }
  for(const [lb,f,l] of upR) add('既存防水層撤去',lb,f,l);
  for(const [lb,f,l] of upT) add('立上り部防水',lb,f,l);
  for(const w of W) up.push(['壁面 重複分',['-1','W','T+a15','c'],{W:w.k.W,c:w.k.n}]);
  for(const o of O) up.push(['開口 重複分',['-1','w','T','c'],{w:o.k.w,c:o.k.n}]);
  for(const h of H){ const l={W:h.k.W,D:h.k.D,c:h.k.n}, wy='W-2*a15', blk=TYPES[h.on]&&TYPES[h.on].fin==='block';
    up.push([blk?'庇 重複分(撤去のみ)':'庇 重複分',['-1',wy,'T','c'],l],['庇天端 X',['D','T+a15','2','c'],l],['庇天端 Y',[wy,'T+a15','c'],l],
      ['庇立上り(外) X',['D-T','a15','2','c'],l],['庇立上り(内) X',['D-T-a15','a17','2','c'],l],['庇立上り(外) Y',[wy,'a15','c'],l],['庇立上り(内) Y',[wy,'a17','c'],l]); }
  for(const e of E){ const l={W:e.k.W,c:e.k.n}, wy='W-2*a15', blk=TYPES[e.on]&&TYPES[e.on].fin==='block';
    up.push([blk?'EXPJ庇 重複分(撤去のみ)':'EXPJ庇 重複分',['-1',wy,'T','c'],l],['EXPJ庇天端 X',['EXW','T+a15','2','c'],l],['EXPJ庇天端 Y',[wy,'T+a15','c'],l]);
    add('既存防水層撤去','EXPJ庇立上り X',['E66','a15','4','c'],l); add('既存防水層撤去','EXPJ庇立上り Y',[wy,'a15','2','c'],l);
    add('立上り部防水','EXPJ庇立上り X',['E66','a15+a17','2','c'],l); add('立上り部防水','EXPJ庇立上り Y',[wy,'a15+a17','c'],l); }
  for(const [lb,f,l] of up){ const L=lb.replace('(撤去のみ)',''); if(!/撤去のみ/.test(lb)) add('立上り部防水',L,f,l); add('既存防水層撤去',L,f,l); }
  for(const w of W) add('既存防水層撤去','壁面立上り',['W+2*S30','S30','c'],{W:w.k.W,c:w.k.n});
  for(const b of B){ const l={c:b.k.n};
    if(b.fin==='panel'){ add('既存防水層撤去','ドレン廻り コーナー',['RC1','RC2','c'],l); add('既存防水層撤去','ドレン廻り',['D45','a15','c'],l); add('既存防水層撤去','ドレン廻り 南',['RLP','R1','c'],l); }
    else if(b.type==='3E-1'){ add('既存防水層撤去','ドレン廻り コーナー',['R2','R3','c'],l); add('既存防水層撤去','ドレン廻り 南',['RLB','R3','c'],l); }
    else { add('既存防水層撤去','ドレン廻り 北',['RLB','R3','c'],l); add('既存防水層撤去','ドレン廻り 南',['RLB','R3','c'],l); } }
  const ml={MA:mhKey('A')||0,MB:mhKey('B')||0};
  add('既存防水層撤去','マンホール(A) 平場',['a75','a75','MA'],ml); add('既存防水層撤去','マンホール(A) 開口',['-1','a10+a25','a10+a25','3.14','MA'],ml); add('既存防水層撤去','マンホール(A) 立上り',['a75','a23','4','MA'],ml);
  add('既存防水層撤去','マンホール(B)',['a70','a25','3.14','MB'],ml);
  for(const b of B){ const l={g:tvOf('gable',b.type),cc:tvOf('center',b.type)}, hh=b.fin==='panel'?'a04+a25':'a10+a25';
    add('既存防水層撤去','TV基礎(妻面) 天端',['a110','S30+a12','g'],l); add('既存防水層撤去','TV基礎(妻面) 立上り',['a110',hh,'g'],l); add('既存防水層撤去','TV基礎(妻面) 小口',['a12',hh+'-a15','g'],l);
    add('既存防水層撤去','TV基礎(中央) 天端',['a110','S30','cc'],l); add('既存防水層撤去','TV基礎(中央) 立上り',['a110+S30','a10+a25','2','cc'],l); }

  // ---- 増し張り・塗膜 ----
  add('増し張り用シート','マンホール(A) 架台等',['a75+a20','a20','4','MA'],ml); add('増し張り用シート','マンホール(A) 平場',['a75','a75','MA'],ml);
  add('増し張り用シート','マンホール(B) 平場',['(a70+a20*2)/2','(a70+a20*2)/2','3.14','MB'],ml);
  add('増し張り用シート','マンホール 開口',['-1','a35','a35','3.14','MA+MB'],ml);
  add('増し張り用シート','マンホール(A) 立上り',['a75','a23','4','MA'],ml); add('増し張り用シート','マンホール(A) 立上り(円)',['a70','a13-a02','3.14','MA'],ml);
  add('増し張り用シート','マンホール(B) 立上り(円)',['a70','a25-a02','3.14','MB'],ml);
  const gPl=onFin(tvG,'panel'), gBl=onFin(tvG,'block'), cPl=onFin(tvC,'panel'), cBl=onFin(tvC,'block');
  const gP=sumLoc(gPl), gB=sumLoc(gBl), cP=sumLoc(cPl), cB=sumLoc(cBl), tC=sumLoc(tvC);
  add('増し張り用シート','TV基礎(妻面) 周囲',['(a20+S30+a12+a15)*2','a20',sumIds(gPl)],gP); add('増し張り用シート','TV基礎(妻面) 天端',['a110','a20',sumIds(gPl)],gP); add('増し張り用シート','TV基礎(妻面) 天端',['a110','a12+a15',sumIds(gPl)],gP);
  add('増し張り用シート','TV基礎(妻面) 成形板H',['a110+S30*2','a12+a15',sumIds(gPl)],gP); add('増し張り用シート','TV基礎(妻面) 成形板H',['a110','a14',sumIds(gPl)],gP);
  add('増し張り用シート','TV基礎(妻面) ブロックH',['a110+S30*2','c35-c02',sumIds(gBl)],gB); add('増し張り用シート','TV基礎(妻面) ブロックH',['a110','a20',sumIds(gBl)],gB);
  add('増し張り用シート','TV基礎(中央) 周囲',['(a110+S30+a20+a20)*2','a20',sumIds(tvC)],tC);
  add('増し張り用シート','TV基礎(中央) 成形板H',['(a110+S30)*2','a29-c02',sumIds(cPl)],cP); add('増し張り用シート','TV基礎(中央) ブロックH',['(a110+S30)*2','c35-c02',sumIds(cBl)],cB);
  for(const w of W){ const l={W:w.k.W,c:w.k.n}; add('増し張り用シート','段差部 壁面立上り',['W','a20','c'],l); add('増し張り用シート','段差部',['a20','S30+a20*2+a15','c'],l); add('増し張り用シート','段差部',['W+a15+S30','S30','c'],l); }

  add('改質アスファルト塗膜防水','マンホール(A) 平場・天端・立上り',['a75+a15','a15','4','MA'],ml); add('改質アスファルト塗膜防水','マンホール(A) 平場',['a75','a75','MA'],ml);
  add('改質アスファルト塗膜防水','マンホール(B) 平場',['(a70+a15*2)/2','(a70+a15*2)/2','3.14','MB'],ml);
  add('改質アスファルト塗膜防水','マンホール 開口',['-1','(a47+a04*2)/2','(a47+a04*2)/2','3.14','MA+MB'],ml);
  add('改質アスファルト塗膜防水','マンホール(A) 立上り',['a75','a23','4','MA'],ml); add('改質アスファルト塗膜防水','マンホール(A) 立上り(円)',['a70','a13','3.14','MA'],ml);
  add('改質アスファルト塗膜防水','マンホール(B) 立上り(円)',['a70','a25','3.14','MB'],ml);
  add('改質アスファルト塗膜防水','TV基礎(妻面) 周囲',['(a15+S30+a12+a15)*2','a15',sumIds(gPl)],gP); add('改質アスファルト塗膜防水','TV基礎(妻面) 天端',['a110','a15',sumIds(gPl)],gP); add('改質アスファルト塗膜防水','TV基礎(妻面) 天端',['a110','a12+a15',sumIds(gPl)],gP);
  add('改質アスファルト塗膜防水','TV基礎(妻面) 成形板H',['a110+S30*2','a29',sumIds(gPl)],gP); add('改質アスファルト塗膜防水','TV基礎(妻面) 成形板H',['a110','a14',sumIds(gPl)],gP);
  add('改質アスファルト塗膜防水','TV基礎(中央) 周囲',['(a110+S30+a15+a15)*2','a15',sumIds(tvC)],tC);
  add('改質アスファルト塗膜防水','TV基礎(中央) 成形板H',['(a110+S30)*2','a29',sumIds(cPl)],cP); add('改質アスファルト塗膜防水','TV基礎(中央) ブロックH',['(a110+S30)*2','c35',sumIds(cBl)],cB);
  for(const w of W){ const l={W:w.k.W,c:w.k.n}; add('改質アスファルト塗膜防水','段差部 壁面立上り',['W','a15','c'],l); add('改質アスファルト塗膜防水','段差部',['a15','S30+a15*2+a15','c'],l); add('改質アスファルト塗膜防水','段差部',['W+a15+S30','S30','c'],l); }

  // 旧アンテナ架台（部分詳細図4）：外形 a、つば f。立上り b27＋b06（縦の並び）、増し張りの立上りは増張りの端 b02 だけ低い
  for(const t of A){ const l={a:t.k.a,f:t.k.f};
    add('既存防水層撤去','旧アンテナ架台 つば',['a-f','f','4'],l); add('既存防水層撤去','旧アンテナ架台 立上り',['a','b27+b06','4'],l);
    add('増し張り用シート','旧アンテナ架台 平場',['a+a20','a20','4'],l); add('増し張り用シート','旧アンテナ架台 立上り',['a','b27+b06-b02','4'],l);
    add('改質アスファルト塗膜防水','旧アンテナ架台 平場',['a+a15','a15','4'],l); add('改質アスファルト塗膜防水','旧アンテナ架台 つば',['a-f','f','4'],l); add('改質アスファルト塗膜防水','旧アンテナ架台 立上り',['a','b27+b06','4'],l); }

  // ---- か所・その他 ----
  const dl={N:drKey('N')||0,S:drKey('S')||0,Hh:drKey('H')||0};
  for(const it of ['ドレン上皿・ストレーナー撤去','ドレン廻り勾配等処理','改修用ドレン設置']){ add(it,'ルーフドレイン 北側',['N'],dl); add(it,'ルーフドレイン 南側',['S'],dl); add(it,'ルーフドレイン 庇',['Hh'],dl); }
  add('不陸調整','特記仕様書',['FL'],{FL:flKey});

  // 空の値（利用者が入れていない前提の値）を含む行・合計は空
  const sum=a=>a.some(isNull)?null:a.reduce((s,x)=>s+x,0);
  const R2=v=>isNull(v)?null:r2(v), M=(...a)=>a.some(isNull)?null:a.reduce((s,x)=>s*x,1);
  const tot={}; for(const [it,rs] of Object.entries(rows)) tot[it]=R2(sum(rs.map(r=>r.val)));
  const sp=V[G.SP], ht=V[G.HT], fw=V[G.FW];
  const u=k=>[ID[G[k]]];
  rows['ネット状養生シート']=[{label:'外部足場',expr:num(sp)+'×'+num(ht),val:R2(M(sp,ht)),uses:[...u('SP'),...u('HT')]},{label:'妻側',expr:num(fw)+'×'+num(ht)+'×2',val:R2(M(fw,ht,2)),uses:[...u('FW'),...u('HT')]},
  ];
  { const a=[M(sp,ht),M(fw,ht,2)]; tot['ネット状養生シート']=a.some(isNull)?null:r2(a.reduce((s,x)=>s+x,0)); }
  rows['断熱材材料費']=[{label:'断熱部防水と同じ',expr:num(tot['断熱部防水']),val:tot['断熱部防水'],uses:[]}];
  tot['断熱材材料費']=tot['断熱部防水'];
  const four=['断熱部防水','非断熱部防水','立上り部防水','改質アスファルト塗膜防水'];
  rows['整理清掃（防水面）']=four.map(k=>({label:k+'の合計',expr:num(tot[k]),val:tot[k],uses:[]}));
  tot['整理清掃（防水面）']=R2(sum(four.map(k=>tot[k])));
  const ca=V[G.CA];
  rows['整理清掃（足場廻り）']=[{label:'足場廻りの面積',expr:num(ca),val:R2(ca),uses:u('CA')}];
  tot['整理清掃（足場廻り）']=R2(ca);
  for(const k of Object.keys(rows)) rows[k]=rows[k].filter(r=>r.val!==0);
  return {tot,rows};
}

function recompute(RESULT,vals){
  const per={};
  for(const b of RESULT.blds) per[b]=computeBld(b,RESULT.parts.filter(p=>p.bld===b),vals||{});
  return ITEMS.map(([key,sec,name,unit,kind,same])=>({key,sec,name,unit,kind,...(same?{same}:{}),
    per:RESULT.blds.map(b=>({bld:b,qty:per[b].tot[key],rows:per[b].rows[key]||[]}))}));
}

// 寸法の並び（横）で、650 と 650 の間にある2つの寸法の和が want になる組
function pairBetween650(dims,want){
  const H=dims.filter(d=>!d.vert);
  for(const a of H) for(const b of H){ if(a===b||cx(b)<=cx(a)||Math.abs(cy(a)-cy(b))>2||a.v+b.v!==want) continue;
    const row=H.filter(d=>Math.abs(cy(d)-cy(a))<2), L=row.filter(d=>d.v===650&&cx(d)<cx(a)).sort((x,y)=>cx(y)-cx(x))[0], R=row.filter(d=>d.v===650&&cx(d)>cx(b)).sort((x,y)=>cx(x)-cx(y))[0];
    if(!L||!R) continue; if(row.some(d=>d!==a&&d!==b&&cx(d)>cx(L)&&cx(d)<cx(R))) continue; return [a,b]; }
  return null;
}

/* ---------- 入口 ---------- */
async function read(doc,OPS,progress){
  const prog=(a,b,s)=>{ if(progress) progress(a,b,s); };
  const N=doc.numPages, PG=[];
  for(let n=1;n<=N;n++){ prog(n-1,N*2,`${n}ページ目の文字を読んでいます`); const page=await doc.getPage(n); const H=page.getViewport({scale:1}).height; const T=await texts(page);
    PG.push({n,page,H,T,...pageInfo(T,H),...classify(T,H)}); }
  const plans=PG.filter(p=>p.removal&&p.plan&&p.bld);
  const bset=[...new Set(plans.map(p=>p.bld))].sort((a,b)=>{ const x=a.split('-').map(Number), y=b.split('-').map(Number); return x[0]-y[0]||x[1]-y[1]; });
  // 伏図：線を取り出して読む
  let done=N; const total=N+plans.length;
  for(const p of plans){ prog(done++,total,`${p.bld}号棟 撤去屋根伏図（${p.n}ページ）の線を読んでいます`);
    const P=await paths(p.page,OPS);
    const hs=P.filter(q=>q.pts.length===2&&q.lw>=0.3&&Math.abs(q.pts[0][1]-q.pts[1][1])<0.3).map(q=>({y:q.pts[0][1],xa:Math.min(q.pts[0][0],q.pts[1][0]),xb:Math.max(q.pts[0][0],q.pts[1][0])}));
    p.read=readPage(p.T,hs,p.H); p.read.mh=manholes(P,p.read.yMax); p.read.n=p.n; }
  // 部分詳細図・特記仕様書
  const dets=PG.filter(p=>p.det);
  const antP=dets.find(p=>p.T.some(t=>/旧アンテナ架台/.test(NF(t.s)))&&p.T.some(t=>/号棟/.test(NF(t.s))&&t.y0<70));
  const ANT=antP?antennaTypes(antP.T,antP.n):{};
  const specP=PG.find(p=>/特記仕様書/.test(p.cat)&&p.T.some(t=>/不陸調整/.test(NF(t.s))));
  const FL=specP?spec(specP.T):null;
  // near：すぐ隣に別の寸法の文字がある（dx・dy はこの文字から見た隣の文字の位置）。under：見出しの下の、その図の範囲
  const findDet=(mmv,pg,o)=>{ o=o||{}; const s=fmt(mmv), order=o.near||o.under?dets.filter(p=>p.det===pg):[...dets].sort((a,b)=>(a.det===pg?-1:0)-(b.det===pg?-1:0));
    for(const p of order){ const h=o.under?p.T.find(t=>o.under.test(NF(t.s))):null; if(o.under&&!h) continue;
      const t=p.T.find(t=>{ if(NF(t.s)!==s) return false;
        if(o.near){ const w=fmt(o.near.mm); if(!p.T.some(u=>u!==t&&NF(u.s)===w&&cx(u)-cx(t)>=o.near.dx[0]&&cx(u)-cx(t)<=o.near.dx[1]&&cy(u)-cy(t)>=o.near.dy[0]&&cy(u)-cy(t)<=o.near.dy[1])) return false; }
        if(h&&!(cy(t)>h.y1&&cx(t)>h.x0-60&&cx(t)<h.x0+480)) return false;
        return true; });
      if(t) return {page:p.n,box:bx(t),label:s,det:p.det}; } return null; };
  const CS={}; for(const [id,v,name,k,o] of CONST) if(k==='det') CS[id]=findDet(o.mm,o.pg,o);
  // ルーフドレイン廻りの部分詳細図：ブロックの型の図（コンクリートブロック【撤去】）と成形板の型の図を見出しの文字で見分ける
  const hasT=(p,re)=>p.T.some(t=>re.test(NF(t.s)));
  const drP=dets.filter(p=>hasT(p,/^南側庇廻り/)&&hasT(p,/ルーフドレイン/));
  const dBlock=drP.find(p=>hasT(p,/コンクリートブロック【撤去】/)), dPanel=drP.find(p=>hasT(p,/成形板/)&&!hasT(p,/コンクリートブロック【撤去】/));
  const DD={block:dBlock?{p:dBlock,...drainDims(dBlock)}:null,panel:dPanel?{p:dPanel,...drainDims(dPanel)}:null};
  for(const [id,v,name,k,o] of CONST) if(k==='drain'){ const d=DD[o.fin], m=d&&d[o.k];
    if(m){ const src=[...m.src]; for(const a of o.also||[]) if(d[a]&&Math.abs(d[a].v-m.v)<0.0005) src.push(...d[a].src);
      CS[id]={v:m.v,src,note:`部分詳細図${d.p.det}「${o.col}」の${o.what} ${m.txt}`,page:d.p.n}; } }

  const blds=bset.map(b=>b+'号棟'), parts=[], usedPages=new Map();
  const usePage=(n,b)=>{ const p=PG[n-1]; if(!usedPages.has(n)) usedPages.set(n,{no:n,cat:p.cat||'',dwg:p.dwg,blds:[]}); if(b&&!usedPages.get(n).blds.includes(b)) usedPages.get(n).blds.push(b); };
  for(const b0 of bset){ const bld=b0+'号棟';
    const pp=plans.filter(p=>p.bld===b0); pp.forEach(p=>usePage(p.n,bld));
    const R=toParts(pp.map(p=>p.read));
    const n0=pp[0].n;
    const P=(key,name,unit,val,how,src,note,why,g)=>parts.push({id:bld+'/'+key,key,bld,name,unit,val,how,src:(src||[]).filter(Boolean),note:note||'',why:why||'',...g});
    // 定数
    for(const [id,v,name,k,o] of CONST){
      if(k==='plan'){ const s=pp.map(p=>({p,t:p.read.dims.find(d=>d.v===o.mm&&(o.vert==null||!!d.vert===o.vert))})).find(x=>x.t);
        P(name,name,'m',s?o.mm/1000:null,s?'dim':'input',s?[{page:s.p.n,box:bx(s.t),label:fmt(o.mm)}]:[],s?`撤去屋根伏図の寸法 ${fmt(o.mm)}`:'',s?'':INPUT_WHY,{g:'const',f:id}); }
      else if(k==='det'){ const s=CS[id]; if(s) usePage(s.page,bld);
        P(name,name,'m',s?o.mm/1000:null,s?'other':'input',s?[s]:[],s?`部分詳細図${s.det}の寸法 ${fmt(o.mm)}`:'',s?'':INPUT_WHY,{g:'const',f:id}); }
      else if(k==='drain'){ const s=CS[id]; if(s) usePage(s.page,bld);
        P(name,name,'m',s?s.v:null,s?'other':'input',s?s.src:[],s?s.note:'',s?'':INPUT_WHY,{g:'const',f:id}); }
      else if(k==='exw'){ if(!R.expj.length) continue;   // EXPJ庇の無い棟は使わない
        const ms=R.exw.flatMap(e=>e.mm);
        if(!ms.length){ P(name,name,'m',null,'input',[],'',INPUT_WHY+'。EXPJ庇の出を、詳細図や現場で確かめる',{g:'const',f:id}); continue; }
        const avg=ms.reduce((a,b)=>a+b,0)/ms.length, val=Math.round(avg/10)*10/1000, e0=R.exw[0], sc=e0.scl;
        const N=Math.round(72/25.4/sc.S), mid=sc.ds.slice(1,-1);
        const src=[...sc.ds.map(d=>({page:e0.pg,box:bx(d),label:fmt(d.v)})),...R.exw.flatMap(e=>e.boxes.map((b,j)=>({page:e.pg,box:bx({x0:b[0],y0:b[1],x1:b[2],y1:b[3]}),label:'輪郭線 約'+Math.round(e.mm[j])})))];
        P(name,name,'m',val,'scale',src,`縮尺は${e0.lab}の下の寸法の並び（650・${mid.map(d=>fmt(d.v)).join('・')}・650）の文字の中心間から 1/${N}。EXPJ庇の輪郭線（パネル外面の線から外へ出る横線）${ms.length}本を測って ${Math.round(Math.min(...ms))}〜${Math.round(Math.max(...ms))}（平均 ${Math.round(avg)}）→ 10 単位に丸めて ${fmt(Math.round(val*1000))}`,'',{g:'const',f:id}); }
      else if(k==='input'){ const need={expj:R.expj.length>0,block:R.blocks.some(b=>TYPES[b.type]&&TYPES[b.type].fin==='block'),hisashi:R.hisashi.length>0}[o.need];
        if(o.need&&!need) continue; P(name,name,o.unit||'m',null,'input',[],o.note||'',o.why,{g:'const',f:id}); }
      else P(name,name,'m',v,'rule',[],o.note||'',o.why,{g:'const',f:id}); }
    // ブロックの型と枚数・寸法
    R.blocks.forEach(b=>{ const t=TYPES[b.type];
      P(`${b.type}の枚数`,`ブロック ${b.type} の枚数`,'枚',b.count,'dim',b.src,'キープランの型名と【BL】の組',null,{g:'type',gi:b.type,on:b.type,f:'n'});
      for(const [f,lab,vert] of [['X','外形 X',false],['Y','外形 Y',true],['Xi','内法 X',false],['Yi','内法 Y',true]]){ const v=t[f], s=fmt(Math.round(v*1000));
        const hit=pp.map(p=>({p,t:p.read.dims.find(d=>d.v===Math.round(v*1000)&&!!d.vert===vert)})).find(x=>x.t);
        if(hit){ P(`${b.type} ${lab}`,`${b.type} ${lab}`,'m',v,'dim',[{page:hit.p.n,box:bx(hit.t),label:s}],`撤去屋根伏図の寸法 ${s}`,'',{g:'type',gi:b.type,on:b.type,f}); continue; }
        // 2スパンの型（-2）の内法 X：寸法の並びで 650 と 650 の間にある2つの寸法の和
        const two=f==='Xi'&&pp.map(p=>({p,d:pairBetween650(p.read.dims,Math.round(v*1000))})).find(x=>x.d);
        if(two) P(`${b.type} ${lab}`,`${b.type} ${lab}`,'m',(two.d[0].v+two.d[1].v)/1000,'dim',two.d.map(d=>({page:two.p.n,box:bx(d),label:fmt(d.v)})),`撤去屋根伏図の寸法の並びで 650 と 650 の間 ${fmt(two.d[0].v)}＋${fmt(two.d[1].v)}`,'',{g:'type',gi:b.type,on:b.type,f});
        else P(`${b.type} ${lab}`,`${b.type} ${lab}`,'m',null,'input',[],'',INPUT_WHY+'。撤去屋根伏図でこの型の寸法を確かめる',{g:'type',gi:b.type,on:b.type,f}); } });
    R.hisashi.forEach((h,i)=>{ const k=`庇${i+1}`, nm=`庇${i+1}（${h.on}）`, g={g:'hisashi',gi:i,on:h.on};
      P(k+' 長さ',nm+'の長さ','m',h.W,'dim',h.src.filter(s=>s.label===fmt(Math.round(h.W*1000))),'外側の縦寸法の列で、両端に庇の輪郭線がある寸法',null,{...g,f:'W'});
      P(k+' 出',nm+'の出','m',h.D,'dim',h.src.filter(s=>s.label!==fmt(Math.round(h.W*1000))),h.D===0.6?'側面の小さな庇（出 600）':'パネル下の寸法の並びで 650 の外側の出',null,{...g,f:'D'});
      P(k+' 数',nm+'の数','か所',h.count,'dim',h.src,`${fmt(Math.round(h.W*1000))}×${fmt(Math.round(h.D*1000))} を ${h.count} か所`,null,{...g,f:'n'}); });
    R.expj.forEach((e,i)=>{ const k=`EXPJ庇${i+1}`, nm=`EXPJ庇${i+1}（${e.on}）`, g={g:'expj',gi:i,on:e.on};
      P(k+' 長さ',nm+'の長さ','m',e.W,'dim',e.src.filter(s=>s.label===fmt(Math.round(e.W*1000))),'パネル脇の縦寸法',null,{...g,f:'W'});
      P(k+' 数',nm+'の数（パネルの片側ごとの半分）','か所',e.count,'dim',e.src,'脇の横書き 2,000、または下の並びの 1,160 と輪郭線で見つけた半分の数',null,{...g,f:'n'});
      P(k+' X方向の数',nm+'のX方向の数（ガードポスト）','か所',null,'input',[],'',INPUT_WHY+'。EXPJ庇の半分ごとに、ガードポストをX方向に回す辺の数を、隣り合うブロックの型と現場の納まりで確かめて合計する',{...g,f:'x'}); });
    R.open.forEach((o,i)=>{ const k=`開口${i+1}`, nm=`開口${i+1}（${o.on}${o.expj?'・EXPJ庇との取り合い':''}）`, g={g:'open',gi:i,on:o.on};
      P(k+' 幅',nm+'の幅','m',o.w,'dim',o.src.slice(0,1),'パネル脇の 380〜950 の縦寸法（パラペットの切れ目）',null,{...g,f:'w'});
      P(k+' 数',nm+'の数','か所',o.count,'dim',o.src,'',null,{...g,f:'n'}); });
    R.walls.forEach((w,i)=>{ const k=`段差の壁${i+1}`, nm=`段差の壁${i+1}（${w.on||'型不明'}）`, g={g:'wall',gi:i,on:w.on};
      P(k+' 長さ',nm+'の長さ','m',w.W,'dim',w.src.filter((s,j)=>j%2===0),'横書きの「300」のすぐ左の縦寸法',null,{...g,f:'W'});
      P(k+' 数',nm+'の数','か所',w.count,'dim',w.src,'',null,{...g,f:'n'}); });
    for(const [gk,lab] of [['center','中央'],['gable','妻面']]) for(const [t,n] of Object.entries(R.tv[gk]))
      P(`TV基礎(${lab}) ${t}`,`TV配線管立上り基礎（${lab}）${t} の数`,'か所',n,'dim',R.tvSrc[gk][t],gk==='center'?'⑤ の記号が中央の通り芯の近く':'⑤ の記号が中央の通り芯から離れている（妻面）',null,{g:'tv',gi:gk+t,on:t,f:gk});
    const MH=R.manholes||{A:null};
    for(const [t,lab] of [['A','角型(A)'],['B','丸型(B)']]) if(t in MH) P(`マンホール ${lab}`,`マンホール ${lab} の数`,'か所',MH[t],R.manholes?'dim':'input',R.mhSrc[t]||[],R.manholes?'円と外側の縦横線で型を見分け、表の「マンホール ○ヶ所」で上限':'',R.manholes?'':INPUT_WHY+'。撤去屋根伏図の表の「マンホール ○ヶ所」と、マンホールの形（角型・丸型）を確かめる',{g:'mh',f:t});
    for(const [f,lab] of [['N','北側'],['S','南側'],['H','庇']]) P(`ルーフドレイン ${lab}`,`ルーフドレイン ${lab}`,'か所',R.drains[f],'other',(R.tbox.drain||[]).map(s=>({...s,label:'ルーフドレイン'})),`撤去屋根伏図の表${pp.length>1?'（2ページの表を足す）':''}`,null,{g:'drain',f});
    const nA=R.table.antenna||0, L=ANT[b0]||[], al=L.slice(0,nA||L.length);
    al.forEach((t,i)=>{ const g={g:'ant',gi:i}; usePage(antP.n,bld);
      P(`旧アンテナ架台${i+1} 外形`,`旧アンテナ架台${i+1}（${t.bl}）の外形`,'m',t.a,'other',t.srcA,'部分詳細図4の見出しとその下の横寸法',null,{...g,f:'a'});
      P(`旧アンテナ架台${i+1} つば`,`旧アンテナ架台${i+1}（${t.bl}）のつば`,'m',t.f,'other',t.srcF,t.f?'（外形−ベースプレート 700）÷2':'ベースプレート 700 が無い＝つばなし',null,{...g,f:'f'}); });
    if(specP){ usePage(specP.n,bld); }
    P('不陸調整','不陸調整の補修数量','㎡',FL?FL.v:null,FL?'other':'input',FL?[{page:specP.n,box:FL.box,label:FL.label}]:[],FL?'特記仕様書の不陸調整の数量':'',FL?'':INPUT_WHY+'。特記仕様書の不陸調整の補修数量（㎡）を確かめる',{g:'fl',f:'FL'});
  }
  prog(total,total,'計算しています');
  const RESULT={title:'米本団地 屋根断熱防水（住棟14棟）',blds,pages:[...usedPages.values()].sort((a,b)=>a.no-b.no),parts,items:[]};
  RESULT.items=recompute(RESULT,{});
  return RESULT;
}

const K={id:'yone',label:'米本 屋根防水',hint:'撤去・改修屋根伏図・部分詳細図・特記仕様書を含む設計図',read,recompute};
root.KINDS=root.KINDS||{}; root.KINDS.yone=K; if(typeof module!=='undefined'&&module.exports) module.exports=K;
})(typeof self!=='undefined'?self:this);
