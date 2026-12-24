// bot.js - 24/7 signal bot. Same CRT + key level code as the app, so signals are identical.
// Runs on GitHub Actions (one pass every 5 minutes) or on any always-on machine with LOOP=1 (every minute).
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TWELVEDATA_KEY. Optional (paid members get the signals in their own chat): MEMBERS_URL, MEMBERS_KEY. Settings: config.json (the app's "Send settings" writes it).
'use strict';
const fs=require('fs');
global.window=global;global.document={getElementById:()=>({})};
let BE=true,TFI=0,TFN=['M5'],SYMS=[],P={crt:{}};
const f=v=>v.toFixed(v>=100?2:v>=1?4:v>=.01?6:8);
const tm=t=>{const s=new Date(t*1000).toISOString();return s.slice(8,10)+'/'+s.slice(5,7)+' '+s.slice(11,16)+' UTC'};
const tdT=s=>Date.parse((s.length==10?s+'T00:00:00':s.replace(' ','T'))+'Z')/1000;
// ---------- indicator code copied from the app ----------

const $=id=>document.getElementById(id);
const ema=(a,n)=>{const k=2/(n+1);let p=a[0];return a.map((v,i)=>i?(p=v*k+p*(1-k)):v)};
const rsi=(c,n)=>{let g=0,l=0;return c.map((v,i)=>{if(!i)return 50;const d=v-c[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=n){g+=u/n;l+=w/n}else{g=(g*(n-1)+u)/n;l=(l*(n-1)+w)/n}return l?100-100/(1+g/l):100})};
const atr=(d,n)=>{let p=0;return d.map((x,i)=>{const tr=i?Math.max(x.high-x.low,Math.abs(x.high-d[i-1].close),Math.abs(x.low-d[i-1].close)):x.high-x.low;return p=i<n?(p*i+tr)/(i+1):(p*(n-1)+tr)/n})};
const mk=(d,i,side,en,sl,r1,r2)=>{const s=side=='BUY'?1:-1,r=Math.abs(en-sl);return{i,side,entry:en,sl,tp1:en+s*r1*r,tp2:en+s*r2*r,r1,r2,t1:0}};
function step(s,x,j){const b=s.side=='BUY';
 const sv=(s.t1&&BE)?s.entry:s.sl;if(b?x.low<=sv:x.high>=sv){s.st=s.t1?(BE?'TP1 then BE':'TP1 then SL'):'SL';s.R=s.t1?(BE?.5*s.r1:.5*s.r1-.5):-1;s.ei=j;return 1}
 if(b?x.high>=s.tp2:x.low<=s.tp2){s.st='TP2';s.R=.5*s.r1+.5*s.r2;s.ei=j;if(!s.t1)s.t1i=j;return 1}
 if(!s.t1&&(b?x.high>=s.tp1:x.low<=s.tp1)){s.t1=1;s.t1i=j;s.st='TP1 hit'}}
const H={ema,rsi,atr,mk,step};
// CRT (Candle Range Theory: Range, Raid, Run). Uses the mk/step helpers above.
const crtFmt=v=>v.toFixed(v>=100?2:v>=1?4:6);
const crtHl=m=>m>=1440?'D':m%60==0?(m/60)+'H':m+'m';
function klZones(H,j,p){
 const Z=[],a=Math.max(2,j-1-p.klLook),b=j-2;   // candles a..b are older than the CRT candle (j-1)
 const up=k=>H[k].c>H[k].o,dn=k=>H[k].c<H[k].o;
 const open=(z,from)=>{for(let q=from;q<=j-1;q++){if(z.kind=='S'&&H[q].c>z.top)return false;if(z.kind=='B'&&H[q].c<z.bot)return false}return true};
 for(let k=a;k<=b;k++){const c=H[k],r=c.h-c.l||1e-9;
  if(p.kOHP&&k>a&&k<b&&c.h>H[k-1].h&&c.h>=H[k+1].h){let ok=true;for(let q=k+1;q<=j-1;q++)if(H[q].h>c.h)ok=false;if(ok)Z.push({t:'OHP',kind:'S',bot:c.h,top:c.h,i:c.i0})}
  if(p.kOLP&&k>a&&k<b&&c.l<H[k-1].l&&c.l<=H[k+1].l){let ok=true;for(let q=k+1;q<=j-1;q++)if(H[q].l<c.l)ok=false;if(ok)Z.push({t:'OLP',kind:'B',bot:c.l,top:c.l,i:c.i0})}
  if(p.kRB){const uw=c.h-Math.max(c.o,c.c),lw=Math.min(c.o,c.c)-c.l,bd=Math.abs(c.c-c.o);
   if(uw>=.5*r&&uw>bd){const z={t:'RB',kind:'S',bot:Math.max(c.o,c.c),top:c.h,i:c.i0};if(open(z,k+1))Z.push(z)}
   if(lw>=.5*r&&lw>bd){const z={t:'RB',kind:'B',bot:c.l,top:Math.min(c.o,c.c),i:c.i0};if(open(z,k+1))Z.push(z)}}
  if(p.kOB&&k<b){const n=H[k+1];   // OB: last candle before an impulse that closes beyond it
   if(up(k)&&dn(k+1)&&n.c<c.l){const z={t:'OB',kind:'S',bot:c.l,top:c.h,i:c.i0};if(open(z,k+2))Z.push(z)}
   if(dn(k)&&up(k+1)&&n.c>c.h){const z={t:'OB',kind:'B',bot:c.l,top:c.h,i:c.i0};if(open(z,k+2))Z.push(z)}}
  if(p.kBB&&k<b){const n=H[k+1];   // BB: an order block that failed and now works the other way
   if(dn(k)&&up(k+1)&&n.c>c.h){let br=-1;for(let q=k+2;q<=j-1;q++)if(H[q].c<c.l){br=q;break}
    if(br>=0){let ok=true;for(let q=br;q<=j-1;q++)if(H[q].c>c.h)ok=false;if(ok)Z.push({t:'BB',kind:'S',bot:c.l,top:c.h,i:c.i0})}}
   if(up(k)&&dn(k+1)&&n.c<c.l){let br=-1;for(let q=k+2;q<=j-1;q++)if(H[q].c>c.h){br=q;break}
    if(br>=0){let ok=true;for(let q=br;q<=j-1;q++)if(H[q].c<c.l)ok=false;if(ok)Z.push({t:'BB',kind:'B',bot:c.l,top:c.h,i:c.i0})}}}
  if((p.kFVG||p.kIFVG)&&k>=a+2){const x=H[k-2],g=H[k];
   if(g.l>x.h){const bot=x.h,top=g.l;   // bullish gap
    let inv=false;for(let q=k+1;q<=j-1;q++)if(H[q].c<bot)inv=true;
    if(inv){if(p.kIFVG){const z={t:'IFVG',kind:'S',bot,top,i:x.i0};let ok=true;for(let q=k+1;q<=j-1;q++)if(H[q].c>top)ok=false;if(ok)Z.push(z)}}
    else if(p.kFVG)Z.push({t:'FVG',kind:'B',bot,top,i:x.i0})}
   if(g.h<x.l){const bot=g.h,top=x.l;   // bearish gap
    let inv=false;for(let q=k+1;q<=j-1;q++)if(H[q].c>top)inv=true;
    if(inv){if(p.kIFVG){const z={t:'IFVG',kind:'B',bot,top,i:x.i0};let ok=true;for(let q=k+1;q<=j-1;q++)if(H[q].c<bot)ok=false;if(ok)Z.push(z)}}
    else if(p.kFVG)Z.push({t:'FVG',kind:'S',bot,top,i:x.i0})}}}
 return Z}
const KLP={klLook:30,kOHP:1,kOLP:1,kRB:1,kOB:1,kFVG:1,kIFVG:0,kBB:1};   // IFVG is not a valid CRT key level (CRT key level: FVG valid, IFVG invalid)
function klPick(H,j,ref,b,ex,en,c2c,tl){if(j<3)return null;const rng=ref.h-ref.l,tol=(tl||0)/100*rng;let kz=null;
 for(const z of klZones(H,j,KLP)){const sl=z.top==z.bot?.3*rng:.1*(z.top-z.bot);
  if(Math.min(z.top,ref.h)-Math.max(z.bot,ref.l)>.1*rng)continue;          // CRT candle inside the key level: not taken
  if(b?!(en>z.top&&c2c>z.top):!(en<z.bot&&c2c<z.bot))continue;               // wick only: entry and candle 2 must be back outside the key level
  if(b){if(z.kind=='B'&&z.bot<=ref.l+.1*rng&&ex<=z.top+tol&&ex>=z.bot-sl-tol&&(!kz||z.top>kz.top))kz=z}
  else if(z.kind=='S'&&z.top>=ref.h-.1*rng&&ex>=z.bot-tol&&ex<=z.top+sl+tol&&(!kz||z.bot<kz.bot))kz=z}
 return kz}
const _dst={};
function nyO(t){const y=new Date(t*1000).getUTCFullYear();let r=_dst[y];   // New York is UTC-4 in summer, UTC-5 in winter (US rule: 2nd Sunday of March to 1st Sunday of November, 02:00)
 if(!r){const sun=(mo,n)=>{const f=new Date(Date.UTC(y,mo,1)).getUTCDay();return 1+(7-f)%7+(n-1)*7};r=_dst[y]=[Date.UTC(y,2,sun(2,2),7)/1000,Date.UTC(y,10,sun(10,1),6)/1000]}
 return t>=r[0]&&t<r[1]?4:5}
const nyh=t=>{const h=nyHour(t,P.crt||{});return (h%12||12)+(h<12?' AM':' PM')};
const nyOf=(p,t)=>p.ny!==false?nyO(t):4,offAt=(p,t)=>(p.ny!==false?(4-((1+nyO(t))%4))%4:(p.off||0))*3600,nyHour=(t,p)=>((Math.floor(t/3600)-nyOf(p,t))%24+24)%24;
function crtCalc(d,p){
 const n=d.length,S=[],M=[],bs=n>1?d[1].time-d[0].time:300,hs=p.htfMin*60;
 if(n<10||bs*4>hs)return{lines:[],sigs:S,marks:M,note:'The chart timeframe must be at most a quarter of the high timeframe'};
 const H=[],hi=new Array(n),need=Math.floor(hs/bs*.9),lab=crtHl(p.htfMin),md=String(p.candles||'both');
 for(let i=0;i<n;i++){const o3=offAt(p,d[i].time),k=Math.floor((d[i].time+o3)/hs);let h=H[H.length-1];
  if(!h||h.k!=k){h={k,t0:k*hs-o3,i0:i,o:d[i].open,h:d[i].high,l:d[i].low,c:d[i].close,cnt:0};H.push(h)}
  h.h=Math.max(h.h,d[i].high);h.l=Math.min(h.l,d[i].low);h.c=d[i].close;h.cnt++;hi[i]=H.length-1}
 const t0=q=>H[q].t0,hr=q=>nyHour(H[q].t0,p),
  tsOn=p.htfMin==240&&p.timeSet&&p.timeSet!='off',tsOk=q=>!tsOn||(p.timeSet.includes('A')&&hr(q)==5)||(p.timeSet.includes('B')&&hr(q)==17);
 const mkSt=j=>({hi:-Infinity,lo:Infinity,rsD:-1,rsU:-1,done:false,bear:null,bull:null,j,ref:j>0&&H[j-1].cnt>=need?H[j-1]:null});
 const upd=(s,c,i)=>{s.hi=Math.max(s.hi,c.high);s.lo=Math.min(s.lo,c.low);
  if(c.close<c.open){if(s.bear&&s.bear.e==i-1)s.bear.e=i;else s.bear={open:c.open,s:i,e:i}}
  if(c.close>c.open){if(s.bull&&s.bull.e==i-1)s.bull.e=i;else s.bull={open:c.open,s:i,e:i}}
  if(s.ref){if(s.rsD<0&&c.low<s.ref.l)s.rsD=i;if(s.rsU<0&&c.high>s.ref.h)s.rsU=i}};
 let live=[],cur=-1,A=null,B=null;
 for(let i=0;i<n;i++){
  const c=d[i],j=hi[i];
  live=live.filter(s=>!step(s,c,i));
  if(j!=cur){cur=j;B=A;A=mkSt(j)}          // A: this candle as the sweep candle. B: the candle before it, still being followed in candle 3
  upd(A,c,i);if(B)upd(B,c,i);
  for(const st of md=='3'?[B]:md=='2'?[A]:[A,B]){   // 2-candle CRT: entry inside the sweep candle (A). 3-candle CRT: entry in the next candle (B)
  const m3=st===B;
  if(!st||!st.ref||st.done)continue;
  const ref=st.ref,j2=st.j,c2=H[j2];
  const raidD=st.lo<ref.l,raidU=st.hi>ref.h;
  if(raidD==raidU)continue;
  if(!tsOk(j2))continue;                    // 1am / 5am / 9am New York (or 1pm / 5pm / 9pm)
  if(m3){if(!(c2.k-H[j2-1].k===1&&H[cur].k-c2.k===1&&c2.cnt>=need))continue;   // three 4H candles in a row, candle 2 finished
   if(!(c2.c>=ref.l&&c2.c<=ref.h))continue}else if(c2.k-H[j2-1].k!==1)continue;  // 3-candle: candle 2 closed back inside candle 1. 2-candle: candle 1 directly before the sweep candle
  let side=null,en=c.close,sl,tp,lv;
  const tbq=u=>{for(let q=i-1;q>=c2.i0;q--)if(u?d[q].close>ref.h:d[q].close<ref.l)return q;return -1};   // last candle that closed beyond the CRT level (TBS candle)
  if(raidD&&p.useBuy&&c.close>ref.l){const q=p.fastEntry!==false?tbq(0):-1,cis=st.bear&&st.bear.e<i&&st.bear.e>=st.rsD&&c.close>st.bear.open;   // CISD, or a body closing back above the TBS candle high (Model #1 closing level)
   if(cis||(q>=0&&c.close>d[q].high)){side='BUY';sl=p.slMode=='pct'?en*(1-p.slPct/100):st.lo*(1-p.slBuf/100);tp=ref.h;lv=cis?st.bear:{open:d[q].high,s:q,e:i}}}
  if(raidU&&p.useSell&&c.close<ref.h){const q=p.fastEntry!==false?tbq(1):-1,cis=st.bull&&st.bull.e<i&&st.bull.e>=st.rsU&&c.close<st.bull.open;
   if(cis||(q>=0&&c.close<d[q].low)){side='SELL';sl=p.slMode=='pct'?en*(1+p.slPct/100):st.hi*(1+p.slBuf/100);tp=ref.l;lv=cis?st.bull:{open:d[q].low,s:q,e:i}}}
  if(!side)continue;
  const b=side=='BUY',rr=(b?tp-en:en-tp)/Math.abs(en-sl);
  if(!(rr>0)||rr<p.minRR)continue;
  const ex=b?st.lo:st.hi,kz=klPick(H,j2,ref,b,ex,en,m3?c2.c:en,p.kTol);if(p.needKey!==false&&!kz)continue;
  const run=(b?ref.l-ex:ex-ref.h)/(ref.h-ref.l);if(p.maxRun>0&&run*100>p.maxRun)continue;   // big wick = move already exhausted: skip, wait for the next candle
  let soup='TWS';for(let q=c2.i0;q<=i;q++)if(b?d[q].close<ref.l:d[q].close>ref.h){soup='TBS';break}
  if(p.needTBS!==false&&soup!='TBS')continue;
  const rm=(b?(ref.h+ref.l)/2-en:en-(ref.h+ref.l)/2)/Math.abs(en-sl),s=mk(d,i,side,en,sl,p.tp1M=='mid'&&rm>0?Math.min(rm,rr):p.tp1R>0?Math.min(p.tp1R,rr):rr,rr);
  s.st='OPEN';s.txt=(b?'BUY':'SELL')+' | '+lab+' CRT '+(m3?'3rd':'2nd')+' candle + CISD';
  s.why='Reason: '+lab+' CRT. Candle 2 raided the '+lab+' candle 1 '+(b?'low':'high')+(m3?', closed back inside, and the entry came in candle 3':' and came back inside')+', CISD confirmed on '+bs/60+'m. Target: '+lab+' '+(b?'CRH':'CRL')+'.';
  s.meta={ref,lv,tp,rr,cs:c2.i0,bars:Math.round(hs/bs),kz,soup,run,m3,ts:[t0(j2-1),t0(j2),t0(j2)+hs]};
  st.done=true;live.push(s);S.push(s)}}
 return{lines:[],sigs:S,marks:M}}
const CRT={id:'crt',name:'CRT: Range, Raid, Run (CISD)',calc:crtCalc,params:[['htfMin','High timeframe in minutes (60 = 1H, 120 = 2H, 240 = 4H, 1440 = 1D)',240],['candles','CRT candles: 3 = the entry comes in the candle after the sweep candle, 2 = the entry comes inside the sweep candle, both = either one','both',['both','2','3']],['timeSet','4H candle times, New York (UTC-4): A = 1am 5am 9am, B = 1pm 5pm 9pm, AB = both, off = any time','A',['A','B','AB','off']],['needTBS','Turtle Body Soup: a candle body must close beyond the CRT level during the sweep',true],['maxRun','Skip when the sweep went further than this % of the CRT range (big wick = move exhausted). 0 = off',35],['needKey','Take a trade only when the raid touched a key level',true],['kTol','Key level touch: a wick that stops within this % of the CRT range of the key level still counts as a touch (0 = it must reach inside)',0],['fastEntry','Faster entry: also enter when a candle body closes back beyond the TBS candle extreme (Model #1 closing level), not only on the CISD',true],['ny','Use New York time and switch automatically between summer and winter time',true],['off','Candle alignment offset in hours (only when New York time is off; 3 = 4H candles start at 01, 05, 09, 13, 17, 21 UTC)',3],['style','Chart colours: plain = black and white like the reference pictures, color = the earlier coloured look','plain',['plain','color']],['slMode','Stop loss: raid = beyond the raid extreme, pct = % of entry','raid',['raid','pct']],['slBuf','SL buffer beyond the raid extreme (%)',0.03],['slPct','SL % of entry (only if mode = pct)',0.15],['tp1M','TP1 target: mid = 50% of the CRT range, R = fixed R','mid',['mid','R']],['tp1R','TP1 in R (when TP1 target = R)',1],['minRR','Minimum RR to the target',1],['ext','Line extension (bars)',7],['useSell','Enable SELL',true],['useBuy','Enable BUY',true]]};


const pipSz=(si=SYM)=>{const n=SYMS[si][0];return n.startsWith('XAU')?.1:n.startsWith('XAG')?.01:n.includes('JPY')?.01:SYMS[si][3]=='Forex'?.0001:1};
function sigMsg(s,si,d){si=si==null?SYM:si;d=d||D;const b=s.side=='BUY',m=s.meta||{},pz=pipSz(si),pp=v=>SYMS[si][3]=='Crypto'?(Math.abs(v-s.entry)/s.entry*100).toFixed(2)+'%':(Math.abs(v-s.entry)/pz).toFixed(1)+' pips';
 return (b?'🟢 ':'🔴 ')+'<b>'+s.side+' '+SYMS[si][0].replace('/','')+'</b> · '+(m.amd?(m.smc?'SMC · POI':'AMD · QML'):m.pro?crtHl(P.crt.htfMin)+' CRT PRO PLUS · '+m.model:crtHl(P.crt.htfMin)+' CRT')+' · '+TFN[TFI]+'\n\nEntry: <b>'+f(s.entry)+'</b>\nSL: '+f(s.sl)+' ('+pp(s.sl)+')\nTP1: '+f(s.tp1)+' ('+pp(s.tp1)+')\nTP2: '+f(s.tp2)+' ('+pp(s.tp2)+')\nRR 1:'+(m.rr||s.r2).toFixed(1)+'\n\n🕒 '+tm(d[s.i].time)}
const KLT={FVG:'FVG: விலை வேகமாகச் சென்று விட்டுச் சென்ற இடைவெளி',IFVG:'IFVG: உடைந்த FVG எதிர்த் திசையில் தடை/ஆதரவாக மாறியது',OB:'Order Block: பெரிய ஆர்டர் இருந்த கேண்டில் பகுதி',BB:'Breaker Block: உடைந்த Order Block எதிர்த் திசை மண்டலமாக மாறியது',RB:'Rejection Block: நீண்ட திரி உள்ள கேண்டில், விலை நிராகரித்த இடம்',OHP:'OHP: பழைய உயர்வு எடுக்கப்பட்ட இடம்',OLP:'OLP: பழைய தாழ்வு எடுக்கப்பட்ட இடம்'};
function smcWhy(s,si,d){const m=s.meta,b=s.side=='BUY',z=m.poi;
 return '📌 <b>ஏன் இந்த ட்ரேட்?</b> ('+SYMS[si][0].replace('/','')+' '+s.side+')\n\n'
 +'1️⃣ Liquidity: '+(b?'கீழே':'மேலே')+' இருந்த liquidity ('+f(m.sw.p)+') sweep செய்யப்பட்டது.\n'
 +(z?'2️⃣ POI: '+z.t+' ('+f(z.bot)+' - '+f(z.top)+') zone-ஐ wick தொட்டது. '+(KLT[z.t]||'')+'\n':'2️⃣ '+(b?'தாழ்':'உயர்')+' liquidity எடுத்த பின் வேகமான இயக்கம் வந்தது.\n')
 +'3️⃣ MSS: விலை '+f(m.lh.p)+' level-ஐ உடைத்து structure '+(b?'மேலே':'கீழே')+' மாறியது.\n'
 +'4️⃣ Entry: '+(m.mode=='mss'?'MSS கேண்டில் close':'உடைந்த level-ஐ retest')+'. SL '+(z&&m.slz?'zone-க்கு '+(b?'கீழே':'மேலே'):'QML-க்கு '+(b?'கீழே':'மேலே'))+' ('+f(s.sl)+').\n'
 +'🎯 இலக்கு: எதிர் liquidity '+f(m.olh.p)+' (RR 1:'+m.rr.toFixed(1)+').'}
function whyMsg(s,si,d){si=si==null?SYM:si;if(s.meta&&s.meta.amd)return smcWhy(s,si,d);const m=s.meta||{},b=s.side=='BUY',lab=crtHl(P.crt.htfMin),r=m.ref||{h:0,l:0},k=m.kz,ts=m.ts||[0,0,0],rp=m.run!=null?Math.round(m.run*100):0;
 return '📌 <b>ஏன் இந்த ட்ரேட்?</b> ('+SYMS[si][0].replace('/','')+' '+s.side+')\n\n'
 +'1️⃣ கேண்டில் 1 ('+lab+', '+nyh(ts[0])+' NY): வரம்பு அமைத்தது - உயர்வு '+f(r.h)+', தாழ்வு '+f(r.l)+'.\n'
 +'2️⃣ கேண்டில் 2 ('+nyh(ts[1])+'): வரம்பின் '+(b?'தாழ்வை':'உயர்வை')+' உடைத்து (sweep) liquidity எடுத்தது. Wick சிறியது ('+rp+'%), manipulation முடிந்தது'+(m.m3?', கேண்டில் வரம்புக்குள் மூடியது':'')+'.\n'
 +'🐢 '+(m.soup=='TBS'?'TBS (Turtle Body Soup): கேண்டில் body வரம்புக்கு வெளியே மூடியது, பின் உள்ளே திரும்பியது.':'TWS (Turtle Wick Soup): திரி (wick) மட்டும் வரம்பை உடைத்தது, body வெளியே மூடவில்லை.')+'\n'
 +'3️⃣ '+(m.m3?'கேண்டில் 3 ('+nyh(ts[2])+'): ':'')+'விலை வரம்புக்குள் திரும்பி '+TFN[TFI]+'-ல் CISD உறுதியானது → '+(b?'வாங்கலாம் (BUY)':'விற்கலாம் (SELL)')+'.\n'
 +'🎯 இலக்கு: '+lab+' CRT '+(b?'உயர்வு':'தாழ்வு')+' '+f(s.tp2)+'.\n'
 +(k?'🔑 Key level: '+KLT[k.t]+' ('+(k.bot==k.top?f(k.bot):f(k.bot)+' – '+f(k.top))+'). Sweep இந்த key level-ஐ தொட்டு திரும்பியதால் ட்ரேட் எடுக்கப்பட்டது.':'🔑 Key level: எதுவும் இல்லை, CRT விதிகள் மட்டும் பூர்த்தியானது.')}
function resMsg(s,si,st){const b=s.side=='BUY',nm=SYMS[si][0].replace('/',''),pz=pipSz(si),cr=SYMS[si][3]=='Crypto',
 mv=v=>cr?(Math.abs(v-s.entry)/s.entry*100).toFixed(2)+'%':(Math.abs(v-s.entry)/pz).toFixed(1)+' pips',m=s.meta||{},h=(b?'🟢 ':'🔴 ')+s.side+' '+nm+' · '+(m.amd?(m.smc?'SMC · POI':'AMD · QML'):m.pro?crtHl(P.crt.htfMin)+' CRT PRO PLUS · '+m.model:crtHl(P.crt.htfMin)+' CRT');
 return st=='TP2'?'🎯 <b>TP2 hit</b> · '+h+'\n+'+mv(s.tp2)
 :st=='SL'?'❌ <b>SL hit</b> · '+h+'\n−'+mv(s.sl)
 :st=='TP1 hit'?'✅ <b>TP1 hit</b> · '+h+'\n+'+mv(s.tp1)+(BE?'\nStop moved to entry (break-even)':'')
 :st=='TP1 then BE'?'⚖️ <b>Closed at break-even after TP1</b> · '+h
 :'⚠️ <b>TP1 hit, then stopped</b> · '+h}

// ---------- bot ----------
const ENV=process.env,TOKEN=ENV.TELEGRAM_BOT_TOKEN||ENV.TELEGRAM_TOKEN||ENV.BOT_TOKEN||'',CHAT=ENV.TELEGRAM_CHAT_ID||ENV.CHAT_ID||'',TD=ENV.TWELVEDATA_KEY||'',LOOP=!!ENV.LOOP,MURL=ENV.MEMBERS_URL||'',MKEY=ENV.MEMBERS_KEY||'';
const FXE=+(ENV.FX_EVERY||4),FXMS=+(ENV.FX_MINUTES||20)*60000;   // forex: every 4th 5-minute run (about 20 min) keeps the free Twelve Data limit
const CRYPTO=['BTC','ETH','BNB','SOL','XRP','ADA','DOGE','TRX','AVAX','LINK'],FX=['XAU/USD','EUR/USD','GBP/USD','USD/JPY','AUD/USD','USD/CAD','USD/CHF','NZD/USD','EUR/JPY','GBP/JPY'];
const PAIRS=[];   // PAIR FILTER: list the pairs you want, e.g. ['BTC/USD','ETH/USD','XAU/USD','EUR/USD']. Empty or ['All'] = every pair. A "pairs" list in config.json overrides this.
const pairKey=s=>String(s).toUpperCase().replace(/[^A-Z0-9]/g,'');
function wanted(cfg){let L=cfg.pairs!=null?cfg.pairs:PAIRS;if(typeof L=='string')L=L.split(/[,;\s]+/);L=(L||[]).map(pairKey).filter(Boolean);return !L.length||L.includes('ALL')?null:new Set(L)}
const isWanted=(w,S)=>{if(!S)return true;const n=pairKey(w.symbol);return S.has(n)||S.has(n.replace(/USD$/,''))};   // BTC, BTCUSD and BTC/USD all match
// AMD (accumulation, manipulation, distribution): open liquidity high -> fast drop with imbalance -> sweep of the low liquidity (OCL)
// -> MSS (close above the last lower high) -> entry at the broken level (SBR), stop under QML, target the open liquidity high.
// A sell is the mirror image, so the long logic runs on flipped prices (sg = -1).
function amdDir(d,p,sg,poi){const n=d.length,hi=i=>sg>0?d[i].high:-d[i].low,lo=i=>sg>0?d[i].low:-d[i].high,cl=i=>sg*d[i].close,op=i=>sg*d[i].open,sw=Math.max(2,p.sw|0),out=[];
 const tr=d.map((x,i)=>i?Math.max(x.high-x.low,Math.abs(x.high-d[i-1].close),Math.abs(x.low-d[i-1].close)):x.high-x.low),at=[];let acc=0;
 for(let i=0;i<n;i++){acc+=tr[i];if(i>=14)acc-=tr[i-14];at[i]=acc/Math.min(i+1,14)}
 const PH=[],OL=[];let st=null;
 for(let i=0;i<n;i++){
  const q=i-sw;
  if(q>=sw){let h=1,l=1;for(let k=1;k<=sw;k++){if(hi(q-k)>=hi(q)||hi(q+k)>hi(q))h=0;if(lo(q-k)<=lo(q)||lo(q+k)<lo(q))l=0}
   if(h)PH.push({i:q,p:hi(q)});if(l)OL.push({i:q,p:lo(q)})}
  if(!st){                                                                    // 1. a sweep of open (unbroken) low liquidity
   let pick=null;
   for(let a=OL.length-1;a>=0;a--){const L=OL[a];if(lo(i)<L.p){if(i-L.i<=p.look&&(!pick||L.p<pick.p))pick=L;OL.splice(a,1)}else if(i-L.i>p.look)OL.splice(a,1)}
   if(!pick)continue;
   let oh=null;for(let k=pick.i+1;k<i;k++)if(!oh||hi(k)>oh.p)oh={i:k,p:hi(k)};
   if(!oh||pick.i>=oh.i||i-oh.i<3||oh.p-pick.p<p.minRange*at[i]||oh.p-lo(i)<p.minRange*at[i])continue;   // a real rally, then a real drop
   const imb=[];for(let k=oh.i+1;k<i-1;k++)if(hi(k+1)<lo(k-1))imb.push({i:k,top:lo(k-1),bot:hi(k+1)});   // imbalance (FVG) in the drop
   if(p.needImb&&!imb.length)continue;
   st={ocl:pick,olh:oh,s:i,S:lo(i),stage:1,imb};continue}
  if(st.stage==1){                                                            // 2. wait for the MSS
   for(let a=OL.length-1;a>=0;a--){const L=OL[a];if(lo(i)<L.p){if(L.i<st.olh.i&&L.p<st.ocl.p)st.ocl=L;OL.splice(a,1)}else if(i-L.i>p.look)OL.splice(a,1)}
   if(hi(i)>st.olh.p){st=null;continue}
   if(lo(i)<st.S){st.S=lo(i);st.s=i}
   if(i-st.s>p.sweepBars){st=null;continue}
   let LH=null;for(let a=PH.length-1;a>=0;a--){const x=PH[a];if(x.i<st.s&&x.i>st.olh.i){LH=x;break}}
   if(!(LH&&i>st.s&&cl(i)>LH.p))continue;
   let base=Infinity;for(let k=Math.max(st.s,i-5);k<=i;k++)base=Math.min(base,lo(k));   // QML = the base under the MSS impulse
   st.stage=2;st.m=i;st.lh=LH;st.qml=base;st.E=p.entry=='mss'?cl(i):LH.p;
   if(p.entry!='mss')continue}
  if(st.stage==2){                                                            // 3. entry at the broken level, stop under QML
   const mss=p.entry=='mss'&&i==st.m;
   if(!mss){if(lo(i)<st.qml||hi(i)>st.olh.p||i-st.m>p.wait){st=null;continue}if(i==st.m||lo(i)>st.E)continue}
   const zn=poi?poi(st.s,sg>0?st.S:-st.S,sg>0):null;if(poi&&!zn){st=null;continue}                 // SMC: the sweep must have tapped a high-timeframe key level (POI)
   const rs=sg>0?st.S:-st.S,zsl=zn&&p.slMode!='qml'?sg*(sg>0?Math.min(zn.bot,rs)*(1-p.slBuf/100):Math.max(zn.top,rs)*(1+p.slBuf/100)):null;   // stop beyond the key level and the sweep
   const en=mss?st.E:Math.min(st.E,op(i)),sl=zsl!=null?zsl:st.qml-p.slBuf/100*Math.abs(st.qml),risk=en-sl,T=st.olh.p;
   if(!(risk>0&&T>en&&(T-en)/risk>=p.minRR)){st=null;continue}
   const b=sg>0,r2=(T-en)/risk,s=mk(d,i,b?'BUY':'SELL',sg*en,sg*sl,r2/2,r2);
   s.txt=(b?'BUY':'SELL')+' | '+(zn?'SMC sweep + POI + MSS':'AMD sweep + MSS + QML');s.why='Reason: open liquidity '+(b?'high':'low')+' taken, drop with imbalance, '+(b?'low':'high')+' liquidity (OCL) swept, MSS, entry at the broken level, stop under QML, target the open liquidity.';
   s.meta={amd:1,smc:zn?1:0,slz:zsl!=null?1:0,poi:zn?{t:zn.t,top:zn.top,bot:zn.bot}:null,rr:r2,ocl:{i:st.ocl.i,p:sg*st.ocl.p},olh:{i:st.olh.i,p:sg*T},sw:{i:st.s,p:sg*st.S},lh:{i:st.lh.i,p:sg*st.lh.p},m:st.m,qml:sg*st.qml,mode:p.entry,
    imb:st.imb.slice(-3).map(z=>({i:z.i,top:sg>0?z.top:-z.bot,bot:sg>0?z.bot:-z.top}))};
   out.push(s);st=null}}
 return out}
function amdCalc(d,p){if(d.length<40)return{lines:[],sigs:[],marks:[],note:'not enough candles'};
 let a=[];if(p.useBuy)a=a.concat(amdDir(d,p,1));if(p.useSell)a=a.concat(amdDir(d,p,-1));
 a.sort((x,y)=>x.i-y.i);return{lines:[],sigs:a,marks:[]}}
const AMD={id:'amd',name:'AMD: Sweep, MSS, QML',calc:amdCalc,params:[
 ['sw','Swing strength (candles on each side of a pivot)',3],['minRange','Minimum size of the rally and the drop (in ATR)',5],['look','How far back the open liquidity may be (candles)',300],
 ['sweepBars','Candles allowed from the sweep to the MSS',40],['entry','Entry: sbr = limit at the broken level (SBR), mss = market on the MSS close','sbr',['sbr','mss']],
 ['wait','Candles allowed for the retest after the MSS',40],['slBuf','Stop buffer under QML (%)',0.03],['minRR','Minimum reward : risk',2],
 ['needImb','The drop must leave an imbalance (FVG)',false],['useBuy','Buy setups (sweep of the low liquidity)',true],['useSell','Sell setups (sweep of the high liquidity)',true],['ext','Candles to project the trade box',7]]};
// SMC (liquidity sweep into a high-timeframe key level, MSS, entry, target the opposite liquidity). It is the AMD engine with a key level (POI) filter.
function htfAgg(d,mins,p){const n=d.length,hs=mins*60,H=[],hi=new Array(n);for(let i=0;i<n;i++){const k=Math.floor((d[i].time+offAt(p,d[i].time))/hs);let h=H[H.length-1];if(!h||h.k!=k){h={k,i0:i,o:d[i].open,h:d[i].high,l:d[i].low,c:d[i].close,cnt:0};H.push(h)}h.h=Math.max(h.h,d[i].high);h.l=Math.min(h.l,d[i].low);h.c=d[i].close;h.cnt++;hi[i]=H.length-1}return{H,hi}}
function smcCalc(d,p){if(d.length<60)return{lines:[],sigs:[],marks:[],note:'not enough candles'};
 const A=p.poi?htfAgg(d,p.poiTf,p):null,at=atr(d,14),KP={...KLP,kIFVG:1};   // a broken FVG that flipped (flip zone) is a valid key level here
 const poi=A?(si,rs,long)=>{const j=A.hi[si];if(j<4)return null;let best=null,bd=Infinity;const tol=p.poiTol*at[si];
  for(const z of klZones(A.H,j+1,KP)){if(z.kind!=(long?'B':'S'))continue;const h=z.top-z.bot,ext=Math.max(.25*h,tol);
   if(long?(rs<=z.top+tol&&rs>=z.bot-ext):(rs>=z.bot-tol&&rs<=z.top+ext)){const dd=Math.abs(rs-(z.top+z.bot)/2);if(dd<bd){bd=dd;best=z}}}
  return best}:null;
 let a=[];if(p.useBuy)a=a.concat(amdDir(d,p,1,poi));if(p.useSell)a=a.concat(amdDir(d,p,-1,poi));
 a.sort((x,y)=>x.i-y.i);return{lines:[],sigs:a,marks:[]}}
const SMC={id:'smc',name:'SMC: Sweep, POI, MSS',calc:smcCalc,params:AMD.params.concat([['poi','The sweep must tap a high-timeframe key level (OB, FVG, breaker, rejection block, flip zone, old high or low)',true],['poiTf','High timeframe for the key levels in minutes (240 = 4H)',240],['poiTol','How close the sweep must get to the key level (in ATR)',0.5],['slMode','Stop loss: zone = beyond the key level and the sweep, qml = under the QML','qml',['zone','qml']],['ny','New York alignment of the 4H candles',true]])};
// 2nd candle entry (CRT WITH AB): sweep -> old high -> TBS -> Model #1 -> body close beyond Model #1 = entry.
// Written for a sell (sweep above the CRT high). A buy is the same thing mirrored, so prices are flipped (up-space).
function m1step(st,i,d,ref,c2,up){const sg=up?1:-1,Hh=q=>up?d[q].high:-d[q].low,Ll=q=>up?d[q].low:-d[q].high,C=q=>sg*d[q].close,O=q=>sg*d[q].open,lim=up?ref.h:-ref.l,
 x=up?(st.mu=st.mu||{oh:null,tb:-1,top:0,mi:-1,ml:0}):(st.md=st.md||{oh:null,tb:-1,top:0,mi:-1,ml:0});
 if(x.tb<0){
  if(i>=4){const q=i-2;   // old high = a swing high inside the sweep, two candles lower on each side
   if(q>=c2.i0&&Hh(q)>lim&&Hh(q)>Hh(q-1)&&Hh(q)>Hh(q-2)&&Hh(q)>=Hh(q+1)&&Hh(q)>=Hh(q+2))x.oh={p:Hh(q),i:q}}
  if(x.oh&&i>x.oh.i&&C(i)>O(i)&&C(i)>x.oh.p){x.tb=i;x.top=Hh(i);x.mi=-1}     // TBS: a body closes beyond the old high
  return null}
 if(i<=x.tb)return null;
 if(C(i)>O(i)&&C(i)>x.top){x.tb=i;x.top=Hh(i);x.mi=-1;return null}             // a stronger TBS: start again from it
 x.top=Math.max(x.top,Hh(i));
 if(x.mi<0){const bd=O(i)-C(i),rg=Hh(i)-Ll(i);let a=0,k=0;for(let q=Math.max(0,i-10);q<i;q++){a+=Math.abs(d[q].close-d[q].open);k++}
  if(bd>0&&rg>0&&bd>=.55*rg&&(!k||bd>=a/k)){x.mi=i;x.ml=Ll(i)}                  // Model #1 = the first thick candle against the sweep (thin ones are skipped)
  return null}
 if(i>x.mi&&C(i)<x.ml)return{side:up?'SELL':'BUY',ml:sg*x.ml,mi:x.mi,oh:sg*x.oh.p,ohI:x.oh.i,tb:x.tb};   // a BODY closes beyond Model #1: entry (a wick is not enough)
 return null}
function tapped(H,j,z){const o=H.findIndex(x=>x.i0==z.i);if(o<0)return false;for(let q=o+3;q<=j-2;q++)if(z.kind=='S'?H[q].h>=z.bot:H[q].l<=z.top)return true;return false}
// CRT PRO PLUS: the 6 CRT setups from the reference slides, one engine. Replaces CRT PRO (the old CRT indicator is not touched).
// 1 Classic (3 candles: range, sweep, entry candle) | 2 Two candle (entry inside the sweep candle) | 3 Inside bar | 4 Multiple candle | 5 Double purge | 6 Continuation
const KSET={klLook:30,kOHP:1,kOLP:1,kRB:1,kOB:1,kFVG:1,kIFVG:0,kBB:0};   // only OHP, OLP, FVG, OB, RB (CRT key level chart). IFVG and breaker are not used
function klPickS(H,j,ref,b,ex,fresh,en,c2c,tl){if(j<3)return null;const rng=ref.h-ref.l,tol=(tl||0)/100*rng;let kz=null;
 for(const z of klZones(H,j,KSET)){const sl=z.top==z.bot?.3*rng:.1*(z.top-z.bot);
  if(Math.min(z.top,ref.h)-Math.max(z.bot,ref.l)>.1*rng)continue;                // the range candle must not sit inside the key level
  if(b?!(en>z.top&&c2c>z.top):!(en<z.bot&&c2c<z.bot))continue;                  // wick only: entry back outside the key level
  if(fresh&&tapped(H,j,z))continue;                                              // key level must be untouched before the range candle
  if(z.t=='OB'){const ko=H.findIndex(x=>x.i0==z.i);if(ko<0)continue;const bull=H[ko].c>H[ko].o;if(b?bull:!bull)continue}   // sell CRT: OB must be a buy candle. buy CRT: OB must be a sell candle
  if(b){if(z.kind=='B'&&z.bot<=ref.l+.1*rng&&ex<=z.top+tol&&ex>=z.bot-sl-tol&&(!kz||z.top>kz.top))kz=z}
  else if(z.kind=='S'&&z.top>=ref.h-.1*rng&&ex>=z.bot-tol&&ex<=z.top+sl+tol&&(!kz||z.bot<kz.bot))kz=z}
 return kz}
function crtSetCalc(d,p){
 const n=d.length,S=[],bs=n>1?d[1].time-d[0].time:900,hs=p.htfMin*60;
 if(n<10||bs*4>hs)return{lines:[],sigs:S,marks:[],note:'The chart timeframe must be at most a quarter of the high timeframe'};
 const H=[],hi=new Array(n),need=Math.floor(hs/bs*.9),lab=crtHl(p.htfMin),md=String(p.candles||'both'),maxG=Math.max(1,(p.maxGap|0)+1);
 for(let i=0;i<n;i++){const o3=offAt(p,d[i].time),k=Math.floor((d[i].time+o3)/hs);let h=H[H.length-1];
  if(!h||h.k!=k){h={k,t0:k*hs-o3,i0:i,o:d[i].open,h:d[i].high,l:d[i].low,c:d[i].close,cnt:0};H.push(h)}
  h.h=Math.max(h.h,d[i].high);h.l=Math.min(h.l,d[i].low);h.c=d[i].close;h.cnt++;hi[i]=H.length-1}
 const t0=q=>H[q].t0,hr=q=>nyHour(H[q].t0,p),tsOn=p.htfMin==240&&p.timeSet&&p.timeSet!='off';
 // timeSet: A = candles starting 1am, 5am, 9am New York. B = 1pm, 5pm, 9pm New York.
 const tsOk=q=>{if(!tsOn)return true;const h=hr(q);return (p.timeSet.includes('A')&&[1,5,9].includes(h))||(p.timeSet.includes('B')&&[13,17,21].includes(h))};
 const inside=(r,m)=>H[m].h<=H[r].h&&H[m].l>=H[r].l,closeIn=(r,m)=>{const x=Math.max(H[m].o,H[m].c),y=Math.min(H[m].o,H[m].c);return x<=H[r].h&&y>=H[r].l};
 const mkSt=(j,g)=>{let ref=null,model='';
  if(j-g>=0&&H[j-g].cnt>=need&&H[j].k-H[j-g].k===g){
   if(g==1)ref=H[j-1];
   else{let full=true,ins=true,cls=true;for(let m=j-g+1;m<j;m++){if(H[m].cnt<need)full=false;if(!inside(j-g,m))ins=false;if(!closeIn(j-g,m))cls=false}
    if(full&&ins&&p.mInside!==false){ref=H[j-g];model='inside'}else if(full&&cls&&p.mMulti!==false){ref=H[j-g];model='multi'}}}
  return{hi:-Infinity,lo:Infinity,rsD:-1,rsU:-1,done:false,bear:null,bull:null,j,g,model,ref}};
 const upd=(s,c,i)=>{s.hi=Math.max(s.hi,c.high);s.lo=Math.min(s.lo,c.low);
  if(c.close<c.open){if(s.bear&&s.bear.e==i-1)s.bear.e=i;else s.bear={open:c.open,s:i,e:i}}
  if(c.close>c.open){if(s.bull&&s.bull.e==i-1)s.bull.e=i;else s.bull={open:c.open,s:i,e:i}}
  if(s.ref){if(s.rsD<0&&c.low<s.ref.l)s.rsD=i;if(s.rsU<0&&c.high>s.ref.h)s.rsU=i}};
 let live=[],cur=-1,A=[],B=[];const fired=new Set();
 for(let i=0;i<n;i++){
  const c=d[i],j=hi[i];
  live=live.filter(s=>!step(s,c,i));
  if(j!=cur){cur=j;B=A;A=[];for(let g=1;g<=maxG;g++){const s=mkSt(j,g);if(s.ref)A.push(s)}}
  A.forEach(s=>upd(s,c,i));B.forEach(s=>upd(s,c,i));
  const cands=[];if(md!='3')A.forEach(s=>cands.push([s,false]));if(md!='2')B.forEach(s=>cands.push([s,true]));
  for(const [st,m3] of cands){
   if(!st.ref||st.done||fired.has(st.j))continue;
   if(st.g==1&&(m3?p.m3===false:p.m2===false))continue;                       // m2 = Two candle, m3 = Classic
   const ref=st.ref,j2=st.j,c2=H[j2],rng=ref.h-ref.l,raidD=st.lo<ref.l,raidU=st.hi>ref.h;
   // ---- Model 6: Continuation. The sweep candle CLOSED beyond the range and never came back. Trade the retrace to its middle.
   if(raidD!=raidU&&p.mCont!==false&&cur!=j2&&H[cur].k-c2.k===1&&(raidD?c2.c<ref.l:c2.c>ref.h)){
    const sell=raidD,mid=(c2.o+c2.c)/2,from=H[cur].i0;
    let touched=false;for(let q=from;q<i;q++){if(sell?d[q].high>=mid:d[q].low<=mid){touched=true;break}}
    if(!touched||!(sell?c.close<mid:c.close>mid))continue;
    if(sell?p.useSell===false:p.useBuy===false)continue;
    const en=c.close,sl=sell?st.hi*(1+p.slBuf/100):st.lo*(1-p.slBuf/100),ct=p.contTP>0?p.contTP:1;
    const tp=sell?ref.l-ct*rng:ref.h+ct*rng,rr=(sell?en-tp:tp-en)/Math.abs(en-sl);
    if(!(rr>0)||rr<p.minRR)continue;
    const side=sell?'SELL':'BUY',s=mk(d,i,side,en,sl,Math.min(1,rr),rr);
    s.st='OPEN';s.txt=side+' | '+lab+' CRT PRO PLUS · Continuation';
    s.why='Reason: '+lab+' CRT PRO PLUS (Continuation). The '+lab+' candle closed '+(sell?'below the range low':'above the range high')+' and did not come back inside. Price retraced to the middle of that candle and was rejected. Stop beyond the continuation swing, target '+(sell?'the range low':'the range high')+' projected '+ct+'x the range.';
    s.meta={ref,lv:{open:mid,s:H[cur].i0,e:i},tp,rr,cs:c2.i0,bars:Math.round(hs/bs),kz:null,soup:'',run:0,m3:false,ts:[t0(j2-st.g),t0(j2),t0(j2)+hs],m1:null,model:'Continuation',pro:1};
    st.done=true;fired.add(j2);live.push(s);S.push(s);continue;
   }
   if(!(c2.c>=ref.l&&c2.c<=ref.h))continue;                                     // valid CRT: manipulation candle closes inside the CRT candle
   // ---- Models 1-5: sweep of the range, then reversal. Double purge = both sides swept, the LAST purge is the trade.
   const dbl=raidD&&raidU?(st.rsD>st.rsU?'D':'U'):null;
   if(!dbl&&raidD==raidU)continue;
   if(dbl&&p.mDouble===false)continue;
   if(!tsOk(j2))continue;
   if(m3&&!(H[cur].k-c2.k===1&&c2.cnt>=need&&c2.c>=ref.l&&c2.c<=ref.h))continue;   // Classic/3-candle: sweep candle closed back inside
   const M1=p.entry!='cisd'&&!m3&&!dbl;
   let side=null,en=c.close,lv,m1=null;
   if(M1){const r1=m1step(st,i,d,ref,c2,raidU),bb=r1&&r1.side=='BUY';
    if(r1&&(bb?p.useBuy!==false:p.useSell!==false)&&(bb?c.close<ref.h:c.close>ref.l)){m1=r1;side=r1.side;lv={open:r1.ml,s:r1.mi,e:i}}}
   else{
    const tbq=u=>{for(let q=i-1;q>=c2.i0;q--)if(u?d[q].close>ref.h:d[q].close<ref.l)return q;return -1};   // last candle that closed beyond the range (TBS)
    if(raidD&&(!raidU||dbl=='D')&&p.useBuy!==false&&c.close>ref.l){const q=p.fastEntry!==false?tbq(0):-1,cis=st.bear&&st.bear.e<i&&st.bear.e>=st.rsD&&c.close>st.bear.open;
     if(cis||(q>=0&&c.close>d[q].high)){side='BUY';lv=cis?st.bear:{open:d[q].high,s:q,e:i}}}
    if(raidU&&(!raidD||dbl=='U')&&p.useSell!==false&&c.close<ref.h){const q=p.fastEntry!==false?tbq(1):-1,cis=st.bull&&st.bull.e<i&&st.bull.e>=st.rsU&&c.close<st.bull.open;
     if(cis||(q>=0&&c.close<d[q].low)){side='SELL';lv=cis?st.bull:{open:d[q].low,s:q,e:i}}}
   }
   if(!side)continue;
   const b=side=='BUY',ex=b?st.lo:st.hi,kz=klPickS(H,j2,ref,b,ex,p.freshKL!==false,en,m3?c2.c:en,p.kTol);
   if(p.needKey!==false&&!kz)continue;
   let sl=p.slMode=='pct'?en*(b?1-p.slPct/100:1+p.slPct/100):(b?st.lo*(1-p.slBuf/100):st.hi*(1+p.slBuf/100));
   if(p.slMode=='zone'&&kz)sl=b?Math.min(kz.bot,st.lo)*(1-p.slBuf/100):Math.max(kz.top,st.hi)*(1+p.slBuf/100);
   const tp=b?ref.h:ref.l,rr=(b?tp-en:en-tp)/Math.abs(en-sl);if(!(rr>0)||rr<p.minRR)continue;
   const run=(b?ref.l-ex:ex-ref.h)/rng;if(p.maxRun>0&&run*100>p.maxRun)continue;
   let soup='TWS';for(let q=c2.i0;q<=i;q++)if(b?d[q].close<ref.l:d[q].close>ref.h){soup='TBS';break}
   if(M1)soup='TBS';else if(p.needTBS!==false&&soup!='TBS')continue;
   const mdl=dbl?'Double purge':st.g==1?(m3?'Classic':'Two candle'):(st.model=='inside'?'Inside bar':'Multiple candle');
   const rm=(b?(ref.h+ref.l)/2-en:en-(ref.h+ref.l)/2)/Math.abs(en-sl),s=mk(d,i,side,en,sl,p.tp1M=='mid'&&rm>0?Math.min(rm,rr):p.tp1R>0?Math.min(p.tp1R,rr):rr,rr);
   s.st='OPEN';s.txt=(b?'BUY':'SELL')+' | '+lab+' CRT PRO PLUS · '+mdl+' · '+(M1?'Model #1':'CISD');
   s.why='Reason: '+lab+' CRT PRO PLUS ('+mdl+'). The '+lab+' candle '+(b?'low':'high')+(dbl?' was purged after the other side had already been swept':' was swept')+(kz?' into a fresh key level':'')+', '+(M1?'a body closed beyond the old '+(b?'low':'high')+' (TBS), then a body closed beyond Model #1.':'then CISD confirmed on '+bs/60+'m.')+' Stop beyond the '+(kz?'key level and the ':'')+'sweep, TP1 at 50%, TP2 '+(b?'CRH':'CRL')+'.';
   s.meta={ref,lv,tp,rr,cs:c2.i0,bars:Math.round(hs/bs),kz,soup,run,m3,ts:[t0(j2-st.g),t0(j2),t0(j2)+hs],m1,model:mdl,pro:1};
   st.done=true;fired.add(j2);live.push(s);S.push(s)}}
 return{lines:[],sigs:S,marks:[]}}
const CRTPROPLUS={id:'crtproplus',name:'CRT PRO PLUS: 6 setups + key levels',calc:crtSetCalc,params:[
 ['htfMin','High timeframe in minutes (60 = 1H, 120 = 2H, 240 = 4H, 1440 = 1D)',240],
 ['m2','Model: Two candle (entry comes inside the sweep candle)',true],
 ['m3','Model: Classic (entry comes in the candle after the sweep candle)',true],
 ['mInside','Model: Inside bar (inside bars after the range candle, then the sweep)',true],
 ['mMulti','Model: Multiple candle (several candles close inside the range, then the sweep)',true],
 ['mDouble','Model: Double purge (both sides swept, trade the last purge)',true],
 ['mCont','Model: Continuation (candle closes beyond the range, trade the retrace to its middle)',true],
 ['contTP','Continuation target: range projected this many times beyond the range edge',1],
 ['maxGap','Most candles allowed between the range candle and the sweep candle',3],
 ['candles','Entry candle for Classic / inside / multiple: 2 = inside the sweep candle, 3 = the candle after it, both','both',['both','2','3']],
 ['entry','Entry inside the sweep candle: model1 = Old high, TBS, thick Model #1 body, cisd = CISD','model1',['model1','cisd']],
 ['fastEntry','CISD entry: also enter when a body closes back beyond the TBS candle extreme',true],
 ['needKey','Take a trade only when the sweep touched a key level (Continuation does not need one)',true],
 ['freshKL','The key level must be untouched (first tap) before the range candle',true],
 ['kTol','Key level touch tolerance in % of the range (0 = the wick must reach inside)',0],
 ['needTBS','CISD entry: a body must close beyond the CRT level (TBS), a wick alone (TWS) is not enough',true],
 ['maxRun','Skip when the sweep went further than this % of the range',35],
 ['timeSet','4H candle times, New York: A = 1am 5am 9am, B = 1pm 5pm 9pm, AB = both, off = any time','off',['A','B','AB','off']],
 ['slMode','Stop loss: zone = beyond the key level and the sweep, raid = beyond the sweep, pct = % of entry','zone',['zone','raid','pct']],
 ['slBuf','SL buffer beyond the level (%)',0.03],
 ['slPct','SL % of entry (only if mode = pct)',0.15],
 ['tp1M','TP1 target: mid = 50% of the range, R = fixed R','mid',['mid','R']],
 ['tp1R','TP1 in R (when TP1 target = R)',1],
 ['minRR','Minimum RR to the target',1],
 ['ny','New York alignment of the 4H candles',true],
 ['off','Candle alignment offset in hours (only if New York alignment is off)',3],
 ['style','Chart colours: plain or color','plain',['plain','color']],
 ['ext','Line extension (bars)',7],
 ['useSell','Enable SELL',true],['useBuy','Enable BUY',true]]};
const IND={crt:CRT,amd:AMD,smc:SMC,crtproplus:CRTPROPLUS};
const dpOf=I=>{const o={};I.params.forEach(q=>o[q[0]]=q[2]);return o};
const DP={};CRT.params.forEach(a=>{DP[a[0]]=a[2]});
const TDI={'1m':'1min','5m':'5min','15m':'15min','30m':'30min','1h':'1h','4h':'4h','1d':'1day'},TFL={'1m':'M1','5m':'M5','15m':'M15','30m':'M30','1h':'H1','4h':'H4','1d':'D1'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),MEM={},NOSTART=new Set();
const readJ=(p,d)=>{try{return JSON.parse(fs.readFileSync(p,'utf8'))}catch(e){return d}};
function config(){const c=readJ('config.json',null);if(c&&Array.isArray(c.watches)&&c.watches.length)return c;
 const mk=(sym,src)=>({name:sym.replace('/','')+'-crt',symbol:sym,source:src,tf:'15m',indicator:'crt',params:{...DP}});
 return{breakEvenAfterTP1:true,maxAgeCandles:3,watches:[...CRYPTO.map(x=>mk(x+'/USD','binance')),...FX.map(x=>mk(x,'twelvedata'))]}}
const ST=readJ('state.json',{sent:{},err:0});ST.sent=ST.sent||{};
let LAST=fs.existsSync('state.json')?fs.readFileSync('state.json','utf8'):'';
function save(){const ks=Object.keys(ST.sent);if(ks.length>400)ks.sort((a,b)=>ST.sent[a].ts-ST.sent[b].ts).slice(0,ks.length-400).forEach(k=>{delete ST.sent[k]});
 const s=JSON.stringify(ST,null,1);if(s!==LAST){fs.writeFileSync('state.json',s);LAST=s}}
async function post(chat,text,prot){try{const r=await fetch('https://api.telegram.org/bot'+TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text,parse_mode:'HTML',disable_web_page_preview:true,protect_content:!!prot})}),j=await r.json();return j.ok?{ok:true}:{ok:false,code:j.error_code,desc:j.description||'error'}}catch(e){return{ok:false,desc:e.message}}}
let SUBS={ids:[],at:0};
async function subscribers(){if(!MURL)return[];if(Date.now()-SUBS.at<45000)return SUBS.ids;   // paid members, read from the membership bot
 try{const r=await fetch(MURL,{headers:{Authorization:'Bearer '+MKEY}}),j=await r.json();if(!Array.isArray(j.ids))throw new Error('unexpected reply');SUBS={ids:j.ids.map(String),at:Date.now()}}
 catch(e){console.log('Members list error:',e.message);SUBS.at=Date.now()-30000}   // keep the last known list, try again in 15 s
 return SUBS.ids}
async function tg(text){if(!TOKEN){console.log('Telegram is not configured (token missing)');return false}
 let ok=false;
 if(CHAT){const r=await post(CHAT,text);ok=r.ok;if(!r.ok)console.log('Telegram error:',r.desc)}
 for(const id of (await subscribers()).filter(x=>x!==String(CHAT))){const r=await post(id,text,true);   // protected: members cannot forward or save the signal
  if(r.ok){if(!CHAT)ok=true}else if(r.code==403||/blocked|initiate|deactivated|not found/i.test(r.desc||''))NOSTART.add(id);else console.log('Send to',id,'failed:',r.desc);
  await sleep(60)}
 return ok}
async function candles(w){let d;
 if(w.source=='binance'){const r=await fetch('https://data-api.binance.vision/api/v3/klines?symbol='+w.symbol.split('/')[0]+'USDT&interval='+w.tf+'&limit=1000'),a=await r.json();if(!Array.isArray(a))throw new Error('Binance: '+(a.msg||r.status));
  d=a.map(x=>({time:Math.floor(x[0]/1000),open:+x[1],high:+x[2],low:+x[3],close:+x[4]}))}
 else{if(!TD)throw new Error('TWELVEDATA_KEY secret is missing');
  const r=await fetch('https://api.twelvedata.com/time_series?symbol='+encodeURIComponent(w.symbol)+'&interval='+(TDI[w.tf]||w.tf)+'&outputsize=1500&timezone=UTC&apikey='+TD),j=await r.json();if(j.status=='error'||!j.values)throw new Error('Twelve Data: '+(j.message||'no data'));
  d=j.values.slice().reverse().map(x=>({time:Math.floor(tdT(x.datetime)),open:+x.open,high:+x.high,low:+x.low,close:+x.close}))}
 d.pop();return d}   // the last candle is still forming
// what to send for one pair: a new signal (signal message, then the Tamil reason) and TP1 / TP2 / SL / break-even updates
function analyse(w,si,d,cfg){const I=IND[w.indicator||'crt']||CRT,pr={...dpOf(I),...(w.params||{})};P={crt:I===CRT||I===CRTPROPLUS?pr:{...DP}};TFN=[TFL[w.tf]||w.tf];TFI=0;BE=cfg.breakEvenAfterTP1!==false;SYMS[si]=SYMS[si]||[w.symbol,0,0,w.source=='binance'?'Crypto':'Forex'];
 const sg=I.calc(d,pr,H).sigs||[],key=s=>I.id+':'+w.symbol+':'+w.tf+':'+d[s.i].time,age=w.source=='binance'?(cfg.maxAgeCandles||3):6,L=sg[sg.length-1],out=[];
 sg.forEach(s=>{if(s.st)return;s.st='OPEN';for(let j=s.i+1;j<d.length;j++)if(step(s,d[j],j))break});
 const fresh=L&&d.length-1-L.i<age&&(L.st=='OPEN'||L.st=='TP1 hit')&&!ST.sent[key(L)]?key(L):null;
 if(fresh)out.push({k:fresh,kind:'sig',m:sigMsg(L,si,d)},{k:fresh,kind:'why',m:whyMsg(L,si,d)});
 sg.forEach(s=>{const k=key(s),n=ST.sent[k];if((n||k==fresh)&&s.st!='OPEN'&&(n?n.st:'OPEN')!=s.st)out.push({k,kind:'res',st:s.st,R:s.R,side:s.side,sym:w.symbol,ind:I.id,t:d[s.i].time,m:resMsg(s,si,s.st)})});
 return out}
const wkStart=(ms,dow)=>{const x=new Date(ms),back=(x.getUTCDay()-dow+7)%7;return Date.UTC(x.getUTCFullYear(),x.getUTCMonth(),x.getUTCDate()-back)};   // 00:00 UTC of the last Friday (5) or Monday (1)
function weekMsg(a,b){const L=(ST.log||[]).filter(x=>x.t*1000>=a&&x.t*1000<b);if(!L.length)return null;
 const n=L.length,tp=L.filter(x=>x.st.startsWith('TP')).length,t2=L.filter(x=>x.st=='TP2').length,sl=L.filter(x=>x.st=='SL').length,R=L.reduce((s,x)=>s+x.R,0),dow=new Date(a).getUTCDay()==1,pc=k=>Math.round(k*100/n)+'%',day=t=>new Date(t).toISOString().slice(0,10);
 return '📊 <b>வாராந்திர முடிவு</b> ('+(dow?'திங்கள் → திங்கள்':'வெள்ளி → வெள்ளி')+')\n📅 '+day(a)+' → '+day(b)+'\n\nமொத்த trades: '+n+'\n✅ TP1 அல்லது மேல்: '+tp+' ('+pc(tp)+')\n🎯 TP2: '+t2+' ('+pc(t2)+')\n❌ SL: '+sl+' ('+pc(sl)+')\n📈 நிகர R: '+(R>=0?'+':'')+R.toFixed(2)+'\n\nஇது அனுப்பிய சிக்னல்களின் முடிவு மட்டுமே. Spread, fees சேர்க்கப்படவில்லை.'}
async function pass(){const cfg=config(),PS=wanted(cfg),W=(cfg.watches||[]).filter(w=>!w.indicator||IND[w.indicator]).filter(w=>isWanted(w,PS)),errs=[];
 SYMS=W.map(w=>[w.symbol,0,0,w.source=='binance'?'Crypto':'Forex']);
 const slot=Math.floor(Date.now()/300000);let lastTD=0,k=0;
 for(let i=0;i<W.length;i++){const w=W[i];
  if(w.source!='binance'){const due=LOOP?Date.now()-(MEM[w.name]||0)>=FXMS:(slot+k)%FXE==0;k++;if(!due)continue;MEM[w.name]=Date.now();const gap=9000-(Date.now()-lastTD);if(gap>0)await sleep(gap);lastTD=Date.now()}
  try{const d=await candles(w);let skip=null;
   for(const o of analyse(w,i,d,cfg)){if(o.k===skip)continue;const ok=await tg(o.m);
    if(o.kind=='sig'){if(ok)ST.sent[o.k]={st:'OPEN',ts:Date.now()};else skip=o.k}
    else if(o.kind=='res'&&ok){ST.sent[o.k]={st:o.st,ts:Date.now()};if(o.R!=null)(ST.log=ST.log||[]).push({t:o.t,sym:o.sym,ind:o.ind,side:o.side,st:o.st,R:o.R})}}}
  catch(e){errs.push(w.name+': '+e.message)}}
 {const cw=wkStart(Date.now(),cfg.weekStart=='mon'?1:5);if(ST.wk==null)ST.wk=cw;else if(cw>ST.wk){const m=weekMsg(ST.wk,cw);if(!m||await tg(m)){ST.wk=cw;ST.log=(ST.log||[]).filter(x=>x.t*1000>Date.now()-30*864e5)}}}
 save();
 if(errs.length&&Date.now()-(ST.err||0)>36e5){ST.err=Date.now();save();await post(CHAT,'⚠️ Signal bot problem:\n'+errs.slice(0,6).join('\n'))}
 if(NOSTART.size&&CHAT&&Date.now()-(ST.nostart||0)>864e5){ST.nostart=Date.now();save();await post(CHAT,'ℹ️ These paid members have not pressed START in this bot yet (or blocked it): '+[...NOSTART].join(', '))}NOSTART.clear();
 console.log(new Date().toISOString(),'pass done,',W.length,'pairs,',errs.length,'errors')}
module.exports={pass,analyse,ST,CRT,DP,AMD,SMC,CRTPROPLUS,IND,dpOf,step,wkStart,weekMsg};
if(require.main===module){(async()=>{if(LOOP){for(;;){try{await pass()}catch(e){console.log(e)}await sleep(6e4)}}else await pass()})()}
