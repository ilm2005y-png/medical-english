{
// ====== ПОДКЛЮЧЕНИЕ ======
// Публичный ключ: его можно держать в коде, доступ к данным закрыт правилами базы (RLS).
const SB_URL = "https://uhowulmbflrmthgfnxmz.supabase.co";
const SB_KEY = "sb_publishable_zFI-X934ig93-3MFEv9-0w_INyGADQM";
const LOGIN_DOMAIN = "medeng.app";       // логин «muzdalifa» → muzdalifa@medeng.app
const sb = supabase.createClient(SB_URL, SB_KEY, {auth:{persistSession:true, autoRefreshToken:true}});

const UPCOMING = ["Хун ва моеъҳои бадан","Мушакҳо","Ҳазм","Гурдаҳо","Ғадудҳои дарунӣ","Дил ва гардиши хун","Нафаскашӣ","Системаи асаб","Узвҳои ҳис"];
const DAY = 864e5, STEPS = [1,2,4,8,16,32,64];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

let USER=null, NAME="", CHAPTERS=[], BYID={}, GIFT=null;
const blank = () => ({saved:{}, done:{}, pos:{ch:"", sec:0}, hintSeen:false});
let S = blank();

// ====== СОХРАНЕНИЕ ======
let saveT=null, saving=Promise.resolve();
function cacheKey(){return "medeng-cache-"+(USER?USER.id:"");}
function save(){
  try{localStorage.setItem(cacheKey(),JSON.stringify(S));}catch(e){}
  clearTimeout(saveT);
  saveT=setTimeout(()=>{
    const state=JSON.parse(JSON.stringify(S));
    saving=saving.then(()=>sb.from("progress").upsert({user_id:USER.id,state,updated_at:new Date().toISOString()})).catch(()=>{});
  },700);
}
addEventListener("pagehide",()=>{if(saveT){clearTimeout(saveT);sb.from("progress").upsert({user_id:USER.id,state:S,updated_at:new Date().toISOString()});}});

// ====== ЗАГРУЗКА ДАННЫХ ======
async function loadAll(){
  $("loadMsg").textContent="Боркунии бобҳо…"; show("load");
  const [ch,pr,gf]=await Promise.all([
    sb.from("chapters").select("id,n,title,tj,sections,dict,gram").order("n"),
    sb.from("progress").select("state").eq("user_id",USER.id).maybeSingle(),
    sb.from("gift").select("message,opened_at").eq("user_id",USER.id).maybeSingle()
  ]);
  if(ch.error) throw ch.error;
  CHAPTERS=ch.data||[]; BYID={}; CHAPTERS.forEach(c=>BYID[c.id]=c);
  if(!CHAPTERS.length){$("loadMsg").textContent="Ҳисоби шумо ҳанӯз фаъол нест.";return false;}
  let cached=null; try{cached=JSON.parse(localStorage.getItem(cacheKey())||"null");}catch(e){}
  S=Object.assign(blank(), (pr.data&&pr.data.state)||cached||{});
  if(!BYID[S.pos.ch]) S.pos={ch:CHAPTERS[0].id,sec:0};
  GIFT=gf.data||null;
  NAME=(USER.user_metadata&&USER.user_metadata.name)||"";
  return true;
}

// ====== ОЗВУЧКА ======
function speak(text){
  try{const u=new SpeechSynthesisUtterance(text);u.lang="en-US";u.rate=.9;speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){}
}

// ====== НАВИГАЦИЯ ======
const VIEWS=["load","gate","home","read","review","words"];
function show(v){
  closePop();closeSheet();
  VIEWS.forEach(x=>$(x).classList.toggle("on",x===v));
  window.scrollTo(0,0);
  if(v==="home") renderHome();
  if(v==="review") startReview();
  if(v==="words") renderWords();
  if(["home","read","review","words"].includes(v) && location.hash!=="#"+v) history.replaceState(null,"","#"+v);
}
function enter(){
  const h=location.hash.slice(1);
  if(GIFT && GIFT.message && GIFT.message.trim() && !GIFT.opened_at){show("home");setTimeout(showGift,1200);return;}
  if(h==="read") return openChapter(S.pos.ch,S.pos.sec);
  show(["review","words"].includes(h)?h:"home");
}

// ====== ВХОД ======
$("gateForm").addEventListener("submit",async e=>{
  e.preventDefault();
  let login=$("login").value.trim().toLowerCase(); const pass=$("pass").value;
  if(!login||!pass){$("gateErr").textContent="Логин ва паролро нависед.";return;}
  const email=login.includes("@")?login:login+"@"+LOGIN_DOMAIN;
  $("gateBtn").disabled=true; $("gateErr").textContent="";
  const {data,error}=await sb.auth.signInWithPassword({email,password:pass});
  $("gateBtn").disabled=false;
  if(error){$("gateErr").textContent="Логин ё парол нодуруст аст.";return;}
  $("pass").value="";
  USER=data.user;
  try{ if(await loadAll()) enter(); }catch(err){$("loadMsg").textContent="Хатогӣ ҳангоми боркунӣ. Саҳифаро аз нав кушоед.";}
});
$("logout").addEventListener("click",async()=>{await saving;await sb.auth.signOut();USER=null;S=blank();show("gate");});

// ====== ПОДАРОК ======
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function showGift(){
  if(!GIFT||GIFT.opened_at||!GIFT.message.trim()) return;
  const g=$("gift"); g.classList.remove("shake","open","letter");
  // слова письма появляются по одному
  $("giftText").innerHTML=GIFT.message.split(/(\s+)/).map((w,i)=>/^\s+$/.test(w)?(w.includes("\n")?"<br>":" "):`<span class="wd" style="animation-delay:${(i/2)*70}ms">${esc(w)}</span>`).join("");
  $("giftGo").classList.remove("show");
  g.classList.add("on");
}
let opening=false;
$("box").addEventListener("click",()=>{
  if(opening) return; opening=true;
  const g=$("gift");
  try{navigator.vibrate&&navigator.vibrate([20,40,20,40,90]);}catch(e){}
  if(calm){g.classList.add("letter");revealDone();return;}
  g.classList.add("shake");
  setTimeout(()=>{
    g.classList.remove("shake"); g.classList.add("open");
    const r=$("box").getBoundingClientRect();
    confetti(r.left+r.width/2, r.top+r.height*.4, 160, -Math.PI/2, Math.PI*.9, 15);
  },600);
  setTimeout(()=>{
    confetti(0, innerHeight, 70, -Math.PI/3, .5, 18);
    confetti(innerWidth, innerHeight, 70, -Math.PI*2/3, .5, 18);
  },1000);
  setTimeout(()=>{g.classList.add("letter");revealDone();},1400);
});
function revealDone(){
  const n=$("giftText").querySelectorAll(".wd").length;
  setTimeout(()=>$("giftGo").classList.add("show"), calm?0:n*70+600);
}
$("giftGo").addEventListener("click",()=>{
  GIFT.opened_at=new Date().toISOString();
  $("gift").classList.remove("on","open","letter");
  sb.rpc("open_gift").then(()=>{},()=>{});
});

// Конфетти: свой простой движок на canvas
let parts=[], raf=0;
const COLORS=["#d4af37","#f3dc9b","#e8b4b8","#f6d3d3","#ffffff","#c9a24a","#d9939b","#fff4cf"];
function confetti(x,y,n,angle,spread,speed){
  const cv=$("confetti"), dpr=Math.min(2,devicePixelRatio||1);
  cv.width=innerWidth*dpr; cv.height=innerHeight*dpr;
  for(let i=0;i<n;i++){
    const a=angle+(Math.random()-.5)*spread*2, v=speed*(.45+Math.random()*.75);
    parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,w:6+Math.random()*7,h:4+Math.random()*5,r:Math.random()*6,vr:(Math.random()-.5)*.35,
      c:COLORS[(Math.random()*COLORS.length)|0],round:Math.random()<.3,life:0,tilt:Math.random()*6});
  }
  if(!raf) raf=requestAnimationFrame(tick);
}
function tick(){
  const cv=$("confetti"), ctx=cv.getContext("2d"), dpr=cv.width/innerWidth;
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,innerWidth,innerHeight);
  parts=parts.filter(p=>p.y<innerHeight+40&&p.life<420);
  for(const p of parts){
    p.life++; p.vy+=.32; p.vx*=.985; p.vy*=.985; p.x+=p.vx; p.y+=p.vy; p.r+=p.vr; p.tilt+=.12;
    ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.r); ctx.scale(1,Math.cos(p.tilt));
    ctx.globalAlpha=Math.min(1,(420-p.life)/60); ctx.fillStyle=p.c;
    ctx.strokeStyle="#e2c98f"; ctx.lineWidth=.8;
    if(p.round){ctx.beginPath();ctx.arc(0,0,p.w/2.4,0,7);ctx.fill();if(p.c==="#ffffff")ctx.stroke();}
    else{ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h);if(p.c==="#ffffff")ctx.strokeRect(-p.w/2,-p.h/2,p.w,p.h);}
    ctx.restore();
  }
  raf=parts.length?requestAnimationFrame(tick):0;
  if(!raf) ctx.clearRect(0,0,innerWidth,innerHeight);
}

// ====== ГЛАВНАЯ ======
function due(){const n=Date.now();return Object.values(S.saved).filter(x=>x.due<=n);}
function renderHome(){
  $("hello").textContent=NAME?"Салом, "+NAME:"Салом";
  const all=Object.values(S.saved);
  $("stWords").textContent=all.length;
  $("stKnown").textContent=all.filter(x=>x.box>=3).length;
  $("stSec").textContent=Object.keys(S.done).length;
  const d=due().length;
  $("dueText").textContent=d?`${d} калима барои такрор`:"Ҳоло такрор нест";
  $("dueSub").textContent=all.length?"Карточкаҳо бо фосилаи вақт":"Калимаҳоро ҳангоми хондан захира кунед";
  $("goReview").textContent=d?"Такрор":"Машқ";
  $("goReview").disabled=!all.length; $("goReview").style.opacity=all.length?1:.4;
  $("chapList").innerHTML=CHAPTERS.map(c=>{
    const done=c.sections.filter((_,j)=>S.done[c.id+":"+j]).length;
    return `<button class="chap" data-ch="${esc(c.id)}"><span class="n">Боби ${c.n} · ${done}/${c.sections.length}</span><h3>${esc(c.title)}</h3><span class="mute" style="font-size:15px">${esc(c.tj)}</span><div class="bar"><i style="width:${done/c.sections.length*100}%"></i></div></button>`;
  }).join("")+UPCOMING.slice(CHAPTERS.length-1).map((t,i)=>`<div class="chap locked"><span class="n">Боби ${CHAPTERS.length+i+1}</span><h3>${esc(t)}</h3><span class="mute" style="font-size:14px">Ба зудӣ</span></div>`).join("");
}
$("chapList").addEventListener("click",e=>{const b=e.target.closest("[data-ch]");if(b){const id=b.dataset.ch;openChapter(id,id===S.pos.ch?S.pos.sec:0);}});
$("goReview").addEventListener("click",()=>show("review"));
$("goWords").addEventListener("click",()=>show("words"));
document.querySelectorAll("[data-home]").forEach(b=>b.addEventListener("click",()=>show("home")));
$("back").addEventListener("click",()=>show("home"));

// ====== ЧИТАЛКА ======
let cur={ch:"",sec:0}, sentMode=false;
const chap = () => BYID[cur.ch];
const keyOf = (c,w) => {const l=w.toLowerCase();return c.dict[l]?l:null;};
const sid = (ch,w) => ch+"|"+w;   // ключ сохранённого слова: глава|форма
function openChapter(id,sec){
  const c=BYID[id]||CHAPTERS[0]; sec=Math.min(sec||0,c.sections.length-1);
  cur={ch:c.id,sec}; S.pos={ch:c.id,sec}; save();
  show("read");
  $("rTitle").textContent=`Боби ${c.n}. ${c.tj}`;
  $("tabs").innerHTML=c.sections.map((s,i)=>`<button data-sec="${i}" class="${i===sec?"on":""} ${S.done[c.id+":"+i]?"done":""}">${i+1}. ${esc(s.tj)}</button>`).join("");
  const t=$("tabs").children[sec]; if(t) t.scrollIntoView({inline:"center",block:"nearest"});
  const s=c.sections[sec];
  let html=`<h2>${esc(s.title)}</h2><p class="sub">${esc(s.tj)}</p><p>`;
  s.s.forEach((x,i)=>{
    html+=`<span class="s" data-i="${i}">`+x[0].split(/([A-Za-z]+(?:-[A-Za-z]+)*)/).map((p,j)=>{
      if(j%2===0) return esc(p);
      const k=keyOf(c,p);
      return `<span class="w${k&&S.saved[sid(c.id,k)]?" saved":""}" data-w="${esc(p)}">${esc(p)}</span>`;
    }).join("")+"</span> ";
    if(i===3&&s.s.length>6) html+="</p><p>";
  });
  $("text").innerHTML=html+"</p>";
  $("hint").hidden=!!S.hintSeen;
  $("doneBtn").textContent=sec<c.sections.length-1?"Хондам, қисми навбатӣ":"Хондам, бобро тамом кардам";
}
$("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-sec]");if(b) openChapter(cur.ch,+b.dataset.sec);});
$("doneBtn").addEventListener("click",()=>{
  const c=chap(); S.done[c.id+":"+cur.sec]=1; save();
  if(cur.sec<c.sections.length-1) openChapter(c.id,cur.sec+1); else show("home");
});
$("modeBtn").addEventListener("click",()=>{sentMode=!sentMode;$("modeBtn").setAttribute("aria-pressed",sentMode);closePop();});
const sentence = i => chap().sections[cur.sec].s[i];

// Подсказка слова
let popWord=null;
$("text").addEventListener("click",e=>{
  const w=e.target.closest(".w"); if(!w) return;
  const sel=getSelection(); if(sel&&!sel.isCollapsed) return;
  if(!S.hintSeen){S.hintSeen=true;save();$("hint").hidden=true;}
  const si=+w.closest(".s").dataset.i;
  if(sentMode) return openSheet([si]);
  openPop(w,si);
});
function openPop(el,si){
  closeSheet();
  document.querySelectorAll(".w.act").forEach(x=>x.classList.remove("act"));
  el.classList.add("act");
  const c=chap(), surf=el.dataset.w, low=surf.toLowerCase(), k=keyOf(c,surf), sen=sentence(si), ctx=(sen[2]||{})[low];
  popWord={k,si,surf};
  $("pW").textContent=surf;
  if(k){
    const d=c.dict[k];
    $("pIpa").textContent="/"+d[1]+"/"; $("pG").textContent=d[2]+(d[3]?" · шакли асосӣ: "+d[3]:"");
    $("pTj").textContent=d[0];
    $("pNote").hidden=!ctx; $("pNote").textContent=ctx?"Дар ин ҷумла: "+ctx:"";
    $("pEx").hidden=false;
    $("pEx").innerHTML=`<div>${esc(d[4])}<i>${esc(d[5])}</i></div><div style="margin-top:6px">${esc(d[6])}<i>${esc(d[7])}</i></div>`;
    $("pSave").hidden=false; setSaveBtn();
  }else{
    $("pIpa").textContent=""; $("pG").textContent="калимаи хизматӣ"; $("pTj").textContent="";
    $("pNote").hidden=false; $("pNote").textContent=c.gram[low]||"Калимаи хизматӣ — тарҷума намешавад.";
    $("pEx").hidden=true; $("pSave").hidden=true;
  }
  const p=$("pop"); p.classList.add("on");
  const r=el.getBoundingClientRect(), pw=p.offsetWidth, ph=p.offsetHeight;
  const x=Math.min(Math.max(10,r.left+r.width/2-pw/2),innerWidth-pw-10);
  let y=r.top-ph-10; if(y<60) y=r.bottom+10; if(y+ph>innerHeight-10) y=Math.max(10,innerHeight-ph-10);
  p.style.left=x+"px"; p.style.top=y+"px";
}
function setSaveBtn(){const on=popWord&&popWord.k&&S.saved[sid(cur.ch,popWord.k)];$("pSave").textContent=on?"Дар такрор ✓":"Ба такрор";$("pSave").classList.toggle("saved",!!on);}
function closePop(){$("pop").classList.remove("on");document.querySelectorAll(".w.act").forEach(x=>x.classList.remove("act"));}
$("pClose").addEventListener("click",closePop);
$("pSpeak").addEventListener("click",()=>popWord&&speak(popWord.surf));
$("pSent").addEventListener("click",()=>popWord&&openSheet([popWord.si]));
$("pSave").addEventListener("click",()=>{
  const {k,si}=popWord; if(!k) return; const id=sid(cur.ch,k);
  if(S.saved[id]) delete S.saved[id];
  else S.saved[id]={k,ch:cur.ch,sec:cur.sec,si,box:0,due:Date.now(),added:Date.now()};
  save(); setSaveBtn();
  document.querySelectorAll("#text .w").forEach(w=>{if(keyOf(chap(),w.dataset.w)===k) w.classList.toggle("saved",!!S.saved[id]);});
});
addEventListener("scroll",closePop,{passive:true});
document.addEventListener("click",e=>{if($("pop").classList.contains("on")&&!e.target.closest("#pop")&&!e.target.closest(".w")) closePop();});

// Перевод предложения
let sheetIdx=[];
function openSheet(idx){
  closePop(); sheetIdx=idx;
  document.querySelectorAll(".s.hl").forEach(x=>x.classList.remove("hl"));
  idx.forEach(i=>{const el=document.querySelector(`.s[data-i="${i}"]`);if(el)el.classList.add("hl");});
  $("sBody").innerHTML=idx.map(i=>{const s=sentence(i);return `<p class="en">${esc(s[0])}</p><p class="tjs">${esc(s[1])}</p>`;}).join("");
  $("sheet").classList.add("on");
}
function closeSheet(){$("sheet").classList.remove("on");document.querySelectorAll(".s.hl").forEach(x=>x.classList.remove("hl"));}
$("sClose").addEventListener("click",closeSheet);
$("sSpeak").addEventListener("click",()=>speak(sheetIdx.map(i=>sentence(i)[0]).join(" ")));
let selT=null;
document.addEventListener("selectionchange",()=>{
  clearTimeout(selT);
  selT=setTimeout(()=>{
    const sel=getSelection(); if(!sel||sel.isCollapsed||!sel.rangeCount) return;
    const r=sel.getRangeAt(0); if(!$("text").contains(r.commonAncestorContainer)) return;
    const idx=[...document.querySelectorAll("#text .s")].filter(s=>r.intersectsNode(s)).map(s=>+s.dataset.i);
    if(idx.length) openSheet(idx);
  },450);
});

// ====== ПОВТОРЕНИЕ ======
let queue=[];
function startReview(){
  const d=due().sort((a,b)=>a.due-b.due);
  queue=(d.length?d:Object.values(S.saved).sort((a,b)=>a.box-b.box||a.due-b.due).slice(0,15)).map(x=>sid(x.ch,x.k));
  renderCard();
}
function renderCard(){
  $("revCount").textContent=queue.length?`${queue.length} боқӣ`:"";
  if(!queue.length){
    $("revBody").innerHTML=`<div class="empty"><h2>Офарин!</h2><p class="mute">Ҳоло ҳамаи калимаҳо такрор шуданд. Баъдтар бармегардем.</p><button class="btn" data-go="home" style="margin-top:10px">Ба саҳифаи асосӣ</button></div>`;
    return;
  }
  const it=S.saved[queue[0]], c=it&&BYID[it.ch], d=c&&c.dict[it.k];
  if(!d){queue.shift();return renderCard();}
  const sen=c.sections[it.sec]&&c.sections[it.sec].s[it.si];
  let ctxHtml="", note="";
  if(sen){
    ctxHtml=sen[0].split(/([A-Za-z]+(?:-[A-Za-z]+)*)/).map((p,j)=>j%2&&p.toLowerCase()===it.k?`<b>${esc(p)}</b>`:esc(p)).join("");
    note=(sen[2]||{})[it.k]||"";
  }
  $("revBody").innerHTML=`<div class="card">
    <div style="display:flex;align-items:center;gap:8px"><span class="word" style="flex:1">${esc(it.k)}</span><button class="icon" id="cSpeak" aria-label="Талаффуз"><svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14"/></svg></button></div>
    <div class="ipa">/${esc(d[1])}/ · ${esc(d[2])}</div>
    <div class="ctx">${ctxHtml}</div>
    <div id="back2" hidden>
      <div class="tj">${esc(d[0])}</div>
      ${note?`<div class="note" style="margin-top:10px">Дар он ҷумла: ${esc(note)}</div>`:""}
      ${sen?`<p class="mute" style="font-size:15px;margin:10px 0 0">${esc(sen[1])}</p>`:""}
      <p class="ex" style="margin:12px 0 0">${esc(d[4])}<br><span class="mute">${esc(d[5])}</span></p>
      <p class="ex" style="margin:8px 0 0">${esc(d[6])}<br><span class="mute">${esc(d[7])}</span></p>
    </div>
    <button class="btn ghost" id="flip" style="margin-top:auto">Тарҷумаро нишон деҳ</button>
  </div>
  <div class="grades" id="grades" hidden><button class="g0" data-g="0">Намедонам</button><button class="g1" data-g="1">Душвор</button><button class="g2" data-g="2">Медонам</button></div>`;
  $("cSpeak").addEventListener("click",()=>speak(it.k));
  $("flip").addEventListener("click",()=>{$("back2").hidden=false;$("flip").hidden=true;$("grades").hidden=false;});
}
$("revBody").addEventListener("click",e=>{
  const g=e.target.closest("[data-g]"); if(g){grade(+g.dataset.g);return;}
  if(e.target.closest("[data-go]")) show("home");
});
function grade(g){
  const id=queue.shift(), it=S.saved[id]; if(!it) return renderCard();
  if(g===0){it.box=0;it.due=Date.now();queue.splice(Math.min(3,queue.length),0,id);}
  else if(g===1){it.due=Date.now()+DAY;}
  else{it.due=Date.now()+STEPS[Math.min(it.box,STEPS.length-1)]*DAY;it.box++;}
  save(); renderCard();
}

// ====== МОИ СЛОВА ======
function renderWords(){
  const q=$("wSearch").value.trim().toLowerCase();
  const all=Object.entries(S.saved).filter(([,x])=>BYID[x.ch]&&BYID[x.ch].dict[x.k]).sort((a,b)=>b[1].added-a[1].added)
    .filter(([,x])=>!q||x.k.includes(q)||BYID[x.ch].dict[x.k][0].toLowerCase().includes(q));
  $("wList").innerHTML=all.length?all.map(([id,x])=>{const d=BYID[x.ch].dict[x.k];return `<li><div><b>${esc(x.k)}</b> <span class="mute" style="font-size:14px">/${esc(d[1])}/</span><div>${esc(d[0])}</div><span class="box">${x.box>=3?"омӯхта":"дар омӯзиш"} · сатҳи ${x.box}</span></div><button class="icon" data-del="${esc(id)}" aria-label="Нест кардан"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`;}).join("")
    :`<li class="mute" style="display:block">Ҳоло калима нест. Ҳангоми хондан калимаро пахш кунед ва «Ба такрор»-ро интихоб кунед.</li>`;
}
$("wSearch").addEventListener("input",renderWords);
$("wList").addEventListener("click",e=>{const b=e.target.closest("[data-del]");if(b){delete S.saved[b.dataset.del];save();renderWords();}});

addEventListener("hashchange",()=>{if(!USER)return;const h=location.hash.slice(1);if(h==="read")openChapter(S.pos.ch,S.pos.sec);else if(["home","review","words"].includes(h))show(h);});

// ====== СТАРТ ======
(async()=>{
  try{
    const {data}=await sb.auth.getSession();
    if(data.session){USER=data.session.user; if(await loadAll()) enter(); return;}
  }catch(e){}
  show("gate");
})();
sb.auth.onAuthStateChange((ev)=>{if(ev==="SIGNED_OUT"&&USER){USER=null;show("gate");}});
}
