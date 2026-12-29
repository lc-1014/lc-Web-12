const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const DIR=process.env.DATA_DIR||__dirname,DB=path.join(DIR,'data.json'),PUB=path.join(__dirname,'public');
let db={works:[],users:{}};try{db=JSON.parse(fs.readFileSync(DB))}catch{}
const save=()=>fs.writeFileSync(DB,JSON.stringify(db));
const type={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpeg':'image/jpeg'};
const send=(r,c,d)=>{r.writeHead(c,{'Content-Type':'application/json'});r.end(JSON.stringify(d))};
const body=q=>new Promise((ok,no)=>{let a=[],n=0;q.on('data',c=>{n+=c.length;n>2e7?(no(),q.destroy()):a.push(c)});q.on('end',()=>{try{ok(JSON.parse(Buffer.concat(a)))}catch{no()}})});
http.createServer(async(q,r)=>{try{
 const u=new URL(q.url,'http://x').pathname,id=u.split('/')[3],me=String(q.headers['x-user']||'');
 if(u.startsWith('/api/works')){
  if(q.method==='GET')return send(r,200,db.works.map(({owner,...w})=>({...w,mine:owner===me})));
  if(me.length<20)return send(r,401,{});
  if(q.method==='POST'){const b=await body(q);
   if(!/^data:image\/(jpeg|png|webp);base64,/.test(b.image)||!Array.isArray(b.colors))return send(r,400,{});
   db.works.unshift({id:crypto.randomUUID(),owner:me,image:b.image,colors:b.colors.slice(0,5).filter(c=>/^#[0-9a-f]{6}$/.test(c)),title:String(b.title||'未命名').slice(0,40),story:String(b.story||'').slice(0,500),cat:String(b.cat||'景色'),author:String(b.author||'我').slice(0,20),date:new Date().toISOString().slice(0,10)});
   save();return send(r,201,{})}
  if(q.method==='DELETE'){db.works=db.works.filter(w=>!(w.id===id&&w.owner===me));save();return send(r,200,{})}
 }
 if(u==='/api/me'){if(me.length<20)return send(r,401,{});
  if(q.method==='PUT'){const b=await body(q);db.users[me]={name:String(b.name||'我').slice(0,20),tag:String(b.tag||'').slice(0,30),bio:String(b.bio||'').slice(0,300),favs:(b.favs||[]).slice(0,500)};save()}
  return send(r,200,db.users[me]||{name:'我',tag:'',bio:'',favs:[]})}
 const f=path.join(PUB,u==='/'?'index.html':u);
 if(!f.startsWith(PUB+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return send(r,404,{});
 r.writeHead(200,{'Content-Type':type[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);
}catch{send(r,400,{})}}).listen(process.env.PORT||3000);
