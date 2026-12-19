const base=String(process.env.DAILY_DISCOVERY_APP_URL||'').replace(/\/$/,'');
const token=process.env.DAILY_DISCOVERY_TOKEN||'';
if(!base||!token){console.error('Missing DAILY_DISCOVERY_APP_URL or DAILY_DISCOVERY_TOKEN');process.exit(1)}
const response=await fetch(base+'/api/internal/daily-discovery',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},signal:AbortSignal.timeout(180000)});
const body=await response.json().catch(()=>({}));
console.log(JSON.stringify({status:response.status,...body}));
if(!response.ok||body.ok===false)process.exit(1);
