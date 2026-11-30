
require('dotenv').config();

const express=require('express');
const path=require('path');

const app=express();
const PORT=process.env.PORT||3000;
const API_KEY=process.env.COINGECKO_API_KEY;
const BASE='https://api.coingecko.com/api/v3';

if(!API_KEY||API_KEY==='your_demo_api_key_here'){
console.error('Missing COINGECKO_API_KEY. Set it in your hosting environment.');
process.exit(1);
}

const cache=new Map();
const CACHE_MS=30000;

async function cg(endpoint,params={}){
const u=new URL(BASE+endpoint);

for(const [k,v] of Object.entries(params)){
if(v!==undefined&&v!==null){
u.searchParams.set(k,String(v));
}
}

const key=u.toString();
const old=cache.get(key);

if(old&&Date.now()-old.at<CACHE_MS){
return old.data;
}

const r=await fetch(key,{
headers:{
accept:'application/json',
'x-cg-demo-api-key':API_KEY
}
});

if(!r.ok){
const e=new Error(
r.status===429
?'CoinGecko rate limit reached. Wait a moment and retry.'
:r.status===401||r.status===403
?'CoinGecko API key is invalid or not authorized.'
:`CoinGecko returned ${r.status}.`
);
e.status=r.status;
throw e;
}

const data=await r.json();
cache.set(key,{at:Date.now(),data});
return data;
}

function fail(res,e){
console.error(e.message);
res.status(e.status||500).json({
error:e.message||'Market data request failed.'
});
}

app.use(express.static(__dirname));

app.get('/api/coins',async(req,res)=>{
try{
const query=String(req.query.query||'').trim().slice(0,80);
const page=Math.min(Math.max(parseInt(req.query.page,10)||1,1),100);
const perPage=Math.min(Math.max(parseInt(req.query.per_page,10)||100,1),250);

let params={
vs_currency:'usd',
order:'market_cap_desc',
per_page:perPage,
page,
sparkline:false,
price_change_percentage:'24h'
};

if(query){
const found=await cg('/search',{query});
const ids=(found.coins||[]).slice(0,250).map(c=>c.id);

if(!ids.length)return res.json([]);

params={
vs_currency:'usd',
ids:ids.join(','),
order:'market_cap_desc',
per_page:Math.min(perPage,ids.length),
page:1,
sparkline:false,
price_change_percentage:'24h'
};
}

const coins=await cg('/coins/markets',params);
res.json(coins);

}catch(e){
fail(res,e);
}
});

app.get('/api/global',async(req,res)=>{
try{
res.json(await cg('/global'));
}catch(e){
fail(res,e);
}
});

app.get('/api/chart/:id',async(req,res)=>{
try{
const days=String(req.query.days||'1');
const allowed=new Set(['1','7','30','90','365']);

if(!allowed.has(days)){
return res.status(400).json({error:'Invalid chart range.'});
}

const data=await cg(
`/coins/${encodeURIComponent(req.params.id)}/market_chart`,
{
vs_currency:'usd',
days,
interval:days==='1'?'hourly':'daily'
}
);

res.json(data);

}catch(e){
fail(res,e);
}
});

app.get('*',(req,res)=>{
res.sendFile(path.join(__dirname,'index.html'));
});

app.listen(PORT,()=>{
console.log(`CryptoMarket Gotham running on port ${PORT}`);
});
