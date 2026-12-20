
/* ---------- helpers ---------- */
var ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
var OK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
function wire(b,get){b.innerHTML=ICON;b.setAttribute('aria-label','Copy');b.addEventListener('click',function(){
  try{navigator.clipboard.writeText(get()).then(function(){b.innerHTML=OK;b.classList.add('ok');setTimeout(function(){b.innerHTML=ICON;b.classList.remove('ok')},1200)})}catch(e){}});}
function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
function clone(o){return JSON.parse(JSON.stringify(o));}
function copyBtn(get){var b=el('button','cp');b.type='button';wire(b,get);return b;}
document.querySelectorAll('.u').forEach(function(u){var t=u.textContent;u.appendChild(copyBtn(function(){return t;}));});

/* ---------- data (lives in the shared database; nothing is stored in the page) ---------- */
var state={corps:[]},ADM=null,LOADED=false;
function authH(h){h=h||{};h['Content-Type']='application/json';h['Authorization']='Basic '+window.__shell.auth();if(ADM)h['X-Admin-Token']=ADM;return h;}
function apiGet(){return fetch('/api/state',{headers:authH(),cache:'no-store'}).then(function(r){
  if(r.status===401){window.__shell.expired();throw new Error('Session expired');}
  if(!r.ok)throw new Error('Could not load data ('+r.status+')');return r.json();});}
function apiPost(path,body){return fetch(path,{method:'POST',headers:authH(),body:JSON.stringify(body||{}),cache:'no-store'}).then(function(r){
  return r.json().catch(function(){return {};}).then(function(j){
    if(r.status===401&&path!=='/api/unlock'){if(j&&j.admin){ADM=null;throw new Error('Access code expired. Open Customize again.');}window.__shell.expired();}
    if(!r.ok)throw new Error(j.error||('Request failed ('+r.status+')'));return j;});});}
var INFO=el('div','app-note');
(function(){var b=document.getElementById('extra');if(b&&b.parentNode)b.parentNode.insertBefore(INFO,b.nextSibling);})();
function showInfo(){var n=state.corps.length,u=0;state.corps.forEach(function(c){u+=c.users.length;});
  INFO.textContent='Shared database \u00b7 '+n+' Corp ID'+(n===1?'':'s')+', '+u+' user'+(u===1?'':'s')+(state.updated?' \u00b7 updated '+new Date(state.updated).toLocaleString():'');}
function setState(j){state={corps:Array.isArray(j.corps)?j.corps:[],updated:j.updated||null};LOADED=true;}

/* ---------- render page ---------- */
var ENVS={dev:'DEV',sit:'SIT',uat:'UAT','sit-uat':'SIT & UAT'};
function tagsEl(type,env){
  var w=el('div','tags');
  if(env&&ENVS[env])w.appendChild(el('span','tag env',ENVS[env]));
  if(type==='nonfin'||type==='both')w.appendChild(el('span','tag nf','NON-FINANCIAL'));
  if(type==='fin'||type==='both')w.appendChild(el('span','tag f','FINANCIAL'));
  return w;
}
function chipField(val){
  var f=el('div','chipf');
  if(!val){f.classList.add('empty');f.appendChild(el('span','t','— none —'));return f;}
  f.appendChild(el('span','t',val));f.appendChild(copyBtn(function(){return val;}));return f;
}
function cell(label,val){var c=el('div');c.appendChild(el('small','lbl',label));c.appendChild(chipField(val));return c;}
function render(){
  var box=document.getElementById('extra');box.innerHTML='';
  if(!state.corps.length){box.appendChild(el('div','card empty-msg','No Corp IDs yet. Use Customize to add one.'));return;}
  state.corps.forEach(function(c){
    var card=el('section','card corp t-'+c.type);
    var head=el('div','chead');
    var left=el('div');
    if(c.heading)left.appendChild(el('h2',null,c.heading));
    var cid=el('div','cidbox');cid.appendChild(el('small',null,'CORP ID'));cid.appendChild(chipField(c.id));
    left.appendChild(cid);head.appendChild(left);
    var tg=tagsEl(c.type,c.env);if(tg.children.length)head.appendChild(tg);
    card.appendChild(head);
    var cols=el('div','cols');['ROLE','USER ID','LOGIN PASSWORD','TRANSACTION PASSWORD'].forEach(function(t){cols.appendChild(el('small',null,t));});
    card.appendChild(cols);
    var rows=el('div','rows');
    c.users.forEach(function(d){
      var r=el('div','row');
      var rk=d.role.toLowerCase();
      r.appendChild(el('span','role '+(rk==='maker'||rk==='checker'||rk==='viewer'?rk:'other'),d.role));
      r.appendChild(cell('USER ID',d.user));
      r.appendChild(cell('LOGIN PASSWORD',d.login));
      r.appendChild(cell('TRANSACTION PASSWORD',d.tp));
      rows.appendChild(r);
    });
    card.appendChild(rows);box.appendChild(card);
  });
}

/* ---------- open / close ---------- */
var adm=document.getElementById('adm');
function openOv(o){o.classList.add('on');}function closeOv(o){o.classList.remove('on');}
/* ---------- access check for the editor ---------- */
var gate=document.getElementById('gate'),gIn=document.getElementById('gIn'),gMsg=document.getElementById('gMsg'),gGo=document.getElementById('gGo'),gTry=0,gBusy=false;
function gOpen(){gIn.value='';gMsg.textContent='';gBusy=false;gGo.disabled=false;openOv(gate);setTimeout(function(){gIn.focus();},30);}
function gSubmit(){
  if(gBusy)return;if(!gIn.value.trim()){gMsg.textContent='Enter the code.';return;}
  gBusy=true;gGo.disabled=true;gMsg.textContent='';
  apiPost('/api/unlock',{code:gIn.value.trim()}).then(function(j){
    gBusy=false;gGo.disabled=false;gIn.value='';gTry=0;ADM=j.token;closeOv(gate);refreshAdmin();openOv(adm);
  },function(e){gBusy=false;gGo.disabled=false;gIn.value='';gTry++;if(gTry>=5){location.reload();return;}gMsg.textContent=e.message==='Session expired'?e.message:'Incorrect code.';});
}
document.getElementById('custBtn').addEventListener('click',function(){gOpen();});
gGo.addEventListener('click',gSubmit);
gIn.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();gSubmit();}});
document.getElementById('gNo').addEventListener('click',function(){gIn.value='';closeOv(gate);});
function lockAdmin(){ADM=null;closeOv(adm);}

/* ---------- admin page ---------- */
var fCorp=document.getElementById('fCorp'),newBox=document.getElementById('newCorpBox'),fType=document.getElementById('fType'),fHead=document.getElementById('fHead'),fEnv=document.getElementById('fEnv');
var okp=document.getElementById('okp');
function showOk(title,msg){document.getElementById('okt').textContent=title;document.getElementById('okm').textContent=msg;openOv(okp);setTimeout(function(){document.getElementById('okBtn').focus();},30);}
document.getElementById('okBtn').addEventListener('click',function(){closeOv(okp);});
okp.addEventListener('click',function(e){if(e.target===okp)closeOv(okp);});
var cfp=document.getElementById('cfp'),cfAct=null;
function askConfirm(title,msg,yesLabel,fn,detail){var d=document.getElementById('cfd');d.textContent=detail||'';d.classList.toggle('hide',!detail);document.getElementById('cft').textContent=title;document.getElementById('cfm').textContent=msg;document.getElementById('cfYes').textContent=yesLabel||'Delete';cfAct=fn;openOv(cfp);setTimeout(function(){document.getElementById('cfNo').focus();},30);}
document.getElementById('cfNo').addEventListener('click',function(){cfAct=null;closeOv(cfp);});
document.getElementById('cfYes').addEventListener('click',function(){var f=cfAct;cfAct=null;closeOv(cfp);if(f)f();});
cfp.addEventListener('click',function(e){if(e.target===cfp){cfAct=null;closeOv(cfp);}});
function findCorp(id){for(var i=0;i<state.corps.length;i++)if(state.corps[i].id===id)return state.corps[i];return null;}
function say(t,ok){var m=document.getElementById('amsg');m.textContent=t;m.className='msg '+(ok?'ok':'err');}
var REQ=['fNewCorp','fRole','fUser','fLogin'];
function markInvalid(elm,on){elm.classList.toggle('invalid',!!on);if(on)elm.setAttribute('aria-invalid','true');else elm.removeAttribute('aria-invalid');}
REQ.forEach(function(id){var f=document.getElementById(id);['input','change'].forEach(function(ev){f.addEventListener(ev,function(){markInvalid(f,false);});});});
var editing=false;
function setEditing(on){
  editing=on;fHead.disabled=!on;
  document.getElementById('hEdit').textContent=on?'Cancel':'Edit';
  document.getElementById('hUpd').disabled=!on;
  if(on)fHead.focus();
}
function syncMeta(){
  REQ.forEach(function(id){markInvalid(document.getElementById(id),false);});
  var isNew=fCorp.value==='__new';newBox.classList.toggle('hide',!isNew);
  var c=isNew?null:findCorp(fCorp.value);
  fType.value=c?c.type:'fin';fEnv.value=(c&&c.env&&ENVS[c.env])?c.env:'';
  editing=false;
  document.getElementById('hBtns').classList.toggle('hide',isNew);
  if(isNew){fHead.disabled=false;fHead.value='';fHead.placeholder='e.g. Workflow 2 · Financial';}
  else{fHead.disabled=true;fHead.value=c&&c.heading?c.heading:'';fHead.placeholder='No heading';
    document.getElementById('hEdit').textContent='Edit';document.getElementById('hUpd').disabled=true;}
}
function fillCorps(keep){
  fCorp.innerHTML='';
  state.corps.forEach(function(c){var o=el('option',null,c.id);o.value=c.id;fCorp.appendChild(o);});
  var n=el('option',null,'➕ New Corp ID…');n.value='__new';fCorp.appendChild(n);
  fCorp.value=(keep&&(keep==='__new'||findCorp(keep)))?keep:(state.corps.length?state.corps[0].id:'__new');
  syncMeta();
}
function renderManage(){
  var m=document.getElementById('manage');m.innerHTML='';
  if(!state.corps.length){m.appendChild(el('p',null,'Nothing here yet.'));return;}
  state.corps.forEach(function(c,ci){
    var w=el('div','mcorp'),h=el('div','mhead');
    h.appendChild(el('span','id',c.id));
    var tg=tagsEl(c.type,c.env);if(tg.children.length)h.appendChild(tg);
    h.appendChild(el('span','grow'));
    var dc=el('button','btn danger sm','Delete Corp ID');dc.type='button';
    dc.addEventListener('click',function(){
      askConfirm('Delete Corp ID?','This will permanently delete this Corp ID and all '+c.users.length+' of its user'+(c.users.length===1?'':'s')+'. This cannot be undone.','Delete',function(){mutate({op:'deleteCorp',corp:c.id},null,function(){showOk('Deleted successfully','Corp ID '+c.id+' and its users were deleted.');});},c.id);
    });
    h.appendChild(dc);w.appendChild(h);
    if(c.heading){var hh=el('div','mhd');hh.appendChild(el('span',null,'Heading: '+c.heading));
      var rh=el('button','mini','Remove heading');rh.type='button';rh.addEventListener('click',function(){mutate({op:'heading',corp:c.id,heading:''},c.id,function(){showOk('Deleted successfully','Heading was removed from '+c.id+'.');});});hh.appendChild(rh);w.appendChild(hh);}
    c.users.forEach(function(u,ui){
      var r=el('div','muser');r.appendChild(el('span','role other',u.role));r.appendChild(el('span','nm',u.user));
      var x=el('button','xbtn','✕');x.type='button';x.setAttribute('aria-label','Delete '+u.user);
      x.addEventListener('click',function(){
        askConfirm('Delete user?','This user will be removed from Corp ID '+c.id+'. This cannot be undone.','Delete',function(){mutate({op:'deleteUser',corp:c.id,rid:u.rid},c.id,function(){showOk('Deleted successfully','User '+u.user+' was deleted from '+c.id+'.');});},u.user);
      });
      r.appendChild(x);w.appendChild(r);
    });
    m.appendChild(w);
  });
}
function applyState(j,keep){setState(j);fillCorps(keep||fCorp.value);renderManage();render();showInfo();}
/* send one change to the database, then show what the database now holds */
function mutate(op,keep,done){
  adm.classList.add('saving');
  return apiPost('/api/op',op).then(function(j){adm.classList.remove('saving');applyState(j,keep);if(done)done(j);},
    function(e){adm.classList.remove('saving');say(e.message);if(/Access code/.test(e.message))lockAdmin();});
}
function setManage(open){
  var w=document.getElementById('manageWrap'),b=document.getElementById('aManage');
  w.classList.toggle('hide',!open);b.setAttribute('aria-expanded',open?'true':'false');
  b.innerHTML=open?'Hide existing Corp IDs &amp; users':'Show existing Corp IDs &amp; users';
  if(open)w.scrollIntoView({block:'nearest',behavior:'smooth'});
}
function refreshAdmin(){fillCorps(fCorp.value);renderManage();setManage(false);say('',true);}
fCorp.addEventListener('change',syncMeta);

document.getElementById('aAdd').addEventListener('click',function(){
  var isNew=fCorp.value==='__new';
  var id=isNew?document.getElementById('fNewCorp').value.trim():fCorp.value;
  var user=document.getElementById('fUser').value.trim(),login=document.getElementById('fLogin').value,tp=document.getElementById('fTp').value;
  var role=document.getElementById('fRole').value;
  var missing=[];
  function chk(elm,label,bad){markInvalid(elm,bad);if(bad)missing.push({el:elm,label:label});}
  chk(document.getElementById('fNewCorp'),'Corp ID',isNew&&!id);
  chk(document.getElementById('fRole'),'Role',!role);
  chk(document.getElementById('fUser'),'User ID',!user);
  chk(document.getElementById('fLogin'),'Login password',!login.trim());
  if(missing.length){say('Required: '+missing.map(function(x){return x.label;}).join(', ')+'.');missing[0].el.focus();return;}
  if(isNew&&findCorp(id)){say('That Corp ID already exists. Pick it from the list.');return;}
  mutate({op:'addUser',corp:id,type:fType.value,env:fEnv.value,heading:fHead.value.trim(),role:role,user:user,login:login,tp:tp},id,function(){
    ['fUser','fLogin','fTp','fNewCorp'].forEach(function(i){document.getElementById(i).value='';});
    say('Added '+user+' to '+id+'.',true);});
});
document.getElementById('aManage').addEventListener('click',function(){setManage(document.getElementById('manageWrap').classList.contains('hide'));});
document.getElementById('hEdit').addEventListener('click',function(){
  if(editing){var c=findCorp(fCorp.value);fHead.value=c&&c.heading?c.heading:'';setEditing(false);}
  else setEditing(true);
});
document.getElementById('hUpd').addEventListener('click',function(){
  var c=findCorp(fCorp.value);if(!c||!editing)return;
  var h=fHead.value.trim();
  mutate({op:'heading',corp:c.id,heading:h},c.id,function(){setEditing(false);showOk(h?'Updated successfully':'Deleted successfully',h?'Heading updated for '+c.id+'.':'Heading removed from '+c.id+'.');});
});
document.getElementById('aUpd').addEventListener('click',function(){
  if(fCorp.value==='__new'){say('Pick an existing Corp ID to update its type.');return;}
  var c=findCorp(fCorp.value);
  mutate({op:'meta',corp:c.id,type:fType.value,env:fEnv.value},c.id,function(){var ev=ENVS[fEnv.value]||'Not set';showOk('Updated successfully','Corp ID '+c.id+' updated. Environment: '+ev+'.');});
});
document.getElementById('aClose').addEventListener('click',lockAdmin);
document.getElementById('aX').addEventListener('click',lockAdmin);
var help=document.getElementById('help');
document.getElementById('helpBtn').addEventListener('click',function(){help.querySelector('.dlg').scrollTop=0;openOv(help);});
document.getElementById('hX').addEventListener('click',function(){closeOv(help);});
help.addEventListener('click',function(e){if(e.target===help)closeOv(help);});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){cfAct=null;closeOv(cfp);closeOv(okp);lockAdmin();closeOv(help);closeOv(gate);}});

/* ---------- boot: load from the database, then keep fresh ---------- */
INFO.textContent='Loading…';
function refresh(){return apiGet().then(function(j){setState(j);render();showInfo();if(!adm.classList.contains('on')){fillCorps(fCorp.value);renderManage();}});}
refresh().catch(function(e){var b=document.getElementById('extra');b.innerHTML='';b.appendChild(el('div','card app-err','Could not load data. '+e.message));INFO.textContent='';});
setInterval(function(){if(!document.hidden&&!adm.classList.contains('on'))refresh().catch(function(){});},30000);
document.addEventListener('visibilitychange',function(){if(!document.hidden&&!adm.classList.contains('on'))refresh().catch(function(){});});
