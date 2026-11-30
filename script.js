
const $=id=>document.getElementById(id);
const PER_PAGE=100;
let page=1,query='',timer=null,chart=null,selectedCoin=null,days=1,requestToken=0;

const money=n=>n==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:n<1?8:2}).format(n);
const compact=n=>n==null?'—':new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(n);
const pct=n=>n==null?'—':`${n>0?'+':''}${Number(n).toFixed(2)}%`;

function setChange(id,n){
const el=$(id);
el.textContent=pct(n);
el.className=`change ${n>=0?'positive':'negative'}`;
}

function clock(){
$('clock').textContent=new Date().toLocaleTimeString('en-GB');
}
setInterval(clock,1000);
clock();

async function api(url){
const r=await fetch(url);
const d=await r.json().catch(()=>({}));
if(!r.ok)throw new Error(d.error||`Request failed (${r.status})`);
return d;
}

async function loadGlobal(){
try{
const d=await api('/api/global');
const m=d.data;
if(!m)return;
$('global-cap').textContent=money(m.total_market_cap?.usd);
$('global-volume').textContent=money(m.total_volume?.usd);
$('btc-dominance').textContent=m.market_cap_percentage?.btc!=null?`${m.market_cap_percentage.btc.toFixed(1)}%`:'—';
const c=m.market_cap_change_percentage_24h_usd;
$('global-cap-change').textContent=`${pct(c)} / 24H`;
$('global-cap-change').className=c>=0?'positive':'negative';
}catch(e){
console.warn('Global stats:',e.message);
}
}

async function loadCoins(){
const token=++requestToken;
$('loading').hidden=false;
$('error-box').hidden=true;

try{
const p=new URLSearchParams({page,per_page:PER_PAGE});
if(query)p.set('query',query);

const data=await api(`/api/coins?${p}`);
if(token!==requestToken)return;

renderCoins(data);
$('results-label').textContent=query?`SEARCH RESULTS: ${query.toUpperCase()}`:'GLOBAL CRYPTO ASSETS';
$('last-updated').textContent=`UPDATED ${new Date().toLocaleTimeString()}`;
$('page-info').textContent=`PAGE ${page}`;
$('prev-button').disabled=page<=1;
$('next-button').disabled=!data.length||data.length<PER_PAGE;
$('feed-status').textContent='ONLINE';
$('asset-count').textContent=compact(data.length?data.length:'—');

}catch(e){
if(token!==requestToken)return;
$('error-text').textContent=e.message;
$('error-box').hidden=false;
$('feed-status').textContent='DEGRADED';
}finally{
if(token===requestToken)$('loading').hidden=true;
}
}

function renderCoins(coins){
const body=$('coin-list');
body.innerHTML='';

if(!Array.isArray(coins)||!coins.length){
body.innerHTML='<tr><td colspan="6">NO MATCHING ASSETS FOUND.</td></tr>';
return;
}

body.innerHTML=coins.map((c,i)=>{
const ch=c.price_change_percentage_24h;
return `<tr data-id="${esc(c.id)}" class="${selectedCoin?.id===c.id?'selected':''}">
<td><div class="asset-cell">
<span class="rank">${c.market_cap_rank??((page-1)*PER_PAGE+i+1)}</span>
<img src="${esc(c.image||'')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
<div><span class="asset-name">${esc(c.name)}</span><span class="asset-symbol">${esc(c.symbol)}</span></div>
</div></td>
<td>${money(c.current_price)}</td>
<td class="${ch>=0?'positive':'negative'}">${pct(ch)}</td>
<td>${compact(c.market_cap)}</td>
<td>${compact(c.total_volume)}</td>
<td class="spark">↗</td>
</tr>`;
}).join('');

body.querySelectorAll('tr[data-id]').forEach(row=>{
row.addEventListener('click',()=>{
const coin=coins.find(c=>c.id===row.dataset.id);
if(coin)selectCoin(coin);
});
});
}

function esc(s){
return String(s??'').replace(/[&<>"']/g,c=>({
'&':'&amp;',
'<':'&lt;',
'>':'&gt;',
'"':'&quot;',
"'":'&#39;'
}[c]));
}

async function selectCoin(coin){
selectedCoin=coin;
$('chart-coin-label').textContent=`${coin.symbol.toUpperCase()} / USD`;
$('chart-empty').textContent='LOADING PRICE HISTORY...';
$('chart-empty').style.display='grid';

document.querySelectorAll('#coin-list tr').forEach(r=>{
r.classList.toggle('selected',r.dataset.id===coin.id);
});

await loadChart();
}

async function loadChart(){
if(!selectedCoin)return;

try{
const d=await api(`/api/chart/${encodeURIComponent(selectedCoin.id)}?days=${days}`);
const points=d.prices||[];

if(!points.length)throw new Error('No historical data available for this asset.');

$('chart-empty').style.display='none';

const labels=points.map(p=>new Date(p[0]).toLocaleString([],days===1?{hour:'2-digit',minute:'2-digit'}:{month:'short',day:'numeric'}));
const values=points.map(p=>p[1]);

if(chart)chart.destroy();

chart=new Chart($('price-chart'),{
type:'line',
data:{
labels,
datasets:[{
data:values,
borderColor:'#d7ff3f',
backgroundColor:(ctx)=>{
const g=ctx.chart.ctx.createLinearGradient(0,0,0,280);
g.addColorStop(0,'rgba(215,255,63,.24)');
g.addColorStop(1,'rgba(215,255,63,0)');
return g;
},
fill:true,
tension:.28,
pointRadius:0,
pointHoverRadius:4,
borderWidth:2
}]
},
options:{
responsive:true,
maintainAspectRatio:false,
interaction:{intersect:false,mode:'index'},
plugins:{
legend:{display:false},
tooltip:{
backgroundColor:'#101922',
borderColor:'#40515b',
borderWidth:1,
titleColor:'#9aabb5',
bodyColor:'#d7ff3f',
displayColors:false,
callbacks:{label:c=>money(c.parsed.y)}
}
},
scales:{
x:{
grid:{color:'rgba(100,130,145,.09)'},
ticks:{color:'#72838d',maxTicksLimit:8,font:{family:'IBM Plex Mono',size:9}}
},
y:{
position:'right',
grid:{color:'rgba(100,130,145,.12)'},
ticks:{color:'#72838d',font:{family:'IBM Plex Mono',size:9},callback:v=>compact(v)}
}
}
}
});

}catch(e){
$('chart-empty').textContent=e.message.toUpperCase();
$('chart-empty').style.display='grid';
}
}

$('search-input').addEventListener('input',e=>{
clearTimeout(timer);
timer=setTimeout(()=>{
query=e.target.value.trim();
page=1;
loadCoins();
},450);
});

$('prev-button').addEventListener('click',()=>{
if(page>1){
page--;
loadCoins();
$('markets').scrollIntoView({behavior:'smooth'});
}
});

$('next-button').addEventListener('click',()=>{
page++;
loadCoins();
$('markets').scrollIntoView({behavior:'smooth'});
});

$('retry-button').addEventListener('click',()=>{
loadCoins();
loadGlobal();
});

document.querySelectorAll('.range').forEach(b=>{
b.addEventListener('click',()=>{
document.querySelectorAll('.range').forEach(x=>x.classList.remove('active'));
b.classList.add('active');
days=Number(b.dataset.days);
loadChart();
});
});

async function init(){
await Promise.all([loadCoins(),loadGlobal()]);

try{
const [btc,eth]=await Promise.all([
api('/api/coins?query=bitcoin&per_page=1'),
api('/api/coins?query=ethereum&per_page=1')
]);

if(btc[0]){
$('btc-price').textContent=money(btc[0].current_price);
setChange('btc-change',btc[0].price_change_percentage_24h);
$('btc-img').src=btc[0].image;
selectCoin(btc[0]);
}

if(eth[0]){
$('eth-price').textContent=money(eth[0].current_price);
setChange('eth-change',eth[0].price_change_percentage_24h);
$('eth-img').src=eth[0].image;
}

}catch(e){
console.warn(e.message);
}
}

init();

setInterval(()=>{
if(!document.hidden){
loadCoins();
loadGlobal();
}
},60000);
