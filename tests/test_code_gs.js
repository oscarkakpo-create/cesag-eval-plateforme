// Tests de sécurité de cloud/Code.gs avec des services Google simulés.
// Lancer : node tests/test_code_gs.js
const fs=require('fs'),crypto=require('crypto'),vm=require('vm');
const code=fs.readFileSync(require("path").join(__dirname,"..","cloud","Code.gs"),'utf8');
let rows=[]; const props={}; const cache={}; let mails=0;
const sheet={appendRow:r=>rows.push(r),getLastRow:()=>rows.length,getRange:(r,c,n,w)=>({setBackground(){return this},setFontColor(){return this},setFontWeight(){return this},setValues:v=>{rows[r-1]=v[0]}}),setFrozenRows(){},getDataRange:()=>({getValues:()=>rows.map(r=>r.slice())}),deleteRow:i=>rows.splice(i-1,1)};
const ctx={console,
 SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:n=>n==='Declarations'?sheet:{},getId:()=>'x',getUrl:()=>'u',insertSheet:()=>sheet})},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>props[k]=v})},
 CacheService:{getScriptCache:()=>({get:k=>cache[k]??null,put:(k,v)=>cache[k]=v,remove:k=>delete cache[k]})},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 Utilities:{DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},computeDigest:(a,t)=>[...crypto.createHash('sha256').update(t).digest()].map(b=>b>127?b-256:b),getUuid:()=>crypto.randomUUID(),sleep(){}},
 ContentService:{MimeType:{JSON:1},createTextOutput:t=>({setMimeType(){return t}})},
 MailApp:{sendEmail:()=>mails++},Logger:{log(){}}};
vm.createContext(ctx); vm.runInContext(code,ctx);

const post=b=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(b)}}));
const get=p=>JSON.parse(ctx.doGet({parameter:p}));
const ok=(c,m)=>{console.log((c?'PASS':'FAIL')+' '+m); if(!c) process.exitCode=1;};
ok(post({action:'login',password:'x'}).status===503,'login refusé si mot de passe non configuré');
props.ADMIN_PASSWORD_SHA256=ctx.sha256Hex('MotDePasseFort1');
ok(post({action:'login',password:'mauvais'}).status===401,'mauvais mot de passe -> 401');
const tok=post({action:'login',password:'MotDePasseFort1'}).token; ok(!!tok,'bon mot de passe -> jeton');
let r=post({action:'submit',items:[{classe:'L1',module:'Maths',email_intervenant:'p@x.sn',declarant_email:'d@x.sn',statut:'Realisee',cmid:'999',date_ouverture:'2026-12-02',date_cloture:'pas une date',intervenant:'=HYPERLINK("x")'}]});
ok(r.added===1,'soumission publique acceptée');
ok(r.items[0].statut==='A_programmer'&&r.items[0].cmid==='','champs privilégiés ignorés pour public');
ok(r.items[0].intervenant.startsWith("'="),'injection de formule neutralisée');
ok(r.items[0].date_ouverture==='2026-12-02'&&r.items[0].date_cloture==='','dates collègue gardées si AAAA-MM-JJ, sinon ignorées');
ok(r.items[0].email_intervenant===undefined,'réponse publique sans e-mail');
const id=r.items[0].id;
ok(post({action:'delete',id}).status===401,'delete sans jeton -> 401');
ok(post({action:'update',id,patch:{statut:'Annulee'}}).status===401,'update sans jeton -> 401');
ok(post({action:'importRows',rows:[]}).status===401,'importRows sans jeton -> 401');
ok(post({action:'importResults',results:[]}).status===401,'importResults sans jeton -> 401');
let pub=get({action:'list'}).declarations[0]; ok(!('email_intervenant' in pub)&&!('declarant_email' in pub),'lecture publique sans e-mails');
let adm=get({action:'list',token:tok}).declarations[0]; ok(adm.declarant_email==='d@x.sn','lecture coordination : e-mail du collègue déclarant présent');
ok(adm.email_intervenant==='','e-mail de l\'enseignant jamais enregistré');
ok(post({action:'update',id,patch:{statut:'Programmee',cmid:'1234'},token:tok}).updated===1,'update avec jeton');
ok(get({action:'list',token:tok}).declarations[0].lien_moodle.includes('1234'),'lien Moodle généré');
ok(post({action:'update',id,patch:{statut:'Pirate'},token:tok}).updated===1 && get({action:'list',token:tok}).declarations[0].statut==='Programmee','statut invalide ignoré');
// Google Sheets renvoie la valeur sans l'apostrophe : on le simule, puis on réécrit la ligne.
{ const col=vm.runInContext('HEADERS',ctx).indexOf('intervenant'); const row=rows.findIndex(x=>x[0]===id); rows[row][col]='=HYPERLINK("x")';
  post({action:'update',id,patch:{observations:'ok'},token:tok});
  ok(String(rows[row][col]).startsWith("'="),'formule neutralisée aussi lors d\'une mise à jour'); }
post({action:'update',id,patch:{lien_moodle:'javascript:alert(1)'},token:tok});
ok(!String(get({action:'list',token:tok}).declarations[0].lien_moodle).startsWith('javascript'),'lien Moodle piégé refusé');
post({action:'importResults',results:[{id,lien_moodle:'https://pirate.example/x',statut:'Pirate',cmid:'abc'}],token:tok});
{ const d=get({action:'list',token:tok}).declarations[0]; ok(!d.lien_moodle.includes('pirate')&&d.statut==='Programmee'&&d.cmid!=='abc','importResults : valeurs invalides ignorées'); }
{ props.NOTIFY_EMAILS='coord@cesag.edu.sn'; const before=mails; post({action:'submit',items:[{classe:'L2',module:'Stats',declarant_email:'victime@exemple.com'}]});
  const mid=mails; post({action:'submit',items:[{classe:'L2',module:'Compta',declarant_email:'collegue@cesag.edu.sn'}]});
  ok(mid-before<=1 && mails-mid===(mid-before)+1,'copie e-mail envoyée seulement aux adresses CESAG'); }
ok(post({action:'submit',items:[{classe:'L1',module:'Maths'}]}).status===409,'doublon -> 409');
ok(post({action:'submit',items:[{classe:'',module:'X'}]}).status===400,'classe vide -> 400');
ok(post({action:'delete',id,token:tok}).deleted===id,'delete avec jeton');
for(let i=0;i<21;i++) post({action:'login',password:'bad'+i});
ok(post({action:'login',password:'MotDePasseFort1'}).status===429,'blocage après trop de tentatives');
vm.runInContext("const __realNow=Date.now; Date.now=()=>__realNow()+11*60000;",ctx);
ok(!!post({action:'login',password:'MotDePasseFort1'}).token,'blocage levé à la fenêtre suivante (pas de verrouillage indéfini)');
