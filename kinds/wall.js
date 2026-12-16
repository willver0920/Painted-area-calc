// 江戸川台 外壁修繕その他工事 外壁（住棟9棟）の読み取りと計算。ブラウザ・Node共通。
// 入力は pdf.js の文書オブジェクトだけ。数量そのものは持たない。図面に無い値（手で入れる値）は空で返し、利用者が入れる。
// 数量は図面と公開の表だけで出す（先方の計算書には合わせない）。
(function(root){
'use strict';
const NF=s=>String(s).normalize('NFKC');
const r2=v=>Math.round((v+1e-9)*100)/100;
const L3=v=>Math.round(v*1000)/1000;
const r3=L3;
const row=(...f)=>r2(f.reduce((s,v)=>s*v,1));
const num=s=>+String(s).replace(/,/g,'');
const f=v=>{ if(v==null||isNaN(v)) return '?'; const t=String(+(+v).toFixed(4)); return t; };
const M_PER_PT=0.3528/1000*150; // 1/150（A3=1191×842pt）。1pt＝0.05292m

/* ================= 文字・線の取り出し（ページ左上原点のpt） ================= */
// 文字：x,y は文字の基点、box はページ上の箱
async function pageTexts(page){
  const vp=page.getViewport({scale:1}), tc=await page.getTextContent(), out=[], seen=new Set();
  for(const it of tc.items){
    if(!(it.str||'').trim()) continue;
    const [a,b,c,d,e,g]=it.transform, h=Math.hypot(c,d), L=Math.hypot(a,b)||1, ux=a/L, uy=b/L, w=it.width;
    const pts=[[e,g],[e+ux*w,g+uy*w],[e-uy*h,g+ux*h],[e+ux*w-uy*h,g+uy*w+ux*h]].map(p=>vp.convertToViewportPoint(p[0],p[1]));
    const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]);
    const [x,y]=vp.convertToViewportPoint(e,g);
    const s=NF(it.str).trim(); const k=s+'|'+Math.round(x)+'|'+Math.round(y); if(seen.has(k)) continue; seen.add(k);
    out.push({s,x,y,w,box:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)].map(v=>+v.toFixed(1))});
  }
  return out;
}
// 線：stroke された折れ線を線分にする
async function pageSegs(page,OPS){
  const vp=page.getViewport({scale:1}), ol=await page.getOperatorList(), P=[];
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
      const w=lw*sc(); for(const p of cur) if(p.length>1) P.push({pts:p, lw:w}); cur=[];
    }
    else if(fn===OPS.endPath||fn===OPS.fill||fn===OPS.eoFill) cur=[];
  }
  const out=[]; for(const q of P) for(let i=0;i+1<q.pts.length;i++){ const [x1,y1]=q.pts[i],[x2,y2]=q.pts[i+1]; out.push({x1,y1,x2,y2,lw:q.lw}); }
  return out;
}
function lines(items,tol){ const L=[]; for(const it of [...items].sort((a,b)=>a.y-b.y)){ const l=L.find(l=>Math.abs(l.y-it.y)<tol); if(l) l.a.push(it); else L.push({y:it.y,a:[it]}); } for(const l of L) l.a.sort((a,b)=>a.x-b.x); return L; }
const isDim=s=>/^\d{1,2},\d{3}$|^\d{2,3}$/.test(s);
const dedupX=(a,tol=4)=>{const o=[];for(const z of [...a].sort((p,q)=>p.x-q.x)) if(!o.length||z.x-o[o.length-1].x>tol) o.push(z); return o;};

/* ================= 図枠（図面名称・図面番号・号棟） ================= */
function titleOf(t){
  const name=[...new Set(t.filter(z=>z.y>795&&z.y<815&&z.x>850&&z.x<1000&&!/図面名称/.test(z.s)).map(z=>z.s.replace(/\s/g,'')))].join('');
  const tb=t.filter(z=>z.y>805).map(z=>z.s).join(' ');
  const dz=t.filter(z=>z.y>790&&z.x>1100&&/^[A-Z]{1,2}-\d+$|^共-\d+$/.test(z.s.replace(/\s/g,'')));
  const dwg=dz.length?dz[0].s.replace(/\s/g,''):'';
  const m=tb.match(/\(\s*([\d・~ ]+)号\s*棟\s*\)/);
  // 図面リスト・特記仕様書は図枠の形が違う（最下段に名称と番号が並ぶ）
  let name2=name, dwg2=dwg;
  if(!name){ const low=t.filter(z=>z.y>800).map(z=>z.s); const sp=low.find(s=>/^特記仕様書/.test(s)); if(sp) name2=sp.replace(/\s/g,''); const dn=low.find(s=>/^[A-Z]{1,2}-\d+$|^共-\d+$/.test(s)); if(dn) dwg2=dn; }
  return {name:name2,dwg:dwg2,gkey:m?m[1]:null};
}
const BLD_NAMES=['平面図-1','平面図-2・屋根伏図','立面図','天井伏図','防水案内図'];

/* ================= 手で入れる値（図面に無い値）：拾い項目の input になる。値はファイルに持たない ================= */
// [key, 名前, 単位, 説明]
// 階段室まわりの外壁（W-1）：1階段室あたりの行。文字列は拾い項目の key、数は式の中の面の数
const STAIR_W1=[['袖壁',['袖壁の幅','袖壁の高さ',2]],['袖壁の小口',['階段室まわり 袖壁の小口']],['階段室の庇（上）',['階段室の内法幅','階段室の庇の奥行']],['庇の側面',['階段室まわり 庇の側面']],
 ['手摺壁（外）',['階段室の内法幅','手摺壁（外）の高さ']],['手摺壁（内）',['階段室の内法幅','手摺壁（内）の高さ']],['庇の鼻先',['階段室まわり 庇の鼻先']]];
const S8N=4;   // 外壁-階段床上部の目地の行数（2行目は図面の1階の段）
const S9N=7;   // 外壁-階段床下部の目地の行数（7行目は 階段室の内法幅×2）
const WHY_IN='図面に記載がない値です。現場の条件や別の資料で確かめて入れてください';
const MANUAL=[
 ['足場の長手の足し',  '足場の長手＝外壁の長さ＋この値','m','足場の離れと枠幅の半分を両端に足す長さ'],
 ['足場の妻側の離れ',  '足場の妻側＝妻壁の長さ＋大庇上裏の奥行の足し＋この値','m','両端の足場の離れの合計'],
 ['袖壁まわりの足場',  '階段室の袖壁まわりの足場の折れ（1面）','m','2面×階段室数で使う'],
 ['金網式養生枠の高さ','金網式養生枠の高さ（1段目）','m',''],
 ['廻り込み防止ネット','廻り込み防止ネットの面積','㎡','階段室数に関係なく1棟あたりの面積'],
 ['防護棚の足し',      '養生防護棚＝足場の長さ＋この値','m',''],
 ['内部足場の奥行',    '内部足場（階段室最上階）の奥行','m',''],
 ['整理清掃の引き',    '整理清掃の長さ＝足場の長さ−この値','m',''],
 ['整理清掃の幅',      '整理清掃（足場周辺）の幅','m',''],
 ['サッシ四方の見込み','サッシ四方の見込み','m','開口の周長×この値を全窓に加える'],
 ['手摺鼻先の高さ',    'バルコニー手摺鼻先の高さ','m',''],
 ['大庇立上りの高さ',  '大庇立上りの高さ','m',''],
 ['袖壁の高さ','階段室袖壁の高さ（W-1）','m',''],
 ['階段室まわり 袖壁の小口','階段室まわりの外壁 袖壁の小口（1階段室あたり）','㎡',''],
 ['階段室まわり 庇の側面','階段室まわりの外壁 庇の側面（1階段室あたり）','㎡',''],
 ['階段室まわり 庇の鼻先','階段室まわりの外壁 庇の鼻先（1階段室あたり）','㎡',''],
 ['階段室の庇の奥行','階段室の庇（上）の奥行','m',''],
 ['手摺壁（外）の高さ','階段室の手摺壁（外）の高さ','m',''],
 ['手摺壁（内）の高さ','階段室の手摺壁（内）の高さ','m',''],
 ['窓庇のある階数','窓庇のある階数','階','立面図で、北面の窓に窓庇が付く階の数を確かめる'],
 ['窓庇A','窓庇1か所の面積（A型）','㎡',''],
 ['窓庇X','窓庇1か所の面積（B・C型）','㎡',''],
 ['階段室内壁','階段室内壁（1階段室あたり）','㎡',''],
 ['上裏の奥行','1階バルコニー上裏の奥行','m',''],
 ['上裏の引き','バルコニー上裏の長さ＝外壁の長さ−この値','m',''],
 ['階段室腰壁','1階階段室腰壁（1階段室あたり）','㎡',''],
 ['階段室天井','階段室天井（1階段室あたり）','㎡',''],
 ['天井マンホール','階段室天井のマンホール控除（1棟1か所）','㎡',''],
 ['踊り場床','1階踊り場床（1階段室あたり）','㎡',''],
 ['階段室庇の防水','階段室庇 塗膜防水（1階段室あたり）','㎡',''],
 ['基礎横目地の本数','外壁-基礎の横目地の本数','本',''],
 ['妻面の縦目地の本数','妻面の縦目地の本数（1面あたり）','本','立面図で妻面の縦目地を数えて確かめる'],
 ['階段室内壁の目地','階段室内壁の目地（1階段室あたり）','m',''],
 ['大庇下部の足し','大庇下部の目地で階段室ごとに足す長さ（×2）','m',''],
 ['大庇妻側の接合部','大庇上裏・立上り接合部 妻側','m','両妻の合計'],
 ['大庇北の接合部','大庇上裏・立上り接合部 北（1本）','m',''],
 ['大庇北の接合部の本数','大庇上裏・立上り接合部 北の本数（1棟）','本','天井伏図・防水案内図で接合部を数えて確かめる'],
 ['大庇南の接合部','大庇上裏・立上り接合部 南（1本）','m',''],
 ['南の接合部の本数','大庇・バルコニー接合部 南の本数（1棟の1階分）','本','大庇上裏・バルコニー上裏・1階バルコニーで同じ本数を使う'],
 ['上裏立上りの接合部','バルコニー上裏・立上り接合部（1本）','m',''],
 ['1階の接合部','1階バルコニーの接合部（1本）','m',''],
 ...[1,3,4].map(i=>['階段床上部 '+i+'行目','外壁-階段床上部の目地 '+i+'行目（1階段室あたり）','m','']),
 ...[1,2,3,4,5,6].map(i=>['階段床下部 '+i,'外壁-階段床下部の目地 '+i+'行目（1階段室あたり）','m','']),
 ['階段床下部 7行目の本数','外壁-階段床下部の目地 7行目の本数（階段室の内法幅×この値、1階段室あたり）','本',''],
 ['踊場床と階段の本数','踊場床-階段の目地の本数（1階段室あたり）','本',''],
 ['柱脚の数（1階あたり）','バルコニー支柱の柱脚の数（1棟の1階あたり）','か所','平面詳細図・立面図でバルコニーの支柱を数えて確かめる'],
 ['柱脚の長さ','柱脚1か所のシーリング長さ','m',''],
 ['スリーブ75の径','設備用スリーブ75φの計算に使う径','m','図面の呼び径と違う（外径）'],
 ['スリーブ100の径','設備用スリーブ100φの計算に使う径','m','図面の呼び径と違う（外径）'],
 ['ベントキャップ100φ 1か所の長さ','ベントキャップ100φ 1か所のシーリング長さ','m','図面は呼び径だけで、取り付く部材の外形が無い'],
 ['ベントキャップ150φ 1か所の長さ','ベントキャップ150φ 1か所のシーリング長さ','m','図面は呼び径だけで、取り付く部材の外形が無い'],
 ['床巾木の高さ','バルコニー床 巾木の高さ','m',''],
 ['床立上りの足し','バルコニー床 立上りの長さ＝外壁の長さ＋この値','m',''],
 ['階段室床','階段室床（1階段室あたり）','㎡',''],
 ['妻側のB2がある住戸の数','妻側にもベントキャップ150φがある住戸の数（A型、1棟）','戸','平面詳細図Aは妻側の B2 を描くが、どの住戸に付くかは図面から決まらない'],
 ['防護棚 長手の面数','養生防護棚を掛ける長手の面の数','面','足場計画で、通路や出入口に面して養生防護棚を掛ける長手の面の数を確かめる'],
 ['防護棚 妻側の面数','養生防護棚を掛ける妻側の面の数（東・西）','面','足場計画で、通路や出入口に面して養生防護棚を掛ける妻側の面の数を確かめる'],
];
// 公開の基準が出どころの値（図面に無いが、手で入れる値ではない）
const RULES=[
 ['開口控除の下限','開口を控除する面積の下限（これを超える窓だけ控除）','㎡',0.5,'開口部1か所0.5㎡以下は控除しない','公共建築数量積算基準（国土交通省）仕上：開口部の面積が1か所当たり0.5㎡以下のときは主仕上の欠除はないものとする'],
];

/* ================= 拾い項目から計算できる値（ほかの拾い項目を直すと変わる） ================= */
const DERIVED={
 '外壁の長さ':V=>r3(V('通り芯の長さ')+2*V('妻側の壁の出')),
 '妻壁の長さ':V=>r3(V('通り芯の奥行')+2*V('長手の壁の出')),
 '壁の高さ':V=>r2(V('階数')*V('階高')-V('大庇スラブの厚さ')),
 '南面1階分の高さ':V=>r2(V('階高')-V('バルコニースラブの厚さ')),
 '南の縦目地の高さ':V=>r2(V('階数')*V('縦目地1階分')),
 '階段室の開口':V=>r2(V('階段室の幅')+2*V('長手の壁の出')),
 // 矩計図の大庇・バルコニーの寸法から組み立てる値
 'バルコニーの出':V=>r3(V('大庇の出（北）')+V('大庇の出（南）')-2*V('長手の壁の出')-V('大庇立上りの厚さ')),
 '大庇上裏の足し':V=>r3(2*(V('大庇の出（妻側）')-V('妻側の壁の出'))-V('大庇立上りの厚さ')),
 '大庇立上りの足し':V=>r3(2*(2*(V('大庇の出（妻側）')-V('妻側の壁の出'))+V('大庇の出（北）')+V('大庇の出（南）')-2*V('長手の壁の出'))),
 '大庇上裏の控除の引き':V=>r3(2*(V('妻側の壁の出')-V('長手の壁の出'))),
 '床平部の引き':V=>r3(2*(V('妻側の壁の出')-V('長手の壁の出'))),
 'バルコニー床下部の引き':V=>r3(2*(V('妻側の壁の出')-V('長手の壁の出'))),
 'バルコニー床上部の引き':V=>r3(2*V('妻壁の厚さ')),
 '床巾木の引き':V=>r3(2*V('妻壁の厚さ')),
 '床平部の奥行':V=>r3(V('大庇の出（南）')-V('長手の壁の出')),
 '手摺鼻先の足し':V=>r3(2*(V('大庇の出（南）')-V('妻側の壁の出'))),
 '北面巾木の高さ':V=>r3(V('GL～1FL')-V('大庇スラブの厚さ')),
 '階段室の内法幅':V=>r3(V('階段室の幅')-2*V('長手の壁の出')),
 '袖壁の目地':V=>r3(V('袖壁の幅')+V('長手の壁の出')),
};

/* ================= 見積項目（項目順・項目名） ================= */
// [Qキー, key, 科目, 名称, 単位, kind]
const ITEMS=[
 ['外部足場','外部足場','1.直接仮設','外部足場 手すり先行方式 枠組本足場(600枠) 建枠巾600 H<12m','㎡','calc'],
 ['安全手すり','安全手すり','1.直接仮設','災害防止 枠組本足場用安全手すり 600枠用','㎡','calc'],
 ['金網式養生枠','金網式養生枠','1.直接仮設','災害防止 金網式養生枠','㎡','calc'],
 ['メッシュシート','メッシュシート','1.直接仮設','災害防止 ネット状養生シート張(メッシュシート張り)','㎡','calc'],
 ['廻り込み防止','廻り込み防止','1.直接仮設','災害防止 ネット状養生シート張(メッシュシート張り) 廻り込み防止','㎡','calc'],
 ['防護棚直線','養生防護棚 直線部','1.直接仮設','災害防止 養生防護棚(システム朝顔) 直線部','m','calc'],
 ['防護棚コーナー','養生防護棚 コーナー部','1.直接仮設','災害防止 養生防護棚(システム朝顔) コーナー部','か所','calc'],
 ['内部足場','内部足場','1.直接仮設','内部足場 単管足場+脚立足場 階段室最上階','㎡','calc'],
 ['養生開口部','養生開口部','1.直接仮設','養生開口部 3DK又は3K ビニールフィルム程度','戸','pick'],
 ['整理清掃','整理清掃後片付け','1.直接仮設','整理清掃後片付け 足場周辺','㎡','calc'],
 ['施工数量調査','施工数量調査','1.直接仮設','施工数量調査','㎡','calc'],
 ['欠け100x100','欠け補修 100×100','2.外壁等修繕','モルタル・コンクリート欠け補修 速硬軽量モルタル 100×100×10','か所','pick'],
 ['欠け100x200','欠け補修 100×200','2.外壁等修繕','モルタル・コンクリート欠け補修 速硬軽量モルタル 100×200×10','か所','pick'],
 ['欠け100x300','欠け補修 100×300','2.外壁等修繕','モルタル・コンクリート欠け補修 速硬軽量モルタル 100×300×10','か所','pick'],
 ['欠けW100','欠け補修 W=100','2.外壁等修繕','モルタル・コンクリート欠け補修 速硬軽量モルタル W=100 t=10','m','pick'],
 ['ひび割れUカット','ひび割れ補修','2.外壁等修繕','コンクリートひび割れ補修 Uカット可とう性エポキシ樹脂充填','m','pick'],
 ['W-1','W-1 下地清掃','3.外壁仕上塗材','W-1 下地清掃 高圧洗浄（同数量：仕上塗材塗り）','㎡','calc'],
 ['W-2','W-2 下地清掃','3.外壁仕上塗材','W-2 下地清掃 ブラシ清掃（同数量：仕上塗材塗り）','㎡','calc'],
 ['W-3','W-3 下地清掃','3.外壁仕上塗材','W-3 下地清掃 高圧洗浄（同数量：仕上塗材塗り）','㎡','calc'],
 ['W-4','W-4 下地清掃','3.外壁仕上塗材','W-4 下地清掃 ブラシ清掃（同数量：仕上塗材塗り）','㎡','calc'],
 ['C-1','C-1 下地清掃','3.外壁仕上塗材','C-1 下地清掃 高圧洗浄（同数量：仕上塗材塗り）','㎡','calc'],
 ['C-2','C-2 下地清掃','3.外壁仕上塗材','C-2 下地清掃 ブラシ清掃（同数量：仕上塗材塗り）','㎡','calc'],
 ['F-3','F-3 ポリッシャー清掃','3.外壁仕上塗材','F-3 ポリッシャー清掃（同数量：仕上塗り）','㎡','calc'],
 ['H1H2','H1,H2 EP-G-B塗り','3.外壁仕上塗材','H1,H2 バルコニー隔て板,目隠しパネル EP-G-B塗り','㎡','calc'],
 ['R-1','R-1 階段室庇','5.防水','R-1 階段室庇 屋上架台・庇等塗膜防水 2回目','㎡','calc'],
 ['シーリング撤去','目地シーリング撤去','5.防水','目地シーリング撤去 シーリングのみ撤去','m','calc'],
 ['PU35','シーリング PU-2 35×10','5.防水','シーリング新設 ポリウレタンシーリング PU-2 35×10','m','calc'],
 ['PU30','シーリング PU-2 30×10','5.防水','シーリング新設 ポリウレタンシーリング PU-2 30×10','m','calc'],
 ['PU25','シーリング PU-2 25×10','5.防水','シーリング新設 ポリウレタンシーリング PU-2 25×10','m','calc'],
 ['PU20','シーリング PU-2 20×10','5.防水','シーリング新設 ポリウレタンシーリング PU-2 20×10','m','calc'],
 ['PU10','シーリング PU-2 10×10','5.防水','シーリング新設 ポリウレタンシーリング PU-2 10×10','m','calc'],
 ['柱脚','手摺等柱脚部シーリング','5.防水','手摺等柱脚部シーリング新設','か所','calc'],
 ['設備スリーブ','設備用スリーブ等廻り','5.防水','シーリング新設(設備用スリーブ等廻り) ポリウレタンシーリング PU-2 10×10','m','calc'],
 ['F-1','F-1 バルコニー床防水','6.バルコニー床防水','F-1 バルコニー等床防水塗替(2回目) 平面部,立上り部','㎡','calc'],
 ['ノンスリップ','既存ノンスリップ撤去','7.階段床防水','既存ノンスリップ撤去 L=1,000mm以下','か所','pick'],
 ['F-2','F-2 仕上塗料塗替え','7.階段床防水','仕上塗料塗替え(2回目) 超速硬化ウレタン吹付面 立上り部共','㎡','calc'],
 ['避難ステッカー','バルコニー避難ステッカー','8.部品・その他','バルコニー避難ステッカー 400×150程度','枚','calc'],
 ['階数表示板','階数表示板','8.部品・その他','階数表示板一時取外し再取付','か所','pick'],
 ['室名札','室名札撤去','8.部品・その他','室名札撤去','か所','pick'],
 ['掲示板','掲示板撤去','8.部品・その他','掲示板撤去','か所','pick'],
 ['消火器シール','消火器シール撤去','8.部品・その他','消火器シール撤去 発生材処分共','か所','pick'],
 ['住棟番号','住棟番号撤去','8.部品・その他','住棟番号撤去','か所','calc'],
 ['ドアガード','ドアガード新設','8.部品・その他','ドアガード新設 外開用','か所','pick'],
 ['レバーハンドル','玄関扉レバーハンドル等取替','8.部品・その他','玄関扉レバーハンドル等取替 U9PMK 既存握り玉,開閉調整共','か所','pick'],
];

/* ================= 計算（拾い項目の値 → 見積項目） ================= */
// bp: その棟の parts（key→part）、V: key→値
function computeBld(bld,bp,V){
  const id=k=>bld+'/'+k, has=k=>!!bp[k];
  const Q={};
  // 手で入れる値が空（null）の拾い項目を使う行は、値を空（null）にする
  const R=(label,val,expr,uses)=>({label,expr,val:uses.some(k=>V(k)==null)?null:r2(val),uses:uses.filter(has).map(id)});
  const tot=rows=>rows.some(r=>r.val==null)?null:r2(rows.reduce((s,r)=>s+r.val,0));
  const Lw=V('外壁の長さ'), Dd=V('妻壁の長さ'), H=V('壁の高さ'), hS=V('南面1階分の高さ'), hJ=V('南の縦目地の高さ'), Hs=V('総高');
  const nst=V('階段室の数'), bA=V('A型の間口数'), bX=V('B・C型の間口数'), nb=bA+bX, fl=V('階数'), units=V('戸数'), stW=V('階段室の開口'), gl=V('GL～1FL');
  const uA=bA*fl, uX=bX*fl;
  // --- 仮設
  const aNS=L3(Lw+V('足場の長手の足し')), aEW=L3(Dd+V('バルコニーの出')+V('足場の妻側の離れ')), sode=V('袖壁まわりの足場');
  const uN=['外壁の長さ','足場の長手の足し'], uE=['妻壁の長さ','バルコニーの出','足場の妻側の離れ'], uS=['袖壁まわりの足場','階段室の数'];
  const eN=`(${f(Lw)}＋${f(V('足場の長手の足し'))})`, eE=`(${f(Dd)}＋${f(V('バルコニーの出'))}＋${f(V('足場の妻側の離れ'))})`;
  const ash=(h,eh,uh)=>[R('長手（北・南）',row(aNS,h,1,2),`${eN}×${eh}×2`,[...uN,...uh]),R('階段室の袖壁まわり',row(sode,h,2,nst),`${f(sode)}×${eh}×2×${nst}`,[...uS,...uh]),R('妻側（東・西）',row(aEW,h,1,2),`${eE}×${eh}×2`,[...uE,...uh])];
  Q.外部足場=ash(Hs,f(Hs),['総高']);
  Q.安全手すり=[R('長手（北・南）',row(aNS,1,2),`${eN}×2`,uN),R('階段室の袖壁まわり',row(sode,2,nst),`${f(sode)}×2×${nst}`,uS),R('妻側（東・西）',row(aEW,1,2),`${eE}×2`,uE)];
  const kh=V('金網式養生枠の高さ');
  Q.金網式養生枠=ash(kh,f(kh),['金網式養生枠の高さ']);
  const mh=r2(Hs-kh); Q.メッシュシート=ash(mh,`(${f(Hs)}−${f(kh)})`,['総高','金網式養生枠の高さ']);
  Q.廻り込み防止=[R('廻り込み防止',row(V('廻り込み防止ネット')),f(V('廻り込み防止ネット')),['廻り込み防止ネット'])];
  const bp6=V('防護棚の足し'), bN=L3(aNS+bp6), bE=L3(aEW+bp6), nN=V('防護棚 長手の面数'), nE=V('防護棚 妻側の面数');
  Q.防護棚直線=[]; if(nN!==0) Q.防護棚直線.push(R('長手の面',row(bN,nN),`(${f(Lw)}＋${f(V('足場の長手の足し'))}＋${f(bp6)})×${nN}`,[...uN,'防護棚の足し','防護棚 長手の面数']));
  if(nE!==0) Q.防護棚直線.push(R('妻側の面',row(bE,nE),`(${f(Dd)}＋${f(V('バルコニーの出'))}＋${f(V('足場の妻側の離れ'))}＋${f(bp6)})×${nE}`,[...uE,'防護棚の足し','防護棚 妻側の面数']));
  Q.防護棚コーナー=[R('面と面の角',Math.max(0,nN+nE-1),`${nN}＋${nE}−1`,['防護棚 長手の面数','防護棚 妻側の面数'])];
  const nW=V('階段室の内法幅'), nD=V('内部足場の奥行');
  Q.内部足場=[R('階段室最上階',row(nW,nD,nst),`${f(nW)}×${f(nD)}×${nst}`,['階段室の内法幅','内部足場の奥行','階段室の数'])];
  const sm=V('整理清掃の引き'), sw0=V('整理清掃の幅'), sN=L3(aNS-sm), sE=L3(aEW-sm);
  Q.整理清掃=[R('長手（北・南）',row(sN,sw0,1,2),`(${f(Lw)}＋${f(V('足場の長手の足し'))}−${f(sm)})×${f(sw0)}×2`,[...uN,'整理清掃の引き','整理清掃の幅']),R('階段室の袖壁まわり',row(sode,sw0,2,nst),`${f(sode)}×${f(sw0)}×2×${nst}`,[...uS,'整理清掃の幅']),
    R('妻側（東・西）',row(sE,sw0,1,2),`(${f(Dd)}＋${f(V('バルコニーの出'))}＋${f(V('足場の妻側の離れ'))}−${f(sm)})×${f(sw0)}×2`,[...uE,'整理清掃の引き','整理清掃の幅']),R('階段室（各階）',row(nW,nD,fl,nst),`${f(nW)}×${f(nD)}×${fl}×${nst}`,['階段室の内法幅','内部足場の奥行','階数','階段室の数'])];
  Q.養生開口部=[R('戸数',units,`${units}`,['戸数'])];
  // --- 補修（標準数量表）
  for(const [q,k] of [['欠け100x100','欠け補修 100×100'],['欠け100x200','欠け補修 100×200'],['欠け100x300','欠け補修 100×300'],['欠けW100','欠け補修 W=100'],['ひび割れUカット','ひび割れ補修']]) Q[q]=[R('補修数量表',V(k),f(V(k)),[k])];
  // --- W-1
  const w1=[]; w1.push(R('妻面',row(Dd,H,2),`${f(Dd)}×${f(H)}×2`,['妻壁の長さ','壁の高さ']));
  const ch=has('煙突 妻面の幅');
  if(ch){ w1.push(R('煙突 妻面',row(V('煙突 妻面の幅'),V('煙突 妻面の高さ')),`${f(V('煙突 妻面の幅'))}×${f(V('煙突 妻面の高さ'))}`,['煙突 妻面の幅','煙突 妻面の高さ']));
    if(has('煙突 反対の妻面の幅')) w1.push(R('煙突 反対の妻面',row(V('煙突 反対の妻面の幅'),V('煙突 反対の妻面の高さ')),`${f(V('煙突 反対の妻面の幅'))}×${f(V('煙突 反対の妻面の高さ'))}`,['煙突 反対の妻面の幅','煙突 反対の妻面の高さ'])); }
  w1.push(R('南面（バルコニー側）',row(Lw,hS,1,fl),`${f(Lw)}×${f(hS)}×${fl}`,['外壁の長さ','南面1階分の高さ','階数']));
  // 窓：同じ大きさは合算（A型→B・C型の順）
  const sz={}, order=[];
  for(const t of ['A','X']){ const nU=t==='A'?uA:uX; if(!nU) continue;
    for(let i=1;has(`窓${t}${i}の幅`);i++){ const w=V(`窓${t}${i}の幅`), h=V(`窓${t}${i}の高さ`), k=w+'x'+h;
      if(!sz[k]){ sz[k]={w,h,n:0,uses:[],en:[]}; order.push(k); } sz[k].n+=nU; sz[k].en.push(String(nU)); sz[k].uses.push(`窓${t}${i}の幅`,`窓${t}${i}の高さ`,t==='A'?'A型の間口数':'B・C型の間口数'); } }
  const ded=V('開口控除の下限'), mk=V('サッシ四方の見込み');
  for(const k of order){ const s=sz[k], ne=s.en.length>1?`(${s.en.join('＋')})`:s.en[0], nm=`窓 ${f(s.w)}×${f(s.h)}`;
    if(s.w*s.h>ded) w1.push(R(nm+' 控除',-row(s.w,s.h,1,s.n),`−${f(s.w)}×${f(s.h)}×${ne}`,[...s.uses,'階数','開口控除の下限']));
    w1.push(R(nm+' サッシ四方',row(r2(2*(s.w+s.h)),mk,1,s.n),`2×(${f(s.w)}＋${f(s.h)})×${f(mk)}×${ne}`,[...s.uses,'階数','サッシ四方の見込み'])); }
  const th=V('手摺鼻先の足し'), tH=V('手摺鼻先の高さ');
  w1.push(R('バルコニー手摺鼻先',row(L3(Lw+th),tH,1,fl),`(${f(Lw)}＋${f(th)})×${f(tH)}×${fl}`,['外壁の長さ','手摺鼻先の足し','手摺鼻先の高さ','階数']));
  w1.push(R('北面（階段室側）',row(Lw,H),`${f(Lw)}×${f(H)}`,['外壁の長さ','壁の高さ']));
  w1.push(R('階段室の開口 控除',-row(stW,H,1,nst),`−${f(stW)}×${f(H)}×${nst}`,['階段室の開口','壁の高さ','階段室の数']));
  if(ch){ w1.push(R('煙突 長手面の出',row(V('煙突の出'),H,2),`${f(V('煙突の出'))}×${f(H)}×2`,['煙突の出','壁の高さ']));
    w1.push(R('煙突 長手面の上部',row(V('煙突 長手面上部の幅'),V('煙突 長手面上部の高さ'),2),`${f(V('煙突 長手面上部の幅'))}×${f(V('煙突 長手面上部の高さ'))}×2`,['煙突 長手面上部の幅','煙突 長手面上部の高さ'])); }
  for(const [n,a] of STAIR_W1){ const vs=a.map(x=>typeof x==='string'?V(x):x), ks=a.filter(x=>typeof x==='string');
    const ex=a.map(x=>typeof x==='string'?f(V(x)):f(x)).join('×');
    w1.push(R('階段室まわり '+n,row(...vs,nst),`${ex}×${nst}`,[...ks,'階段室の数'])); }
  const op=V('大庇立上りの足し'), cw=ch?V('煙突 妻面の幅'):0, P_oh=L3(2*(Lw+Dd)+op-cw), oH=V('大庇立上りの高さ');
  w1.push(R('大庇立上り',row(P_oh,oH),`{2×(${f(Lw)}＋${f(Dd)})＋${f(op)}${ch?'−'+f(cw):''}}×${f(oH)}`,['外壁の長さ','妻壁の長さ','大庇立上りの足し','大庇立上りの高さ',...(ch?['煙突 妻面の幅']:[])]));
  const mf=V('窓庇のある階数'), mA=bA*mf, mX=bX*mf, hA=V('窓庇A'), hX=V('窓庇X');
  w1.push(R('窓庇',r2(row(hA,1)*mA+row(hX,1)*mX),mX?`${f(hA)}×${mA}＋${f(hX)}×${mX}`:`${f(hA)}×${mA}`,['窓庇A','窓庇X','A型の間口数','B・C型の間口数','窓庇のある階数'].filter(k=>k!=='窓庇X'||mX).filter(k=>k!=='B・C型の間口数'||mX)));
  Q['W-1']=w1;
  // --- W-2,3,4
  const dw=V('玄関ドアの幅'), dh=V('玄関ドアの高さ');
  Q['W-2']=[R('階段室内壁',row(V('階段室内壁'),nst),`${f(V('階段室内壁'))}×${nst}`,['階段室内壁','階段室の数']),R('玄関ドア 控除',-row(dw,dh,1,units),`−${f(dw)}×${f(dh)}×${units}`,['玄関ドアの幅','玄関ドアの高さ','戸数']),
    R('屋上マンホール立上り',row(V('マンホールの内径'),V('マンホール立上りの高さ'),3.14),`${f(V('マンホールの内径'))}×${f(V('マンホール立上りの高さ'))}×3.14`,['マンホールの内径','マンホール立上りの高さ'])];
  const y1=V('北面巾木の高さ'), sw=V('袖壁の幅'), ura=V('上裏の奥行'), um=V('上裏の引き');
  Q['W-3']=[R('妻面',row(Dd,gl,2),`${f(Dd)}×${f(gl)}×2`,['妻壁の長さ','GL～1FL']),R('北面',row(Lw,y1),`${f(Lw)}×${f(y1)}`,['外壁の長さ','北面巾木の高さ']),R('南面',row(Lw,gl),`${f(Lw)}×${f(gl)}`,['外壁の長さ','GL～1FL']),
    R('階段室の開口 控除',-row(stW,gl,1,nst),`−${f(stW)}×${f(gl)}×${nst}`,['階段室の開口','GL～1FL','階段室の数']),R('階段室袖壁',row(sw,gl,2,nst),`${f(sw)}×${f(gl)}×2×${nst}`,['袖壁の幅','GL～1FL','階段室の数']),
    R('1階バルコニー上裏',row(L3(Lw-um),ura),`(${f(Lw)}−${f(um)})×${f(ura)}`,['外壁の長さ','上裏の引き','上裏の奥行'])];
  Q['W-4']=[R('1階階段室腰壁',row(V('階段室腰壁'),nst),`${f(V('階段室腰壁'))}×${nst}`,['階段室腰壁','階段室の数'])];
  const op2=V('大庇上裏の足し'), dep=V('バルコニーの出'), dm=V('大庇上裏の控除の引き');
  Q['C-1']=[R('バルコニー上裏（2階以上）',row(L3(Lw-um),ura,fl-1),`(${f(Lw)}−${f(um)})×${f(ura)}×${fl-1}`,['外壁の長さ','上裏の引き','上裏の奥行','階数']),
    R('大庇上裏',row(L3(Lw+op2),L3(Dd+dep)),`(${f(Lw)}＋${f(op2)})×(${f(Dd)}＋${f(dep)})`,['外壁の長さ','大庇上裏の足し','妻壁の長さ','バルコニーの出']),
    R('建物部分 控除',-row(L3(Lw-dm),Dd),`−(${f(Lw)}−${f(dm)})×${f(Dd)}`,['外壁の長さ','大庇上裏の控除の引き','妻壁の長さ'])];
  Q['C-2']=[R('階段室天井',row(V('階段室天井'),nst),`${f(V('階段室天井'))}×${nst}`,['階段室天井','階段室の数']),R('マンホール 控除',-V('天井マンホール'),`−${f(V('天井マンホール'))}`,['天井マンホール'])];
  Q['F-3']=[R('1階踊り場床',row(V('踊り場床'),nst),`${f(V('踊り場床'))}×${nst}`,['踊り場床','階段室の数'])];
  const hin=V('隔板避難表示の数');
  const pH=V('隔て板の高さ'), pW1=V('隔て板の幅'), pW2=V('目隠しパネルの幅');
  Q['H1H2']=[R('隔て板',row(row(pW1,pH,2),hin),`${f(pW1)}×${f(pH)}×2×${hin}`,['隔て板の幅','隔て板の高さ','隔板避難表示の数']),R('目隠しパネル',row(row(pW2,pH,2),2*fl),`${f(pW2)}×${f(pH)}×2×2×${fl}`,['目隠しパネルの幅','隔て板の高さ','階数'])];
  Q['R-1']=[R('階段室庇',row(V('階段室庇の防水'),nst),`${f(V('階段室庇の防水'))}×${nst}`,['階段室庇の防水','階段室の数'])];
  // --- シーリング
  const nl=V('基礎横目地の本数'), sj=V('袖壁の目地'), inn=V('階段室内壁の目地');
  const S1=[R('妻面',row(Dd,nl,2),`${f(Dd)}×${nl}×2`,['妻壁の長さ','基礎横目地の本数']),R('長手',row(Lw,nl,1),`${f(Lw)}×${nl}`,['外壁の長さ','基礎横目地の本数']),
    R('階段室の開口 控除',-row(stW,nl,nst),`−${f(stW)}×${nl}×${nst}`,['階段室の開口','基礎横目地の本数','階段室の数']),R('階段室袖壁',row(sj,2,nst),`${f(sj)}×2×${nst}`,['袖壁の目地','階段室の数']),R('階段室内壁',row(inn,1,nst),`${f(inn)}×${nst}`,['階段室内壁の目地','階段室の数'])];
  const nj=V('北面の縦目地の本数'), Nn=nj+2*nst, Ns=nb+1;
  const S2=[R('縦目地 妻面',row(H,V('妻面の縦目地の本数'),2),`${f(H)}×${f(V('妻面の縦目地の本数'))}×2`,['壁の高さ','妻面の縦目地の本数']),R('縦目地 北面',row(H,Nn,1),`${f(H)}×(${nj}＋2×${nst})`,['壁の高さ','北面の縦目地の本数','階段室の数']),R('縦目地 南面',row(hJ,Ns,1),`${f(hJ)}×(${nb}＋1)`,['南の縦目地の高さ','A型の間口数','B・C型の間口数'])];
  const s3a=V('階段室の内法幅'), s3b=V('大庇下部の足し');
  const S3=[R('大庇下部 外周',row(L3(2*(Lw+Dd)),1),`2×(${f(Lw)}＋${f(Dd)})`,['外壁の長さ','妻壁の長さ']),R('大庇下部 階段室 控除',-row(s3a,1,nst),`−${f(s3a)}×${nst}`,['階段室の内法幅','階段室の数']),R('大庇下部 階段室',row(s3b,2,nst),`${f(s3b)}×2×${nst}`,['大庇下部の足し','階段室の数'])];
  const s4=V('バルコニー床上部の引き'), s5=V('バルコニー床下部の引き');
  const S4=[R('バルコニー床上部',row(L3(Lw-s4),fl),`(${f(Lw)}−${f(s4)})×${fl}`,['外壁の長さ','バルコニー床上部の引き','階数'])];
  const S5=[R('バルコニー床下部',row(L3(Lw-s5),fl-1),`(${f(Lw)}−${f(s5)})×${fl-1}`,['外壁の長さ','バルコニー床下部の引き','階数'])];
  // 接合部の本数：天井伏図・防水案内図に本数の記載が無いため、棟ごとに手で入れる
  const N6n=V('大庇北の接合部の本数'), N6s=V('南の接合部の本数');
  const S6=[R('大庇接合部 妻側',row(V('大庇妻側の接合部')),f(V('大庇妻側の接合部')),['大庇妻側の接合部']),R('大庇接合部 北',row(V('大庇北の接合部'),N6n,1),`${f(V('大庇北の接合部'))}×${f(N6n)}`,['大庇北の接合部','大庇北の接合部の本数']),
    R('大庇接合部 南',row(V('大庇南の接合部'),N6s,1),`${f(V('大庇南の接合部'))}×${f(N6s)}`,['大庇南の接合部','南の接合部の本数'])];
  const S7=[R('バルコニー上裏・立上り接合部',row(V('上裏立上りの接合部'),N6s,fl-1),`${f(V('上裏立上りの接合部'))}×${f(N6s)}×${fl-1}`,['上裏立上りの接合部','南の接合部の本数','階数']),
    R('1階バルコニー接合部',row(V('1階の接合部'),N6s,1),`${f(V('1階の接合部'))}×${f(N6s)}`,['1階の接合部','南の接合部の本数'])];
  const S8=Array.from({length:S8N},(_,i)=>{const k='階段床上部 '+(i+1)+'行目', v=V(k); return R('外壁-階段床上部 '+(i+1)+'行目',row(v,nst),`${f(v)}×${nst}`,[k,'階段室の数']);});
  const S9=Array.from({length:S9N},(_,i)=>{ if(i===S9N-1){ const w=V('階段室の内法幅'), k7='階段床下部 '+S9N+'行目の本数', n7=V(k7); return R('外壁-階段床下部 '+(i+1),row(w,n7,nst),`${f(w)}×${f(n7)}×${nst}`,['階段室の内法幅',k7,'階段室の数']); }
    const k='階段床下部 '+(i+1); return R('外壁-階段床下部 '+(i+1),row(V(k),nst),`${f(V(k))}×${nst}`,[k,'階段室の数']);});
  const sw10=V('階段の幅'), n10=V('踊場床と階段の本数');
  const S10=[R('踊場床-階段',row(row(sw10,n10),nst),`${f(sw10)}×${f(n10)}×${nst}`,['階段の幅','踊場床と階段の本数','階段室の数'])];
  // 設備まわり
  const d75=V('スリーブ75の径'), d100=V('スリーブ100の径'), eB2=V('妻側のB2がある住戸の数');
  // ベントキャップ：1か所の長さは手で入れる値。給気・換気スリーブは図面の呼び径×3.14
  const vB1=V('ベントキャップ100φ 1か所の長さ'), vB2=V('ベントキャップ150φ 1か所の長さ'), dB3=V('給気・換気スリーブの径');
  const SE=[];
  const vv=(t,k)=>V(`${t}型 ${k}`);
  const types=[['A',uA,'A型'],['X',uX,'B・C型']].filter(([t])=>has(`${t}型 75φ`));
  const tu=t=>t==='A'?'A型の間口数':'B・C型の間口数';
  for(const [k,lab] of [['75φ','設備用スリーブ75φ'],['100φ','設備用スリーブ100φ'],['B1','ベントキャップ100φ'],['B2','ベントキャップ150φ'],['B2extra',''],['B3','給気・換気スリーブ150φ']]){
    for(const [t,n,tn] of types){
      if(k==='B2extra'){ if(t==='A'&&eB2!==0&&vv('A','B2')>1){ const c=vv('A','B2'); SE.push(R('ベントキャップ150φ 妻側の住戸（A型）',row(vB2,c)*eB2,`${f(vB2)}×${c}×${f(eB2)}`,['A型 B2','ベントキャップ150φ 1か所の長さ','妻側のB2がある住戸の数'])); } continue; }
      if(k!=='75φ'&&k!=='100φ'&&k!=='B3'&&!vv(t,k)) continue;
      const c=vv(t,k), u=[`${t}型 ${k}`,tu(t),'階数'];
      if(k==='75φ') SE.push(R(`${lab}（${tn}）`,row(d75,3.14,c)*n,`${f(d75)}×3.14×${c}×${n}`,[...u,'スリーブ75の径']));
      else if(k==='100φ') SE.push(R(`${lab}（${tn}）`,row(d100,3.14,c)*n,`${f(d100)}×3.14×${c}×${n}`,[...u,'スリーブ100の径']));
      else if(k==='B1') SE.push(R(`${lab}（${tn}）`,row(vB1,c)*n,`${f(vB1)}×${c}×${n}`,[...u,'ベントキャップ100φ 1か所の長さ']));
      else if(k==='B2'){ const ex=t==='A'&&vv('A','B2')>1, m=ex?n-eB2:n; SE.push(R(`${lab}（${tn}）`,row(vB2,1)*m,`${f(vB2)}×${ex&&eB2==null?'?':m}`,[...u,'ベントキャップ150φ 1か所の長さ',...(ex?['妻側のB2がある住戸の数']:[])])); }
      else if(k==='B3') SE.push(R(`${lab}（${tn}）`,row(dB3,3.14,c)*n,`${f(dB3)}×3.14×${c}×${n}`,[...u,'給気・換気スリーブの径']));
    } }
  // 柱脚
  const pb=V('柱脚の数（1階あたり）'), pl=V('柱脚の長さ'), shN=pb*fl, shM=r2(shN*pl);
  const uSh=['柱脚の数（1階あたり）','階数'];
  Q.柱脚=[R('バルコニー支柱',shN,`${f(pb)}×${fl}`,uSh)];
  const sub=(label,rows)=>({label,expr:`${label}の小計`,val:tot(rows),uses:[...new Set(rows.flatMap(r=>r.uses))]});
  Q.シーリング撤去=[sub('外壁-基礎',S1),sub('縦目地',S2),sub('大庇下部',S3),sub('バルコニー床上部',S4),sub('バルコニー床下部',S5),sub('大庇接合部',S6),sub('バルコニー接合部',S7),
    sub('外壁-階段床上部',S8),sub('外壁-階段床下部',S9),sub('踊場床-階段',S10),sub('設備用スリーブ等廻り',SE),
    R('柱脚部',shM,`${pb==null?'?':shN}×${f(pl)}`,[...uSh,'柱脚の長さ'])];
  Q.PU35=S1; Q.PU30=[...S2,...S3,...S4,...S6,...S7]; Q.PU25=S9; Q.PU20=S8; Q.PU10=[...S5,...S10]; Q.設備スリーブ=SE;
  const a1=V('床平部の引き'),a2=V('床平部の奥行'),b1=V('床巾木の引き'),b2=V('床巾木の高さ'),c1=V('床立上りの足し'),c2=V('床立上りの高さ');
  Q['F-1']=[R('平部',row(L3(Lw-a1),a2,fl),`(${f(Lw)}−${f(a1)})×${f(a2)}×${fl}`,['外壁の長さ','床平部の引き','床平部の奥行','階数']),R('巾木',row(L3(Lw-b1),b2,fl),`(${f(Lw)}−${f(b1)})×${f(b2)}×${fl}`,['外壁の長さ','床巾木の引き','床巾木の高さ','階数']),
    R('立上り',row(L3(Lw+c1),c2,fl),`(${f(Lw)}＋${f(c1)})×${f(c2)}×${fl}`,['外壁の長さ','床立上りの足し','床立上りの高さ','階数'])];
  Q.ノンスリップ=[R('取替・新設等数量表',V('既存ノンスリップの数'),f(V('既存ノンスリップの数')),['既存ノンスリップの数'])];
  Q['F-2']=[R('階段室床',row(V('階段室床'),nst),`${f(V('階段室床'))}×${nst}`,['階段室床','階段室の数'])];
  const stk=V('避難ステッカーの枚数'); Q.避難ステッカー=[R('隔板1か所あたりの枚数×隔板の数',stk*hin,`${f(stk)}×${hin}`,['避難ステッカーの枚数','隔板避難表示の数'])];
  const pk=(q,k)=>{Q[q]=[R('数量表',V(k),f(V(k)),[k])];};
  pk('階数表示板','階数表示の数'); pk('室名札','室名札の数'); pk('掲示板','掲示板の数'); pk('消火器シール','消火器シールの数');
  const jn=V('住棟番号 1表示あたりの数'); Q.住棟番号=[R('住棟番号表示',jn*V('住棟番号表示の数'),`${f(jn)}×${f(V('住棟番号表示の数'))}`,['住棟番号 1表示あたりの数','住棟番号表示の数'])];
  pk('レバーハンドル','レバーハンドルの数'); pk('ドアガード','ドアガードの数');
  // 施工数量調査＝W-1＋W-2＋C-1＋C-2
  const sumOf=q=>tot(Q[q]);
  Q.施工数量調査=['W-1','W-2','C-1','C-2'].map(q=>({label:q,expr:`${q}の数量`,val:sumOf(q),uses:[...new Set(Q[q].flatMap(r=>r.uses))]}));
  return Q;
}

// RESULT と直した値から見積項目を作る
function recompute(RESULT,vals){
  vals=vals||{};
  const byB={}; for(const p of RESULT.parts) (byB[p.bld]=byB[p.bld]||{})[p.key]=p;
  const per={};
  for(const b of RESULT.blds){ const bp=byB[b]||{}, cache={};
    const V=k=>{ if(k in cache) return cache[k]; const idk=b+'/'+k; let v;
      if(Object.prototype.hasOwnProperty.call(vals,idk)&&vals[idk]!=null&&vals[idk]!=='') v=+vals[idk];
      else if(DERIVED[k]) v=DERIVED[k](V);
      else if(bp[k]) v=bp[k].val;
      else v=0;
      return cache[k]=v; };
    per[b]=computeBld(b,bp,V); }
  return ITEMS.map(([q,key,sec,name,unit,kind])=>({key,sec,name,unit,kind,
    per:RESULT.blds.map(b=>{ const rows=per[b][q]; return {bld:b,qty:rows.some(r=>r.val==null)?null:r2(rows.reduce((s,r)=>s+r.val,0)),rows}; })}));
}

/* ================= 読み取り ================= */
async function read(doc,OPS,progress){
  const prog=(a,b,s)=>{ try{ progress&&progress(a,b,s); }catch(e){} };
  const N=doc.numPages, T={}, TT={};
  for(let p=1;p<=N;p++){ prog(p-1,N+6,`文字を読んでいます（${p}/${N}ページ）`); const pg=await doc.getPage(p); T[p]=await pageTexts(pg); TT[p]=titleOf(T[p]); }
  const find=fn=>{ for(let p=1;p<=N;p++) if(fn(T[p],TT[p],p)) return p; return null; };
  const has=(t,re)=>t.some(z=>re.test(z.s));
  const box=z=>z?z.box:null;
  const usedPages=[]; const usePage=(no,cat,blds)=>{ if(!no) return; const u=usedPages.find(x=>x.no===no); if(u){ for(const b of blds||[]) if(!u.blds.includes(b)) u.blds.push(b); return; } usedPages.push({no,cat,dwg:TT[no].dwg,blds:[...(blds||[])]}); };
  // 1) 対象表（棟・戸数・階数）：「号棟」と「PC造n階建」が並ぶ行が多いページ
  const pTarget=find(t=>lines(t,2).filter(l=>l.a.some(z=>/^\d号棟$/.test(z.s))&&l.a.some(z=>/PC造\d階建/.test(z.s))).length>=3);
  const BL={}, blds=[];
  for(const l of lines(T[pTarget]||[],2)){ const a=l.a, b=a.find(z=>/^\d号棟$/.test(z.s)); if(!b) continue;
    const fl=a.find(z=>/PC造(\d)階建/.test(z.s)), n=a.find(z=>/^\d+$/.test(z.s)&&z.x>195&&z.x<225); if(!fl||!n) continue;
    const id=b.s.replace('号棟',''); BL[id]={units:+n.s,floors:+fl.s.match(/(\d)階建/)[1],bU:n,bF:fl,type:a.find(z=>/^トク/.test(z.s))}; blds.push(id); }
  // 2) 棟ごとの図面群（図枠の「( 2・3号 棟 )」）。号棟の無いページは図面番号が続く前のページと同じ群
  const groups=[]; let last=null;
  for(let p=1;p<=N;p++){ const tt=TT[p]; if(!BLD_NAMES.includes(tt.name)||!/^A-/.test(tt.dwg)){ last=null; continue; }
    let gk=tt.gkey; if(!gk&&last) gk=last; if(!gk) continue; last=gk;
    const s=gk.replace(/\s+/g,' ').trim(); let ids=[];
    if(/・/.test(s)) ids=s.split('・'); else if(/[~ ]/.test(s)){ const [a,b]=s.split(/[~ ]+/).map(Number); for(let i=a;i<=b;i++) ids.push(String(i)); } else ids=[s];
    let g=groups.find(g=>g.key===s); if(!g){ g={key:s,ids,pages:{}}; groups.push(g); } g.pages[tt.name]=p; }
  // 3) 平面図-1：通り芯の総長・短手、階段室（2,250）、住戸の間口（5,600＝A型、6,725＝B・C型）
  for(const g of groups){ const p=g.pages['平面図-1'], t=T[p];
    const row50=t.filter(z=>Math.abs(z.y-50)<4&&isDim(z.s)), st=dedupX(row50.filter(z=>z.s==='2,250'));
    const bays=dedupX(t.filter(z=>z.y>370&&z.y<382&&isDim(z.s)));
    const tot=t.filter(z=>z.y>382&&z.y<395&&/^\d{2},\d{3}$/.test(z.s)), sh=t.filter(z=>/^\d{2},\d{3}$/.test(z.s)&&z.x<200&&z.y>200&&z.y<260);
    const mx=a=>a.reduce((b,z)=>!b||num(z.s)>num(b.s)?z:b,null);
    const tz=mx(tot), sz=mx(sh);
    g.grid={long:num(tz.s)/1000,short:num(sz.s)/1000,stairs:st.length,bayA:bays.filter(z=>z.s==='5,600'),bayX:bays.filter(z=>z.s==='6,725'),tz,sz,st,page:p}; }
  prog(N,N+6,'矩計図・平面詳細図を読んでいます');
  // 4) 矩計図：階高・GL～1FL・総高・壁の出・スラブ・縦目地
  const pKana=find((t,tt)=>tt.name==='矩計図');
  const kt=T[pKana]||[], kv=(s,v)=>{ const z=kt.find(z=>z.s===s); return z?{v,z}:{v:null,z:null}; };
  const KANA={floorH:kv('2,600',2.6),gl:kv('750',0.75),total:kv('8,550',8.55),endOff:kv('105',0.105),sideOff:kv('75',0.075),slab:kv('120',0.12),balSlab:kv('170',0.17),jointH:kv('2,480',2.48)};
  // 大庇・バルコニー：上の寸法列（通り芯から先端まで）と、妻壁の厚さ・床立上り
  const kpick=(t,re,fn)=>(t||[]).filter(z=>re.test(z.s)&&(!fn||fn(z))).sort((p,q)=>p.y-q.y)[0]||null;
  const k1125=kpick(kt,/^1,125$/), k500=kpick(kt,/^500$/), k235=kpick(kt,/^235$/);
  const k100=k1125?kt.filter(z=>z.s==='100'&&z.y<k1125.y+40).sort((p,q)=>Math.abs(p.x-k1125.x)-Math.abs(q.x-k1125.x))[0]||null:null;
  const KANA2={eaveS:k1125,eaveN:k500,eaveE:k235,upW:k100,endW:kpick(kt,/^180$/),balUp:kpick(kt,/^130$/,z=>z.x>900)};
  const mm=z=>z?num(z.s.replace(/^.*=/,'').replace(/[()]/g,''))/1000:null;
  // 階段詳細図：袖壁の幅（3階平面の 1,130）、階段の幅（1,000）、屋上マンホール（550・530）、1階の段（250×3=750）
  const pStair=find((t,tt)=>tt.name==='階段詳細図'); const st37=T[pStair]||[];
  const STD={sode:kpick(st37,/^1,130$/), flight:kpick(st37,/^1,000$/,z=>z.x>230&&z.x<260), mhD:kpick(st37,/^550$/,z=>z.x>900), mhH:kpick(st37,/^530$/,z=>z.x>900), step1:kpick(st37,/^250×3=750$/,z=>z.x>800)};
  // 隔て板・目隠しパネルの姿図（「( )内は H2 寸法」）
  const pPanel=find(t=>has(t,/^\(830\)$/)&&has(t,/^隔て板$/)); const pt38=T[pPanel]||[];
  const PNL={w1:kpick(pt38,/^810$/), w2:kpick(pt38,/^\(830\)$/), h:kpick(pt38,/^1,800$/), stk:kpick(pt38,/^避難表示ステッカー\((\d+)枚\/ヶ所\)$/)};
  // 5) 平面詳細図 A/B/C：対象号棟、窓（(H=…) と上の幅）、スリーブ・ベントの記号
  const TYPES={};
  for(let p=1;p<=N;p++){ if(!/^平面詳細図\(.タイプ\)$/.test(TT[p].name)) continue; const t=T[p];
    const tz=t.find(z=>/平面詳細図\((.)タイプ\)/.test(z.s)); if(!tz) continue; const ttl=tz.s.match(/\((.)タイプ/)[1];
    const ids=[]; for(const z of t.filter(z=>z.x>1080&&z.y>695&&/号棟/.test(z.s))){ const m=z.s.match(/(\d)~(\d)号棟/); if(m){for(let i=+m[1];i<=+m[2];i++) ids.push(String(i));} else ids.push(z.s.replace('号棟','')); }
    const wins=[]; for(const h of t.filter(z=>/^\(H=([\d,]+)\)$/.test(z.s))){ const H=num(h.s.match(/H=([\d,]+)/)[1])/1000;
      const c=t.filter(z=>/^[\d,]+$/.test(z.s)&&z.y<h.y&&h.y-z.y<12&&Math.abs(z.x-h.x)<16).sort((a,b)=>(h.y-a.y)-(h.y-b.y))[0];
      if(c) wins.push({w:num(c.s)/1000,h:H,bw:c,bh:h}); }
    const cnt=re=>{ const a=t.filter(z=>re.test(z.s)); return {n:a.reduce((s,z)=>s+(/上下/.test(z.s)?2:1),0),src:a}; };
    TYPES[ttl]={page:p,ids,wins,S2:cnt(/^設備(機器)?用スリーブ75φ/),S3:cnt(/^設備用スリーブ100φ/),B1:cnt(/^ベントキャップ100φ/),B2:cnt(/^ベントキャップ150φ/),B3:cnt(/^(給気|換気)スリーブ150φ/)}; }
  // 6) 立面図のベクター線：煙突（縮尺で計る）と北面の縦目地
  let gi=0;
  for(const g of groups){ gi++; prog(N+gi,N+6,`立面図の線を読んでいます（${g.key}号棟）`);
    const p=g.pages['立面図']; const S=await pageSegs(await doc.getPage(p),OPS);
    g.chimney=chimney(S); g.nj=northJoints(S,g.grid.long); }
  // 7) 表：外壁等補修標準数量表、取替・新設等数量表、階数表示等の数量表（列は見出しの位置で取る）
  const p10=find(t=>has(t,/^外壁等補修標準数量表$/)), p11=find(t=>has(t,/^取替・新設等数量表$/));
  const p40=find(t=>has(t,/^住棟番号表示$/)&&has(t,/^「消火器」シール$/));
  const tableRows=(p,xb)=>{ const R={}; if(!p) return R; for(const l of lines(T[p],2)){ const b=l.a.find(z=>/^\d号棟$/.test(z.s)&&z.x<xb); if(!b) continue; R[b.s.replace('号棟','')]=l.a; } return R; };
  // 見出しは表の範囲（最初の「n号棟」の行より上60pt以内、号棟の列より右）から探す
  const head=(p,re,xb)=>{ if(!p) return null; const rows=T[p].filter(z=>/^\d号棟$/.test(z.s)&&z.x<(xb||100)); if(!rows.length) return null;
    const x0=Math.min(...rows.map(z=>z.x)), y0=Math.min(...rows.map(z=>z.y)); return T[p].find(z=>re.test(z.s)&&z.x>x0&&z.y<y0&&z.y>y0-60)||null; };
  const pick=(a,x,tol=10)=>{ if(x==null) return null; const z=(a||[]).find(z=>/^\d+$/.test(z.s)&&Math.abs(z.x-x)<tol); return z?{v:+z.s,z}:null; };
  const T10=tableRows(p10,100), T11=tableRows(p11,100), T40=tableRows(p40,800);
  const hx=(p,re)=>{ const z=head(p,re,100); return z?z.x:null; }, hc=(p,re)=>{ const z=head(p,re,800); return z?z.x+z.w/2:null; };
  const C10={k100:hx(p10,/^100x100$/),k200:hx(p10,/^100x200$/),k300:hx(p10,/^100x300$/),kW:hx(p10,/^W=100、$/),crack:hx(p10,/^Uカット$/)};
  const C11={nsR:hx(p11,/^既存ノンスリップ※2$/),hinan:hx(p11,/^隔板$/),lever:hx(p11,/^レバー$/),guard:hx(p11,/^ドアガード$/)};
  const C40={keiji:hc(p40,/^掲示板$/),shitsu:hc(p40,/^室名札$/),shoka:hc(p40,/^「消火器」シール$/),kaisu:hc(p40,/^階数表示$/),jutou:hc(p40,/^住棟番号表示$/)};
  prog(N+5,N+6,'拾い項目をまとめています');

  /* ---- 拾い項目 ---- */
  const parts=[];
  const add=(b,key,name,unit,val,how,page,boxes,note,why)=>{ parts.push({id:b+'/'+key,key,bld:b,name,unit,val,how,
    src:(page&&boxes?[].concat(boxes).filter(Boolean).map(z=>({page,box:z.box||z,label:z.s||''})):[]),note:note||'',why:why||''}); };
  const addS=(b,key,name,unit,val,how,src,note,why)=>{ parts.push({id:b+'/'+key,key,bld:b,name,unit,val,how,src:src.filter(x=>x&&x.z).map(x=>({page:x.p,box:x.z.box,label:x.z.s})),note:note||'',why:why||''}); };
  const bName=b=>b+'号棟';
  for(const b of blds){ const g=groups.find(g=>g.ids.includes(b)); if(!g) continue; const B=BL[b], gr=g.grid, kp=g.pages['平面図-1'];
    const tyE=Object.entries(TYPES).find(([k,v])=>k!=='A'&&v.ids.includes(b)); const XT=gr.bayX.length&&tyE?tyE:null;
    usePage(pTarget,'特記仕様書',[bName(b)]); usePage(kp,'平面図',[bName(b)]); usePage(g.pages['立面図'],'立面図',[bName(b)]);
    // 平面図
    add(b,'通り芯の長さ','通り芯の長さ（長手）','m',gr.long,'dim',kp,[gr.tz],`平面図-1 の総長 ${gr.tz.s}`);
    add(b,'通り芯の奥行','通り芯の長さ（妻側）','m',gr.short,'dim',kp,[gr.sz],`平面図-1 の左の寸法 ${gr.sz.s}`);
    add(b,'階段室の数','階段室の数','か所',gr.stairs,'dim',kp,gr.st,`上の寸法列の「2,250」の数`);
    add(b,'階段室の幅','階段室の幅','m',2.25,'dim',kp,gr.st.slice(0,1),'上の寸法列の「2,250」');
    add(b,'A型の間口数','A型住戸の間口数','間口',gr.bayA.length,'dim',kp,gr.bayA,'下の寸法列の「5,600」の数');
    add(b,'B・C型の間口数',(XT?XT[0]+'型':'B・C型')+'住戸の間口数','間口',gr.bayX.length,'dim',kp,gr.bayX,'下の寸法列の「6,725」の数');
    // 対象表
    add(b,'戸数','戸数','戸',B.units,'other',pTarget,[B.bU],'特記仕様書の対象主要工事一覧表');
    add(b,'階数','階数','階',B.floors,'other',pTarget,[B.bF],`「${B.bF.s}」`);
    // 矩計図
    usePage(pKana,'矩計図',[bName(b)]);
    for(const [k,key,name] of [['floorH','階高','階高'],['gl','GL～1FL','GL～1FL の高さ'],['total','総高','総高（GL～屋上）'],['endOff','妻側の壁の出','妻側の壁の出（通り芯から）'],['sideOff','長手の壁の出','長手の壁の出（通り芯から）'],['slab','大庇スラブの厚さ','大庇スラブの厚さ'],['balSlab','バルコニースラブの厚さ','バルコニースラブの厚さ'],['jointH','縦目地1階分','南面の縦目地 1階分の長さ']])
      add(b,key,name,'m',KANA[k].v,'other',pKana,[KANA[k].z],'矩計図の寸法');
    // 組み立てた値（DERIVED と同じ式）
    const tmp={}; const Vt=k=>k in tmp?tmp[k]:(tmp[k]=DERIVED[k]?DERIVED[k](Vt):(parts.find(p=>p.id===b+'/'+k)||{}).val);
    const kz=k=>KANA[k].z;
    add(b,'外壁の長さ','外壁の長さ（長手）','m',Vt('外壁の長さ'),'dim',kp,[gr.tz],`通り芯 ${gr.tz.s}＋${kz('endOff')?kz('endOff').s:'105'}×2（矩計図の壁の出）`);
    add(b,'妻壁の長さ','妻壁の長さ','m',Vt('妻壁の長さ'),'dim',kp,[gr.sz],`通り芯 ${gr.sz.s}＋75×2（矩計図の壁の出）`);
    add(b,'壁の高さ','壁の高さ','m',Vt('壁の高さ'),'other',pKana,[kz('floorH'),kz('slab')],`階高 2.6×階数 ${B.floors}−大庇スラブ 0.12`);
    add(b,'南面1階分の高さ','南面1階分の壁の高さ','m',Vt('南面1階分の高さ'),'other',pKana,[kz('floorH'),kz('balSlab')],'階高 2.6−バルコニースラブ 0.17');
    add(b,'南の縦目地の高さ','南面の縦目地の長さ','m',Vt('南の縦目地の高さ'),'other',pKana,[kz('jointH')],`2.48×階数 ${B.floors}`);
    add(b,'階段室の開口','階段室の開口の幅','m',Vt('階段室の開口'),'dim',kp,gr.st.slice(0,1),'平面図の 2,250＋75×2（矩計図の壁の出）');
    // 矩計図：大庇・バルコニーの出、妻壁の厚さ、床立上り
    const K=(z)=>({p:pKana,z}), kS=K(kz('sideOff')), kE=K(kz('endOff'));
    addS(b,'大庇の出（北）','大庇の出（北、通り芯から先端まで）','m',mm(KANA2.eaveN),'other',[K(KANA2.eaveN)],'矩計図の上の寸法');
    addS(b,'大庇の出（南）','大庇・バルコニーの出（南、通り芯から先端まで）','m',mm(KANA2.eaveS),'other',[K(KANA2.eaveS)],'矩計図の上の寸法');
    addS(b,'大庇の出（妻側）','大庇の出（妻側、通り芯から先端まで）','m',mm(KANA2.eaveE),'other',[K(KANA2.eaveE)],'矩計図（妻側バリエーション）の上の寸法');
    addS(b,'大庇立上りの厚さ','大庇立上りの厚さ','m',mm(KANA2.upW),'other',[K(KANA2.upW)],'矩計図の上の寸法');
    addS(b,'妻壁の厚さ','妻壁の厚さ','m',mm(KANA2.endW),'other',[K(KANA2.endW)],'矩計図（妻側バリエーション）の 105＋75');
    addS(b,'床立上りの高さ','バルコニー床 立上りの高さ','m',mm(KANA2.balUp),'other',[K(KANA2.balUp)],'矩計図のバルコニー先端の寸法');
    const eN=K(KANA2.eaveN), eS=K(KANA2.eaveS), eE=K(KANA2.eaveE), uW=K(KANA2.upW);
    addS(b,'バルコニーの出','大庇上裏の奥行の足し（妻壁の長さ＋この値）','m',Vt('バルコニーの出'),'other',[eN,eS,kS,uW],'大庇の出 500＋1,125−壁の出 75×2−立上りの厚さ 100（立上りの中心まで）');
    addS(b,'大庇上裏の足し','大庇上裏の長さの足し（外壁の長さ＋この値）','m',Vt('大庇上裏の足し'),'other',[eE,kE,uW],'(妻側の出 235−壁の出 105)×2−立上りの厚さ 100');
    addS(b,'大庇立上りの足し','大庇立上りの周長の足し（2×(長手＋妻)＋この値）','m',Vt('大庇立上りの足し'),'other',[eE,kE,eN,eS,kS],'大庇の先端の外周：2×{(235−105)×2＋500＋1,125−75×2}。煙突のある棟は煙突の奥行きを引く');
    for(const [key,name] of [['大庇上裏の控除の引き','大庇上裏から控除する長さの引き（外壁の長さ−この値）'],['床平部の引き','バルコニー床 平部の長さの引き（外壁の長さ−この値）'],['バルコニー床下部の引き','バルコニー床下部の目地の引き（外壁の長さ−この値）']])
      addS(b,key,name,'m',Vt(key),'other',[kE,kS],'(妻側の壁の出 105−長手の壁の出 75)×2（通り芯＋75×2 の長さにする）');
    for(const [key,name] of [['バルコニー床上部の引き','バルコニー床上部の目地の引き（外壁の長さ−この値）'],['床巾木の引き','バルコニー床 巾木の長さの引き（外壁の長さ−この値）']])
      addS(b,key,name,'m',Vt(key),'other',[K(KANA2.endW)],'妻壁の厚さ 180×2（両妻壁の内側まで）');
    addS(b,'床平部の奥行','バルコニー床 平部の奥行','m',Vt('床平部の奥行'),'other',[eS,kS],'バルコニーの出 1,125−壁の出 75');
    addS(b,'手摺鼻先の足し','バルコニー手摺鼻先の長さの足し（外壁の長さ＋この値）','m',Vt('手摺鼻先の足し'),'other',[eS,kE],'(バルコニーの出 1,125−妻側の壁の出 105)×2（両妻への折返し）');
    addS(b,'北面巾木の高さ','外壁巾木 北面の高さ','m',Vt('北面巾木の高さ'),'other',[K(kz('gl')),K(kz('slab'))],'GL～1FL 750−スラブ 120');
    // 階段詳細図・平面図：階段室の内法、袖壁、階段の幅、屋上マンホール
    usePage(pStair,'階段詳細図',[bName(b)]);
    const P=(z)=>({p:pStair,z});
    addS(b,'階段室の内法幅','階段室の内法幅','m',Vt('階段室の内法幅'),'dim',[{p:kp,z:gr.st[0]},kS],'平面図の 2,250−75×2（矩計図の壁の出）。内部足場の幅・階段室の庇と手摺壁・大庇下部の目地に使う');
    addS(b,'袖壁の幅','階段室袖壁の幅','m',mm(STD.sode),'other',[P(STD.sode)],'階段詳細図（3階平面）の 1,130');
    addS(b,'袖壁の目地','階段室袖壁の目地（1面）','m',Vt('袖壁の目地'),'other',[P(STD.sode),kS],'袖壁 1,130＋壁の出 75。×2面×階段室数');
    addS(b,'階段の幅','階段の幅','m',mm(STD.flight),'other',[P(STD.flight)],'階段詳細図（2階平面）の 1,000');
    addS(b,'階段床上部 2行目','外壁-階段床上部の目地 2行目（1階段室あたり、1階の段）','m',mm(STD.step1),'other',[P(STD.step1)],'階段詳細図（断面）の 1階の段 250×3=750');
    addS(b,'マンホールの内径','屋上マンホールの内径','m',mm(STD.mhD),'other',[P(STD.mhD)],'階段詳細図（断面）の 550');
    addS(b,'マンホール立上りの高さ','屋上マンホール立上りの高さ','m',mm(STD.mhH),'other',[P(STD.mhH)],'階段詳細図（断面）の 530');
    // 隔て板・目隠しパネルの姿図
    usePage(pPanel,'鉄部塗装図',[bName(b)]);
    const Q3=(z)=>({p:pPanel,z});
    addS(b,'隔て板の幅','バルコニー隔て板の幅','m',mm(PNL.w1),'other',[Q3(PNL.w1)],'隔て板の姿図の 810');
    addS(b,'目隠しパネルの幅','目隠しパネルの幅','m',mm(PNL.w2),'other',[Q3(PNL.w2)],'隔て板の姿図の (830)（H2 の寸法）。両妻に各階1枚');
    addS(b,'避難ステッカーの枚数','避難表示ステッカーの枚数（隔板1か所あたり）','枚',PNL.stk?+PNL.stk.s.match(/\((\d+)枚/)[1]:null,'other',[Q3(PNL.stk)],'鉄部塗装図の「避難表示ステッカー(n枚/ヶ所)」');
    addS(b,'隔て板の高さ','隔て板・目隠しパネルの高さ','m',mm(PNL.h),'other',[Q3(PNL.h)],'隔て板の姿図の 1,800。塗りは両面');
    // 平面詳細図：窓・ドア・スリーブ
    const TA=TYPES.A; usePage(TA.page,'平面詳細図',[bName(b)]);
    const winParts=(t,ty,lab)=>{ let i=0; for(const w of ty.wins){ if(w.h>=1.85) continue; i++; const face=w.h>=1.5?'南':'北';
      add(b,`窓${t}${i}の幅`,`${lab}の${face}の窓${i} 幅`,'m',w.w,'other',ty.page,[w.bw],`平面詳細図の「${w.bw.s}」（1戸に1か所）`);
      add(b,`窓${t}${i}の高さ`,`${lab}の${face}の窓${i} 高さ`,'m',w.h,'other',ty.page,[w.bh],`平面詳細図の「${w.bh.s}」`); } };
    winParts('A',TA,'A型');
    const door=TA.wins.find(w=>w.h>=1.85);
    add(b,'玄関ドアの幅','玄関ドアの幅','m',door.w,'other',TA.page,[door.bw],`平面詳細図Aの「${door.bw.s}」`);
    add(b,'玄関ドアの高さ','玄関ドアの高さ','m',door.h,'other',TA.page,[door.bh],`平面詳細図Aの「${door.bh.s}」`);
    const ventParts=(t,ty,lab)=>{ for(const [k,kk,nm] of [['75φ','S2','設備用スリーブ75φ'],['100φ','S3','設備用スリーブ100φ'],['B1','B1','ベントキャップ100φ'],['B2','B2','ベントキャップ150φ'],['B3','B3','給気・換気スリーブ150φ']])
      add(b,`${t}型 ${k}`,`${lab} ${nm}の数（1戸あたり）`,'か所',ty[kk].n,'other',ty.page,ty[kk].src,'平面詳細図の記号の数（「(上下)」は2か所）'); };
    ventParts('A',TA,'A型');
    { const z=TA.B3.src[0], m=z&&z.s.match(/(\d+)φ/); add(b,'給気・換気スリーブの径','給気・換気スリーブの径','m',m?+m[1]/1000:null,'other',TA.page,z?[z]:[],'平面詳細図Aの記号の呼び径'); }
    if(XT){ const [xn,ty]=XT; usePage(ty.page,'平面詳細図',[bName(b)]); winParts('X',ty,xn+'型'); ventParts('X',ty,xn+'型'); }
    // 立面図：北面の縦目地・煙突
    const vp=g.pages['立面図'];
    add(b,'北面の縦目地の本数','北面の縦目地（壁の高さいっぱいの細い縦線）','本',g.nj?g.nj.n:0,'dim',vp,g.nj?g.nj.xs.map(x=>[x-1,g.nj.y0,x+1,g.nj.y1]):[],'北側立面図で壁の両端の太線の間にある全高の細線（階段室の両脇は別に数える）');
    if(g.chimney){ const c=g.chimney, ew=c.found.find(q=>q.x>900), top=c.found.find(q=>q.x<900), bk=c.back;
      const bx=q=>[q.x,q.y,q.x+q.wpt,q.y+q.hpt].map(v=>+v.toFixed(1));
      const sn=`縮尺1/150（1pt＝0.05292m）で線の長さを計測。誤差±0.03m`;
      add(b,'煙突 妻面の幅','煙突 妻面の幅（奥行）','m',ew.w,'scale',vp,[bx(ew)],sn); add(b,'煙突 妻面の高さ','煙突 妻面の高さ','m',ew.h,'scale',vp,[bx(ew)],sn);
      if(bk){ add(b,'煙突 反対の妻面の幅','煙突 反対の妻面の幅','m',bk.w,'scale',vp,[bx({...bk,wpt:bk.w/M_PER_PT,hpt:bk.hpt})],sn); add(b,'煙突 反対の妻面の高さ','煙突 反対の妻面の高さ','m',bk.h,'scale',vp,[bx({...bk,wpt:bk.w/M_PER_PT,hpt:bk.hpt})],sn); }
      add(b,'煙突 長手面上部の幅','煙突 長手面の屋上より上の幅','m',top.w,'scale',vp,[bx(top)],sn); add(b,'煙突 長手面上部の高さ','煙突 長手面の屋上より上の高さ','m',top.h,'scale',vp,[bx(top)],sn);
      if(c.proj) add(b,'煙突の出','煙突の出（長手の壁の端から煙突の外側まで）','m',c.proj.w,'scale',vp,[[c.proj.wallx,c.proj.y,c.proj.x1,c.proj.y+4].map(v=>+v.toFixed(1))],sn); }
    // 表
    const a10=T10[b], a11=T11[b], a40=T40[b];
    const tb=(key,name,unit,r,p,cat,note)=>{ usePage(p,cat,[bName(b)]); add(b,key,name,unit,r?r.v:null,'other',p,r?[r.z]:[],note); };
    tb('欠け補修 100×100','欠け補修 100×100 の数','か所',pick(a10,C10.k100),p10,'特記仕様書','外壁等補修標準数量表');
    tb('欠け補修 100×200','欠け補修 100×200 の数','か所',pick(a10,C10.k200),p10,'特記仕様書','外壁等補修標準数量表');
    tb('欠け補修 100×300','欠け補修 100×300 の数','か所',pick(a10,C10.k300),p10,'特記仕様書','外壁等補修標準数量表');
    tb('欠け補修 W=100','欠け補修 W=100 の長さ','m',pick(a10,C10.kW),p10,'特記仕様書','外壁等補修標準数量表');
    tb('ひび割れ補修','ひび割れ補修 Uカットの長さ','m',pick(a10,C10.crack),p10,'特記仕様書','外壁等補修標準数量表');
    tb('既存ノンスリップの数','既存ノンスリップの数（2回目防水）','か所',pick(a11,C11.nsR),p11,'特記仕様書','取替・新設等数量表');
    tb('隔板避難表示の数','バルコニー隔板避難表示の数','か所',pick(a11,C11.hinan),p11,'特記仕様書','取替・新設等数量表');
    tb('レバーハンドルの数','玄関扉レバーハンドルの数','か所',pick(a11,C11.lever,8),p11,'特記仕様書','取替・新設等数量表');
    tb('ドアガードの数','ドアガードの数','か所',pick(a11,C11.guard,10),p11,'特記仕様書','取替・新設等数量表');
    tb('掲示板の数','掲示板の数','か所',pick(a40,C40.keiji),p40,'各部詳細図','階数表示等の数量表');
    tb('室名札の数','室名札の数','か所',pick(a40,C40.shitsu),p40,'各部詳細図','階数表示等の数量表');
    tb('消火器シールの数','「消火器」シールの数','か所',pick(a40,C40.shoka),p40,'各部詳細図','階数表示等の数量表');
    tb('階数表示の数','階数表示の数','か所',pick(a40,C40.kaisu),p40,'各部詳細図','階数表示等の数量表');
    tb('住棟番号表示の数','住棟番号表示の数','か所',pick(a40,C40.jutou),p40,'各部詳細図','階数表示等の数量表');
    { const z=p40&&T[p40].find(z=>/^\((\d+)ヶ所\/1棟\)$/.test(z.s)); add(b,'住棟番号 1表示あたりの数','住棟番号表示 1表示あたりの撤去か所','か所',z?+z.s.match(/\((\d+)ヶ所/)[1]:null,'other',p40,z?[z]:[],'階数表示等の数量表の見出し「(nヶ所/1棟)」'); }
    // 公開の基準が出どころの値
    for(const [key,name,unit,val,note,why] of RULES) add(b,key,name,unit,val,'rule',null,null,note,why);
    // 手で入れる値（図面に記載がない値）：空で出す
    for(const [key,name,unit,note] of MANUAL) add(b,key,name,unit,null,'input',null,null,note,WHY_IN);
  }
  usePage(pKana,'矩計図',[]);
  usePage(TYPES.B&&TYPES.B.page,'平面詳細図',[]);usePage(TYPES.C&&TYPES.C.page,'平面詳細図',[]);
  usePages_sort(usedPages);
  const RESULT={title:'江戸川台 外壁修繕（住棟9棟）',blds:blds.map(b=>b),pages:usedPages,parts,items:[]};
  // blds は表示用に「n号棟」にする（parts.bld も同じにそろえる）
  for(const p of parts){ p.bld=bName(p.bld); p.id=p.bld+'/'+p.key; }
  RESULT.blds=blds.map(bName);
  RESULT.items=recompute(RESULT,{});
  prog(N+6,N+6,'完了');
  return RESULT;
}
function usePages_sort(a){ a.sort((x,y)=>x.no-y.no); }

/* ---- 立面図：煙突（屋上より上に突き出た四角を縮尺で計る） ---- */
function chimney(S){
  const H=S.filter(s=>Math.abs(s.y1-s.y2)<0.2&&s.lw>=0.3), V=S.filter(s=>Math.abs(s.x1-s.x2)<0.2&&s.lw>=0.3);
  const found=[]; for(const h of H){ const xa=Math.min(h.x1,h.x2),xb=Math.max(h.x1,h.x2),w=xb-xa; if(w<10||w>25) continue;
    const L=V.find(v=>Math.abs(v.x1-xa)<0.8&&Math.min(v.y1,v.y2)<=h.y1+0.5&&Math.max(v.y1,v.y2)-h.y1>15); const R=V.find(v=>Math.abs(v.x1-xb)<0.8&&Math.min(v.y1,v.y2)<=h.y1+0.5&&Math.max(v.y1,v.y2)-h.y1>15);
    if(!L&&!R) continue; const bot=S.find(s=>Math.abs(s.y1-s.y2)<0.2&&s.y1>h.y1+15&&s.y1<h.y1+30&&Math.abs(Math.min(s.x1,s.x2)-xa)<0.8&&Math.abs(Math.max(s.x1,s.x2)-xb)<0.8);
    if(!bot) continue; found.push({x:xa,y:h.y1,w:+(w*M_PER_PT).toFixed(3),h:+((bot.y1-h.y1)*M_PER_PT).toFixed(3),wpt:+w.toFixed(2),hpt:+(bot.y1-h.y1).toFixed(2)}); }
  if(!found.length) return null;
  let proj=null; const south=found.filter(q=>q.x<800&&q.y<300)[0];
  if(south){ const wall=V.filter(v=>Math.abs(v.x1-(south.x-3))<4&&Math.max(v.y1,v.y2)-Math.min(v.y1,v.y2)>100)[0]; if(wall) proj={w:+((south.x+south.wpt-wall.x1)*M_PER_PT).toFixed(3),wallx:wall.x1,x1:south.x+south.wpt,y:south.y}; }
  let back=null; const east=found.find(q=>q.x>900&&q.y<300);
  if(east){ for(const h of S.filter(s=>Math.abs(s.y1-s.y2)<0.2)){ const xa=Math.min(h.x1,h.x2),xb=Math.max(h.x1,h.x2); if(xa<900||h.y1<450||Math.abs((xb-xa)-east.wpt)>0.5) continue;
      const L=S.find(v=>Math.abs(v.x1-v.x2)<0.2&&Math.abs(v.x1-xa)<0.5&&Math.abs(Math.min(v.y1,v.y2)-h.y1)<0.5), R=S.find(v=>Math.abs(v.x1-v.x2)<0.2&&Math.abs(v.x1-xb)<0.5&&Math.abs(Math.min(v.y1,v.y2)-h.y1)<0.5);
      if(L&&R){ const hh=Math.min(Math.abs(L.y1-L.y2),Math.abs(R.y1-R.y2)); back={w:+((xb-xa)*M_PER_PT).toFixed(3),h:+(hh*M_PER_PT).toFixed(3),x:xa,y:h.y1,hpt:+hh.toFixed(2)}; break; } } }
  return {found,proj,back};
}
/* ---- 北側立面図（左下）：壁の両端（太線）の間の、壁の高さいっぱいの細い縦線＝PC版の縦目地 ---- */
function northJoints(S,gridLong){
  const Lpt=(gridLong+0.21)/M_PER_PT;
  const V=S.filter(s=>Math.abs(s.x1-s.x2)<0.2&&s.x1<1000&&Math.min(s.y1,s.y2)>480&&Math.max(s.y1,s.y2)<700).map(s=>({x:s.x1,len:Math.abs(s.y1-s.y2),lw:s.lw,y0:Math.min(s.y1,s.y2),y1:Math.max(s.y1,s.y2)}));
  const ends=V.filter(v=>v.lw>=0.3&&v.len>150); let pair=null; for(const a of ends) for(const b of ends) if(b.x>a.x&&Math.abs(b.x-a.x-Lpt)<3) pair=[a.x,b.x];
  if(!pair) return null; const Hpt=7.68/M_PER_PT;
  const js=V.filter(v=>v.lw<0.2&&v.x>pair[0]&&v.x<pair[1]&&Math.abs(v.len-Hpt)<7); const xs=[]; let y0=1e9,y1=0;
  for(const v of js.sort((a,b)=>a.x-b.x)){ if(!xs.length||v.x-xs[xs.length-1]>1) xs.push(v.x); y0=Math.min(y0,v.y0); y1=Math.max(y1,v.y1); }
  return {n:xs.length,xs:xs.map(x=>+x.toFixed(1)),y0:+y0.toFixed(1),y1:+y1.toFixed(1)};
}

const K={
  id:'wall', label:'江戸川台 外壁',
  hint:'立面図・平面図・矩計図・平面詳細図を含む設計図',
  read, recompute
};
root.KINDS=root.KINDS||{}; root.KINDS.wall=K; if(typeof module!=='undefined'&&module.exports) module.exports=K;
})(typeof self!=='undefined'?self:this);
