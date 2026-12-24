// Offline rehearsal uses exactly the same frames, keyboard shortcuts and pen as the app.
const fs=require('node:fs');
const {entries,starter}=require('../teaching-starters');
const preview=fs.readFileSync(require.resolve('../public/teaching-preview.js'),'utf8');
const plans=entries.map(e=>({title:e.title,subject:e.subject,format:e.format,plan:starter(e.index)}));
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LessonScope teaching library</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#faf8ef;color:#183e3c;font:16px/1.5 system-ui,sans-serif}main{max-width:1140px;margin:auto;padding:32px 4%}small{letter-spacing:.14em;text-transform:uppercase;font-size:12px;font-weight:700;color:#17634c}h1{font:600 clamp(33px,5vw,54px)/1.1 Georgia;margin:12px 0}p{max-width:68ch}nav{display:flex;flex-wrap:wrap;gap:10px}nav>*{flex:1;padding:12px;font:inherit;border:1px solid #bacfc4;border-radius:10px;min-width:185px;background:white;color:inherit}#results{display:grid;grid-template-columns:repeat(auto-fill,minmax(251px,1fr));gap:12px}#results button{display:flex;flex-direction:column;align-items:start;justify-content:space-between;gap:10px;border:1px solid #d2e0d8;border-radius:12px;padding:18px;background:#fffefa;text-align:left;cursor:pointer;color:inherit;min-height:138px}#results button:hover{border-color:#15795b;background:#eff9f3}#results b{font:600 22px Georgia}#results span{color:#53675f;font-size:14px}button:focus-visible{outline:3px solid #edaf3a} [hidden]{display:none!important}
</style><main><small>LessonScope · Offline edition</small><h1>Teaching library</h1><p>Choose a topic to rehearse it. Select <strong>Class view</strong> to hide your notes, then tap the slide or use the arrow keys. Use the pen to mark up a diagram.</p>
<nav><input type="search" placeholder="Search for a topic" aria-label="Search topics"><select aria-label="Subject"><option value="">All subjects</option></select></nav><p role="status" id="count"></p><div id="results"></div></main>
<script>${preview}
const entries=${JSON.stringify(plans).replaceAll('<','\\u003c')};
const search=document.querySelector('nav input'),filter=document.querySelector('nav select'),results=document.getElementById('results');
for(const name of [...new Set(entries.map(e=>e.subject))].sort())filter.add(new Option(name,name));
function render(){
 const term=search.value.toLowerCase().trim();
 const found=entries.filter(e=>(!filter.value||filter.value===e.subject)&&[e.subject,e.title,e.format].join(' ').toLowerCase().includes(term));
 results.replaceChildren();
 document.getElementById('count').textContent=found.length?found.length+' of '+entries.length+' examples':'No matches. Try a shorter search or choose All subjects.';
 for(const {subject,title,plan} of found){
 const btn=document.createElement('button');
 for(const [tag,value] of [['small',subject],['b',title],['span','▶ Play · '+(plan.frames.length-1)+' reveals']]){
 const el=document.createElement(tag);el.textContent=value;btn.append(el);
 }
 btn.onclick=()=>window.rehearseTeaching({example:true,options:[plan],chosen:[plan.index]},()=>{});
 results.append(btn);
 }
}
filter.onchange=search.oninput=render;render();
</script></html>`;
new Function(html.split('<script>')[1].split('</script>')[0]);
fs.writeFileSync(process.argv[2],html,{flag:'wx'});
