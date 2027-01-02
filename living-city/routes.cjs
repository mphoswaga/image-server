'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const art=require('./art.json'),species=require('./species.json');
const digest=(...input)=>crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
const file=name=>path.join(__dirname,name);
module.exports=function register(app,{requireAuth,roster,DATA_DIR,writeJsonAtomic}){
 app.get(/^\/living-city\/assets\/.+$/,(req,res)=>{
  const key=req.path.slice('/living-city/assets/'.length);
  if(!Object.hasOwn(art,key))return res.sendStatus(404);
  const [part,start,length]=art[key];
  res.type(key.endsWith('.png')?'png':'webp').set('Cache-Control','public, max-age=86400');
  fs.createReadStream(file('art'+part+'.bin'),{start,end:start+length-1}).on('error',()=>res.destroy()).pipe(res);
 });
 const serve=name=>(req,res)=>{
  res.set('Cache-Control','no-cache');
  if(name==='index.html'){
   if(!req.path.endsWith('/'))return res.redirect('/living-city/');
   res.set({'Permissions-Policy':'camera=(), geolocation=(), microphone=(self)','Content-Security-Policy':"default-src 'self'; frame-ancestors 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'"});
  }
  res.sendFile(file(name));
 };
 app.get('/living-city/',serve('index.html'));
 for(const name of fs.readdirSync(__dirname).filter(n=>!n.endsWith(".test.mjs")&&(/\.(mjs|css)$/.test(n)||n==="species.json")))app.get('/living-city/'+name,serve(name));
 const teacher=[requireAuth,(req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  if(!req.userId||!req.user||req.user.role==='student')return res.sendStatus(403);
  next();
 }];
 app.get('/api/games/living-city/classes',...teacher,(req,res)=>{
  res.json(roster.listRosters(req.userId).map(({id,name})=>({id,name})));
 });
 function context(req,res,next){
  if(!/^[A-Za-z0-9_-]+$/.test(req.params.id))return res.sendStatus(404);
  const room=roster.getRoster(req.userId,req.params.id);
  if(!room||String(room.id)!==req.params.id)return res.sendStatus(404);
  const scope=digest(req.userId,room.id);
  const filename=path.join(DATA_DIR,'living-city-'+scope+'.json');
  const data=fs.existsSync(filename)?JSON.parse(fs.readFileSync(filename,'utf8')):{slots:{},revision:0,state:null};
  const students=room.students.map(s=>({id:digest(scope,s.id),name:s.name}));
  const version=digest(scope,data.revision,students.map(s=>s.id).sort());
  req.city={room,students,filename,data,version};next();
 }
 const endpoint='/api/games/living-city/classes/:id';
 app.get(endpoint,...teacher,context,(req,res)=>{
  const {room,students,filename,data,version}=req.city;
  const assigned=new Set(Object.values(data.slots));
  let slot=0,changed=false;
  for(const student of students){
   if(!Object.hasOwn(data.slots,student.id)){
    while(assigned.has(slot))slot++;
    data.slots[student.id]=slot;assigned.add(slot);changed=true;
   }
   const idx=data.slots[student.id],monster=species[idx%species.length];
   student.species=monster.id;student.alias=monster.name+(idx>=species.length?' '+(1+Math.floor(idx/species.length)):'');
   student.group=room.name;
  }
  if(changed)writeJsonAtomic(filename,data);
  res.json({students,version,state:data.state});
 });
 app.put(endpoint,...teacher,context,(req,res)=>{
  const {filename,data,version}=req.city;
  if(!req.is('application/json')||req.get('X-City-Version')!==version)return res.sendStatus(409);
  const state=req.body;
  const known=id=>typeof id==='string'&&Object.hasOwn(data.slots,id);
  if(state?.version!==1||!known(state.selected)||!state.outfits||!Array.isArray(state.lesson?.participants)||!state.lesson.participants.every(known)||!Array.isArray(state.ledger)||
    !state.ledger.every(e=>e&&Array.isArray(e.recipients)&&e.recipients.every(known)&&Number.isInteger(e.delta)&&typeof e.key==='string'))return res.sendStatus(400);
  data.state=state;data.revision++;writeJsonAtomic(filename,data);
  res.json({version:digest(digest(req.userId,req.city.room.id),data.revision,req.city.students.map(s=>s.id).sort())});
 });
};
