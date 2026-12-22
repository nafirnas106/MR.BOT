// Back-test of the CRT rule sets (4H CRT, 15m execution). Real market: GitHub > Actions > backtest > Run workflow. Demo data: BT_DEMO=1 node backtest.js
const B=require('./bot.js'),IND=['smc','crtpro'].includes(process.env.BT_IND)?process.env.BT_IND:'crt',I=B.IND[IND],DP=B.dpOf(I),fs=require('fs');
const CC=+(process.env.BT_COST_CRYPTO||0.10),CF=+(process.env.BT_COST_FOREX||0.02),DAYS=+(process.env.BT_DAYS||90),DEMO=!!process.env.BT_DEMO,TDK=process.env.TWELVEDATA_KEY||'';
const CRYPTO=['BTC','ETH','BNB','SOL','XRP','ADA','DOGE','TRX','AVAX','LINK'],FX=['XAU/USD','EUR/USD','GBP/USD','USD/JPY','AUD/USD','USD/CAD','USD/CHF','NZD/USD','EUR/JPY','GBP/JPY'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const tdT=s=>Date.parse((s.length==10?s+'T00:00:00':s.replace(' ','T'))+'Z')/1000;
const BASE=IND=='crt'?{...DP,htfMin:240}:{...DP};   // CRT PRO and SMC bring their own defaults
const SETS=IND=='crtpro'?[
['A all 4 models',{}],
['B 2-candle and 3-candle only',{mMulti:false,mInside:false}],
['C 2-candle only (Model #1)',{m3:false,mMulti:false,mInside:false}],
['D 3-candle only',{m2:false,mMulti:false,mInside:false}],
['E multiple-candle and inside-bar only',{m2:false,m3:false}],
['F all, stop beyond the sweep only',{slMode:'raid'}],
['G all, key level not fresh (control)',{freshKL:false}],
['H all, no key level (control)',{needKey:false}]
]:IND=='smc'?[
['A no key level (control)',{poi:false,slMode:'qml'}],
['B SMC key level, stop beyond zone',{poi:true,slMode:'zone'}],
['C SMC key level, stop under QML',{poi:true,slMode:'qml'}],
['D B + market entry on the MSS',{poi:true,slMode:'zone',entry:'mss'}],
['E B + minimum RR 3',{poi:true,slMode:'zone',minRR:3}],
['F B + key levels from 1H',{poi:true,slMode:'zone',poiTf:60}],
['G B + FVG left in the drop',{poi:true,slMode:'zone',needImb:true}]
]:[
['A 3 candles, strict',{candles:'3',kTol:0,fastEntry:true,timeSet:'A'}],
['B 2 candles, strict',{candles:'2',kTol:0,fastEntry:true,timeSet:'A'}],
['C both, strict',{candles:'both',kTol:0,fastEntry:true,timeSet:'A'}],
['D both, strict, sessions AB',{candles:'both',kTol:0,fastEntry:true,timeSet:'AB'}],
['E both, every 4H candle',{candles:'both',kTol:0,fastEntry:true,timeSet:'off'}],
['F both, touch 10%',{candles:'both',kTol:10,fastEntry:true,timeSet:'A'}],
['G both, no key level (control)',{candles:'both',needKey:false,kTol:0,fastEntry:true,timeSet:'A'}]
];
function rnd(seed){let s=seed;return()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296}}
function demoData(seed){const r=rnd(seed),n=DAYS*96;let t=Math.floor(Date.now()/1000/900)*900-n*900,c=100,d=[];for(let i=0;i<n;i++){const v=.0035*(r()-.5)*2*c+Math.sin(i/300)*.0004*c,o=c,cl=c+v;d.push({time:t+i*900,open:o,high:Math.max(o,cl)+r()*.0015*c,low:Math.min(o,cl)-r()*.0015*c,close:cl});c=cl}return d}
async function binance(sym){let end=Date.now(),out=[];const need=DAYS*96;while(out.length<need){const r=await fetch('https://data-api.binance.vision/api/v3/klines?symbol='+sym+'USDT&interval=15m&limit=1000&endTime='+end),a=await r.json();if(!Array.isArray(a)||!a.length)throw new Error('Binance: '+(a.msg||r.status));out=a.map(x=>({time:Math.floor(x[0]/1000),open:+x[1],high:+x[2],low:+x[3],close:+x[4]})).concat(out);end=a[0][0]-1;if(a.length<1000)break}
out=out.filter((x,i)=>!i||x.time>out[i-1].time);out.pop();return out}
async function twelve(sym){const r=await fetch('https://api.twelvedata.com/time_series?symbol='+encodeURIComponent(sym)+'&interval=15min&outputsize=5000&timezone=UTC&apikey='+TDK),j=await r.json();if(j.status=='error'||!j.values)throw new Error('Twelve Data: '+(j.message||'no data'));const d=j.values.slice().reverse().map(x=>({time:Math.floor(tdT(x.datetime)),open:+x.open,high:+x.high,low:+x.low,close:+x.close}));d.pop();return d}
const done=s=>s.st=='TP2'||s.st=='SL'||s.st=='TP1 then BE'||s.st=='TP1 then SL';
function tally(list){const n=list.length,a=list.filter(s=>s.st=='TP2').length,p=list.filter(s=>s.st.startsWith('TP1')).length,l=list.filter(s=>s.st=='SL').length,R=list.reduce((x,s)=>x+s.R2,0),m=n?R/n:0,sd=n>1?Math.sqrt(list.reduce((x,s)=>x+(s.R2-m)*(s.R2-m),0)/(n-1)):0;return{n,a,p,l,R,avg:m,ci:n>1?1.96*sd/Math.sqrt(n):0}}
async function main(){
 const jobs=[...CRYPTO.map(x=>({name:x+'/USD',kind:'crypto',get:()=>DEMO?demoData(x.length*97+x.charCodeAt(0)):binance(x)}))];
 if(DEMO||TDK)FX.forEach((x,i)=>jobs.push({name:x,kind:'forex',get:async()=>{if(DEMO)return demoData(500+i);await sleep(9000);return twelve(x)}}));
 else console.log('Forex skipped: TWELVEDATA_KEY is not set');
 const res=SETS.map(()=>[]),used=[];let t0=Infinity,t1=0;
 for(const j of jobs){let d;try{d=await j.get()}catch(e){console.log('skip',j.name,e.message);continue}
  used.push(j.name);t0=Math.min(t0,d[0].time);t1=Math.max(t1,d[d.length-1].time);
  SETS.forEach((s,k)=>{const sg=I.calc(d,{...BASE,...s[1]}).sigs;sg.forEach(x=>{if(x.st)return;x.st='OPEN';for(let q=x.i+1;q<d.length;q++)if(B.step(x,d[q],q))break});sg.splice(0,sg.length,...sg.filter(done));sg.forEach(x=>{x.t=d[x.i].time;x.pair=j.name;x.kind=j.kind;x.R2=x.R-(j.kind=='crypto'?CC:CF)/100*x.entry/Math.abs(x.entry-x.sl)});res[k].push(...sg)})}
 const cut=t0+(t1-t0)*.7,days=((t1-t0)/86400).toFixed(0);
 const rows=SETS.map((s,k)=>{const all=tally(res[k]),tr=tally(res[k].filter(x=>x.t<cut)),te=tally(res[k].filter(x=>x.t>=cut));return{name:s[0],all,tr,te}});
 const pc=(a,n)=>n?Math.round(a*100/n)+'%':'-',f=v=>(v>=0?'+':'')+v.toFixed(2);
 let o='# '+(IND=='crtpro'?'CRT PRO back-test: 4 models, fresh key level (4H CRT, 15m execution)':IND=='smc'?'SMC back-test: sweep, key level, MSS (15m, key levels from 4H)':'CRT back-test: 4H CRT, 15m execution')+'\n'+(DEMO?'**DEMO data (random walk). Only the mechanics are tested here, win rates mean nothing.**\n':'Real market data. Costs are included: crypto '+CC+'% and forex '+CF+'% of the price per trade (round trip), no slippage.\n')+'\nPairs tested: '+used.length+' ('+used.join(', ')+') over about '+days+' days. First 70% of the time = training, last 30% = test.\n\n';
 o+='| Rule set | Trades | TP1 hit | TP2 hit | SL hit | Net R | Avg R (95% range) | Training avg R | Test avg R |\n|---|---|---|---|---|---|---|---|---|\n';
 rows.forEach(r=>{o+='| '+r.name+' | '+r.all.n+' | '+(r.all.a+r.all.p)+' ('+pc(r.all.a+r.all.p,r.all.n)+') | '+r.all.a+' ('+pc(r.all.a,r.all.n)+') | '+r.all.l+' ('+pc(r.all.l,r.all.n)+') | '+f(r.all.R)+' | '+f(r.all.avg)+' (+/-'+r.all.ci.toFixed(2)+') | '+(r.tr.n?f(r.tr.avg):'-')+' ('+r.tr.n+') | '+(r.te.n?f(r.te.avg):'-')+' ('+r.te.n+') |\n'});
 const ctl=r=>r.name.includes('control'),cand=rows.filter(r=>!ctl(r)&&r.tr.n>=20&&r.te.n>=10&&r.tr.avg>0&&r.te.avg>0),ok=cand.filter(r=>r.all.n>=30&&r.all.avg-r.all.ci>0).sort((a,b)=>b.te.R-a.te.R);
 o+='\nR = profit in units of the stop-loss distance (TP1 closes half, the rest runs to TP2, break-even after TP1). Net R and the averages are after costs. The range is the 95% uncertainty of the average: if it includes zero, the edge is not proven.\n';
 o+=DEMO?'\nBest rule set: not decided on demo data. Run it on the real market.\n':ok.length?'\nBest rule set: **'+ok[0].name+'** (positive in training and in test, and its 95% range stays above zero).\n':cand.length?'\nNo rule set has a proven edge after costs. Positive in both training and test, but not proven: '+cand.map(r=>r.name).join('; ')+'. Forward-test on demo only.\n':'\nNo rule set was positive in both training and test after costs. Do not trade these rules.\n';
 o+='\nTrades by market (rule set '+(IND=='smc'?'B':IND=='crtpro'?'A':'C')+'):\n';['crypto','forex'].forEach(m=>{const t=tally(res[IND=='smc'?1:IND=='crtpro'?0:2].filter(x=>x.kind==m));o+='- '+m+': '+t.n+' trades, TP1 or better '+pc(t.a+t.p,t.n)+', SL '+pc(t.l,t.n)+', net '+f(t.R)+' R\n'});
 console.log(o);fs.writeFileSync('backtest-result.md',o);if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,o)}
main().catch(e=>{console.log(e);process.exit(1)});
