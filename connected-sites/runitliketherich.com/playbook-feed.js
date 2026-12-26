(() => {
'use strict';
const root=document.querySelector('[data-playbook]');if(!root)return;
const full=root.dataset.playbook==='full',list=root.querySelector('[data-cards]'),status=root.querySelector('[data-status]'),more=root.querySelector('[data-more]');
const types=full?['posts','notes']:['posts'];const cacheKey='riltr-playbook-v1';let records={posts:[],notes:[]},state={posts:'loading',notes:'loading'},selected='all',shown=24, busy=false, generation=0;
const el=(tag,cls,text)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
function safe(v){try{let u=new URL(v);return u.protocol==='https:'?u.href:''}catch{return ''}}
function valid(x){return x&&typeof x.id==='string'&&typeof x.title==='string'&&safe(x.url)&&['posts','notes'].includes(x.kind)}
function unique(items){let m=new Map();for(const x of items)if(valid(x))m.set(x.id,x);return [...m.values()].sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0))}
try{const prev=JSON.parse(localStorage.getItem(cacheKey)||'{}');for(const k of types)records[k]=unique(prev[k]||[])}catch{}
function save(){try{let old=JSON.parse(localStorage.getItem(cacheKey)||'{}');for(const k of types)old[k]=records[k];localStorage.setItem(cacheKey,JSON.stringify(old))}catch{}}
function link(url,label,cls){let a=el('a',cls,label);a.href=safe(url)||'https://runitliketherich.substack.com/';a.target='_blank';a.rel='noopener noreferrer';return a}
function card(x){let a=el('article',full?'pb-card'+(x.kind==='notes'?' quick':''):'card');if(safe(x.image)){let im=el('img');im.src=safe(x.image);im.alt='';im.loading='lazy';im.referrerPolicy='no-referrer';if(!full){im.style.aspectRatio='16/9';im.style.objectFit='cover';im.style.width='100%';im.style.borderRadius='10px'}im.addEventListener('error',()=>im.remove());a.append(im)}
 let body=full?el('div','body'):a;let meta=el('div',full?'pb-meta':'tag',x.category+(x.kind==='notes'?' · Quick Take':''));if(x.paid)meta.append(document.createTextNode(' · Member post'));if(x.date&&Number.isFinite(Date.parse(x.date))){let d=el('time','',new Date(x.date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}));d.dateTime=x.date;if(!full)d.style.marginLeft='6px';meta.append(document.createTextNode(' · '),d)}body.append(meta);
 if(x.kind==='notes'&&x.excerpt){body.append(el('p','',x.excerpt))}else{let h=el(full?'h2':'h3');h.append(link(x.url,x.title));body.append(h);if(x.excerpt&&x.excerpt!==x.title)body.append(el('p','',x.excerpt))}body.append(link(x.url,x.kind==='notes'?'Read on Substack →':'Read article →','go'));if(full)a.append(body);return a}
function draw(){let all=unique(types.flatMap(k=>records[k]));let q=(root.querySelector('#pb-search')?.value||'').toLowerCase().trim(),cat=root.querySelector('#pb-category')?.value||'';let items=all.filter(x=>(selected==='all'||x.kind===selected)&&(!cat||x.category===cat)&&(!q||[x.title,x.excerpt,x.category].join(' ').toLowerCase().includes(q)));
 let available=items.length;
 if(full&&selected==='all'){
   let posts=items.filter(x=>x.kind==='posts'),notes=items.filter(x=>x.kind==='notes'),rows=Math.min(posts.length,Math.ceil(shown/2)),parts=[];
   list.classList.toggle('is-magazine',rows>0);
   if(rows){
     let head=el('div','magazine-head');head.append(el('h2','','Articles'),el('h2','','Quick Takes · Notes'));parts.push(head);
     for(let i=0;i<rows;i++){
       let row=el('div','magazine-row'),side=el('div','magazine-notes');let pair=notes.slice(i*2,i*2+2);
       row.append(card(posts[i]));
       pair.forEach(n=>side.append(card(n)));
       if(!pair.length&&i===0)side.append(el('p','magazine-empty',state.notes==='loading'?'Loading Notes…':'No matching Notes.'));
       row.append(side);parts.push(row);
     }
     if(rows===posts.length&&notes.length>rows*2&&shown>rows*2){
       parts.push(el('h2','notes-more-title','More Notes'));
       let extra=el('div','notes-more-grid');notes.slice(rows*2,shown).forEach(n=>extra.append(card(n)));parts.push(extra);
     }
     available=posts.length*2>notes.length?posts.length*2:notes.length;
   }else{parts=notes.slice(0,shown).map(card);available=notes.length}
   list.replaceChildren(...parts);
 }else{
   list.classList.remove('is-magazine');list.replaceChildren(...items.slice(0,full?shown:3).map(card));
 }
 if(!items.length&&!busy){let empty=el('div','empty','No matching items are available here yet. ');empty.append(link('https://runitliketherich.substack.com/archive','Browse articles on Substack'));list.append(empty)}
 if(more)more.hidden=available<=shown;
 let relevant=types.filter(k=>selected==='all'||selected===k),pending=relevant.some(k=>state[k]==='loading'),limited=relevant.some(k=>state[k]==='partial'||state[k]==='error');
 if(status)status.textContent=(full?items.length+' item'+(items.length===1?'':'s')+' · ':'')+(pending?'Updating from Substack…':limited?'Some content may be temporarily unavailable. Showing what we have; use Substack for the complete archive.':'Up to date from Substack.');
}
async function syncKind(kind,token){let fresh=[],cursor='',seen=new Set(),received=false;try{for(let p=0;p<(full?250:1);p++){let url='/api/playbook?kind='+kind+(cursor?'&cursor='+encodeURIComponent(cursor):'');let r=await fetch(url,{signal:AbortSignal.timeout(50000)});if(!r.ok)throw Error('Feed unavailable');let data=await r.json();if(token!==generation)return;if(!Array.isArray(data.items))throw Error('Unexpected feed');received=true;fresh=unique([...fresh,...data.items]);records[kind]=unique([...records[kind],...fresh]);save();draw();if(!full||!data.next){state[kind]=(!full||data.complete)?'ok':'partial';if(data.complete&&full)records[kind]=fresh;save();return}if(seen.has(data.next)){state[kind]='partial';return}seen.add(data.next);cursor=data.next;await new Promise(r=>setTimeout(r,120))}state[kind]='partial'}catch{if(token!==generation)return;state[kind]=received?'partial':'error'}}
async function refresh(){if(busy)return;busy=true;const token=++generation;for(const k of types)state[k]='loading';draw();await Promise.all(types.map(k=>syncKind(k,token)));if(token!==generation)return;busy=false;draw()}
if(full){root.querySelectorAll('[data-kind]').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.kind;shown=24;root.querySelectorAll('[data-kind]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));draw()}));root.querySelector('#pb-search').addEventListener('input',()=>{shown=24;draw()});root.querySelector('#pb-category').addEventListener('change',()=>{shown=24;draw()});more.addEventListener('click',()=>{shown+=24;draw()})}
refresh();setInterval(()=>{if(document.visibilityState==='visible')refresh()},30*60*1000);
})();