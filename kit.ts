export const server = String.raw`import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {normalize} from './validation.mjs';
const here = fileURLToPath(import.meta.url);
const page = readFileSync(new URL('./index.html',import.meta.url));
const schema = JSON.parse(readFileSync(new URL('./schema.json',import.meta.url),'utf8'));
export function serve(file='workspace.sqlite',port=0) {
  const db=new DatabaseSync(file);
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  const list=db.prepare('SELECT id,payload FROM entries ORDER BY id DESC');
  const server=createServer(async(req,res)=>{
    const reply=(status,data)=>{res.writeHead(status,{'content-type':'application/json'}); res.end(JSON.stringify(data));};
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
    const origin='http://127.0.0.1:'+server.address().port;
    if(req.headers.host!==new URL(origin).host || (req.headers.origin&&req.headers.origin!==origin))return reply(403,{error:'Local access only'});
    if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'content-type':'text/html;charset=utf-8'});res.end(page);return;}
    if(req.method==='GET'&&req.url==='/api/records')return reply(200,list.all().map(r=>({id:r.id,...JSON.parse(r.payload)})));
    if(req.headers['x-app']!=='studio')return reply(403,{error:'Use the local app'});
    const item=/^\/api\/records\/([1-9]\d{0,12})$/.exec(req.url);
    if(item&&req.method==='DELETE'){
      const n=db.prepare('DELETE FROM entries WHERE id=?').run(+item[1]).changes;
      return reply(n?200:404,{deleted:n});
    }
    if(!((req.method==='POST'&&req.url==='/api/records')||(req.method==='PUT'&&item)))return reply(404,{error:'Unknown route'});
    const chunks=[];let length=0;
    try{
      for await(const buf of req){length+=buf.length;if(length>16384)return reply(413,{error:'Too large'});chunks.push(buf);}
      const record=normalize(JSON.parse(Buffer.concat(chunks).toString('utf8')),schema);
      const data=JSON.stringify(record);
      if(item){
        if(!db.prepare('UPDATE entries SET payload=? WHERE id=?').run(data,+item[1]).changes)return reply(404,{error:'Not found'});
        return reply(200,{id:+item[1],...record});
      }
      const id=db.prepare('INSERT INTO entries (payload) VALUES (?)').run(data).lastInsertRowid;
      return reply(201,{id,...record});
    }catch{return reply(400,{error:'Check all required fields and formats'});}
  });
  server.once('close',()=>db.close());
  return server.listen(port,'127.0.0.1',()=>console.log(schema.name+' at http://127.0.0.1:'+server.address().port));
}
if(process.argv[1]&&resolve(process.argv[1])===here)serve(process.env.APP_DB||'workspace.sqlite',Number(process.env.PORT||8787));
`;
export const tests = String.raw`import test from "node:test";
import assert from "node:assert/strict";
import {once} from 'node:events';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {serve} from './server.mjs';
const schema=JSON.parse(readFileSync(new URL('./schema.json',import.meta.url),'utf8'));
test('page, validation, create, update, restart, search source and delete',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'studio-'));
 const file=join(folder,'test.db');
 let app=serve(file);
 await once(app,'listening');
 t.after(async()=>{if(app.listening)await new Promise(r=>app.close(r));rmSync(folder,{recursive:true,force:true});});
 const base=()=>'http://127.0.0.1:'+app.address().port;
 const req=(method='GET',body,suffix='')=>fetch(base()+'/api/records'+suffix,{method,headers:{'x-app':'studio','content-type':'application/json'},body:JSON.stringify(body)});
 const html=await (await fetch(base())).text();
 assert.match(html,/id="record"/);assert.ok(html.includes('api/records'));assert.ok(html.includes('id="search"'));
 const row={status:schema.states[0]};
 for(const f of schema.fields)row[f.key]=({number:"4",date:"2026-12-30",email:"a@example.org"})[f.type]||"Taylor";
 assert.equal((await req('POST',{})).status,400);
 assert.equal((await req('POST',{...row,extra:'x'})).status,400);
 assert.equal((await fetch(base()+'/api/records',{method:'POST',body:'{}'})).status,403);
 const made=await req('POST',row);
 assert.equal(made.status,201);const {id}=await made.json();
 row.status=schema.states.at(-1);
 assert.equal((await req('PUT',row,'/'+id)).status,200);
 await new Promise(r=>app.close(r));app=serve(file);await once(app,'listening');
 assert.deepEqual(await (await req()).json(),[{id,...row}]);
 assert.equal((await req('DELETE',undefined,'/'+id)).status,200);
 assert.deepEqual(await (await req()).json(),[]);
});
`;
export const client = String.raw`const byId=id=>document.getElementById(id);
const form=byId("record"), list=byId("items"), search=byId("search"), filter=byId("filter"), info=byId("info");
const local=location.protocol==="file:";
const key="studio-"+schema.key;
let entries=[], editing=null;
const make=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;return el;};
const option=s=>new Option(s,s);
for(const f of schema.fields){
 const label=make('label',f.label), input=document.createElement("input");
 input.name=f.key;input.type=f.type;input.required=true;input.maxLength=180;
 if(f.type==="number"){input.min="0";input.step="0.01";}
 label.append(input);byId("fields").append(label);
}
for(const state of schema.states){filter.add(option(state));byId("status").add(option(state));}
function refresh(){
 const found=entries.filter(r=>(!filter.value||r.status===filter.value)&&Object.values(r).join(" ").toLowerCase().includes(search.value.trim().toLowerCase()));
 list.replaceChildren();byId('count').textContent=found.length+" of "+entries.length;
 if(!found.length)list.append(make("p",entries.length?"No matches. Try another filter.":"Your first entry will appear here."));
 for(const row of found){
  const tile=document.createElement('article');
  tile.append(make("span",row.status),make('h3',row[schema.fields[0].key]));
  for(const f of schema.fields.slice(1))tile.append(make('p',f.label+" · "+row[f.key]));
  const edit=make("button","Edit"),remove=make("button","Delete");
  edit.onclick=()=>{editing=row.id;for(const el of form.elements)if(el.name)el.value=row[el.name];byId('save').textContent="Save changes";form.elements.namedItem("f0").focus();};
  remove.onclick=()=>{if(confirm("Delete this record?"))change("DELETE",null,row.id);};
  tile.append(edit,remove);list.append(tile);
 }
}
async function api(method,data,id){
 const res=await fetch('/api/records'+(id?'/'+id:''),{method,headers:{"X-App":"studio","Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});
 if(!res.ok)throw Error("Could not save. Check the fields and connection.");
 return res.json();
}
function clearEdit(){editing=null;form.reset();byId("save").textContent=schema.action;}
async function change(method,data,id){
 if(form.inert)return;
 form.inert=true;
 try{
  if(local){
   if(id&&!entries.some(r=>r.id===id))throw Error();
   const next=entries.filter(r=>r.id!==id);
   if(data)next.unshift({id:id||Date.now(),...normalize(data,schema)});
   localStorage.setItem(key,JSON.stringify(next));entries=next;
  }else{
   await api(method,data,id);
   entries=await api('GET');
  }
  clearEdit();refresh(); info.textContent=method==='DELETE'?'Deleted.':'Saved.';
 }catch{info.textContent="Check your fields and storage, then refresh before retrying.";}
 finally{form.inert=false;}
}
search.oninput=refresh;filter.onchange=refresh;byId("cancel").onclick=clearEdit;
form.onsubmit=e=>{e.preventDefault();change(editing?"PUT":"POST",Object.fromEntries(new FormData(form)),editing);};
byId("mode").textContent=local?"Local browser storage":"Local database";
async function init(){
 try{entries=local?JSON.parse(localStorage.getItem(key)||"[]"):await api("GET");refresh();}
 catch{form.inert=true;info.textContent="Could not load entries. Check your storage and reopen.";}
}
init();`;
export const css = String.raw`*{box-sizing:border-box}body{background:#f6f5f0;color:#142925;margin:0;font:16px/1.55 system-ui,sans-serif}header{background:radial-gradient(ellipse at 87% 115%,#ffffff2e,transparent 52%),var(--ink);padding:28px 7vw 52px;color:white}header div{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}h1,h2,h3,p{overflow-wrap:anywhere}h1{font-size:clamp(2.6rem,7vw,5.6rem);letter-spacing:-.065em;line-height:1.06;margin:42px 0 14px;max-width:950px}header p{font-size:1.12rem;max-width:42em;color:#ffffffdc}header a{color:white}main{display:grid;grid-template-columns:minmax(245px,2fr) minmax(0,3fr);gap:34px;max-width:1160px;margin:-22px auto 48px;width:88%}form,article{background:white;box-shadow:0 6px 32px #1231;border:1px solid #14292515;border-radius:20px;padding:22px;align-self:start}h2{margin-top:0}section{min-width:0;padding-top:50px}section h2{display:flex;justify-content:space-between;align-items:center;gap:10px}input,select,button{width:100%;border:1px solid #bac6c2;border-radius:10px;background:#fff;color:#172823;font:inherit;padding:10px 12px}input,select{margin:4px 0 14px;min-width:0}label{font-size:.9em;font-weight:600;display:block}button{width:auto;cursor:pointer;font-weight:600;margin:8px 5px 0 0}#save{background:var(--ink);color:white}#items article{margin:12px 0}article h3{margin:0 0 9px}article p{margin:4px 0}article span,#count{float:right;font-size:.83rem;color:var(--ink);font-weight:650;background:#edf1ee;border-radius:8px;padding:3px 10px}#info{font-size:.9rem;color:var(--ink)}.tools{display:flex;gap:10px}.tools select{width:39%}@media(max-width:690px){main{display:block;width:92%}section{padding-top:24px}form,article{padding:16px}header{padding-inline:5vw}}`;
export const validation = String.raw`export function normalize(input,schema){
 if(!input||typeof input!=='object'||Array.isArray(input)||!schema.states.includes(input.status)||Object.keys(input).length!==schema.fields.length+1)throw Error('Invalid record');
 const out={status:input.status};
 for(const f of schema.fields){
  const x=input[f.key];
  if(typeof x!=='string'||!x.trim()||x.length>180||/[\u0000-\u001f]/.test(x))throw Error('Invalid value');
  if(f.type==='number'&& !/^\d{1,12}(?:\.\d{1,2})?$/.test(x))throw Error('Invalid number');
  if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))throw Error('Invalid email');
  if(f.type==='date'&&(!/^\d{4}-\d\d-\d\d$/.test(x)||new Date(x+'T00:00:00Z').toISOString().slice(0,10)!==x))throw Error('Invalid date');
  out[f.key]=x.trim();
 }
 return out;
}
`;
