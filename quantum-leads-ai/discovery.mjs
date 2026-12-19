const USER_AGENT='QuantumLeadsAI/1.1 (public prospect research)';
const QUERIES=[
 'memecoin trading bot','meme coin scanner','new token discovery tool','wallet tracker crypto',
 'solana token scanner','pump.fun analytics','memecoin alerts','crypto trading signals',
 'looking for memecoin tools','best crypto research platform'
];
const topic=/\\b(memecoin|meme coin|meme token|pump\\.fun|solana token|token scanner|wallet tracker|crypto trading|trading bot|trading signals|token discovery|launchpad)\\b/i;
const intent=[
 /\\b(looking for|searching for|need|want|recommend|suggest|anyone know|what do you use|which .* (tool|bot|scanner|platform))\\b/i,
 /\\b(alternative to|best .* (scanner|bot|tracker|analytics)|how do i find|how can i track)\\b/i
];
const promo=/\\b(i built|we built|launching|introducing|our product|my product|check out my|buy now|presale live)\\b/i;
const headers={'user-agent':USER_AGENT,'accept':'application/json, application/atom+xml, application/rss+xml, text/xml'};
async function get(url,kind='json'){
 const r=await fetch(url,{headers,signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 return kind==='text'?r.text():r.json();
}
function score(title='',body=''){
 const text=(title+' '+body).slice(0,12000);
 if(!topic.test(text)||promo.test(text)||!intent.some(x=>x.test(text)))return null;
 let points=65;
 if(/\\b(looking for|need|recommend|anyone know|what do you use)\\b/i.test(text))points+=15;
 if(/\\b(scanner|wallet tracker|alerts|analytics|new token|memecoin)\\b/i.test(text))points+=10;
 return {score:Math.min(points,95),intent:'Public post expresses a request or search for crypto/memecoin discovery or trading tools'};
}
function xmlItems(xml){
 return [...xml.matchAll(/<item>([\\s\\S]*?)<\\/item>/gi)].map(m=>{
  const block=m[1],tag=n=>(block.match(new RegExp('<'+n+'[^>]*>([\\s\\S]*?)<\\/'+n+'>','i'))||[])[1]||'';
  const clean=s=>s.replace(/<!\\[CDATA\\[|\\]\\]>/g,'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').trim();
  return {title:clean(tag('title')),link:clean(tag('link')),description:clean(tag('description')),source:clean(tag('source'))};
 });
}
export async function discoverPublic(query,pool,log){
 const custom=String(query||'').trim();
 const queries=[...QUERIES,...(custom?[custom]:[])].slice(0,10);
 const found=[],errors=[],seen=new Set(),sourceCounts={};
 const add=(item)=>{
  const s=score(item.title,item.body);
  if(!s||!item.url||seen.has(item.url))return;
  seen.add(item.url);
  found.push({name:item.name||'Public community member',company:item.community,source:item.source,source_url:item.url,score:s.score,intent:s.intent,notes:(item.title+' — '+(item.body||'')).slice(0,900),created_at:item.created_at||new Date().toISOString()});
  sourceCounts[item.source]=(sourceCounts[item.source]||0)+1;
 };
 // Bluesky public search: public posts only; no private messages or profile harvesting.
 for(const q of queries.slice(0,6)){
  try{
   const url='https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q='+encodeURIComponent(q)+'&limit=50&sort=latest';
   const d=await get(url);
   for(const p of d.posts||[]){
    const a=p.author||{},r=p.record||{};
    add({title:r.text||'',body:r.text||'',url:'https://bsky.app/profile/'+(a.handle||a.did)+'/post/'+p.uri.split('/').pop(),name:a.handle?'@'+a.handle:'Bluesky member',community:'Bluesky',source:'Bluesky public search',created_at:p.indexedAt});
   }
  }catch(e){errors.push('Bluesky: '+e.message);break}
 }
 // Google News RSS indexes public web articles and public discussion pages.
 for(const q of queries.slice(0,5)){
  try{
   const xml=await get('https://news.google.com/rss/search?q='+encodeURIComponent(q)+'&hl=en-US&gl=US&ceid=US:en','text');
   for(const p of xmlItems(xml))add({title:p.title,body:p.description,url:p.link,name:p.source||'Public web result',community:p.source||'Web',source:'Google News public index'});
  }catch(e){errors.push('Google News RSS: '+e.message);break}
 }
 // Hacker News remains a secondary source; scoring is crypto/memecoin-specific.
 for(const q of queries.slice(0,5)){
  try{
   const d=await get('https://hn.algolia.com/api/v1/search_by_date?query='+encodeURIComponent(q)+'&tags=story&hitsPerPage=50');
   for(const p of d.hits||[])add({title:p.title||'',body:p.story_text||'',url:p.url||'https://news.ycombinator.com/item?id='+p.objectID,name:p.author?'@'+p.author:'Hacker News member',community:'Hacker News',source:'Hacker News public search',created_at:p.created_at});
  }catch(e){errors.push('Hacker News: '+e.message);break}
 }
 let added=0,duplicates=0;
 for(const x of found){
  const r=await pool.query(`INSERT INTO leads(name,company,email,source,source_url,status,score,intent,notes,created_at,updated_at)
   VALUES($1,$2,'',$3,$4,$5,$6,$7,$8,$9,NOW()) ON CONFLICT(source_url) DO NOTHING RETURNING id`,
   [x.name,x.company,x.source,x.source_url,x.score>=80?'Qualified':'New',x.score,x.intent,x.notes,x.created_at]);
  if(r.rowCount)added++;else duplicates++;
 }
 await log('discovery.completed',`queries=${queries.join(';')}; added=${added}; duplicates=${duplicates}`);
 return {query:queries.join(' | '),scanned:found.length,added,duplicates,results:found.slice(0,60),sources:Object.keys(sourceCounts).map(k=>k+' ('+sourceCounts[k]+')'),errors,note:'Public-source research only: Bluesky public search, Google News RSS and Hacker News. Scores are heuristic buying-intent signals, not confirmed buyers. Original evidence links are saved; no private content, personal email harvesting or automated outreach.'};
}
