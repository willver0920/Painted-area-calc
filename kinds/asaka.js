// R07朝霞膝折他3団地 鉄部等塗装工事の読み取りと計算。ブラウザ・Node共通。
// 見積項目は grp で分ける：grp:'鉄部'＝手摺等・屋外工作物と、建具等の区分に入る配管／grp:'建具'＝建具（SD・WD・SG・SS）。
// 入力は pdf.js の文書だけ。寸法・か所数・部材の表記は図面から読み、図面に無い値は持たず、空の拾い項目にして利用者が入れる（公開の表の値は持つ。見積の数量そのものは持たない）。
(function(root){

/* ---------- 文字と線の取り出し（ページ左上原点の pt。公開デモの図面読み取りコアと同じ） ---------- */
async function pageTexts(page){
  const vp=page.getViewport({scale:1}), tc=await page.getTextContent(), out=[];
  for(const it of tc.items){
    const s=(it.str||'').trim(); if(!s) continue;
    const [a,b,c,d,e,f]=it.transform, h=Math.hypot(c,d), L=Math.hypot(a,b)||1;
    const ux=a/L, uy=b/L, w=it.width;
    const pts=[[e,f],[e+ux*w,f+uy*w],[e-uy*h,f+ux*h],[e+ux*w-uy*h,f+uy*w+ux*h]].map(p=>vp.convertToViewportPoint(p[0],p[1]));
    const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]);
    const p0=pts[0], p1=pts[1], vert=Math.abs(p1[1]-p0[1])>Math.abs(p1[0]-p0[0]);
    const rot=Math.round(-Math.atan2(p1[1]-p0[1],p1[0]-p0[0])*180/Math.PI);   // 文字の向き（度）
    out.push({s, x0:Math.min(...xs), y0:Math.min(...ys), x1:Math.max(...xs), y1:Math.max(...ys), vert, rot});
  }
  return out;
}
// 線：stroke された折れ線。座標は小数2桁にそろえる（手元の確認用の処理と同じ値にするため）
async function pagePaths(page,OPS){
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
  return out.map(p=>{ const xs=p.pts.map(q=>q[0]), ys=p.pts.map(q=>q[1]);
    return {pts:p.pts.map(q=>[+q[0].toFixed(2),+q[1].toFixed(2)]),lw:+p.lw.toFixed(3),x0:+Math.min(...xs).toFixed(2),x1:+Math.max(...xs).toFixed(2),y0:+Math.min(...ys).toFixed(2),y1:+Math.max(...ys).toFixed(2)}; });
}

/* ---------- 線で描かれた数字（公開デモの字の型 TPL に、この図面で目で見て足した10字を加えたもの） ---------- */
const TPL={"110000001100000001000000010000000100000001000000010000000100000001000000010000000100000011110000|1":"1","111111101000001110000001100000011000000101111111000000010000000100000011000001100000110001111000|3":"9","111110001000110010000100100001001000010010000100100001001000010010000100100001001000100001111000|2":"0","111110001000110010000100100001001000010010000100100001001000010010000100100001001000110001111000|2":"0","011111001000011010000010100000101000001011000100011111001000011010000010100000101000011001111100|3":"8","011110001000110010000100100001001000010010000100100001001000010010000100100001001000110001111000|2":"0","010000001100000011000000010000000100000001000000010000000100000001000000010000000100000011110000|1":"1","011111101000001110000001100000011000000101111111000000010000000100000011000001100000110001111000|3":"9","001111000110000011000000100000001000000010000000111111101000001110000001100000011000001001111110|3":"6","111100001000100010000100100001001000010010000100100001001000010010000100100001001000100011110000|2":"0","011111001000011010000010100000101000011001000100011111001000011010000010100000101000001011111100|3":"8","111111110000001000000110000001000000110000001000000010000001000000010000001100000010000001100000|3":"7","011110001000110010000100100001001000010010000100100001001000010010000100100001001000110011111000|2":"0","111111111000000010000000100000001111111000000011000000010000000100000001100000011000001001111110|3":"5","011111101000001110000001100000011000001111000110011111101000001110000001100000011000001101111110|3":"8","011110001000100010000100100001001000010010000100100001001000010010000100100001001000100001111000|2":"0","111111101000001110000001100000111000001001111100110001101000001110000001100000011000001011111100|3":"8","011111101000001110000001100000011000001001111110110001101000001110000001100000011000001101111110|3":"8","111111111000000010000000111111000000011000000011000000010000000100000001100000011000001101111110|3":"5","111110001000110010000100100001001000010010000100100001001000010010000100100001001000100011111000|2":"0","000011000000110000010100001101000010010001000100110001001000010011111111000001000000010000000100|3":"4","011111001000001010000001100000011000000101111111000000010000000100000010000001000000100001111000|3":"9","011111101000001110000001100000011000001101111110110001101000001110000001100000011000001101111110|3":"8","111110001000100010000100100001001000010010000100100001001000010010000100100001001000100011111000|2":"0","111111001000001000000010000000100000001000000100000111000000011000000010000000101000001011111100|3":"3","111111111000000010000000100000001111111000000010000000010000000100000001000000011000001111111110|3":"5","111110001000110010000100100001001000010010000100100001001000010010000100100001001000110011111000|2":"0","011111101000001010000001100000011000001001000110011111101000001010000001100000011000001111111110|3":"8","111100001000100010000100100001001000010010000100100001001000010010000100100001001000110011111000|2":"0","111111101000001110000001100000011000001001000110011111101000001010000001100000011000001001111110|3":"8","111110001000110010000100100001001000010010000100100001001000010010000100100001001000100011110000|2":"0","111111111000000010000000111111000000011000000010000000010000000100000001100000011000001001111110|3":"5","011111101000001010000001000000010000001000000110011111001000000010000000100000001000000011111111|3":"2","001111000110000011000000100000001000000010000000111111001000011010000010100000101000001011111100|3":"6","111111111000000010000000111111000000011000000011000000010000000100000001100000011000001001111110|3":"5","111111101000001100000001000000010000001001111100110000001000000010000000100000001000000011111111|3":"2","011111101000001110000001000000010000001100000110011111001000000010000000100000001000000011111111|3":"2","111111101000001110000001100000111000001001111100110001101000001110000001100000011000001001111110|3":"8","111111111000000010000000100000001111111000000010000000010000000100000001100000011000001001111110|3":"5","001111000010000001000000100000001000000011111100100001101000001110000001100000011000001001111110|3":"6","001111000110000011000000100000001000000011111100100001101000001110000001100000011000001101111110|3":"6","011111101000001110000001000000010000001001111110110000001000000010000000100000001000000011111111|3":"2","011111101000001010000001100000011000001111000110011111101000001010000001100000011000001111111110|3":"8","111111101000001100000001000000110000001001111100110000001000000010000000100000001000000011111111|3":"2","011111001000011010000010000000100000011001111100110000001000000010000000100000001000000011111110|3":"2","111111111000000010000000111111000000011000000010000000010000000100000001000000011000001111111110|3":"5","111111001000011010000010100000101000011011111100110001001000001010000010100000101000011011111100|3":"8","011100001000100010000100100001001000010010000100100001001000010010000100100001001000110011111000|2":"0","111111111000000010000000100000001111110000000010000000010000000100000001100000011000001001111110|3":"5","111111111000000010000000100000001111111000000011000000010000000100000001100000011000001101111110|3":"5","011111101000001010000001000000010000001100000110011111001000000010000000100000001000000011111111|3":"2","111111101000001100000001000000010000001101111110110000001000000010000000100000001000000011111111|3":"2","111110001000110010000100100001001000010010000100100001001000010010000100100001001000100001110000|2":"0","111111101000001110000001100000011000001101111110110001101000001010000001100000011000001001111110|3":"8","111111001000001000000010000000100000001001111100110000001000000010000000100000001000000011111110|3":"2","011111101000001110000001100000011000000111000001011111110000000100000011000001100000110001111000|3":"9","011111101000001010000001000000010000001100000110000111100000001100000001100000011000001001111110|3":"3","000011000001110000010100001101000010010001000100110001001111111100000100000001000000010000000100|3":"4","000011000000110000010100001101000010010001000100110001001111111100000100000001000000010000000100|3":"4","111111001000011010000010000000100000001000000100111111001000000010000000100000001000000011111110|3":"2","001111000110000011000000100000001000000010000000111111101000001010000001100000011000001111111110|3":"6","111111101000000010000000100000001111110000000010000000100000001000000010000000101000001011111100|3":"5","011111101000001010000001000000010000001001111100110000001000000010000000100000001000000011111111|3":"2","011111101000001010000001000000010000001101111110110000001000000010000000100000001000000011111111|3":"2","001111000110000011000000100000001000000011111100100001101000001110000001100000011000001001111110|3":"6","111111001000001010000010100000101000011011000100111111001000011010000010100000101000011011111100|3":"8","011111101000001110000001100000011000001111000110011111101000001010000001100000011000001101111110|3":"8","111111101000000010000000100000001111110000000010000000100000001000000010100000101000001001111100|3":"5","111111001000001010000010100000101000001001111100110001001000001010000010100000101000001001111100|3":"8","011111101000001010000001100000011000001101111110110001101000001110000001100000011000001001111110|3":"8","011111001000011010000010000000100000001000000100011111001000000010000000100000001000000011111110|3":"2","011111101000001010000001100000011000000111000001011111110000000100000010000001100000110001111000|3":"9","011111001000011010000010100000101000001011000010011111100000001000000010000001000000100001111000|3":"9","111111101000000010000000111111000000010000000010000000100000001000000010000000101000001011111100|3":"5","011111001000001010000010100000101000001011000010011111100000001000000010000001000000110001111000|3":"9","111111101000001100000001000000010000001100011110000001100000001000000001000000011000001111111110|3":"3","111111001000001010000010100000101000001001111110000000100000001000000010000001000000100001111000|3":"9","011111001000011010000010000000100000011000011100000001000000001000000010100000101000011001111100|3":"3","001111000110000011000000100000001000000011111100100001001000001010000010100000101000011011111100|3":"6","111111101000001100000001000000110000001000011100000001100000001100000001100000011000001001111100|3":"3","111111001000001010000001000000110000001000011100000001100000001100000001100000011000001011111100|3":"9","111111101000001100000001000000010000001000011110000001100000001100000001100000011000001101111110|3":"3"};
function glyphs(P){
  const sm=P.filter(p=>Math.max(p.x1-p.x0,p.y1-p.y0)<6.5&&(p.x1-p.x0)+(p.y1-p.y0)>0.2&&p.lw>0.3);
  const par=sm.map((_,i)=>i), f=i=>par[i]===i?i:(par[i]=f(par[i]));
  const near=(a,b)=>a.x0<=b.x1+0.25&&b.x0<=a.x1+0.25&&a.y0<=b.y1+0.25&&b.y0<=a.y1+0.25;
  const idx=sm.map((p,i)=>i).sort((i,j)=>sm[i].x0-sm[j].x0);
  for(let a=0;a<idx.length;a++) for(let b=a+1;b<idx.length&&sm[idx[b]].x0<=sm[idx[a]].x1+0.3;b++) if(near(sm[idx[a]],sm[idx[b]])) par[f(idx[a])]=f(idx[b]);
  const g={}; sm.forEach((p,i)=>{(g[f(i)]=g[f(i)]||[]).push(p);});
  return Object.values(g).map(ps=>({ps,x0:Math.min(...ps.map(p=>p.x0)),x1:Math.max(...ps.map(p=>p.x1)),y0:Math.min(...ps.map(p=>p.y0)),y1:Math.max(...ps.map(p=>p.y1))}));
}
function strings(G){
  const out=[];
  for(const vert of [false,true]){
    const c=G.filter(g=>{const w=g.x1-g.x0,h=g.y1-g.y0, L=vert?w:h; return L>3.2&&L<6.2;});
    const used=new Set();
    const key=g=>vert?(g.x0+g.x1)/2:(g.y0+g.y1)/2, pos=g=>vert?-g.y1:g.x0, end=g=>vert?-g.y0:g.x1;
    const sorted=c.slice().sort((a,b)=>key(a)-key(b)||pos(a)-pos(b));
    for(const g of sorted){
      if(used.has(g)) continue;
      const line=c.filter(h=>!used.has(h)&&Math.abs(key(h)-key(g))<0.7&&Math.abs((vert?h.x1-h.x0:h.y1-h.y0)-(vert?g.x1-g.x0:g.y1-g.y0))<0.8).sort((a,b)=>pos(a)-pos(b));
      let run=[];
      const flush=()=>{ if(run.length){ out.push({vert,gl:run,x0:Math.min(...run.map(r=>r.x0)),x1:Math.max(...run.map(r=>r.x1)),y0:Math.min(...run.map(r=>r.y0)),y1:Math.max(...run.map(r=>r.y1))}); run.forEach(r=>used.add(r)); run=[]; } };
      for(const h of line){ if(run.length&&pos(h)-end(run[run.length-1])>2.2) flush(); run.push(h); }
      flush();
    }
  }
  return out;
}
function sig(g,vert){
  const H=vert?(g.x1-g.x0):(g.y1-g.y0), W=vert?(g.y1-g.y0):(g.x1-g.x0);
  const tf=vert?(p=>[(g.y1-p[1])/H,(p[0]-g.x0)/H]):(p=>[(p[0]-g.x0)/H,(p[1]-g.y0)/H]);
  const GW=8,GH=12,grid=new Uint8Array(GW*GH);
  for(const p of g.ps){ const q=p.pts.map(tf);
    for(let i=0;i<q.length-1;i++){ const [x0,y0]=q[i],[x1,y1]=q[i+1], n=Math.max(2,Math.ceil(Math.hypot(x1-x0,y1-y0)*40));
      for(let k=0;k<=n;k++){ const x=x0+(x1-x0)*k/n, y=y0+(y1-y0)*k/n; const gx=Math.min(GW-1,Math.max(0,Math.floor(x*GW/0.75))), gy=Math.min(GH-1,Math.max(0,Math.floor(y*GH))); grid[gy*GW+gx]=1; } } }
  return Array.from(grid).join('')+'|'+Math.round(W/H*4);
}
function readGlyph(s,T){
  if(T[s]!=null) return T[s];
  let best=null,bd=1e9; const [a,ra]=s.split('|');
  for(const k in T){ const [b,rb]=k.split('|'); if(Math.abs(rb-ra)>1) continue; let d=0; for(let i=0;i<a.length;i++) if(a[i]!==b[i]) d++; if(d<bd){bd=d;best=T[k];} }
  return bd<=8?best:'?';
}

/* ---------- 図面の分類（図枠の題・団地名・図面番号） ---------- */
const ESTS=['朝霞膝折第二','鶴瀬市街地住宅','大和新倉','朝霞膝折'];        // 図枠の団地名（長い名前を先に当てる）
const EST_ORDER=['朝霞膝折','朝霞膝折第二','鶴瀬市街地住宅','大和新倉'];
function classify(T){
  const tb=T.filter(t=>t.y0>735&&t.x0>780).map(t=>t.s).join(' ');
  const est=ESTS.find(e=>tb.includes(e))||'';
  let cat='';
  if(tb.includes('鉄部等塗装図')) cat='鉄部等塗装図';
  else if(tb.includes('集計表')) cat='住棟集計表';
  return {cat,est,dwg:(T.find(t=>/^A-\d+$/.test(t.s)&&t.y0>735)||{}).s||''};
}

/* ---------- 小さな道具 ---------- */
const r2=v=>Math.round((v+1e-9)*100)/100;               // 行ごとに小数2位で丸める
const rnd=v=>Math.abs(v)>=100?Math.round(v):Math.round(v*10)/10;   // 見積数量の端数（100以上は整数、未満は小数1位）
const PI=3.14;                                          // 円周率（3.14 で計算する）
const f4=v=>String(+(+v).toFixed(4));
const num=s=>{ const d=String(s).replace(/,/g,''); return /^\d+(\.\d+)?$/.test(d)?+d:null; };
const inBox=(t,b)=>t.x0>=b.x0-0.5&&t.x1<=b.x1+0.5&&t.y0>=b.y0-0.5&&t.y1<=b.y1+0.5;
const hz=D=>D.filter(d=>!d.vert), vt=D=>D.filter(d=>d.vert);
const maxv=a=>a.length?Math.max(...a.map(d=>d.v)):null;
const byV=(a,v)=>a.filter(d=>d.v===v);                   // 値 v の寸法（図面上の箇所）

/* ---------- 住棟集計表：記号・名称・仕様・塗装範囲・区分・棟ごとのか所数 ---------- */
function readSummary(est,n,T){
  const rows=[];
  const sub=T.filter(t=>t.s==="小計").sort((a,b)=>a.x0-b.x0);
  const hdrY=Math.min(...T.filter(t=>t.s==="区分").map(t=>t.y0));
  const blds=T.filter(t=>t.y0<hdrY-5&&t.y0>hdrY-60&&t.x0>380&&/号棟|住棟|集会所|屋外工作物/.test(t.s)).sort((a,b)=>a.x0-b.x0).map(t=>t.s);
  const codes=T.filter(t=>t.x0>95&&t.x1<135&&t.y0>hdrY+20&&/^((SD|WD|SG|SS)-\d+|\d+)$/.test(t.s)).sort((a,b)=>a.y0-b.y0);
  const grpT=T.filter(t=>t.x0<100&&/^(建具等|手摺等|屋外工作物)$/.test(t.s));
  const kT=T.filter(t=>t.x0<100&&/専用|共用/.test(t.s));
  for(const c of codes){
    const line=T.filter(t=>Math.abs(t.y0-c.y0)<2.5);
    const name=line.filter(t=>t.x0>c.x1+5&&t.x0<260).map(t=>t.s).join("");
    const nums=line.filter(t=>t.x0>380&&/^\d+$/.test(t.s));
    const per={}, perT={}; sub.forEach((s,i)=>{ const v=nums.find(t=>t.x0>s.x0+12&&t.x0<s.x0+48); if(v&&blds[i]){ per[blds[i]]=+v.s; perT[blds[i]]=v; } });
    const spec=T.filter(t=>/^(S-|W-|WP)/.test(t.s)&&t.x0>300&&t.x0<360&&t.y0<c.y0-0.5&&t.y0>c.y0-14).sort((a,b)=>b.y0-a.y0)[0];
    const rng=T.find(t=>/塗装/.test(t.s)&&t.x0>300&&t.x0<360&&t.y0>c.y0+0.5&&t.y0<c.y0+14);
    const g=grpT.filter(t=>t.y0<=c.y0+3).sort((a,b)=>b.y0-a.y0)[0];
    const k=kT.filter(t=>t.y0<=c.y0+14).sort((a,b)=>b.y0-a.y0)[0];
    rows.push({est,page:n,code:c.s,name,spec:spec?spec.s:"",rng:rng?rng.s.replace(/[()（）]/g,""):"",grp:g?g.s:"",kubun:k?(/専用/.test(k.s)?"専用":"共用"):"",per,perT,codeT:c});
  }
  return rows;
}

/* ---------- 鉄部等塗装図：記号ごとの欄（記号・名称・仕様・範囲・寸法の文字と線の数字） ---------- */
function readCells(est,n,T,P){
  const cells=[];
  const G=glyphs(P), S=strings(G);
  const glyphNums=S.map(s=>({v:s.gl.map(g=>readGlyph(sig(g,s.vert),TPL)).join(""),vert:s.vert,x0:s.x0,x1:s.x1,y0:s.y0,y1:s.y1,src:"線"}));
  const labels=T.filter(t=>t.s==="記号・型式").sort((a,b)=>a.y0-b.y0);
  const ends=T.filter(t=>t.s==="修繕内容").sort((a,b)=>a.y0-b.y0);
  const vlines=P.filter(p=>Math.abs(p.x1-p.x0)<0.3&&p.y1-p.y0>40);
  for(const l of labels){
    const top=l.y0-9, e=ends.find(x=>x.y0>top+20), bot=e?e.y1+4:top+254;
    const vl=[...new Set(vlines.filter(v=>v.y0<top+60&&v.y1>bot-40).map(v=>Math.round(v.x0*2)/2))].sort((a,b)=>a-b);
    for(let i=0;i<vl.length-1;i++){
      const x0=vl[i], x1=vl[i+1]; if(x1-x0<60||x0<75) continue;
      // 欄の途中にある見出し（左の欄が2段分の高さのとき、右の欄は途中で分かれる）
      const subs=T.filter(t=>/^\d+$/.test(t.s)&&t.x0>x0&&t.x0<x0+30&&t.y0>top+40&&t.y0<bot-60&&T.some(u=>Math.abs(u.y0-t.y0)<2&&u.x0>t.x1&&u.x0<t.x1+12&&/[^\d]/.test(u.s))).map(t=>t.y0-9).sort((a,b)=>a-b);
      const segs=[top,...subs];
      for(let si=0;si<segs.length;si++){ const sTop=segs[si], sBot=si+1<segs.length?segs[si+1]-1:bot;
        const hdr=T.filter(t=>t.y0>sTop-2&&t.y0<sTop+12);
        const cell={x0,x1,y0:sTop,y1:sBot};
        const tin=T.filter(t=>inBox(t,cell));
        const h=hdr.filter(t=>t.x0>=x0-0.5&&t.x1<=x1+0.5).sort((a,b)=>a.x0-b.x0);
        if(!h.length) continue;
        let code="", rest=h;
        const sd=h.findIndex(t=>/^(SD|WD|SG|SS)(-?\d+)?$/.test(t.s));
        if(sd>=0){ const t=h[sd]; if(/\d/.test(t.s)) code=t.s.replace(/^(\D+)-?/,"$1-"); else { const nn=T.find(u=>Math.abs(u.x0-t.x0)<6&&u.y0-t.y0>4&&u.y0-t.y0<14&&/^\d+$/.test(u.s)); code=t.s+"-"+(nn?nn.s:"?"); } rest=h.filter((_,k)=>k!==sd); }
        else if(/^\d+(\(\w\))?$/.test(h[0].s)&&h[0].x0<x0+25){ code=h[0].s; rest=h.slice(1); }
        else continue;
        const name=(rest.find(t=>!/^\d+$|号棟|ヶ所|^-$/.test(t.s))||{}).s||"";
        const spec=tin.filter(t=>/^(S-|W-|WP)/.test(t.s)&&t.y0>sBot-45).sort((a,b)=>a.y0-b.y0)[0];
        const rng=tin.filter(t=>/塗装/.test(t.s)&&t.y0>sBot-30).sort((a,b)=>b.y0-a.y0)[0];
        const fig={x0:x0+1,x1:x1-1,y0:sTop+28,y1:spec?spec.y0-1:sBot-30};
        const rd=t=>({s:t.s,vert:t.vert,rot:t.rot,x0:+t.x0.toFixed(1),y0:+t.y0.toFixed(1),x1:+t.x1.toFixed(1),y1:+t.y1.toFixed(1)});
        const texts=tin.filter(t=>inBox(t,fig)).map(rd);
        const gls=glyphNums.filter(g=>inBox(g,fig)).map(g=>({...g,x0:+g.x0.toFixed(1),y0:+g.y0.toFixed(1),x1:+g.x1.toFixed(1),y1:+g.y1.toFixed(1)}));
        cells.push({est,page:n,code,name,spec:spec?spec.s:"",rng:rng?rng.s:"",cell,fig,texts,glyphs:gls,all:tin.map(rd)});
      }
    }
  }
  return cells;
}
// 欄の中の寸法（文字の数字＋線で描かれた数字）
function dimsOf(c){
  const out=[];
  const cnt=c.texts.filter(t=>/ヶ所|号棟/.test(t.s));
  for(const t of c.texts){ const v=num(t.s); if(cnt.some(u=>Math.abs(u.y0-t.y0)<3)) continue; if(v!=null&&v>=10) out.push({v,vert:t.vert,x0:t.x0,x1:t.x1,y0:t.y0,y1:t.y1,src:"文字",s:t.s}); }
  for(const g of c.glyphs){ if(/\?/.test(g.v)) continue; const v=num(g.v); if(v!=null&&v>=10) out.push({v,vert:g.vert,x0:g.x0,x1:g.x1,y0:g.y0,y1:g.y1,src:"線",s:g.v}); }
  return out;
}
// 同じ寸法線上に並ぶ寸法の和
function chains(D,vert){
  const L=D.filter(d=>d.vert===vert).map(d=>({...d,c:vert?(d.x0+d.x1)/2:(d.y0+d.y1)/2}));
  const groups=[];
  for(const d of L.sort((a,b)=>a.c-b.c)){ const g=groups.find(g=>Math.abs(g.c-d.c)<4); if(g) g.m.push(d); else groups.push({c:d.c,m:[d]}); }
  return groups.map(g=>({c:g.c,sum:g.m.reduce((a,d)=>a+d.v,0),m:g.m}));
}
// 部材の表記 → 断面の周長（m）
function perim(label){
  const s=label.normalize("NFKC").replace(/[－ー−]/g,"-").replace(/x/g,"×");
  let m;
  if(m=s.match(/^□-(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)/)) return 2*(+m[1]+ +m[2])/1000;
  if(m=s.match(/^[LT]-(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)/)) return 2*(+m[1]+ +m[2])/1000;
  if(m=s.match(/^FB-?(\d+)/)) return 2*(+m[1])/1000;
  if(m=s.match(/^[\[［C]-?(\d+)×(\d+)(?:×(\d+))?/)) return (2*m[1]+4*m[2]+(m[3]?4*m[3]:0))/1000;
  return null;
}

/* ---------- 棟（列） ---------- */
// 集計表の列見出し → 棟
const BKEY={"朝霞膝折":{"1号棟":"朝霞膝折 1号棟","2号棟":"朝霞膝折 2号棟","3号棟":"朝霞膝折 3号棟"},"朝霞膝折第二":{"1号棟":"朝霞膝折第二 1号棟","2号棟":"朝霞膝折第二 2号棟"},
  "鶴瀬市街地住宅":{"住棟・電気室・清掃員詰所":"鶴瀬 住棟等","集会所":"鶴瀬 集会所","屋外工作物":"鶴瀬 屋外工作物"},"大和新倉":{"住棟":"大和新倉 住棟"}};
const BLDS=["朝霞膝折 1号棟","朝霞膝折 2号棟","朝霞膝折 3号棟","朝霞膝折第二 1号棟","朝霞膝折第二 2号棟","鶴瀬 住棟等","鶴瀬 集会所","鶴瀬 屋外工作物","大和新倉 住棟"];
const isFitting=code=>/^(SD|WD|SG|SS)-/.test(code);     // 建具は readFittings で別に扱う

/* ---------- 公開の表の値と、図面に無い値の扱い ---------- */
const INPUT_WHY='図面に記載がない値です。現場の条件や別の資料で確かめて入れてください。';
const WHY={
  kaku:'塗装係数表（UR様式）20行 バルコニー隔板枠 E-210「見付面積×0.55」',
  koshi:'塗装係数表（UR様式）18行 階段手すり 手すり子「×2.16」',
  marukan:'塗装係数表（UR様式）塗装面積表 13行 吊環 昭49年以前 防水層立上り「0.0305㎡」',
  fence:'塗装係数表（UR様式）3行 鋼製手すり「Ｌ≧3,000mm ×1.20」（フェンスの延長は3,000mm以上）',
  door:'塗装係数表（UR様式）25行 片開きフラッシュドア「×2.9」（ボックスの扉を片開きの扉として扱う）',
  roofRail:'塗装係数表（UR様式）14行 屋上手すり RC基礎付「×0.80」'
};
// 鋼製手すりの塗装係数。塗装係数表（UR様式）3〜11行を表のとおりに読む（Ｌ≧の区分の下限として）
const RAIL_ROWS={1.47:[11,"Ｌ＜1,000mm ×1.47"],1.31:[9,"Ｌ≧1,000mm ×1.31"],1.25:[7,"Ｌ≧2,000mm ×1.25"],1.22:[5,"Ｌ≧2,500mm ×1.22"],1.20:[3,"Ｌ≧3,000mm ×1.20"]};
function railCoef(W){ if(W<1000) return 1.47; if(W<2000) return 1.31; if(W<2500) return 1.25; if(W<3000) return 1.22; return 1.20; }
const railWhy=(c,W)=>`塗装係数表（UR様式）${RAIL_ROWS[c][0]}行 鋼製手すり「${RAIL_ROWS[c][1]}」。幅 ${W} はこの区分に当たる`;
const MANHOLE={746:1.33,826:1.75}, MANHOLE_ROW={746:9,826:10};
// 部材の表記 → 断面の周長（m）と、その組み立て（画面の note 用）
function perimInfo(label){
  const s=label.normalize("NFKC").replace(/[－ー−]/g,"-").replace(/x/g,"×");
  let m;
  if(m=s.match(/^(?:□|[LT])-(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)/)) return {v:2*(+m[1]+ +m[2])/1000,f:`（${m[1]}＋${m[2]}）×2`};
  if(m=s.match(/^FB-?(\d+)/)) return {v:2*(+m[1])/1000,f:`${m[1]}×2（板の両面）`};
  if(m=s.match(/^H-(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)/)) return {v:(2*m[1]+4*m[2])/1000,f:`${m[1]}×2＋${m[2]}×4（ウェブの両面とフランジの両面）`};
  return null;
}
// 不明な入力値の確認事項（計算しない記号）
const INPUT_CHECK={
  "朝霞膝折/50":'足掛けの金物。平面図と側面図の寸法（350・300・250・150・50）と、足掛けの本数・1本の曲げの形（踏む部分と壁に入る脚）を姿図で確かめ、φ19 の径×長さ×3.14×本数で入れる',
  "鶴瀬市街地住宅/23":'斜めの区間の寸法（1,908・1,950・1,948・1,418・1,351）が斜めの字で、読み取れない。水平の区間（1,500＋600、高さ1,100）と斜めの各区間の長さ・高さ（850）を確かめ、見付面積に塗装係数表の階段手すり（手すり子）の係数を掛けて入れる',
  "鶴瀬市街地住宅/28":'枠のみ塗装（メッシュは対象外）。柱 □-50x50 の本数と高さ（950＋350）、枠 L-40x40 の各区画の幅（平面図の 941・275・525）を確かめ、部材の周長×長さで入れる',
  "鶴瀬市街地住宅/29":'枠のみ塗装（メッシュは対象外）。柱 □-50x50 の本数と高さ（950＋350）、枠 L-40x40 の各区画の幅（平面図の 825・275・525）を確かめ、部材の周長×長さで入れる',
  "鶴瀬市街地住宅/33":'枠のみ塗装（メッシュは対象外）。斜めの区間の長さ（2,000）が斜めの字で読み取れない。柱 □-50x50 の本数・高さと、枠 L-40x40 の各区画の長さを確かめて入れる',
  "鶴瀬市街地住宅/34":'枠のみ塗装（メッシュは対象外）。斜めの部材の長さ（1,500・900・800）が斜めの字で読み取れない。柱 □-50x50 の本数・高さと各区画の長さ、支え 30φ を確かめて入れる',
  "鶴瀬市街地住宅/39":'柱・梁 □-60x60 の本数と長さ、母屋 C-60x30（4か所）の長さ、腰パネルの範囲を確かめて入れる（屋根の折板・アルミの鼻隠しは対象外）',
  "大和新倉/20":'鉄部（C-100x50x20・L-50x50）と木部（□-50x50 WP-B）で仕様が分かれる。鉄部の部材ごとの長さと本数を確かめて入れる（木部は別の仕様）',
  "大和新倉/23":'ささら桁 [-150x75 の長さ（3,410・2,090 など）、踏み板 PL-150x15x15 L=750 の枚数、手すり 32φ・19φ の本数と長さを確かめて入れる'
};
// 段階1の設定値が当てはまっても、形が違うので段階2の形で置き換える記号
const RE2=new Set(["鶴瀬市街地住宅/15","鶴瀬市街地住宅/17","鶴瀬市街地住宅/18","鶴瀬市街地住宅/30","鶴瀬市街地住宅/31","大和新倉/12","大和新倉/13","大和新倉/14","大和新倉/15","大和新倉/16","大和新倉/17","大和新倉/26"]);
// 計算しない記号（段階1の手摺の設定値に当たって数が出るが、鉄骨階段の形とは違う）
const NOT_CALC=new Set(["大和新倉/23"]);

/* ---------- 記号ごとの1か所の塗装面積（手元の確認用の engine.mjs＋recipes.mjs を移し、図面から取れる値に取り直したもの）----------
   行の因数は 数字（式の中の定数）か、拾い項目になる値 {k,v,how,src,note,why,unit} */
function tools(it){
  const S1=d=>d&&d.x0!=null?{page:it.page,box:[d.x0,d.y0,d.x1,d.y1],label:d.s!=null?String(d.s):String(d.v)}:null;
  const F=(k,v,ds,o)=>{ o=o||{}; const arr=ds==null?[]:(Array.isArray(ds)?ds:[ds]); return {k,v,how:o.how||'dim',src:arr.map(S1).filter(Boolean),note:o.note||'',why:o.why||'',unit:o.unit==null?'m':o.unit}; };
  const C=(k,v,why,unit)=>({k,v,how:'rule',src:[],note:'',why,unit:unit==null?'':unit});            // 公開の表の値
  const M=(k,unit,chk)=>({k,v:null,how:'input',src:[],note:'',why:INPUT_WHY+(chk?'確かめること：'+chk:''),unit:unit==null?'':unit});   // 図面に無い値（空）
  const row=(label,fs)=>{ const vs=fs.map(b=>typeof b==='number'?b:b.v); return {label,f:fs,v:vs.some(x=>x==null)?null:r2(vs.reduce((a,b)=>a*b,1))}; };
  const T=s=>it.allT.find(t=>t.s.includes(s));             // 欄の中の文字（出どころ用）
  const nz=s=>s.normalize("NFKC").replace(/[－ー−]/g,"-").replace(/x/g,"×");
  // 部材の表記（□-60×30、L-40×40、FB-100 など）から断面の周長。表記が無ければ空
  // 欄の中に無ければ、同じページの別の欄の表記（同じ部材の記入が省かれた欄のため）を使う
  const MP=(k,re)=>{ let t=it.allT.find(x=>re.test(nz(x.s))), other=false;
    if(!t&&it.pageT&&it.cell){ const c=it.cell, cx=(c.x0+c.x1)/2, cy=(c.y0+c.y1)/2; const cand=it.pageT.filter(x=>re.test(nz(x.s))).sort((a,b)=>Math.hypot(a.x0-cx,a.y0-cy)-Math.hypot(b.x0-cx,b.y0-cy))[0];
      if(cand){ t={s:cand.s,x0:+cand.x0.toFixed(1),y0:+cand.y0.toFixed(1),x1:+cand.x1.toFixed(1),y1:+cand.y1.toFixed(1)}; other=true; } }
    const pi=t&&perimInfo(t.s);
    if(!pi) return M(k,'m','部材の表記（断面の寸法）を確かめて、断面の周長を入れる'); return F(k,+pi.v.toFixed(6),t,{note:`部材の表記 ${t.s}：${pi.f}${other?'（この欄では表記が省かれているので、同じページの別の欄の表記）':''}`}); };
  // 径（φ34・40φ など）。表記が無ければ空
  const DIA=(k,n)=>{ const t=it.allT.find(x=>{ const m=x.s.normalize("NFKC").match(/^(?:φ(\d+)|(\d+)φ)/); return m&&+(m[1]||m[2])===n; });
    if(!t) return M(k,'m','図の径の表記'); return F(k,n/1000,t,{note:`図の表記 ${t.s}`}); };
  // 板の表記（PL-150x100 など）の辺
  const PLs=(re)=>{ const t=it.allT.find(x=>re.test(nz(x.s))); if(!t) return null; const m=nz(t.s).match(/PL-(\d+)×(\d+)/); return m?{t,a:+m[1],b:+m[2]}:null; };
  // 塗装範囲：欄の表記「片面塗装」「表面塗装」→ 片面 ×0.5
  const SIDE=()=>{ const t=it.allT.find(x=>/片面塗装|表面塗装/.test(x.s)); return t?F('塗装範囲',0.5,t,{note:`欄の表記「${t.s}」→ 片面 ×0.5`,unit:''}):M('塗装範囲','','片面か両面か'); };
  // 姿図で数えた本数（出どころは欄）
  const CNT=(k,n,what,unit)=>Object.assign(F(k,n,null,{note:'姿図で数えた：'+what,unit:unit||'本'}),{src:it.cell?[{page:it.page,box:[it.cell.x0,it.cell.y0,it.cell.x1,it.cell.y1],label:it.code+' の姿図'}]:[]});
  return {S1,F,C,M,row,T,MP,DIA,PLs,SIDE,CNT};
}

/* ---------- 縮尺で測る道具（図面は 1/50。寸法線の引出線の間隔から 1pt あたりの mm を求める） ---------- */
const MM50=25.4/72*50;
// 縦の寸法 d の引出線（水平の短い線）の組から縮尺を求める
function scaleV(d,P){ const cy=(d.y0+d.y1)/2;
  const H=P.filter(p=>p.pts.length===2&&Math.abs(p.y1-p.y0)<0.2&&p.x1-p.x0>2&&p.x1-p.x0<40&&p.lw>=0.65&&p.x1>=d.x0-25&&p.x0<=d.x1+25&&Math.abs(p.y0-cy)<d.v/MM50);
  let best=null; for(const a of H) for(const b of H){ const g=b.y0-a.y0; if(g<=0) continue; const e=Math.abs(g*MM50-d.v)/d.v; if(e<0.25&&(!best||e<best.e)) best={e,g,a:a.y0,b:b.y0}; }
  return best?{k:d.v/best.g,g:best.g,a:best.a,b:best.b}:null; }
// 横の寸法 d の引出線（垂直の短い線）の組から縮尺を求める。xs は近くの引出線の x
function scaleH(d,P){ const cx=(d.x0+d.x1)/2;
  const V=P.filter(p=>p.pts.length===2&&Math.abs(p.x1-p.x0)<0.2&&p.y1-p.y0>2&&p.y1-p.y0<25&&p.lw>=0.65&&p.y1>=d.y0-20&&p.y0<=d.y1+20&&Math.abs(p.x0-cx)<d.v/MM50+25);
  const xs=[...new Set(V.map(p=>p.x0))].sort((a,b)=>a-b);
  let best=null; for(const a of xs) for(const b of xs){ const g=b-a; if(g<=0) continue; const e=Math.abs(g*MM50-d.v)/d.v; if(e<0.25&&(!best||e<best.e)) best={e,g,a,b}; }
  return best?{k:d.v/best.g,g:best.g,a:best.a,b:best.b,xs,y0:Math.min(...V.map(p=>p.y0)),y1:Math.max(...V.map(p=>p.y1))}:null; }
// タラップの踏み桟の間隔：踏み桟の幅の寸法（支柱の外側の間）で縮尺を求め、並んだ踏み桟の間を測る
function rungPitch(it,P,rungMM){ const c=it.cell;
  const H=P.filter(p=>p.pts.length===2&&Math.abs(p.y1-p.y0)<0.2&&p.x1-p.x0>12&&p.x1-p.x0<40&&p.lw>=0.5&&p.x0>=c.x0&&p.x1<=c.x1&&p.y0>=c.y0+28&&p.y1<=c.y1-30);
  const cnt={}; for(const h of H){ const k=h.x0.toFixed(1)+'|'+h.x1.toFixed(1); cnt[k]=(cnt[k]||0)+1; }
  const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0]; if(!best||best[1]<6) return null;
  const [bx0,bx1]=best[0].split('|').map(Number);
  const ys=[...new Set(H.filter(h=>Math.abs(h.x0-bx0)<0.2&&Math.abs(h.x1-bx1)<0.2).map(h=>h.y0))].sort((a,b)=>a-b);
  const g=[]; for(const y of ys){ if(!g.length||y-g[g.length-1]>2) g.push(y); } if(g.length<3) return null;
  const gaps=[]; for(let i=1;i<g.length;i++) gaps.push(g[i]-g[i-1]); const gmin=Math.min(...gaps); const reg=gaps.filter(x=>x<gmin*1.1); const gap=reg.reduce((a,b)=>a+b,0)/reg.length;
  const V=P.filter(p=>p.pts.length===2&&Math.abs(p.x1-p.x0)<0.2&&p.y1-p.y0>20&&p.lw>=0.5&&p.y0>=c.y0&&p.y1<=c.y1);
  const L=V.filter(v=>v.x0<bx0-0.1&&v.x0>bx0-5).map(v=>v.x0), R=V.filter(v=>v.x0>bx1+0.1&&v.x0<bx1+5).map(v=>v.x0);
  if(!L.length||!R.length) return null;
  const x0=Math.min(...L), x1=Math.max(...R), k=rungMM/(x1-x0);
  return {pitch:Math.round(gap*k/10)*10,gap,k,box:{x0,y0:g[0]-1,x1,y1:g[g.length-1]+1}};
}
// 断面図の小さな寸法（同じ x に並ぶ3本の引出線）を図面の縮尺 1/50 で測る … 階段手摺の受け金物
function smallDims(it,P){ const c=it.cell;
  const H=P.filter(p=>p.pts.length===2&&Math.abs(p.y1-p.y0)<0.2&&p.x1-p.x0>5&&p.x1-p.x0<12&&p.lw>=0.65&&p.x0>=c.x0&&p.x1<=c.x0+80&&p.y0>=c.y0+28&&p.y1<=c.y0+150);
  const g={}; for(const h of H){ const k=h.x0.toFixed(1); (g[k]=g[k]||[]).push(h); }
  for(const hs of Object.values(g)){ const u=[...new Set(hs.map(h=>h.y0))].sort((a,b)=>a-b); if(u.length===3&&u[2]-u[0]<6) return {top:(u[1]-u[0])*MM50,all:(u[2]-u[0])*MM50,box:[hs[0].x0,u[0],hs[0].x1,u[2]]}; }
  return null; }
// 階段手摺のパネル（U-1 など）：同じページの各欄（姿図・寸法・階段ごとの数）を読む
function readPanels(it,P){
  const T=it.pageT; if(!T) return null;
  const labs=T.filter(t=>/^U-\d+$/.test(t.s)&&T.some(u=>/^S-/.test(u.s)&&u.y0>t.y1&&u.y0<t.y1+15&&Math.abs(u.x0-t.x0)<12));
  const grid=P.filter(p=>Math.abs(p.x1-p.x0)<0.3&&p.y1-p.y0>240&&p.lw>=0.5);   // 欄の境の縦線
  const out=[];
  for(const L of labs){
    const near=grid.filter(g=>g.y0<L.y0-5&&g.y1>L.y0-40);
    const left=Math.max(...near.filter(g=>g.x0<=L.x0).map(g=>g.x0)), right=Math.min(...near.filter(g=>g.x0>L.x0+20).map(g=>g.x0));
    if(!isFinite(left)||!isFinite(right)) continue;
    const hd=T.filter(t=>/^[AB]階段$/.test(t.s)&&t.x0>left&&t.x1<right&&t.y0<L.y0); if(!hd.length) continue;
    const hy=Math.max(...hd.map(t=>t.y0)), blk=hd.filter(t=>t.y0>hy-25);
    const cnt={}; for(const h of blk){ const n=T.find(t=>/^\d+$/.test(t.s)&&Math.abs(t.y0-h.y0)<3&&t.x0>h.x1&&t.x0<h.x1+60); if(n) cnt[h.s[0]]={v:+n.s,t:n,h}; }
    const ds=T.filter(t=>t.x0>left&&t.x1<right&&t.y0>hy+8&&t.y0<L.y1&&num(t.s)!=null&&num(t.s)>=100).map(t=>({v:num(t.s),vert:t.vert,x0:t.x0,x1:t.x1,y0:t.y0,y1:t.y1,s:t.s}));
    const hzD=ds.filter(d=>!d.vert), vtD=ds.filter(d=>d.vert);
    // 幅：同じ高さに並ぶ横の寸法の和（U-10 の 230＋840 など）
    const rows=[]; for(const d of hzD){ const r=rows.find(r=>Math.abs(r.y-d.y0)<3); if(r) r.m.push(d); else rows.push({y:d.y0,m:[d]}); }
    const wr=rows.map(r=>({m:r.m.sort((a,b)=>a.x0-b.x0),v:r.m.reduce((a,d)=>a+d.v,0)})).sort((a,b)=>b.v-a.v)[0];
    if(!wr||!vtD.length||vtD.length>2) continue;
    // 縦の寸法が1つの欄は、手すり子の長さが一定か（長方形・平行四辺形）、端に向かって短くなるか（三角形）を線で見る
    let tri=false;
    if(vtD.length===1){ const cx=(Math.min(...wr.m.map(d=>d.x0))+Math.max(...wr.m.map(d=>d.x1)))/2, hw=wr.v/MM50/2*0.9;
      const bars=P.filter(p=>Math.abs(p.x1-p.x0)<0.2&&p.y1-p.y0>2&&p.x0>cx-hw&&p.x0<cx+hw&&p.y0>hy+8&&p.y1<L.y0);
      const byX={}; for(const b of bars){ const k=Math.round(b.x0*2)/2; byX[k]=(byX[k]||0)+(b.y1-b.y0); }
      const ls=Object.values(byX).sort((a,b)=>a-b); if(ls.length>=5&&ls[Math.floor(ls.length/2)]<0.75*ls[ls.length-1]) tri=true; }
    out.push({code:L.s,lab:L,w:wr,h:vtD.sort((a,b)=>a.x0-b.x0),tri,cnt});
  }
  return out.sort((a,b)=>+a.code.slice(2)-+b.code.slice(2));
}

function unitStage1(it,P){
  const D=it.dims, name=it.name, txt=it.allText, {F,C,M,row,T,MP,DIA,SIDE,CNT}=tools(it);
  const out=(type,rows,how,ok=true)=>({type,rows,unit:rows?r2(rows.reduce((a,r)=>a+r.v,0)):null,how,ok:ok!==false});
  const mm=(k,d,o)=>F(k,d.v/1000,d,Object.assign({note:`図の寸法 ${d.s!=null?d.s:d.v}`},o||{}));
  if(isFitting(it.code)) return out("建具",null,"建具は別の処理",false);
  if(/耐震ブレース/.test(name)) return out("対象外",[],"塗装対象外");
  // 配管：径×長さ×3.14
  if(/配管/.test(name)){
    const Pp=it.texts.map(t=>{ const m=t.s.normalize("NFKC").match(/^(\d+)φ$|^φ(\d+)$/); return m?{v:+(m[1]||m[2]),...t}:null; }).filter(Boolean);
    const L=D.filter(d=>d.v>=300);
    if(!Pp.length||!L.length) return out("配管",null,"径か長さが読めない",false);
    const rows=[];
    if(Pp.length>=2&&L.length===1){ const l=mm('長さ',L[0]); Pp.forEach((p,i)=>rows.push(row(`φ${p.v}`,[F(`径${i+1}`,p.v/1000,p,{note:`図の表記 ${p.s}`}),l,PI]))); }
    else { const p=F(Pp.length>1?'径1':'径',Pp[0].v/1000,Pp[0],{note:`図の表記 ${Pp[0].s}`}); L.forEach((l,i)=>rows.push(row(`φ${Pp[0].v}`,[p,mm(L.length>1?`長さ${i+1}`:'長さ',l),PI]))); }
    return out("配管",rows,"径×長さ×3.14");
  }
  if(/隔板/.test(name)){ const W=maxv(hz(D)),H=maxv(vt(D)); if(!W||!H) return out("隔板枠",null,"寸法が読めない",false);
    return out("隔板枠",[row("隔板枠",[mm('幅',byV(hz(D),W)[0]),mm('高さ',byV(vt(D),H)[0]),C('塗装係数',0.55,WHY.kaku)])],"見付W×H×0.55"); }
  if(/丸環/.test(name)) return out("丸環",[row("丸環",[C('1か所の塗装面積',0.0305,WHY.marukan,'㎡')])],"塗装面積表の吊環 0.0305㎡/か所");
  if(/マンホール/.test(name)){ const m=txt.match(/(746|826)φ/); if(m) return out("マンホール",[row(m[1]+"φ",[Object.assign(C('1か所の塗装面積',MANHOLE[m[1]],`塗装係数表（UR様式）塗装面積表 ${MANHOLE_ROW[m[1]]}行 屋上マンホール ${m[1]}φ「${MANHOLE[m[1]]}㎡」`,'㎡'),{src:[tools(it).S1(T(m[1]+'φ'))].filter(Boolean),note:`図の表記 ${m[1]}φ で表の行を選んだ`})])],"塗装面積表の屋上マンホール"); return out("マンホール",null,"表にない寸法",false); }
  if(/三方枠/.test(name)){ const lab=it.texts.find(t=>/^□/.test(t.s)); const m=lab&&lab.s.match(/(\d+)x(\d+)/); const W=maxv(hz(D)),H=maxv(vt(D)); if(!m||!W||!H) return out("三方枠",null,"読めない",false);
    const p=F('見える3面の周長',(2*m[1]+ +m[2])/1000,lab,{note:`部材 ${lab.s}：${m[1]}×2＋${m[2]}`});
    return out("三方枠",[row("上枠",[p,mm('幅',byV(hz(D),W)[0])]),row("縦枠",[p,mm('高さ',byV(vt(D),H)[0]),2])],"見える3面の周長×（W＋2H）"); }
  if(/消火栓|送水管ボックス/.test(name)){ const W=maxv(hz(D)); const V=vt(D).sort((a,b)=>b.v-a.v); if(!W||!V.length||!it.depth) return out("ボックス",null,"奥行きが読めない",false);
    const Hh=mm('高さ',V[0]), w=mm('幅',byV(hz(D),W)[0]);
    const d=Object.assign(F('奥行',it.depth.v/1000,null,{how:'scale',note:`寸法の字が小さく線と重なって読めないので、平面図の箱の厚さ ${it.depth.pt}pt を縮尺1/50で測った（${it.depth.v}mm、10mm単位）`}),{src:[{page:it.page,box:[it.depth.box.x0,it.depth.box.y0,it.depth.box.x1,it.depth.box.y1],label:'箱の厚さ'}]});
    return out("ボックス",[row("正面",[w,Hh]),row("天端",[w,d]),row("底面",[w,d]),row("側面",[d,Hh,2])],"正面＋天端＋底面＋側面×2"); }
  if(/防風スクリーン/.test(name)){
    const Hv=maxv(vt(D).filter(d=>d.v>=500)); const panD=hz(D).filter(d=>d.v>=500), pan=panD.map(d=>d.v);
    if(!Hv||!pan.length) return out("防風スクリーン",null,"寸法が読めない",false);
    const corner=/90°/.test(txt)?1:0, n=pan.length, h=mm('高さ',byV(vt(D),Hv)[0]);
    const p66=MP('□60×60 の周長',/^□-60×60/), p63=MP('□60×30 の周長',/^□-60×30/), pL=MP('L-15 の周長',/^L-15×15/), pT=MP('T形鋼 の周長',/^T-20×21\.4/);
    const eD=vt(D).filter(d=>d.v<100).sort((a,b)=>a.y0-b.y0)[0];
    const e=eD?mm('端部の長さ',eD,{note:`図の寸法 ${eD.s}（枠の上下に出る柱の長さ）`}):M('端部の長さ','m','枠の上下に出る柱の長さ');
    const rows=[], sd=SIDE();
    if(corner){ rows.push(row("□60×60 柱",[p66,h,1,sd])); rows.push(row("□60×60 端",[p66,e,2,1,sd])); }
    rows.push(row("□60×30 縦",[p63,h,n+1-corner,sd])); rows.push(row("□60×30 端",[p63,e,2,n+1-corner,sd]));
    rows.push(row("L15 縦",[pL,h,2*n,sd])); rows.push(row("T 縦",[pT,h,n,sd]));
    const g={}; pan.forEach(v=>g[v]=(g[v]||0)+1);
    const wf={}; Object.keys(g).forEach((w,i)=>wf[w]=F(Object.keys(g).length>1?`パネルの幅${i+1}`:'パネルの幅',w/1000,byV(panD,+w),{note:`図の寸法 ${w}（${g[w]}枚）`}));
    for(const [w,k] of Object.entries(g)) rows.push(row(`□60×30 横 ${w}`,[p63,wf[w],2*k,sd]));
    for(const [w,k] of Object.entries(g)) rows.push(row(`L15 横 ${w}`,[pL,wf[w],2*k,sd]));
    return out("防風スクリーン",rows,"部材の周長×長さ×本数×塗装範囲（片面塗装 ×0.5）");
  }
  if(/面格子/.test(name)){ const W=maxv(hz(D)),H=maxv(vt(D)); const fb=it.texts.find(t=>/^FB-/.test(t.s)); if(!W||!H||!fb) return out("面格子",null,"",false);
    const w=F('FBの幅',+fb.s.match(/FB-(\d+)/)[1]/1000,fb,{note:`部材 ${fb.s}`});
    const pL40=MP('L-40×40 の周長',/^L-40×40/), eD=hz(D).filter(d=>d.v<100).sort((a,b)=>a.x0-b.x0)[0];
    const fe=eD?mm('取付の長さ',eD,{note:`図の寸法 ${eD.s}（両端に出る L-40 の取付）`}):M('取付の長さ','m','両端に出る L-40 の取付の長さ');
    const sd=SIDE(), nH=CNT('FB 横の本数',2,'上下の枠'), nV=CNT('FB 縦の本数',4,'両端の枠と中の仕切り2本'), nE=CNT('取付の数',4,'両端に上下2か所ずつ','か所');
    return out("面格子",[row("FB 横",[w,mm('幅',byV(hz(D),W)[0]),2,nH,sd]),row("FB 縦",[w,mm('高さ',byV(vt(D),H)[0]),2,nV,sd]),row("L-40 取付",[pL40,fe,nE,sd])],"FBの幅×2面×長さ×本数×塗装範囲＋取付の L-40 の周長×長さ×数×塗装範囲"); }
  if(/フェンス/.test(name)&&/L-\d{5,}/.test(txt)){  // 朝霞膝折 36：棟ごとの延長が見出しにある
    const VD=vt(D).slice().sort((a,b)=>b.v-a.v), V=VD.map(d=>d.v); const Hm=V[0], Hs=V.find(v=>v<600), Hd=V.find(v=>v<Hm&&v>=1000);
    const dw=maxv(hz(D));
    const fHm=mm('高さ',VD.find(d=>d.v===Hm)), fHs=mm('上部の高さ',VD.find(d=>d.v===Hs)), fHd=mm('扉の高さ',VD.find(d=>d.v===Hd)), fdw=mm('扉の幅',byV(hz(D),dw)[0]);
    const fp=M('網の部分の幅','m','扉部の横の網（ネットフェンス）の部分の幅。図に寸法が無い');
    const p40=MP('L-40×40 の周長',/^L-40×40/), fb=M('FB-100 の周長','m','扉の FB の断面（板の両面の幅）'), d40=DIA('ネットフェンス廻り φ40 の径',40);
    const base=[row("ネットフェンス廻り φ40",[d40,fp,PI]),row("L-40 縦",[p40,fHm,2]),row("L-40 縦(上部)",[p40,fHs,2]),row("L-40 横",[p40,fp,1]),
      row("扉廻り L-40 縦",[p40,fHd,2]),row("扉廻り L-40 横",[p40,fdw,CNT('扉廻り L-40 横の本数',3,'扉の上・中・下')]),row("扉 FB-100",[fb,fdw,1])];
    const r=out("フェンス(延長)",base,"延長L×(H＋上部)×1.20＋網廻り（網の部分の幅は入れる値）・扉廻りの部材");
    const kf=C('フェンスの塗装係数',1.2,WHY.fence);
    r.perB={}; for(const b of it.allT.filter(t=>/号棟$/.test(t.s))){ const L=it.allT.find(t=>/^L-\d{5,}$/.test(t.s)&&Math.abs(t.y0-b.y0)<3); if(L){ const v=F('延長',+L.s.slice(2)/1000,L,{note:`欄の見出し「${b.s} ${L.s}」`}); r.perB[b.s]=[row("フェンス本体",[v,fHm,kf]),row("フェンス上部",[v,fHs,kf])]; } }
    return r;
  }
  if(/手摺|手すり/.test(name)&&!/階段手摺/.test(name)){
    const W=maxv(hz(D)); const ch=chains(D,true).sort((a,b)=>b.sum-a.sum); if(!W||!ch.length) return out("手摺",null,"寸法が読めない",false);
    const H=ch[0].sum; const c=railCoef(W);
    return out("手摺",[row("手摺",[mm('幅',byV(hz(D),W)[0]),F('高さ',H/1000,ch[0].m,{note:`同じ寸法線に並ぶ寸法の和 ${ch[0].m.map(d=>d.v).join('＋')}`}),C('塗装係数',c,railWhy(c,W))])],`見付W×H×${c}（鋼製手すり）`);
  }
  if(/タラップ/.test(name)&&/φ34/.test(txt)){
    const H=maxv(vt(D)); const top=maxv(hz(D).filter(d=>d.v<=450)); const bend=vt(D).find(d=>d.v===Math.min(...vt(D).filter(x=>x.v>=200).map(x=>x.v)));
    const rung=hz(D).find(d=>d.v>=450&&d.v<=600);
    if(!H||!top||!bend||!rung) return out("タラップ",null,"寸法が読めない（踏み桟の幅など）",false);
    const rp=P?rungPitch(it,P,rung.v):null;
    const pitch=rp&&rp.pitch>=150&&rp.pitch<=450?rp.pitch:null, steps=pitch?Math.floor(H/pitch)+1:null;
    const fSteps=pitch?Object.assign(F('踏み桟の段数',steps,null,{how:'scale',unit:'段',note:`踏み桟の幅 ${rung.v} の寸法（支柱の外側の間 ${(rp.box.x1-rp.box.x0).toFixed(2)}pt）で縮尺を求め、踏み桟の間 ${rp.gap.toFixed(2)}pt を測ると約 ${pitch}。高さ ${H}÷${pitch}＝${(H/pitch).toFixed(2)} → ${Math.floor(H/pitch)}＋1`}),{src:[{page:it.page,box:[rp.box.x0,rp.box.y0,rp.box.x1,rp.box.y1],label:'踏み桟'}]})
      :M('踏み桟の段数','段','踏み桟の間隔を姿図で確かめ、高さ÷間隔＋1 で段数を入れる');
    const d34=DIA('支柱 φ34 の径',34), d19=DIA('踏み桟 φ19 の径',19);
    const pwD=vt(D).find(d=>d.v===50), plD=hz(D).find(d=>d.v===150);
    const pw=pwD?F('取付金物の周長',pwD.v*2/1000,pwD,{note:`取付金物の幅 ${pwD.s}（側面図）：${pwD.v}×2（板の両面）`}):M('取付金物の周長','m','取付金物の幅（側面図）');
    const pl=plD?mm('取付金物の長さ',plD,{note:`図の寸法 ${plD.s}（側面図の壁から支柱まで）`}):M('取付金物の長さ','m','側面図の壁から支柱までの長さ');
    return out("タラップ",[row("φ34 縦",[d34,mm('高さ',byV(vt(D),H)[0]),PI,2]),row("φ34 頂部",[d34,mm('頂部の長さ',byV(hz(D),top)[0]),PI,2]),row("φ34 曲げ",[d34,mm('曲げの長さ',bend),PI,2]),
      row(steps?`φ19 踏み桟×${steps}`:'φ19 踏み桟',[d19,mm('踏み桟の幅',rung),PI,fSteps]),
      row("PL-50 取付",[pw,pl,CNT('取付金物の数',6,'側面図の取付金物 3か所×支柱2本','枚')])],"支柱2本＋踏み桟（段数＝高さ÷踏み桟の間隔＋1）＋取付金物（側面図の数×支柱2本）");
  }
  if(/タラップ/.test(name)&&/φ19/.test(txt)){
    return out("タラップ(足掛け)",null,"足掛けの本数と1本の長さ（曲げの形）が姿図から決まらない",false);
  }
  if(/溢水タンク/.test(name)){
    const H=hz(D).sort((a,b)=>a.y0-b.y0||a.x0-b.x0); const VD=vt(D).slice().sort((a,b)=>b.v-a.v);
    const top=H.filter(d=>Math.abs(d.y0-H[0].y0)<3), sec=H.filter(d=>Math.abs(d.y0-H[0].y0)>=3&&d.y0<H[0].y0+20), bot=H.filter(d=>d.y0>H[0].y0+50);
    if(top.length<2||sec.length<2||bot.length<2||VD.length<3) return out("架台",null,"",false);
    const s2=a=>a.slice().sort((x,y)=>x.v-y.v);
    const [a,b]=s2(top).map((d,i)=>mm(['タンクの幅','タンクの長さ'][i],d)), [c,d2]=s2(sec).map((d,i)=>mm(['縁の幅','縁の長さ'][i],d)), [e,f]=s2(bot).map((d,i)=>mm(['架台の幅','架台の長さ'][i],d));
    const leg=mm('脚の高さ',VD[0]), th=mm('タンクの高さ',VD[1]), lip=mm('縁の高さ',VD[2]);
    const p=MP('L-50×50 の周長',/^L-50×50/);
    return out("架台",[row("脚",[p,leg,4]),row("つなぎ",[p,e,2,2]),row("つなぎ",[p,f,2,2]),row("天端",[a,b]),row("底面",[a,b]),row("側面",[a,th,2]),row("側面",[b,th,2]),row("縁",[c,lip,2]),row("縁",[d2,lip,2])],"架台L-50の周長×長さ＋タンクの6面");
  }
  if(/フェンス/.test(name)&&/FB-100/.test(txt)&&/FB-50/.test(txt)){
    const H=hz(D).map(d=>d.v); const V=vt(D).map(d=>d.v).sort((a,b)=>b-a);
    const w1=Math.max(...H), w2=H.filter(v=>v<w1&&v>850).sort((a,b)=>b-a)[0], dw=H.find(v=>v<w2&&v<900), Hm=V[0], Hd=V.find(v=>v<Hm&&v>=1000);
    if(!w1||!w2||!dw||!Hm||!Hd) return out("フェンス(枠)",null,"",false);
    const p=MP('L-50×50 の周長',/^L-50×50/);
    const f1=mm('全体の幅',byV(hz(D),w1)[0]), f2=mm('区画の幅',byV(hz(D),w2)[0]), fd=mm('扉の幅',byV(hz(D),dw)[0]), fm=mm('高さ',byV(vt(D),Hm)[0]), fh=mm('扉の高さ',byV(vt(D),Hd)[0]);
    const diag=F('扉の斜材の長さ',r2(Math.hypot(dw,w2)/1000),[byV(hz(D),dw)[0],byV(hz(D),w2)[0]],{note:`扉の幅 ${dw} と 区画の幅 ${w2} の斜辺`});
    return out("フェンス(枠)",[row("横",[p,f1,2]),row("横",[p,f2,2]),row("縦",[p,fm,F('柱の本数',3,[byV(hz(D),w1)[0],byV(hz(D),w2)[0]],{note:`区画 ${w1}・${w2} の2つ＋1`,unit:'本'})]),row("扉 横",[p,fd,2]),row("扉 縦",[p,fh,2]),row("扉 FB-100",[MP('FB-100 の周長',/^FB-100/),fd,1]),row("扉 FB-50 斜め",[MP('FB-50 の周長',/^FB-50/),diag,2])],"L-50の周長×長さ（扉は斜材を含む）");
  }
  return out("未対応",null,"計算の形が用意されていない形",false);
}

// 段階2：団地ごとの個別の形（寸法・か所数・部材の表記は図面から）
function slanted(it){ const c=it.cell; return it.allT.filter(z=>z.x0>=c.x0&&z.x0<=c.x1&&z.y0>=c.y0&&z.y0<=c.y1&&Math.abs(z.rot)%90>5&&num(z.s)!=null).map(z=>({v:num(z.s),x:z.x0,y:z.y0,rot:z.rot,x0:z.x0,y0:z.y0,x1:z.x1,y1:z.y1,s:z.s})); }
function countBars(it,Lmm,P){ const MM=25.4/72*50, f=it.cell; const L=Lmm/MM;
  const segs=P.filter(p=>p.pts.length===2&&Math.abs(p.y1-p.y0)<0.2&&Math.abs((p.x1-p.x0)-L)<L*0.12&&p.x0>=f.x0&&p.x1<=f.x1&&p.y0>=f.y0+28&&p.y1<=f.y1-30);
  const ys=[...new Set(segs.map(s=>Math.round(s.y0)))].sort((a,b)=>a-b); const g=[]; for(const y of ys){ if(!g.length||y-g[g.length-1]>2) g.push(y); } return g.length; }
function unitStage2(it,P){
  const D=it.dims, key=it.est+"/"+it.code, {F,C,M,row,MP,DIA,PLs,SIDE,CNT}=tools(it);
  const R=(rows,how)=>({type:"個別(段階2)",rows,unit:r2(rows.reduce((a,r)=>a+r.v,0)),how,ok:true,stage:2});
  const mm=(k,d,o)=>F(k,d.v/1000,d,Object.assign({note:`図の寸法 ${d.s!=null?d.s:d.v}`},o||{}));
  const mH=k=>{ const v=maxv(hz(D)); return mm(k,byV(hz(D),v)[0]); }, mV=k=>{ const v=maxv(vt(D)); return mm(k,byV(vt(D),v)[0]); };
  const fH=(k,v)=>mm(k,byV(hz(D),v)[0]), fV=(k,v)=>mm(k,byV(vt(D),v)[0]);
  const k216=()=>C('塗装係数',2.16,WHY.koshi);
  switch(key){
  case "朝霞膝折第二/13": { const dd=maxv(hz(D)), V=vt(D).map(x=>x.v).sort((a,b)=>a-b); const pm=it.allText.match(/φ(\d+)/); const ph=+pm[1];
    const rr=F('笠の半径',r2(dd/2000*1000)/1000,byV(hz(D),dd)[0],{note:`直径 ${dd}÷2`});
    return R([row("半球底面",[rr,rr,PI]),row("半球表面",[fH('笠の直径',dd),fV('笠の高さ',V[0]),PI]),row("φ"+ph,[F('管の径',ph/1000,it.allT.find(t=>t.s.includes('φ'+ph)),{note:`図の表記 φ${ph}`}),fV('管の長さ',V[1]),PI])],"笠（半球）＋管"); }
  case "朝霞膝折第二/14": { const W=maxv(hz(D)); const V=vt(D).map(x=>x.v).sort((a,b)=>b-a);
    return R([row("PL 庇",[fH('庇の幅',W),fV('庇の奥行',V[0]),2]),row("φ19 脚",[DIA('脚 φ19 の径',19),fV('脚の長さ',V[1]),PI,4])],"板の両面＋脚4本"); }
  case "朝霞膝折第二/15": case "朝霞膝折第二/16": {   // 階段手摺：パネル（U-1 など）の見付面積×階段ごとの数×2.16
    const ab=/^B/.test(it.name)?'B':'A'; const PN=readPanels(it,P); if(!PN||!PN.length) return null;
    const rows=[]; const k=k216();
    for(const p of PN){ const n=p.cnt[ab]; if(!n||!n.v) continue;
      const fw=F(`${p.code} の幅`,p.w.v/1000,p.w.m,{note:p.w.m.length>1?`${p.code} の欄の寸法 ${p.w.m.map(d=>d.s).join('＋')}`:`${p.code} の欄の寸法 ${p.w.m[0].s}`});
      const fh=p.h.length===2?F(`${p.code} の平均の高さ`,(p.h[0].v+p.h[1].v)/2000,p.h,{note:`${p.code} の欄の寸法（${p.h[0].s}＋${p.h[1].s}）÷2（台形）`})
        :F(`${p.code} の高さ`,p.h[0].v/1000,p.h[0],{note:`${p.code} の欄の寸法 ${p.h[0].s}${p.tri?'（三角形）':''}`});
      const fn=F(`${p.code} の数`,n.v,n.t,{note:`${p.code} の欄の見出し「${ab}階段 ${n.v} ヶ所」`,unit:'か所'});
      rows.push(row(`${p.code} ×${n.v}`,p.tri?[fw,fh,0.5,k,fn]:[fw,fh,k,fn])); }
    if(!rows.length) return null;
    return R(rows,`パネル（U-1 など）の見付面積×${ab}階段での数×2.16`); }
  case "鶴瀬市街地住宅/11": { const T=hz(D).filter(d=>d.y0<150).map(d=>d.v), B=hz(D).filter(d=>d.y0>=150).map(d=>d.v).sort((a,b)=>b-a); const H=maxv(vt(D)), hD=vt(D).find(d=>d.v>100&&d.v<H), h=hD.v;
    const cut=F('欠きの高さ',r2((H-h)/2/1000),[byV(vt(D),H)[0],hD],{note:`(${H}−${h})÷2`}); const k=k216(), fh=fV('高さ',H);
    const b0=mm('格子の幅1',hz(D).find(d=>d.y0>=150&&d.v===B[0])), b1=mm('格子の幅2',hz(D).find(d=>d.y0>=150&&d.v===B[1])), t0=mm('上の幅',hz(D).find(d=>d.y0<150&&d.v===T[0]));
    return R([row("格子",[b0,fh,k]),row("格子",[b1,fh,k]),row("欠き",[b0,cut,k,0.5,-1]),row("欠き",[t0,cut,k,0.5,-1])],"見付×2.16−三角の欠き"); }
  case "鶴瀬市街地住宅/12": { const W=maxv(hz(D)), VD=vt(D).filter(d=>d.v>100).sort((a,b)=>b.v-a.v), V=VD.map(d=>d.v); const k=k216(), fw=fH('幅',W);
    return R([row("格子",[fw,mm('高さ',VD[0]),k]),row("欠き",[fw,F('欠きの高さ',r2((V[0]-V[1])/1000),[VD[0],VD[1]],{note:`${V[0]}−${V[1]}`}),k,0.5,-1])],"見付×2.16−三角の欠き"); }
  case "鶴瀬市街地住宅/13": {   // 水平部（長方形）＋斜めの部分（平行四辺形＝水平の長さ×鉛直の高さ）
    const a=hz(D).find(d=>d.v===300), b=hz(D).find(d=>d.v>300&&d.v<1000); const V=vt(D).filter(d=>d.v>=500).sort((x,y)=>x.x0-y.x0);
    if(!a||!b||V.length<2) return null; const k=k216();
    return R([row("格子（水平部）",[mm('水平部の幅',a),mm('水平部の高さ',V[0]),k]),row("格子（斜めの部分）",[mm('斜めの部分の水平の長さ',b),mm('斜めの部分の高さ',V[V.length-1]),k])],"見付（水平の長さ×鉛直の高さ）×2.16"); }
  case "鶴瀬市街地住宅/15": case "大和新倉/17": { const w=maxv(hz(D).filter(d=>d.v>200)), leg=Math.min(...hz(D).map(d=>d.v)); const n=countBars(it,w,P);
    const fn=CNT('足掛け金物の本数',n,'姿図の横線'), d19=DIA('足掛け φ19 の径',19);
    return R([row(`踏み桟×${n}`,[d19,fH('踏み桟の幅',w),PI,1,fn]),row(`脚×${n}`,[d19,fH('脚の出',leg),PI,2,fn])],"足掛け金物の本数は姿図の横線を数えた"); }
  case "鶴瀬市街地住宅/16": { const m=it.allText.match(/L-([\d.]+)m/); const lab=it.allText.match(/[［\[]－?(\d+)x(\d+)/); if(!m||!lab) return null;
    const lt=it.allT.find(t=>/[［\[]－?\d+x\d+/.test(t.s)), Lt=it.allT.find(t=>/L-[\d.]+m/.test(t.s));
    const p=F('表面3面の周長',(+lab[2]*2+ +lab[1])/1000,lt,{note:`部材 ${lab[0]}：${lab[2]}×2＋${lab[1]}`});
    return R([row("幕板",[p,F('延長',+m[1],Lt,{note:`図の表記 L-${m[1]}m`})])],"表面3面の周長×延長"); }
  case "鶴瀬市街地住宅/17": { const H=maxv(vt(D)); const top=Math.min(...hz(D).map(d=>d.v)); const bend=vt(D).filter(d=>d.v<H).map(d=>d.v)[0]; const rung=maxv(hz(D)); const n=countBars(it,rung,P);
    const d34=DIA('支柱 φ34 の径',34);
    return R([row("φ34 縦",[d34,fV('高さ',H),PI,2]),row("φ34 頂部",[d34,fH('頂部の長さ',top),PI,2]),row("φ34 曲げ",[d34,fV('曲げの長さ',bend),PI,2]),row(`φ19 踏み桟×${n}`,[DIA('踏み桟 φ19 の径',19),fH('踏み桟の幅',rung),PI,CNT('踏み桟の本数',n,'姿図の横線')]),row("PL-50",[M('取付金物の周長','m','取付金物の幅（板の両面）'),M('取付金物の長さ','m','壁から支柱までの長さ'),M('取付金物の数','枚','取付金物のか所数×支柱2本。17 の欄には取付金物が描かれていない')])],"支柱2本＋踏み桟（本数は姿図の横線を数えた）＋取付金物"); }
  case "鶴瀬市街地住宅/18": { const d=DIA('φ32 の径',32); const pl=PLs(/^PL-150×100/);
    const pa=pl?F('ベース板の幅',pl.a/1000,pl.t,{note:`部材の表記 ${pl.t.s}`}):M('ベース板の幅','m','ベース板の寸法'), pb=pl?F('ベース板の長さ',pl.b/1000,pl.t,{note:`部材の表記 ${pl.t.s}`}):M('ベース板の長さ','m','ベース板の寸法');
    return R([row("φ32 横",[d,mH('幅'),PI,1]),row("φ32 脚",[d,mV('高さ'),PI,2]),row("PL-150×100",[pa,pb,2])],"横棒＋脚2本＋ベース"); }
  case "鶴瀬市街地住宅/20": {   // 格子フェンス：姿図の1枚（見付×係数）×平面図の区間の数＋区間のつなぎ目の柱 H-100×50
    const W=maxv(hz(D)); const HD=vt(D).filter(d=>d.v>=500).sort((a,b)=>b.x0-a.x0)[0]; if(!W||!HD) return null; const c=railCoef(W);
    const pl=it.allT.find(t=>/平面図/.test(t.s)), cl=it.cell, K100=25.4/72*100; if(!pl||!cl) return null;
    const pan=P.filter(p=>p.pts.length===5&&p.lw<0.7&&p.x0>=cl.x0&&p.x1<=cl.x1&&p.y0>=cl.y0&&p.y1<=pl.y1+12&&Math.abs(Math.hypot(p.x1-p.x0,p.y1-p.y0)*K100-W)<W*0.1);
    if(pan.length<1) return null;
    const near=(a,b)=>Math.min(...a.pts.flatMap(p=>b.pts.map(q=>Math.hypot(p[0]-q[0],p[1]-q[1]))))<8;
    let joints=0; for(let i=0;i<pan.length;i++) for(let j=i+1;j<pan.length;j++) if(near(pan[i],pan[j])) joints++;
    const box={page:it.page,box:[Math.min(...pan.map(p=>p.x0)),Math.min(...pan.map(p=>p.y0)),Math.max(...pan.map(p=>p.x1)),Math.max(...pan.map(p=>p.y1))],label:'平面図の区間'};
    const fn=Object.assign(F('枚数',pan.length,null,{note:`平面図（1：100）で数えた区間の数（長さが姿図の幅 ${W} に合う区間）`,unit:'枚'}),{src:[box]});
    const rows=[row(`格子フェンス ×${pan.length}`,[fH('幅',W),mm('高さ',HD),C('塗装係数',c,railWhy(c,W)),fn])];
    const V=vt(D).filter(d=>d.x0<HD.x0-100), v950=V.find(d=>d.v===HD.v), v50=V.find(d=>d.v<100&&v950&&d.y0>v950.y0);
    if(joints&&v950&&v50){ const fj=Object.assign(F('柱の本数',joints,null,{note:'平面図の区間と区間のつなぎ目の数',unit:'本'}),{src:[box]});
      rows.push(row(`柱 H-100×50 ×${joints}`,[MP('H-100×50 の周長',/^H-100×50/),F('柱の高さ',(v950.v+v50.v)/1000,[v950,v50],{note:`断面図の寸法 ${v950.v}＋${v50.v}`}),fj])); }
    return R(rows,`見付W×H×${c}（鋼製手すり）×枚数＋柱（H-100×50 の周長×高さ×本数）`); }
  case "鶴瀬市街地住宅/24": {   // 斜めの手すり：手すり子の両端の水平の長さを縮尺で測り、見付（水平の長さ×高さ）×2.16
    const HD=vt(D).filter(d=>d.v>=500).sort((a,b)=>b.x0-a.x0)[0]; if(!HD) return null; const sc=scaleV(HD,P); if(!sc) return null; const c=it.cell;
    const bal=P.filter(p=>p.pts.length===2&&Math.abs(p.x1-p.x0)<0.2&&p.y1-p.y0>30&&p.lw>=0.5&&p.lw<0.65&&p.x0>c.x0+60&&p.x1<c.x1&&p.y0>c.y0+28&&p.y1<c.y1-30);
    if(bal.length<3) return null; const x0=Math.min(...bal.map(p=>p.x0)), x1=Math.max(...bal.map(p=>p.x0)), w=Math.round((x1-x0)*sc.k/10)*10;
    const fw=Object.assign(F('斜めの部分の水平の長さ',w/1000,null,{how:'scale',note:`高さ ${HD.s} の寸法線（引出線の間 ${sc.g.toFixed(2)}pt）で縮尺を求め、手すり子の両端の間 ${(x1-x0).toFixed(2)}pt を測った（10mm単位）`}),
      {src:[{page:it.page,box:[x0,Math.min(...bal.map(p=>p.y0)),x1,Math.max(...bal.map(p=>p.y1))],label:'手すり子の範囲'}]});
    return R([row("手すり子",[fw,mm('高さ',HD),k216()])],"見付（水平の長さ×高さ）×2.16"); }
  case "鶴瀬市街地住宅/25": case "鶴瀬市街地住宅/26": case "鶴瀬市街地住宅/27": {
    const L=maxv(hz(D)), eD=hz(D).filter(d=>d.v<100); if(!L||!eD.length) return null; const e=Math.min(...eD.map(d=>d.v));
    const Lt=F('手すり棒の長さ',(L+2*e)/1000,[byV(hz(D),L)[0],byV(hz(D),e)[0]],{note:`${L}＋${e}×2（端部込み）`});
    const pt=it.allT.find(t=>/FB-?32@\d+/.test(t.s)), pitch=pt?+pt.s.match(/@(\d+)/)[1]:null;
    const fb=pt?F('FB-32 の幅',0.032,pt,{note:`部材の表記 ${pt.s}`}):M('FB-32 の幅','m','受け金物の FB の幅');
    const nb=pitch?F('受け金物の数',Math.floor(L/pitch)+1,[pt,byV(hz(D),L)[0]],{note:`長さ ${L}÷間隔 ${pitch}＝${(L/pitch).toFixed(2)} → ${Math.floor(L/pitch)}＋1`,unit:'か所'}):M('受け金物の数','か所','受け金物の間隔と手すりの長さ');
    const sd=smallDims(it,P); let u1,u2;
    if(sd){ const a=Math.round(sd.top/10)*10, b=Math.round(sd.all/10)*10, src=[{page:it.page,box:sd.box,label:'受け金物の寸法'}];
      u1=Object.assign(F('受け金物の長さ1',a/1000,null,{how:'scale',note:`断面図の寸法 20 の引出線の間を図面の縮尺1/50で測った（${sd.top.toFixed(1)}mm、10mm単位）`}),{src});
      u2=Object.assign(F('受け金物の長さ2',b/1000,null,{how:'scale',note:`断面図の寸法 20＋30 の引出線の間を図面の縮尺1/50で測った（${sd.all.toFixed(1)}mm、10mm単位）`}),{src}); }
    else { u1=M('受け金物の長さ1','m','断面図の受け金物の寸法'); u2=M('受け金物の長さ2','m','断面図の受け金物の寸法'); }
    return R([row("φ16",[Lt,DIA('φ16 の径',16),PI,2]),row("L-50×50",[MP('L-50×50 の周長',/^L-50×50/),fH('長さ',L),1]),row("FB-32",[fb,u1,2,nb]),row("FB-32",[fb,u2,2,nb])],"手すり棒（端部込み）＋L-50＋受け金物（数＝長さ÷間隔＋1）"); }
  case "鶴瀬市街地住宅/30": { const W=maxv(hz(D)), e=hz(D).filter(d=>d.v<100); const V=vt(D).map(d=>d.v); const p=MP('□70×45 の周長',/^□-70×45/), d30=DIA('φ30 の径',30);
    const ve=Math.max(...V.filter(v=>v<100)), emin=Math.min(...e.map(d=>d.v)), vmax=Math.max(...V);
    return R([row("□70×45",[p,fH('笠木の長さ',W),1]),row("□70×45 端",[p,fV('端部の長さ',ve),2]),row("φ30",[d30,mm('受けの長さ',byV(e,emin)[0]),PI,1]),row("φ30 脚",[d30,fV('脚の長さ',vmax),PI,2])],"笠木＋端部＋受け"); }
  case "鶴瀬市街地住宅/31": return R([row("□70×45",[MP('□70×45 の周長',/^□-70×45/),mH('長さ'),1])],"周長×長さ");
  case "鶴瀬市街地住宅/32": { const H=hz(D).map(d=>d.v), V=vt(D).map(d=>d.v); const a=Math.max(...H), b=Math.min(...H), h=Math.max(...V); const pp=MP('L-65 の4面の長さ',/^L-65×65/);
    return R([row("L-65 横",[pp,fH('幅',a),2]),row("L-65 横",[pp,fH('奥行',b),2]),row("L-65 縦",[pp,fV('高さ',h),2]),row("L-65 斜め",[pp,F('斜材の長さ',r2(Math.hypot(b,h)/1000),[byV(hz(D),b)[0],byV(vt(D),h)[0]],{note:`奥行 ${b} と高さ ${h} の斜辺`}),2])],"L-65の4面×長さ"); }
  case "鶴瀬市街地住宅/35": {   // 庇：柱（スパン数＋1本）＋桁2本＋垂木（長さは水平 200＋1,580 と勾配の高さ 200 の斜辺）
    const V=vt(D).map(d=>d.v); const H=Math.max(...V); const spD=hz(D).filter(d=>d.v>=3000&&d.v<5000), spans=spD.length; const L=maxv(hz(D)); const n=+(it.allText.match(/(\d+)ヶ所/)||[])[1];
    const a=hz(D).find(d=>d.v===200), b=hz(D).find(d=>d.v>1000&&d.v<3000), r=vt(D).find(d=>d.v===200);
    if(!n||!a||!b||!r||!spans) return null;
    const s=F('垂木の長さ',r2(Math.hypot(a.v+b.v,r.v)/1000),[a,b,r],{note:`水平 ${a.v}＋${b.v} と 勾配の高さ ${r.v} の斜辺（図の 1,789）`});
    const nT=it.allT.find(t=>/ヶ所/.test(t.s)&&/□/.test(t.s));
    return R([row("□100 柱",[MP('□100 の周長',/^□-100×100/),fV('柱の高さ',H),F('柱の本数',spans+1,spD,{note:`スパン ${spD.map(d=>d.v).join('・')} の数＋1`,unit:'本'})]),row("□70 桁",[MP('□70 の周長',/^□-70×70/),fH('桁の長さ',L),2]),row("□50×25 垂木",[MP('□50×25 の周長',/^□-50×25/),s,F('垂木の本数',n,nT,{note:`図の表記 ${nT?nT.s:n}`,unit:'本'})])],"柱（スパン数＋1本）＋桁2本＋垂木"); }
  case "鶴瀬市街地住宅/36": case "鶴瀬市街地住宅/37": { const W=mH('幅'); const d65=DIA('φ65 の径',65);
    return R([row("φ65 横",[d65,W,PI,1]),row("φ65 脚",[d65,mV('高さ'),PI,2]),row("φ40",[DIA('φ40 の径',40),W,PI,1])],"門形の車止め"); }
  case "鶴瀬市街地住宅/38": { const W=maxv(hz(D).filter(d=>d.v>1000)); const V=vt(D).map(d=>d.v); const H=Math.max(...V); const gv=V.find(v=>v>800&&v<900&&v!==830); const dptD=hz(D).find(d=>d.v<300&&d.v>100), dpt=dptD.v; const smD=vt(D).filter(d=>d.v<100);
    const WD=byV(hz(D),W)[0], fW=mm('幅',WD), fh=fV('高さ',H), fd=mm('奥行',dptD);
    const fg=gv?fV('ガラスの高さ',gv):M('ガラスの高さ','m','ガラス面の高さ');
    // ガラスの幅：幅の寸法線で縮尺を求め、両側の枠の内側の間を測る
    const sw=scaleH(WD,P); let fgw=null;
    if(sw){ const ins=P.filter(p=>Math.abs(p.x1-p.x0)<0.2&&p.y1-p.y0>50&&p.lw>=0.5&&p.lw<0.65&&p.x0>sw.a+0.5&&p.x0<sw.b-0.5); if(ins.length>=2){ const a=Math.min(...ins.map(p=>p.x0)), b=Math.max(...ins.map(p=>p.x0)), v=Math.round((b-a)*sw.k/10)*10;
      fgw=Object.assign(F('ガラスの幅',v/1000,null,{how:'scale',note:`幅 ${WD.s} の寸法線（引出線の間 ${sw.g.toFixed(2)}pt）で縮尺を求め、枠の内側の間 ${(b-a).toFixed(2)}pt を測った（10mm単位）`}),{src:[{page:it.page,box:[a,sw.y0,b,Math.max(...ins.map(p=>p.y1))],label:'ガラス面'}]}); } }
    if(!fgw) fgw=M('ガラスの幅','m','ガラス面の幅（枠の内側）');
    // 側板の厚み：側面図の奥行の寸法線で縮尺を求め、その右の引出線までを測る（図の 75）
    const sd=scaleH(dptD,P); let ft=null;
    if(sd){ const ex=sd.xs.filter(x=>x>sd.b+0.5).sort((a,b)=>a-b)[0]; if(ex!=null){ const v=Math.round((ex-sd.b)*sd.k/5)*5;
      ft=Object.assign(F('側板の厚み',v/1000,null,{how:'scale',note:`奥行 ${dptD.s} の寸法線（引出線の間 ${sd.g.toFixed(2)}pt）で縮尺を求め、その右の引出線までの ${(ex-sd.b).toFixed(2)}pt を測った（5mm単位。図の寸法 75 の字は読み取れない）`}),{src:[{page:it.page,box:[sd.b,sd.y0,ex,sd.y1],label:'側板の厚み'}]}); } }
    if(!ft) ft=M('側板の厚み','m','側面図の側板の厚み');
    const top=ft.v==null?M('天端の奥行','m','奥行に側板の厚みを足した長さ'):Object.assign(F('天端の奥行',(dpt+Math.round(ft.v*1000))/1000,dptD,{how:ft.how==='scale'?'scale':'dim',note:`奥行 ${dpt}＋側板の厚み ${Math.round(ft.v*1000)}`}),{src:[tools(it).S1(dptD),...ft.src].filter(Boolean)});
    return R([row("正面",[fW,fh]),row("ガラス面",[fgw,fg,-1]),row("背面",[fW,fh]),row("天端",[fW,top]),row("上裏",[fW,fd]),row("側面",[fd,mm('側面の高さ',smD[0]),2]),row("側面",[ft,fh,2])],"箱の各面（ガラスを除く）"); }
  case "大和新倉/21": case "大和新倉/22": { const spD=hz(D).filter(d=>d.v===3000&&d.y0<(it.code==="21"?300:650)), sp=spD.length; const L=maxv(hz(D)); const V=vt(D).map(d=>d.v); const Dp=Math.max(...V), H=V.find(v=>v>=1000&&v<Dp); const n=sp+1;
    const fn=F('柱の本数',n,spD,{note:`スパン 3,000 が ${sp} つ＋1`,unit:'本'}), d40=DIA('φ40 の径',40);
    const p28=PLs(/^PL-280×280/), p10=PLs(/^PL-100×100/), hT=it.allT.find(x=>/^PL-100[×x]100[×x]1\/2/.test(x.s.normalize("NFKC")));
    const ph=hT?F('柱頭の板の形',0.5,hT,{note:`部材の表記 ${hT.s} の 1/2（三角）`,unit:''}):M('柱頭の板の形','','柱頭の板が三角（×1/2）か');
    const pb=p28?F('ベース板 PL-280 の辺',p28.a/1000,p28.t,{note:`部材の表記 ${p28.t.s}`}):M('ベース板 PL-280 の辺','m','ベース板の寸法');
    const pl=p10?F('柱頭 PL-100 の辺',p10.a/1000,p10.t,{note:`部材の表記 ${p10.t.s}`}):M('柱頭 PL-100 の辺','m','柱頭の板の寸法');
    return R([row("φ40 柱",[d40,fV('柱の高さ',H),PI,fn,2]),row("φ40 桁",[d40,fH('桁の長さ',L),PI,2]),row("φ40 つなぎ",[d40,fV('奥行',Dp),PI,fn]),row("PL-280",[pb,pb,1,fn,2]),row("PL-100 (柱頭)",[pl,pl,2,ph,M('柱頭の板の数（1本の柱あたり）','枚','正面図と断面図の柱頭の三角の板（PL-100x100x1/2）の枚数'),fn,2])],"柱（スパン数＋1）×2列＋桁2本＋つなぎ＋ベース板＋柱頭の板"); }
  case "大和新倉/12": { const m=it.allText.match(/L-([\d.]+)m/); return R([row("屋上手すり",[F('延長',+m[1],it.allT.find(t=>/L-[\d.]+m/.test(t.s)),{note:`図の表記 L-${m[1]}m`}),mV('高さ'),C('塗装係数',0.8,WHY.roofRail)])],"延長×高さ×0.80（屋上手すり）"); }
  case "大和新倉/13": { const WD=hz(D).filter(d=>d.v>=1000&&d.y0>480), W=WD.map(d=>d.v); const ch=chains(D,true).sort((a,b)=>a.c-b.c)[0]; const hm=ch.m.sort((a,b)=>b.y0-a.y0).slice(0,2); const H=hm.reduce((a,d)=>a+d.v,0);
    const fh=F('高さ',H/1000,hm,{note:`床から手すり上端まで ${hm.map(d=>d.v).join('＋')}`}), k=C('塗装係数',0.8,WHY.roofRail);
    const g={}; W.forEach(v=>g[v]=(g[v]||0)+1); return R(Object.entries(g).map(([w,n],i)=>row("手すり "+w,[F(Object.keys(g).length>1?`幅${i+1}`:'幅',w/1000,byV(WD,+w),{note:`図の寸法 ${w}（${n}か所）`}),fh,k,n])),"幅×高さ×0.80"); }
  case "大和新倉/14": return R([row("手すり",[mH('幅'),mV('高さ'),C('塗装係数',0.8,WHY.roofRail)])],"幅×高さ×0.80");
  case "大和新倉/15": return R([row("ボックス",[mH('幅'),mV('高さ'),C('塗装係数',2.9,WHY.door),SIDE()])],"姿図の扉として（片開き2.9）×塗装範囲");
  case "大和新倉/16": { const V=vt(D).map(d=>d.v); const vM=fV('縁の長さ',Math.max(...V));
    return R([row("蓋",[mH('蓋の幅'),vM,2]),row("縁",[vM,fV('縁の高さ',Math.min(...V)),2,4])],"蓋の両面＋縁4辺"); }
  case "大和新倉/18": { const V=Math.max(...vt(D).map(d=>d.v)); return R([row("フェンス・扉",[mH('幅'),fV('高さ',V),k216()])],"見付×2.16"); }
  case "大和新倉/19": return R([row("フェンス",[mH('幅'),mV('高さ'),k216(),0.5])],"見付×2.16×1/2（三角）");
  case "大和新倉/24": {   // 朝霞膝折 49 と同じ形のフェンス（区画が並ぶ）：L-50 の周長×長さ＋扉の FB
    const spD=hz(D).filter(d=>d.v>=1500), sp=spD.length; const dwD=hz(D).find(d=>d.v>=500&&d.v<1000); const VD=vt(D).slice().sort((a,b)=>b.v-a.v); const Hm=VD[0], Hd=VD.find(d=>Hm&&d.v<Hm.v&&d.v>=1000);
    if(!sp||!dwD||!Hm||!Hd) return null;
    const p=MP('L-50×50 の周長',/^L-50×50/);
    const Lt=F('全長',spD.reduce((a,d)=>a+d.v,0)/1000,spD,{note:`区画の幅の和 ${spD.map(d=>d.v).join('＋')}`});
    const cl=it.cell, hpt=Hm.v/(25.4/72*50); const vl=cl?P.filter(p=>p.pts.length===2&&Math.abs(p.x1-p.x0)<0.2&&p.lw<0.7&&p.x0>=cl.x0&&p.x1<=cl.x1&&p.y0>=cl.y0&&p.y1<=cl.y1&&(p.y1-p.y0)>=0.9*hpt).map(p=>p.x0).sort((a,b)=>a-b):[];
    let posts=0; vl.forEach((x,i)=>{ if(i===0||x-vl[i-1]>=4) posts++; });
    if(posts<sp+1) return null;
    const np=CNT('柱の本数',posts,`高さ ${Hm.v} の縦の線（L-50×50 の柱）の数。扉の脇の柱を含む`);
    const fd=mm('扉の幅',dwD), fh=mm('扉の高さ',Hd); const diag=F('扉の斜材の長さ',r2(Math.hypot(dwD.v,Hd.v/2)/1000),[dwD,Hd],{note:`扉の幅 ${dwD.v} と 扉の高さの半分 ${Hd.v/2} の斜辺（上下に1本ずつ）`});
    return R([row("横",[p,Lt,2]),row("縦",[p,mm('高さ',Hm),np]),row("扉 横",[p,fd,2]),row("扉 縦",[p,fh,2]),row("扉 FB-100",[MP('FB-100 の周長',/^FB-100/),fd,1]),row("扉 FB-50 斜め",[MP('FB-50 の周長',/^FB-50/),diag,2])],"L-50の周長×長さ（扉は斜材を含む）"); }
  case "大和新倉/26": {   // 手摺：幅（1,900＋1,100）×左の高さ（1,000＋100）− 右下の欠き（610×段差）。右の上の 1,100 は壁際の手すり（40φ）の高さなので使わない
    const B=hz(D).filter(d=>d.v>=1000).sort((a,b)=>b.y0-a.y0||a.x0-b.x0), yb=B.length?B[0].y0:0, BW=B.filter(d=>Math.abs(d.y0-yb)<2);
    const L=vt(D).filter(d=>d.x0<it.cell.x0+80).sort((a,b)=>b.v-a.v), Rr=vt(D).filter(d=>d.x0>it.cell.x0+200);
    const nt=hz(D).find(d=>d.v<1000&&d.y0<yb-2); if(BW.length<2||L.length<2||!nt) return null;
    const h1=L[0], h2=L.find(d=>d!==h1&&d.v<h1.v); const rH=Rr.filter(d=>d.v<h1.v&&d.v>=500).sort((a,b)=>b.y0-a.y0)[0]; if(!h2||!rH) return null;
    const W=BW.reduce((a,d)=>a+d.v,0), c=railCoef(W);
    const fw=F('幅',W/1000,BW,{note:`図の寸法 ${BW.map(d=>d.v).join('＋')}`}), fh=F('高さ',(h1.v+h2.v)/1000,[h1,h2],{note:`左の寸法 ${h1.v}＋${h2.v}（右の上の ${Rr.map(d=>d.v).sort((a,b)=>b-a)[0]} は壁際の手すりの高さ）`});
    const fs=F('欠きの高さ',(h1.v-rH.v)/1000,[h1,rH],{note:`左の ${h1.v} と右の ${rH.v} の差`}); const cc=C('塗装係数',c,railWhy(c,W));
    return R([row("手摺",[fw,fh,cc]),row("右下の欠き",[mm('欠きの幅',nt),fs,cc,-1])],`（幅×高さ − 欠き）×${c}（鋼製手すり）`); }
  case "大和新倉/25": { const m=it.allText.match(/L-([\d.]+)m/); const fbT=it.allT.filter(t=>/FB30/.test(t.s)); const nfb=fbT.length+1; const L=F('延長',+m[1],it.allT.find(t=>/L-[\d.]+m/.test(t.s)),{note:`図の表記 L-${m[1]}m`});
    const pf=fbT.length?F('FB-30 の周長',0.06,fbT[0],{note:`部材の表記 ${fbT[0].s}：30×2（板の両面）`}):M('FB-30 の周長','m','FB の断面（板の両面の幅）');
    return R([row("エキスパンドメタル",[L,mV('高さ'),M('塗装係数','','エキスパンドメタルの見付面積に当てる係数（塗装係数表にエキスパンドメタルの行が無い）')]),row("FB-30",[pf,L,F('FB の本数',nfb,fbT,{note:`表記 FB30 が ${nfb-1} つ＋笠木1`,unit:'本'})])],"延長×高さ×塗装係数（入れる値）＋FB（本数は表記の数＋笠木1）"); }
  }
  return null;
}

function unitOf(it,P){
  let u; try{ u=unitStage1(it,P); }catch(e){ u={type:"未対応",rows:null,unit:null,how:"読み取りの途中で止まった",ok:false}; }
  if(!u.ok||u.unit==null||RE2.has(it.est+"/"+it.code)){ try{ const r=unitStage2(it,P); if(r) u=r; }catch(e){} }
  if(NOT_CALC.has(it.est+"/"+it.code)) u={type:"未対応",rows:null,unit:null,how:"鉄骨階段の計算の形は用意されていない",ok:false};
  return u;
}

/* ---------- 建具（SD・WD・SG・SS）：鉄部等塗装図の欄から記号・名称・場所・W×H・仕様・塗装範囲と形の手がかりを読む ----------
   公開デモの建具の画面の読み取りと同じ処理（欄の分け方・寸法の選び方・形の決め方・係数） */
const fnum=s=>{ const d=s.replace(/[,\.\s]/g,''); return /^\d+$/.test(d)?+d:null; };
const fpad=(b,p)=>({x0:b.x0-p,y0:b.y0-p,x1:b.x1+p,y1:b.y1+p});
function readFittings(T,P,meta){
  const S=strings(glyphs(P));
  const labels=T.filter(t=>t.s==='記号・型式').sort((a,b)=>a.y0-b.y0);
  const ends=T.filter(t=>t.s==='修繕内容').sort((a,b)=>a.y0-b.y0);
  const rows=labels.map(l=>{const top=l.y0-9, e=ends.find(x=>x.y0>top+20); return {top, bot:e?e.y0+10.5:top+254};});
  const vlines=P.filter(p=>Math.abs(p.x1-p.x0)<0.3&&p.y1-p.y0>40);
  const items=[];
  const codes=T.filter(t=>/^(SD|WD|SG|SS)$/.test(t.s));
  for(const row of rows){
    const rc=codes.map(c=>{ if(c.y0<row.top||c.y0>row.top+8) return null; const n=T.find(t=>Math.abs(t.x0-c.x0)<6&&t.y0-c.y0>4&&t.y0-c.y0<14&&/^\d+$/.test(t.s)); return n?{c,n,code:`${c.s}-${n.s}`}:null; }).filter(Boolean).sort((a,b)=>a.c.x0-b.c.x0);
    const vl=vlines.filter(v=>v.y0<row.top+60&&v.y1>row.bot-40).map(v=>v.x0);
    for(const it of rc){
      const x0=Math.max(...vl.filter(x=>x<=it.c.x0-2),it.c.x0-8), nx=vl.filter(x=>x>it.c.x0+30), x1=nx.length?Math.min(...nx):x0+182;
      const cell={x0,x1,y0:row.top,y1:row.bot};
      const tin=T.filter(t=>inBox(t,cell));
      const head=tin.filter(t=>Math.abs(t.y0-it.c.y0-4)<4&&t.x0>it.c.x1+4&&!/^[\d号棟ヶ所]+$/.test(t.s)).sort((a,b)=>a.x0-b.x0);
      const name=head[0];
      const nx1=name?name.x1:it.c.x1+20;
      const cnt=tin.filter(t=>t.y0<row.top+50&&t.x0>nx1+5&&/^\d+$|号棟$|^ヶ所$/.test(t.s));
      const place=tin.filter(t=>t.y0>it.c.y0+15&&t.y0<it.c.y0+30&&t.x1<(cnt.length?Math.min(...cnt.map(c=>c.x0)):x1)).sort((a,b)=>a.x0-b.x0).map(t=>t.s).join(' ');
      const spec=tin.filter(t=>/^[SW]-/.test(t.s)&&t.y0>row.bot-40)[0];
      const rng=tin.filter(t=>t.s.includes('塗装')&&t.y0>row.bot-30)[0];
      const fig={x0:x0+2,x1:x1-2,y0:row.top+50,y1:(spec?spec.y0:row.bot-30)-2};
      // 寸法：線で描かれた数字と文字の数字。幅は横の寸法の最大、高さは縦の寸法の最大
      const nums=[];
      for(const s of S){ if(!inBox(s,fig)) continue; nums.push({v:s.gl.map(g=>readGlyph(sig(g,s.vert),TPL)).join(''),vert:s.vert,box:s}); }
      for(const t of tin){ if(!inBox(t,fig)) continue; const v=fnum(t.s); if(v!=null&&v>=100) nums.push({v:String(v),vert:t.vert,box:t,s:t.s}); }
      const val=n=>/^\d+$/.test(n.v)?+n.v:-1;
      const hzN=nums.filter(n=>!n.vert&&val(n)>=100).sort((a,b)=>val(b)-val(a)), vtN=nums.filter(n=>n.vert&&val(n)>=100).sort((a,b)=>val(b)-val(a));
      const Wn=hzN[0], Hn=vtN[0];
      const sh=shapeCues(P,fig);
      items.push({...meta, code:it.code, name:name?name.s:'', place, spec:spec?spec.s:'', rng:rng?(rng.s.startsWith('片面')?'片面':rng.s.startsWith('両面')?'両面':rng.s):'',
        W:Wn?val(Wn):null, H:Hn?val(Hn):null, win:sh.win, louver:sh.louver, text:tin.map(t=>t.s).join(' '), cell,
        box:{code:{x0:it.c.x0-3,y0:row.top+1.5,x1:nx1+2,y1:row.top+19},W:Wn&&fpad(Wn.box,1.2),H:Hn&&fpad(Hn.box,1.2),spec:spec&&fpad(spec,1.5),rng:rng&&fpad(rng,1.5)},
        lab:{W:Wn?(Wn.s||Wn.v):'',H:Hn?(Hn.s||Hn.v):'',spec:spec?spec.s:'',rng:rng?rng.s:''} });
    }
  }
  return items;
}
// 姿図の線分から四角を組み立て、扉の中の小さな四角（窓）と横線の束（ガラリ）を数える
function shapeCues(P,fig){
  const seg=[];
  for(const p of P){ if(p.lw<0.3||!inBox(p,fig)) continue; for(let i=0;i<p.pts.length-1;i++){ const [x0,y0]=p.pts[i],[x1,y1]=p.pts[i+1];
    seg.push({x0:Math.min(x0,x1),x1:Math.max(x0,x1),y0:Math.min(y0,y1),y1:Math.max(y0,y1)}); } }
  const H=seg.filter(p=>Math.abs(p.y1-p.y0)<0.15&&p.x1-p.x0>2), V=seg.filter(p=>Math.abs(p.x1-p.x0)<0.15&&p.y1-p.y0>2);
  const T=1.5, hasV=(x,y0,y1)=>V.some(v=>Math.abs(v.x0-x)<T&&v.y0<=y0+T&&v.y1>=y1-T);
  const rects=[];
  for(let i=0;i<H.length;i++) for(let j=0;j<H.length;j++){ const a=H[i],b=H[j]; if(b.y0<=a.y0+2) continue;
    if(Math.abs(a.x0-b.x0)<T&&Math.abs(a.x1-b.x1)<T&&hasV(Math.max(a.x0,b.x0),a.y0,b.y0)&&hasV(Math.min(a.x1,b.x1),a.y0,b.y0)) rects.push({x0:Math.max(a.x0,b.x0),x1:Math.min(a.x1,b.x1),y0:a.y0,y1:b.y0}); }
  const area=r=>(r.x1-r.x0)*(r.y1-r.y0);
  const door=rects.slice().sort((a,b)=>area(b)-area(a))[0];
  if(!door) return {win:0,louver:0};
  const A=area(door);
  const inside=rects.filter(r=>r.x0>door.x0+0.5&&r.x1<door.x1-0.5&&r.y0>door.y0+0.5&&r.y1<door.y1-0.5&&area(r)<A*0.35&&area(r)>A*0.01&&(r.x1-r.x0)>3&&(r.y1-r.y0)>3);
  const win=inside.filter(r=>!inside.some(o=>o!==r&&o.x0<=r.x0&&o.x1>=r.x1&&o.y0<=r.y0&&o.y1>=r.y1&&area(o)>area(r))).length;
  const hl=P.filter(p=>p.pts.length===2&&Math.abs(p.y1-p.y0)<0.15&&p.x1-p.x0>3&&p.x0>=door.x0-0.3&&p.x1<=door.x1+0.3&&p.y0>door.y0+0.5&&p.y0<door.y1-0.5);
  const g={}; hl.forEach(h=>{const k=Math.round(h.x0*2)+':'+Math.round(h.x1*2); g[k]=(g[k]||0)+1;});
  return {win, louver:Math.max(0,...Object.values(g))};
}
// 形 → 塗装係数表（UR様式）の行。row は表の行番号（右の欄は「右の欄」と書く）
const FCOEF={玄関:['玄関プレスドア',3.0,'23行'],片開:['片開きフラッシュドア',2.9,'25行'],額入片開:['額入り片開きフラッシュドア',2.5,'31行'],片開ガラリ:['片開きフラッシュドア（ガラリ付）',null,''],
  親子:['親子開きフラッシュドア',2.7,'3行（右の欄）'],額入親子:['額入親子開きフラッシュドア',2.4,'16行（右の欄）'],両開:['両開きフラッシュドア',2.6,'35行'],額入両開:['額入り両開きフラッシュドア',2.2,'33行'],両開ガラリ:['両開きフラッシュドア（ガラリ付）',3.0,'7行（右の欄）'],
  '3枚開':['3枚開きの扉',null,''],ガラリ:['ガラリ',4.2,'20行（右の欄）'],シャッター:['シャッター',3.7,'35行（右の欄）']};
const FSHAPE={玄関:'片開き（住戸玄関）',片開:'片開き',額入片開:'片開き・窓付き',片開ガラリ:'片開き・ガラリ付',親子:'親子開き',額入親子:'親子開き・窓付き',両開:'両開き',額入両開:'両開き・窓付き',両開ガラリ:'両開き・ガラリ付','3枚開':'3枚開き',ガラリ:'ガラリ',シャッター:'シャッター'};
// 形を決める（名称・場所・姿図の窓とガラリ）。ind は1か所の面積を別に出す形
function judgeFitting(it){
  const n=it.name, t=it.text;
  if(/常開/.test(t)) return {ind:'常開部の枠'};
  if(/格子/.test(n)) return {ind:/窓/.test(n)?'格子窓':'格子扉'};
  if(/PS扉/.test(n)) return {ind:'PS扉のパネル'};
  if(/エキスパンドメタル/.test(t)) return {ind:'エキスパンドメタル'};
  let k;
  if(/シャッター/.test(n)) k='シャッター';
  else if(/ガラリ$/.test(n)&&it.code.startsWith('SG')) k='ガラリ';
  else if(/3枚/.test(n)) k='3枚開';
  else if(/親子/.test(n)) k=it.win?'額入親子':'親子';
  else if(/両開/.test(n)) k=/ガラリ/.test(n)||it.louver>=4?'両開ガラリ':it.win?'額入両開':'両開';
  else { const g=/ガラリ/.test(n)||it.louver>=4; k=(!g&&/^鋼製/.test(n)&&/^住宅(\s*玄関)?$/.test(it.place.trim()))?'玄関':g?'片開ガラリ':it.win?'額入片開':'片開'; }
  return {k, ctype:FCOEF[k][0], coef:FCOEF[k][1], row:FCOEF[k][2], shape:FSHAPE[k]};
}
// 係数表に同じ形の行が無いもの（係数は空。利用者が近い行を確かめて入れる）
const FIT_GUESS={
  片開ガラリ:'塗装係数表に「片開きフラッシュドア（ガラリ付）」の行が無い。片引きフラッシュドア（ガラリ付）、額入り片開きフラッシュドア（ガラリ付）、片開きガラリドアなど、姿図のガラリの大きさに近い行を確かめて、その係数を入れる',
  '3枚開':'塗装係数表に3枚開きの扉の行が無い。扉の分かれ方（片開き＋両開きなど）を姿図で確かめ、当てる行の係数を入れる'
};
// 1か所の面積を別に出す形で、確かめること
const FIT_IND={
  常開部の枠:'欄に「常開」の部分がある扉。開く扉の部分（片面）と、常開の部分の枠の塗装面積を姿図で確かめ、合わせた1か所の面積を入れる',
  格子扉:'格子の扉。塗装係数表に格子扉の行が無い。格子の見付面積（幅×高さ）と当てる係数（階段手すりの手すり子の行など）、枠材の有無を確かめて入れる',
  格子窓:'格子の窓。塗装係数表に格子窓の行が無い。格子の見付面積（幅×高さ）と当てる係数（窓手すりの行など）を確かめて入れる',
  'PS扉のパネル':'PS扉で、扉の両側に固定のパネルがある。扉とパネルそれぞれの幅・高さを姿図で確かめ、扉の係数（両開きフラッシュドアの行など）と片面塗装を当てて入れる',
  エキスパンドメタル:'エキスパンドメタルの扉・ガラリ。塗装係数表にエキスパンドメタルの行が無い。見付面積（幅×高さ）に当てる係数と、片面か両面かを確かめて入れる'
};
const m2s=(x,d)=>{ const s=(+x).toFixed(d); return Math.abs(+s-x)<1e-12?s:String(+(+x).toFixed(4)); };   // 0.8 → 0.80、1.235 → 1.235

/* ---------- 見積項目（区分×仕様） ---------- */
const SPEC_NAME={'S-UE-C-1':'S-UE-C-1塗（4種ケレン・上塗2回）','S-UE-B-1':'S-UE-B-1塗（3種ケレン・上塗2回）','S-LS-2UE-E':'S-LS-2UE-E塗（4種ケレン・中塗1回・上塗1回）','S-LS-2UE-B':'S-LS-2UE-B塗（3種ケレン・下塗1回・中塗1回・上塗1回）','WP-B':'WP-B塗','W-UE-C':'W-UE-C塗（4種ケレン・上塗1回）'};
const SEC_NAME={'建具等専用':'（建具等）専用部','建具等共用':'（建具等）共用部','手摺等専用':'（手摺等）専用部','手摺等共用':'（手摺等）共用部','屋外工作物':'（屋外工作物）'};
// 3つ目が 1 のものは建具（grp:'建具'）。建具等の区分では、同じ仕様の建具と配管を並べる
const ITEMS=[['建具等専用','S-UE-C-1',1],['建具等専用','S-UE-C-1'],['建具等専用','S-UE-B-1',1],['建具等専用','S-UE-B-1'],['建具等専用','W-UE-C',1],
  ['建具等共用','S-UE-C-1',1],['建具等共用','S-UE-B-1',1],['建具等共用','S-LS-2UE-E',1],
  ['手摺等専用','S-UE-C-1'],['手摺等専用','S-UE-B-1'],['手摺等共用','S-UE-C-1'],['手摺等共用','S-UE-B-1'],['手摺等共用','S-LS-2UE-E'],['手摺等共用','S-LS-2UE-B'],['手摺等共用','WP-B'],['屋外工作物','S-LS-2UE-B']];
const itemKey=(sec,spec,fit)=>fit?`${sec} 建具 ${spec}`:(/^建具等/.test(sec)?`${sec} 配管 `:`${sec} `)+spec;
function itemDef(sec,spec,fit){ const pipe=/^建具等/.test(sec);
  if(fit) return {key:itemKey(sec,spec,1),sec:'1.鉄部等塗装工事 '+(SEC_NAME[sec]||sec),name:SPEC_NAME[spec]||spec+'塗',unit:'㎡',kind:'calc',grp:'建具'};
  return {key:itemKey(sec,spec),sec:'1.鉄部等塗装工事 '+(SEC_NAME[sec]||sec),name:`${SPEC_NAME[spec]||spec+'塗'}${pipe?' 配管（建具等と同じ区分）':''}`,unit:'㎡',kind:'calc',grp:'鉄部'}; }

/* ---------- 計算（read と recompute で共通）----------
   model.syms：記号ごとの行（因数は part の key か定数）と、棟ごとのか所数。値は parts の id で引く */
function calc(R,vals){
  vals=vals||{}; const byId={}; for(const p of R.parts) byId[p.id]=p;
  const val=id=>{ if(id in vals&&vals[id]!==''&&vals[id]!=null&&!isNaN(+vals[id])) return +vals[id]; const p=byId[id]; return p&&p.val!=null&&p.val!==''?+p.val:null; };
  const agg={};
  for(const s of R.model.syms) for(const b of s.blds){
    const pid=k=>b+'/'+s.code+' '+s.name+'：'+k;
    const nId=pid('か所数'), n=val(nId);
    let label=`${s.code} ${s.name}`, expr, v, uses=[];
    if(s.fit){   // 建具：W×H×塗装係数×塗装範囲（片面0.5）×か所数。1か所の面積を別に出す形は 1か所の面積×か所数
      label=s.code;
      if(s.input){ const aId=pid('1か所の面積'), a=val(aId); uses=[aId,nId];
        if(a==null){ expr=`1か所の面積が未入力×${f4(n)}か所`; v=null; } else { expr=`${f4(a)}×${f4(n)}か所`; v=r2(r2(a)*n); } }
      else { const ids=['幅','高さ','塗装係数','塗装範囲'].map(pid), [W,H,c,h]=ids.map(val); uses=[...ids,nId];
        const unit=[W,H,c,h].some(x=>x==null)?null:r2(W*H*c*h);
        expr=`${W==null?'—':m2s(W,2)}×${H==null?'—':m2s(H,2)}×${c==null?'—':m2s(c,1)}${h===1?'':'×'+(h==null?'—':f4(h))}×${f4(n)}か所`;
        v=unit==null?null:r2(unit*n); }
      (agg[s.item]=agg[s.item]||{})[b]=agg[s.item][b]||[];
      agg[s.item][b].push({label,expr,val:v,uses});
      continue;
    }
    if(s.input){
      const aId=pid('1か所の面積'), a=val(aId); uses=[aId,nId];
      if(a==null){ expr=`1か所の面積が未入力 ×${f4(n)}か所`; v=null; }
      else { expr=`${f4(a)} ×${f4(n)}か所`; v=r2(r2(a)*n); }
    } else {
      if(s.perB&&!s.perB[b]){ expr=`この棟の延長が無い ×${f4(n)}か所`; v=0; }
      else {
        const one=rs=>rs.map(r=>{ const fv=r.f.map(x=>x.k!=null?val(pid(x.k)):x.c); for(const x of r.f) if(x.k!=null&&!uses.includes(pid(x.k))) uses.push(pid(x.k));
          const miss=fv.some(c=>c==null), rv=miss?null:r2(fv.reduce((a,c)=>a*c,1)); return {t:`${r.label} ${fv.map(c=>c==null?'未入力':c===PI?'3.14':f4(c)).join('×')}＝${miss?'—':f4(rv)}`,v:rv}; });
        const A=one(s.rows), B=s.perB?one(s.perB[b]):[];
        const L=A.concat(B), miss=L.some(r=>r.v==null);
        let unit=null; if(!miss){ unit=r2(A.reduce((a,r)=>a+r.v,0)); if(s.perB) unit=r2(unit+B.reduce((a,r)=>a+r.v,0)); }
        expr=L.length?(L.length===1?L[0].t:`（${L.map(r=>r.t).join('＋')}）＝${miss?'—':f4(unit)}`)+` ×${f4(n)}か所`:'塗装対象外';
        v=L.length?(miss?null:r2(unit*n)):0;
      }
      uses.push(nId);
    }
    (agg[s.item]=agg[s.item]||{})[b]=agg[s.item][b]||[];
    agg[s.item][b].push({label,expr,val:v,uses});
  }
  const defs=ITEMS.map(([sec,spec,fit])=>itemDef(sec,spec,fit));
  for(const s of R.model.syms) if(!defs.some(d=>d.key===s.item)) defs.push(itemDef(s.sec,s.spec,s.fit));
  return defs.filter(d=>agg[d.key]).map(d=>Object.assign({},d,{per:R.blds.filter(b=>agg[d.key][b]).map(b=>{ const rows=agg[d.key][b]; return {bld:b,qty:rows.some(r=>r.val==null)?null:rnd(r2(rows.reduce((a,r)=>a+r.val,0))),rows}; })}));
}

/* ---------- まとめて読む ---------- */
async function read(doc,OPS,progress){
  const prog=progress||(()=>{});
  const N=doc.numPages, PG=[];
  for(let i=1;i<=N;i++){ prog(i-1,N+4,`図面を読んでいます（${i}／${N}ページ）`);
    const page=await doc.getPage(i); const T=await pageTexts(page); PG.push({no:i,page,T,...classify(T)}); }
  const sumPages=PG.filter(p=>p.cat==='住棟集計表'&&p.est), paintPages=PG.filter(p=>p.cat==='鉄部等塗装図'&&p.est);
  const ord=p=>EST_ORDER.indexOf(p.est)*1000+p.no;
  sumPages.sort((a,b)=>ord(a)-ord(b)); paintPages.sort((a,b)=>ord(a)-ord(b));
  // 集計表
  const S=[]; for(const p of sumPages) S.push(...readSummary(p.est,p.no,p.T));
  // 塗装図（線も読む）
  prog(N,N+4,'鉄部等塗装図の線を読んでいます');
  const C=[], PP={};
  for(const p of paintPages){ PP[p.no]=await pagePaths(p.page,OPS); C.push(...readCells(p.est,p.no,p.T,PP[p.no])); }
  prog(N+1,N+4,'記号ごとの寸法を読んでいます');
  // 記号ごとの部品表（建具を除く）
  const items=[];
  for(const s of S){ if(isFitting(s.code)) continue;
    const c=C.find(c=>c.est===s.est&&c.code===s.code)||null;
    const per={}, perT={}; for(const [b,n] of Object.entries(s.per)){ const B=BKEY[s.est][b]; if(B){ per[B]=n; perT[B]=s.perT[b]; } }
    let depth=null;
    if(c&&/消火栓|ボックス/.test(c.name)){ const P=PP[c.page]; const MM=25.4/72*50;
      const Wd=Math.max(0,...dimsOf(c).filter(d=>!d.vert).map(d=>d.v)), wpt=Wd/MM;
      const Hd=Math.max(0,...dimsOf(c).filter(d=>d.vert).map(d=>d.v))/MM;
      const inF=p=>p.x0>=c.fig.x0&&p.x1<=c.fig.x1&&p.y0>=c.fig.y0&&p.y1<=c.fig.y1&&p.lw>=0.5&&p.lw<0.7;
      const seed=P.filter(p=>inF(p)&&Math.abs((p.x1-p.x0)-wpt)<1.5).sort((a,b)=>a.y0-b.y0)[0];
      if(seed){ const grp=P.filter(p=>inF(p)&&p.x0>=seed.x0-1&&p.x1<=seed.x1+1&&p.y0>=seed.y0-15&&p.y1<=seed.y1+15);
        const y0=Math.min(...grp.map(p=>p.y0)), y1=Math.max(...grp.map(p=>p.y1));
        if(y1-y0<0.6*Hd) depth={v:Math.round((y1-y0)*MM/10)*10,pt:+(y1-y0).toFixed(2),box:{x0:seed.x0,y0,x1:seed.x1,y1}}; } }
    items.push({pageT:c?(PG.find(p=>p.no===c.page)||{}).T:null,depth,est:s.est,code:s.code,name:c&&c.name?c.name:s.name,specSum:s.spec,specFig:c?c.spec:"",grp:s.grp,kubun:s.kubun,per,perT,
      page:c?c.page:null,sumPage:s.page,codeT:s.codeT,cell:c?c.cell:null,dims:c?dimsOf(c):[],texts:c?c.texts:[],allText:c?c.all.map(t=>t.s).join(" "):"",allT:c?c.all:[]});
  }
  prog(N+2,N+4,'1か所の塗装面積を組み立てています');
  // 記号ごとの計算と拾い項目
  const parts=[], syms=[], used=new Map();
  const use=(no,cat,dwg,blds)=>{ const e=used.get(no)||{no,cat,dwg,blds:[]}; for(const b of blds) if(!e.blds.includes(b)) e.blds.push(b); used.set(no,e); };
  const pInfo={}; for(const p of PG) pInfo[p.no]=p;
  const BNO={"朝霞膝折 1号棟":"1号棟","朝霞膝折 2号棟":"2号棟","朝霞膝折 3号棟":"3号棟"};
  const perPart={};   // 棟 → parts（棟の順に並べる）
  for(const it of items){
    const u=it.page?unitOf(it,PP[it.page]):{rows:null,unit:null,ok:false};
    const specs=((it.specFig||"").replace(/\s/g,"")||(it.specSum||"").replace(/\s/g,"")).split(/[･・]/), spec=specs[0];
    const blds=BLDS.filter(b=>b in it.per);
    const input=!u.ok||u.unit==null;
    // 棟ごとの見積項目（鶴瀬の屋外工作物の列は「屋外工作物」）
    const groups={}; for(const b of blds){ const sec=b==='鶴瀬 屋外工作物'?'屋外工作物':it.grp+it.kubun; (groups[sec]=groups[sec]||[]).push(b); }
    // 因数 → 拾い項目の key（同じ key で値が違うときは番号を足す）
    const fac={}; const toRef=x=>{ if(typeof x==='number') return {c:x}; let k=x.k, i=2; while(fac[k]&&fac[k].v!==x.v) k=x.k+i++; if(!fac[k]) fac[k]=Object.assign({},x,{k}); return {k}; };
    const mapRows=rs=>rs.map(r=>({label:r.label,f:r.f.map(toRef)}));
    const rows=input?null:mapRows(u.rows);
    // 朝霞膝折 36 フェンス：棟ごとの延長（棟ごとに別の拾い項目。共通の因数は上の fac を使う）
    const perB={}; let hasPerB=false; const perBfac={};
    if(!input&&u.perB){ hasPerB=true;
      for(const b of blds){ const pb=u.perB[BNO[b]]; if(!pb) continue; const fb=perBfac[b]={};
        const ref=x=>{ if(typeof x==='number') return {c:x}; if(fac[x.k]&&fac[x.k].v===x.v) return {k:x.k}; let k=x.k, i=2; while((fac[k]&&fac[k].v!==x.v)||(fb[k]&&fb[k].v!==x.v)) k=x.k+i++; if(!fb[k]) fb[k]=Object.assign({},x,{k}); return {k}; };
        perB[b]=pb.map(r=>({label:r.label,f:r.f.map(ref)})); } }
    for(const [sec,bs] of Object.entries(groups)) syms.push({est:it.est,code:it.code,name:it.name,sec,spec,item:itemKey(sec,spec),blds:bs,rows,perB:hasPerB?perB:null,input,type:u.type});
    // 拾い項目（棟ごと）
    const pref=`${it.code} ${it.name}：`;
    for(const b of blds){
      const L=perPart[b]=perPart[b]||[];
      const add=(k,o)=>L.push({id:b+'/'+pref+k,key:pref+k,bld:b,name:`${it.code} ${it.name} ${k}`,unit:o.unit,val:o.val,how:o.how,src:(o.src||[]).filter(Boolean),note:o.note||'',why:o.why||''});
      const ct=it.perT[b];
      add('か所数',{unit:'か所',val:it.per[b],how:'dim',src:ct?[{page:it.sumPage,box:[ct.x0,ct.y0,ct.x1,ct.y1],label:ct.s}]:[],note:`住棟集計表の「${it.code} ${it.name}」の行`});
      if(input){
        add('1か所の面積',{unit:'㎡',val:null,how:'input',src:it.cell?[{page:it.page,box:[it.cell.x0,it.cell.y0,it.cell.x1,it.cell.y1],label:`${it.code} ${it.name}`}]:[],note:'塗装図の欄（姿図・寸法・仕様）を見て、1か所の塗装面積を計算して入れる',why:INPUT_WHY+'確かめること：'+(INPUT_CHECK[it.est+'/'+it.code]||'塗装図の欄の姿図・寸法・部材の表記')});
      } else {
        for(const x of [...Object.values(fac),...Object.values(perBfac[b]||{})]) add(x.k,{unit:x.unit,val:x.v,how:x.how,src:x.src,note:x.note,why:x.why});
      }
      use(it.sumPage,'住棟集計表',pInfo[it.sumPage].dwg,[b]);
      if(it.page) use(it.page,'鉄部等塗装図',pInfo[it.page].dwg,[b]);
    }
  }
  // 建具（SD・WD・SG・SS）：鉄部等塗装図の欄の W×H・仕様・塗装範囲と、住棟集計表の棟ごとのか所数
  const FI=[]; for(const p of paintPages) FI.push(...readFittings(p.T,PP[p.no],{est:p.est,dwg:p.dwg,page:p.no}));
  FI.sort((a,b)=>EST_ORDER.indexOf(a.est)-EST_ORDER.indexOf(b.est)||a.page-b.page||a.cell.y0-b.cell.y0||a.cell.x0-b.cell.x0);
  const perPartF={};
  for(const it of FI){
    const s=S.find(x=>x.est===it.est&&x.code===it.code); if(!s) continue;
    const per={}, perT={}; for(const [b,n] of Object.entries(s.per)){ const B=BKEY[s.est][b]; if(B){ per[B]=n; perT[B]=s.perT[b]; } }
    const blds=BLDS.filter(b=>b in per); if(!blds.length) continue;
    const j=judgeFitting(it), spec=it.spec||s.spec, sec=s.grp+s.kubun, guess=j.k==='片開ガラリ'||j.k==='3枚開';
    syms.push({fit:true,est:it.est,code:it.code,name:it.name,sec,spec,item:itemKey(sec,spec,1),blds,input:!!j.ind});
    const pref=`${it.code} ${it.name}：`, bx=b=>b?[b.x0,b.y0,b.x1,b.y1]:null;
    const at=(b,label)=>b?[{page:it.page,box:bx(b),label:String(label)}]:[];
    for(const b of blds){
      const L=perPartF[b]=perPartF[b]||[];
      const add=(k,o)=>L.push({id:b+'/'+pref+k,key:pref+k,bld:b,name:`${it.code} ${it.name} ${k}`,unit:o.unit,val:o.val,how:o.how,src:o.src||[],note:o.note||'',why:o.why||''});
      const ct=perT[b];
      add('か所数',{unit:'か所',val:per[b],how:'dim',src:ct?[{page:s.page,box:[ct.x0,ct.y0,ct.x1,ct.y1],label:ct.s}]:[],note:`住棟集計表の「${s.code} ${s.name}」の行`});
      for(const [k,v,bxx,lab] of [['幅',it.W,it.box.W,it.lab.W],['高さ',it.H,it.box.H,it.lab.H]]){
        if(v!=null) add(k,{unit:'m',val:v/1000,how:'dim',src:at(bxx,lab),note:`姿図の${k==='幅'?'横':'縦'}の寸法 ${lab}（内法）`});
        else add(k,{unit:'m',val:null,how:'input',src:at(it.cell,it.code),note:`姿図の${k==='幅'?'横':'縦'}の寸法が読み取れない`,why:INPUT_WHY+`確かめること：鉄部等塗装図の ${it.code} の欄の姿図で、開口の内法の${k}`}); }
      add('仕様',{unit:'',val:spec,how:'dim',src:at(it.box.spec,it.lab.spec),note:s.spec&&s.spec!==it.spec?`鉄部等塗装図の欄の表記 ${it.spec}（住棟集計表の行は ${s.spec}。塗装図の表記を使う）`:`鉄部等塗装図の欄の表記 ${spec}`});
      add('塗装範囲',{unit:'',val:it.rng==='片面'?0.5:1,how:'dim',src:at(it.box.rng,it.lab.rng),note:it.rng==='片面'?'欄の表記「片面塗装」→ ×0.5':`欄の表記「${it.lab.rng||'両面塗装'}」→ ×1`});
      if(j.ind){
        add('1か所の面積',{unit:'㎡',val:null,how:'input',src:at(it.cell,`${it.code} ${it.name}`),note:'鉄部等塗装図の欄（姿図・寸法・仕様）を見て、1か所の塗装面積を計算して入れる',why:INPUT_WHY+'確かめること：'+FIT_IND[j.ind]});
      } else {
        const shape=`形：${j.shape}（名称「${it.name}」${it.place?'・場所「'+it.place+'」':''}${it.win?'・姿図の窓 '+it.win:''}${it.louver>=4?'・姿図のガラリ':''}）`;
        if(guess) add('塗装係数',{unit:'',val:null,how:'input',src:[],note:shape,why:INPUT_WHY+'確かめること：'+FIT_GUESS[j.k]});
        else add('塗装係数',{unit:'',val:j.coef,how:'rule',src:[],note:shape,why:`塗装係数表（UR様式）${j.row} ${j.ctype}「開口内法面積×${j.coef.toFixed(1)}」`});
      }
      use(s.page,'住棟集計表',pInfo[s.page].dwg,[b]);
      use(it.page,'鉄部等塗装図',it.dwg,[b]);
    }
  }
  for(const b of BLDS) if(perPart[b]||perPartF[b]) parts.push(...(perPart[b]||[]),...(perPartF[b]||[]));
  prog(N+3,N+4,'見積数量を計算しています');
  const blds=BLDS.filter(b=>perPart[b]||perPartF[b]);
  const R={title:'R07朝霞膝折他3団地 鉄部等塗装（建具・手摺等・屋外工作物・配管）',blds,pages:[...used.values()].sort((a,b)=>a.no-b.no),parts,items:[],model:{syms}};
  R.items=calc(R,{});
  prog(N+4,N+4,'完了');
  return R;
}

// 拾い項目の値を直したときの計算し直し。vals＝{ 'part の id': 新しい数値 }。返すのは RESULT.items と同じ形
function recompute(R,vals){ return calc(R,vals||{}); }

const K={id:'asaka',label:'朝霞 鉄部塗装',hint:'住棟集計表と鉄部等塗装図（記号ごとの姿図・寸法・仕様）を含む設計図',read,recompute};
root.KINDS=root.KINDS||{}; root.KINDS.asaka=K; if(typeof module!=='undefined'&&module.exports) module.exports=K;
})(typeof self!=='undefined'?self:this);
