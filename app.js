{
// ====== ПОДКЛЮЧЕНИЕ ======
// Публичный ключ: его можно держать в коде, доступ к данным закрыт правилами базы (RLS).
const SB_URL = "https://uhowulmbflrmthgfnxmz.supabase.co";
const SB_KEY = "sb_publishable_zFI-X934ig93-3MFEv9-0w_INyGADQM";
const LOGIN_DOMAIN = "medeng.app";       // логин «muzdalifa» → muzdalifa@medeng.app
const sb = supabase.createClient(SB_URL, SB_KEY, {auth:{persistSession:true, autoRefreshToken:true}});

// Бобҳои оянда: [англисӣ, тоҷикӣ]. Рақами боб = ҷой дар рӯйхат + 2.
const UPCOMING = [["Blood and body fluids","Хун ва моеъҳои бадан"],["Muscle physiology","Физиологияи мушакҳо"],["The digestive system","Системаи ҳозима"],["The kidneys","Гурдаҳо"],["Endocrine glands","Ғадудҳои дарунӣ"],["The heart and circulation","Дил ва гардиши хун"],["Respiration","Нафаскашӣ"],["The nervous system","Системаи асаб"],["Special senses","Узвҳои ҳис"]];
const DAY = 864e5, STEPS = [1,2,4,8,16,32,64];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

let USER=null, NAME="", CHAPTERS=[], BYID={}, GIFT=null;
const blank = () => ({saved:{}, done:{}, pos:{ch:"", sec:0}, hintSeen:false, quiz:{}});
let S = blank();

// ====== СОХРАНЕНИЕ ======
// Локальная копия хранит время последнего изменения (at). Если запись на сервер не прошла,
// копия новее серверной: при входе берём её и досылаем на сервер.
let saveT=null, retryT=null, saving=Promise.resolve(), seq=0, sentSeq=0;
function cacheKey(){return "medeng-cache-"+(USER?USER.id:"");}
function writeCache(at){try{localStorage.setItem(cacheKey(),JSON.stringify({at,state:S}));}catch(e){}}
function readCache(){
  try{
    const v=JSON.parse(localStorage.getItem(cacheKey())||"null");
    if(!v) return null;
    return v.state?{at:v.at||0,state:v.state}:{at:0,state:v};   // старый формат: сразу состояние
  }catch(e){return null;}
}
function save(){
  seq++; writeCache(Date.now());
  clearTimeout(saveT);
  saveT=setTimeout(pushState,700);
}
// Отправка на сервер. Ошибка не теряется: повтор через 5 сек., пока данные не сохранятся.
function pushState(){
  clearTimeout(saveT); saveT=null; clearTimeout(retryT);
  if(!USER) return saving;
  const mySeq=seq, state=JSON.parse(JSON.stringify(S)), updated_at=new Date().toISOString();
  saving=saving
    .then(()=>sb.from("progress").upsert({user_id:USER.id,state,updated_at}))
    .then(res=>{ if(res.error) throw res.error; if(mySeq>sentSeq) sentSeq=mySeq; })
    .catch(()=>{ retryT=setTimeout(()=>{ if(sentSeq<seq) pushState(); },5000); });
  return saving;
}
addEventListener("pagehide",()=>{if(saveT) pushState();});

// ====== ЗАГРУЗКА ДАННЫХ ======
async function loadAll(){
  $("loadMsg").textContent="Боркунии бобҳо…"; show("load");
  const [ch,pr,gf]=await Promise.all([
    sb.from("chapters").select("id,n,title,tj,sections,dict,gram,quiz").order("n"),
    sb.from("progress").select("state,updated_at").eq("user_id",USER.id).maybeSingle(),
    sb.from("gift").select("message,opened_at").eq("user_id",USER.id).maybeSingle()
  ]);
  if(ch.error) throw ch.error;
  CHAPTERS=ch.data||[]; BYID={}; CHAPTERS.forEach(c=>BYID[c.id]=c);
  if(!CHAPTERS.length){$("loadMsg").textContent="Ҳисоби шумо ҳанӯз фаъол нест.";return false;}
  const cache=readCache(), serverAt=pr.data&&pr.data.updated_at?Date.parse(pr.data.updated_at):0;
  const useCache=!!(cache&&cache.at>serverAt);   // локальная копия новее: сервер не получил последнее изменение
  S=Object.assign(blank(), useCache?cache.state:((pr.data&&pr.data.state)||{})); if(!S.quiz) S.quiz={};
  if(useCache) save();                           // досылаем её на сервер
  if(!BYID[S.pos.ch]) S.pos={ch:CHAPTERS[0].id,sec:0};
  GIFT=gf.data||null;
  NAME=(USER.user_metadata&&USER.user_metadata.name)||"";
  return true;
}

// ====== ОЗВУЧКА ======
// Овози беҳтарини амрикоӣ худкор интихоб мешавад; дастӣ ҳам иваз кардан мумкин.
const TTS=window.speechSynthesis;
let VOICES=[];
const VKEY="medeng-voice", RKEY="medeng-rate";
function vScore(v){
  const n=v.name.toLowerCase(), l=(v.lang||"").toLowerCase().replace("_","-");
  let s=0;
  if(l==="en-us") s+=100; else if(l.startsWith("en")) s+=40; else return -1;
  if(/natural|neural|online/.test(n)) s+=50;          // Edge / Windows: овозҳои табиӣ
  if(/premium|enhanced|siri/.test(n)) s+=45;           // iPhone: сифати баланд
  if(/google us english|google/.test(n)) s+=35;        // Android / Chrome
  if(/samantha|ava|allison|aria|jenny|guy|zoe|evan|nathan|joelle|noelle/.test(n)) s+=20;
  if(/compact|espeak|novelty|whisper|bad news|bells|boing|bubbles|cellos|zarvox|trinoids|albert|fred|junior|ralph|jester|organ|superstar|wobble|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/.test(n)) s-=80;
  if(v.localService===false) s+=5;
  return s;
}
function loadVoices(){
  if(!TTS) return;
  VOICES=TTS.getVoices().filter(v=>vScore(v)>=0).sort((a,b)=>vScore(b)-vScore(a));
}
if(TTS){loadVoices(); TTS.addEventListener?.("voiceschanged",loadVoices); setTimeout(loadVoices,800);}
function pickVoice(){
  let name=""; try{name=localStorage.getItem(VKEY)||"";}catch(e){}
  return VOICES.find(v=>v.name===name)||VOICES[0]||null;
}
function getRate(){let r=.9;try{r=parseFloat(localStorage.getItem(RKEY))||.9;}catch(e){}return r;}
let keepAlive=0;
function speak(text){
  if(!TTS){toast("Ин браузер хондани овозиро дастгирӣ намекунад.");return;}
  if(!VOICES.length) loadVoices();
  const v=pickVoice();
  if(!v){toast("Дар телефон овози англисӣ нест. Нигаред: «Овоз» дар саҳифаи асосӣ.");}
  TTS.cancel(); clearInterval(keepAlive);
  // ҷумлаҳои дарозро ба қисмҳо тақсим мекунем — Chrome дар Android матни дарозро мебурад
  const parts=String(text).match(/[^.!?;:]+[.!?;:]*/g)||[text];
  parts.forEach(t=>{const u=new SpeechSynthesisUtterance(t.trim());
    if(v){u.voice=v;u.lang=v.lang;}else u.lang="en-US";
    u.rate=getRate(); u.pitch=1; TTS.speak(u);});
  // Chrome баъзан пас аз ~15 сония хомӯш мешавад; ин онро бедор нигоҳ медорад
  keepAlive=setInterval(()=>{if(!TTS.speaking){clearInterval(keepAlive);return;}TTS.pause();TTS.resume();},10000);
}
let toastT=0;
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("on");clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove("on"),3500);}

// Интихоби овоз
function openVoice(){
  loadVoices();
  const cur=pickVoice(), r=getRate();
  $("vList").innerHTML=VOICES.length?VOICES.slice(0,12).map((v,i)=>`<label class="vrow"><input type="radio" name="voice" value="${esc(v.name)}" ${cur&&cur.name===v.name?"checked":""}><span><b>${esc(v.name.replace(/^Microsoft |^Google /,""))}</b><span class="mute">${esc(v.lang)}${i===0?" · тавсия":""}</span></span></label>`).join("")
    :`<p class="mute">Дар ин телефон овози англисӣ ёфт нашуд.<br><br><b>Android:</b> Танзимот → Забон ва вуруд → Синтези нутқ (Text-to-speech) → Google → English (United States)-ро боргирӣ кунед.<br><b>iPhone:</b> Settings → Accessibility → Spoken Content → Voices → English → овози «Enhanced» ё «Premium»-ро боргирӣ кунед.<br><br>Баъд саҳифаро аз нав кушоед.</p>`;
  $("vRate").value=r; $("vRateTx").textContent=r.toFixed(2).replace(/0$/,"")+"×";
  $("voiceBox").classList.add("on");
}
$("goVoice").addEventListener("click",openVoice);
$("vList").addEventListener("change",e=>{if(e.target.name==="voice"){try{localStorage.setItem(VKEY,e.target.value);}catch(_){}speak("The heart pumps blood through the body.");}});
$("vRate").addEventListener("input",e=>{try{localStorage.setItem(RKEY,e.target.value);}catch(_){}$("vRateTx").textContent=(+e.target.value).toFixed(2).replace(/0$/,"")+"×";});
$("vTest").addEventListener("click",()=>speak("Red blood cells carry oxygen from the lungs to the tissues."));
$("vClose").addEventListener("click",()=>$("voiceBox").classList.remove("on"));

// ====== НАВИГАЦИЯ ======
const VIEWS=["load","gate","home","read","review","words","quiz"];
function show(v){
  closePop();closeSheet();
  document.body.classList.toggle("on-home",v==="home");
  VIEWS.forEach(x=>$(x).classList.toggle("on",x===v));
  window.scrollTo(0,0);
  if(v==="home") renderHome();
  if(v==="review") startReview();
  if(v==="words") renderWords();
  if(["home","read","review","words"].includes(v) && location.hash!=="#"+v) history.replaceState(null,"","#"+v);
}
const NOTICE_ID="winter-1";   // зимний свиток со стихами
function enter(){
  // счётчик входов для текущего уведомления: новое уведомление начинается с нуля
  if(!S.notice||S.notice.id!==NOTICE_ID) S.notice={id:NOTICE_ID,n:0};
  S.notice.n=Math.min(S.notice.n+1,3); save();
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
$("logout").addEventListener("click",async()=>{await pushState();await sb.auth.signOut();USER=null;S=blank();show("gate");});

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
  renderPushAsk();
  $("hello").textContent=(NAME?"Ассалому алайкум ва раҳматуллоҳи ва баракатуҳ, "+NAME:"Ассалому алайкум ва раҳматуллоҳи ва баракатуҳ, Муздалифа");
  $("ws-ov").hidden=!(S.notice&&S.notice.id===NOTICE_ID&&S.notice.n>=1&&S.notice.n<=2);   // показываем при первых двух входах
  if(!$("ws-ov").hidden) winterSnow();
  const all=Object.values(S.saved);
  $("stWords").textContent=all.length;
  $("stKnown").textContent=all.filter(x=>stOf(x)==="know").length;
  $("cntKnown").textContent=all.filter(x=>stOf(x)==="know").length;
  $("cntHard").textContent=all.filter(x=>stOf(x)==="hard").length;
  $("stSec").textContent=Object.keys(S.done).length;
  const d=due().length;
  $("dueText").textContent=d?`${d} калима барои такрор`:"Ҳоло такрор нест";
  $("dueSub").textContent=all.length?"Карточкаҳо бо фосилаи вақт":"Калимаҳоро ҳангоми хондан захира кунед";
  $("goReview").textContent=d?"Такрор":"Машқ";
  $("goReview").disabled=!all.length; $("goReview").style.opacity=all.length?1:.4;
  $("chapList").innerHTML=CHAPTERS.map(c=>{
    const done=c.sections.filter((_,j)=>S.done[c.id+":"+j]).length;
    const q=S.quiz[c.id], hasQ=c.quiz&&c.quiz.length;
    return `<div class="chap"><button class="open" data-ch="${esc(c.id)}"><span class="n">Боби ${c.n} · ${done}/${c.sections.length}</span><h3>${esc(c.title)}</h3><span class="mute" style="font-size:15px">${esc(c.tj)}</span><div class="bar"><i style="width:${done/c.sections.length*100}%"></i></div></button>`+
      (hasQ?`<div class="foot"><span class="mute">${q?`Тест: беҳтарин ${q.best}%`:`Тест: ${c.quiz.length} савол`}</span><button class="qbtn" data-quiz="${esc(c.id)}">${q?"Аз нав":"Оғоз"}</button></div>`:"")+`</div>`;
  }).join("")+UPCOMING.slice(Math.max(0,CHAPTERS.length-1)).map((t,i)=>`<div class="chap locked"><span class="n">Боби ${CHAPTERS.length+i+1} · ба зудӣ</span><h3>${esc(t[0])}</h3><span class="mute" style="font-size:14px">${esc(t[1])}</span></div>`).join("");
}
$("chapList").addEventListener("click",e=>{
  const q=e.target.closest("[data-quiz]"); if(q) return openQuiz(q.dataset.quiz);
  const b=e.target.closest("[data-ch]");if(b){const id=b.dataset.ch;openChapter(id,id===S.pos.ch?S.pos.sec:0);}});
$("goReview").addEventListener("click",()=>show("review"));
$("goWords").addEventListener("click",()=>{WF="all";show("words");});
$("catKnown").addEventListener("click",()=>{WF="know";show("words");});
$("catHard").addEventListener("click",()=>{WF="hard";show("words");});
// ====== УВЕДОМЛЕНИЯ ======
function renderPushAsk(){
  const box=$("push-ask");
  box.hidden=!("Notification" in window) || Notification.permission!=="default";
}
$("push-btn").addEventListener("click",()=>{
  if(!("Notification" in window)) return;
  Notification.requestPermission().then(()=>renderPushAsk()).catch(()=>renderPushAsk());
});
// ====== ЗИМНИЙ СВИТОК ======
const WINTER_POEM="Зарра зарра барф меборад сафед,\nАз шумо дорем балҳои сад дар итогҳо умед.";
let snowMade=false;
function winterSnow(){
  const box=$("ws-snow"); box.hidden=false;
  if(snowMade) return; snowMade=true;
  for(let i=0;i<70;i++){
    const f=document.createElement("span"); f.textContent="❄";
    f.style.left=Math.random()*100+"vw"; f.style.fontSize=(8+Math.random()*14)+"px";
    f.style.animationDuration=(7+Math.random()*9)+"s"; f.style.animationDelay=(-Math.random()*14)+"s";
    box.appendChild(f);
  }
}
let scrollOpened=false;
function openScroll(){
  if(scrollOpened) return; scrollOpened=true;
  const sc=$("ws-sc"), txt=$("ws-txt"); sc.classList.add("open"); txt.style.opacity=1;
  setTimeout(()=>{ let i=0; txt.textContent=""; const t=setInterval(()=>{ txt.textContent=WINTER_POEM.slice(0,++i); if(i>=WINTER_POEM.length) clearInterval(t); },55); },1100);
}
$("ws-sc").addEventListener("click",openScroll);
$("ws-sc").addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); openScroll(); } });
$("ws-ov").addEventListener("click",e=>{ if(e.target===$("ws-ov") && scrollOpened){ $("ws-ov").hidden=true; $("ws-snow").hidden=true; } });
document.querySelectorAll("[data-home]").forEach(b=>b.addEventListener("click",()=>show("home")));
$("back").addEventListener("click",()=>show("home"));

// ====== ЧИТАЛКА ======
let cur={ch:"",sec:0}, sentMode=false;
const chap = () => BYID[cur.ch];
const keyOf = (c,w) => {const l=w.toLowerCase();return c.dict[l]?l:null;};
// Ҳарфҳои калон бе тарҷума (гурӯҳи хун A, B, AB, системаи ABO, витамини K) — пахш намешаванд
const isLabel = (c,w) => /^[A-Z]{1,3}$/.test(w) && w!=="I" && !c.dict[w.toLowerCase()];
const TOKEN=/([A-Za-z]+(?:-[A-Za-z]+)*)/;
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
      if(j%2===0||isLabel(c,p)) return esc(p);
      const k=keyOf(c,p);
      return `<span class="w${k&&S.saved[sid(c.id,k)]?" saved":""}" data-w="${esc(p)}">${esc(p)}</span>`;
    }).join("")+"</span> ";
    if(i===3&&s.s.length>6) html+="</p><p>";
  });
  $("text").innerHTML=html+"</p>";
  $("hint").hidden=!!S.hintSeen;
  $("doneBtn").textContent=sec<c.sections.length-1?"Хондам, қисми навбатӣ":(c.quiz&&c.quiz.length?"Хондам, ба тест":"Хондам, бобро тамом кардам");
}
$("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-sec]");if(b) openChapter(cur.ch,+b.dataset.sec);});
$("doneBtn").addEventListener("click",()=>{
  const c=chap(); S.done[c.id+":"+cur.sec]=1; save();
  if(cur.sec<c.sections.length-1) openChapter(c.id,cur.sec+1); else if(c.quiz&&c.quiz.length) openQuiz(c.id); else show("home");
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
let queue=[], onlyIds=null;
function startReview(){
  if(onlyIds){queue=onlyIds.filter(id=>S.saved[id]);onlyIds=null;renderCard();return;}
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
    <button class="linkish" id="skip" style="margin-top:6px;align-self:center">Гузаштан ›</button>
  </div>
  <div class="grades" id="grades" hidden><button class="g0" data-g="0">Намедонам</button><button class="g1" data-g="1">Душвор</button><button class="g2" data-g="2">Медонам</button></div>`;
  $("cSpeak").addEventListener("click",()=>speak(it.k));
  $("flip").addEventListener("click",()=>{$("back2").hidden=false;$("flip").hidden=true;$("grades").hidden=false;});
}
$("revBody").addEventListener("click",e=>{
  const g=e.target.closest("[data-g]"); if(g){grade(+g.dataset.g);return;}
  if(e.target.closest("[data-go]")) show("home");
  // «Гузаштан»: карточка уходит в конец очереди, без оценки и без записи
  if(e.target.closest("#skip")){ if(queue.length>1) queue.push(queue.shift()); renderCard(); }
});
function grade(g){
  const id=queue.shift(), it=S.saved[id]; if(!it) return renderCard();
  // раздел слова зависит от оценки: Знаю → know, Тяжело → hard, Не знаю → unknown
  it.status=g===2?"know":g===1?"hard":"unknown";
  if(g===0){it.box=0;it.due=Date.now();queue.splice(Math.min(3,queue.length),0,id);}
  else if(g===1){it.due=Date.now()+DAY;}
  else{it.due=Date.now()+STEPS[Math.min(it.box,STEPS.length-1)]*DAY;it.box++;}
  save(); renderCard();
}


// ====== ТЕСТ ======
// Се навъ: тарҷумаи калима (w), ҷои холӣ (g), тарҷумаи ҷумла (s).
const QTYPE={w:"Тарҷумаи калима",g:"Ҷои холиро пур кунед",s:"Тарҷумаи ҷумла"};
let QZ=null; // {ch, list:[{q,opts,answer}], n, res:[{n,ok,pick}]}
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
function openQuiz(id){
  const c=BYID[id]; if(!c||!c.quiz||!c.quiz.length) return show("home");
  // тартиб: калимаҳо → ҷойҳои холӣ → ҷумлаҳо; дар дохили ҳар навъ омехта
  const list=["w","g","s"].flatMap(t=>shuffle(c.quiz.filter(q=>q.t===t))).map(q=>{
    const answer=q.t==="g"?q.w:q.a; return {q,answer,opts:shuffle([answer,...q.o])};});
  QZ={ch:id,list,n:0,res:[]};
  show("quiz");
  $("qTitle").textContent=`Тести боби ${c.n}`;
  renderQ();
}
function qSentence(q){const c=BYID[QZ.ch];return c.sections[q.sec].s[q.i];}
function markWord(text,w,html){ // калимаи w-ро дар ҷумла ҷудо мекунад
  let done=false;
  return text.split(TOKEN).map((p,j)=>{if(j%2&&!done&&p===w){done=true;return html;}return esc(p);}).join("");
}
function renderQ(){
  const it=QZ.list[QZ.n], q=it.q, sen=qSentence(q), total=QZ.list.length;
  $("qCount").textContent=`${QZ.n+1} / ${total}`;
  $("qProg").style.width=(QZ.n/total*100)+"%";
  let prompt, ask;
  if(q.t==="w"){prompt=markWord(sen[0],q.w,`<b>${esc(q.w)}</b>`);ask=`Калимаи «${esc(q.w)}» дар ин ҷумла чӣ маъно дорад?`;}
  else if(q.t==="g"){prompt=markWord(sen[0],q.w,`<span class="gap">?</span>`);ask="Кадом калима ба ҷои холӣ мувофиқ аст?";}
  else{prompt=esc(sen[0]);ask="Тарҷумаи дурусти ин ҷумла кадом аст?";}
  $("qBody").innerHTML=`<span class="qtype">${QTYPE[q.t]}</span>
    <div class="qhead"><p class="qsen" id="qSen">${prompt}</p><button class="icon" id="qSpeak" aria-label="Гӯш кардан"><svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14"/></svg></button></div>
    <p class="qask">${ask}</p>
    <div class="opts">${it.opts.map((o,k)=>`<button class="opt" data-o="${k}">${esc(o)}</button>`).join("")}</div>
    <div id="qFb"></div>`;
  // дар ҷои холӣ то ҷавоб талаффуз намешавад, то ҷавобро нагӯяд
  $("qSpeak").style.display=q.t==="g"?"none":"";
  $("qSpeak").addEventListener("click",()=>speak(sen[0]));
  window.scrollTo(0,0);
}
$("qBody").addEventListener("click",e=>{
  const b=e.target.closest(".opt"); if(b&&!b.disabled) return answerQ(+b.dataset.o);
  if(e.target.closest("#qNext")) return nextQ();
});
function answerQ(k){
  const it=QZ.list[QZ.n], q=it.q, pick=it.opts[k], ok=pick===it.answer, sen=qSentence(q);
  QZ.res.push({n:QZ.n,ok,pick});
  document.querySelectorAll("#qBody .opt").forEach((b,j)=>{
    b.disabled=true;
    const o=it.opts[j];
    if(o===it.answer) b.classList.add("ok"); else if(j===k) b.classList.add("bad"); else b.classList.add("dim");
  });
  try{navigator.vibrate&&navigator.vibrate(ok?15:[30,40,30]);}catch(e){}
  if(q.t==="g"){$("qSen").innerHTML=markWord(sen[0],q.w,`<b>${esc(q.w)}</b>`);$("qSpeak").style.display="";}
  const last=QZ.n===QZ.list.length-1;
  $("qFb").innerHTML=`<div class="qfb"><div class="r ${ok?"ok":"bad"}">${ok?"Дуруст!":"Нодуруст"}</div>${esc(q.why)}${q.t!=="s"?`<div class="tr">${esc(sen[1])}</div>`:""}</div>
    <button class="btn qnext" id="qNext">${last?"Натиҷа":"Саволи навбатӣ"}</button>`;
  $("qNext").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function nextQ(){
  if(QZ.n<QZ.list.length-1){QZ.n++;return renderQ();}
  showResult();
}
// калимаҳое, ки бояд ба карточка раванд
function qKeys(q){const c=BYID[QZ.ch];return (q.k||[q.w.toLowerCase()]).filter(k=>c.dict[k]);}
function showResult(){
  const c=BYID[QZ.ch], total=QZ.list.length, good=QZ.res.filter(r=>r.ok).length, pct=Math.round(good/total*100);
  const prev=S.quiz[c.id];
  S.quiz[c.id]={last:pct,best:Math.max(pct,prev?prev.best:0),tries:(prev?prev.tries:0)+1,at:Date.now()}; save();
  $("qProg").style.width="100%"; $("qCount").textContent="";
  const wrong=QZ.res.filter(r=>!r.ok).map(r=>QZ.list[r.n]);
  const msg=pct===100?"Офарин! Ҳамаи ҷавобҳо дуруст.":pct>=80?"Хеле хуб! Хатоҳоро як бор дида бароед.":pct>=60?"Бад нест. Хатоҳоро такрор кунед ва тестро аз нав гузаред.":"Бобро як бори дигар хонед ва баъд тестро аз нав гузаред.";
  const mist=wrong.map(it=>{const q=it.q,sen=qSentence(q),r=QZ.res.find(x=>QZ.list[x.n]===it);
    const shown=q.t==="w"?markWord(sen[0],q.w,`<b>${esc(q.w)}</b>`):q.t==="g"?markWord(sen[0],q.w,`<b>____</b>`):esc(sen[0]);
    return `<li><div class="q">${shown}</div><div class="yours">Ҷавоби шумо: ${esc(r.pick)}</div><div class="right">Дуруст: ${esc(it.answer)}</div><div class="why">${esc(q.why)}</div></li>`;}).join("");
  const keys=[...new Set(wrong.flatMap(it=>qKeys(it.q)))];
  $("qBody").innerHTML=`<div class="qres"><div class="pct">${pct}%</div><p><b>${good} аз ${total}</b> ҷавоби дуруст</p><p class="mute">${msg}</p></div>
    ${wrong.length?`<h2 style="margin-top:18px">Хатоҳо</h2><ul class="mist">${mist}</ul>`:""}
    <div class="qacts">
      ${keys.length?`<button class="btn" id="qCards">Калимаҳои хато ба карточкаҳо (${keys.length})</button>`:""}
      <button class="btn ghost" id="qAgain">Тестро аз нав</button>
      <button class="btn ghost" id="qHome">Ба саҳифаи асосӣ</button>
    </div>`;
  if(keys.length) $("qCards").addEventListener("click",()=>{
    const ids=[];
    wrong.forEach(it=>qKeys(it.q).forEach(k=>{
      const id=sid(c.id,k), q=it.q;
      // уже сохранённое слово не трогаем: его уровень и срок повторения остаются как были
      if(!S.saved[id]) S.saved[id]={k,ch:c.id,sec:q.sec,si:q.i,box:0,due:Date.now(),added:Date.now()};
      if(!ids.includes(id)) ids.push(id);
    }));
    save(); onlyIds=ids; show("review");
  });
  $("qAgain").addEventListener("click",()=>openQuiz(c.id));
  $("qHome").addEventListener("click",()=>show("home"));
  window.scrollTo(0,0);
}
$("qBack").addEventListener("click",()=>{
  if(QZ&&QZ.res.length&&QZ.res.length<QZ.list.length&&!confirmLeave()) return;
  show("home");
});
// ҳангоми баромадан аз тести нотамом пурсида мешавад (бе тирезаи браузер)
let leaveArmed=false;
function confirmLeave(){
  if(leaveArmed){leaveArmed=false;return true;}
  leaveArmed=true; $("qCount").textContent="Боз пахш кунед — баромадан";
  setTimeout(()=>{leaveArmed=false;if(QZ&&QZ.n<QZ.list.length)$("qCount").textContent=`${QZ.n+1} / ${QZ.list.length}`;},2500);
  return false;
}

// ====== МОИ СЛОВА ======
// Раздел слова: know — Медонам, hard — Душвор, unknown — Дар омӯзиш (и слова без оценки)
let WF="all";
const STAT={
  know:{t:"Медонам",ic:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'},
  hard:{t:"Душвор",ic:'<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.3"/></svg>'},
  unknown:{t:"Дар омӯзиш",ic:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>'}};
const stOf = x => (x.status==="know"||x.status==="hard") ? x.status : "unknown";
function renderWords(){
  const q=$("wSearch").value.trim().toLowerCase();
  const all=Object.entries(S.saved).filter(([,x])=>BYID[x.ch]&&BYID[x.ch].dict[x.k]).sort((a,b)=>b[1].added-a[1].added)
    .filter(([,x])=>WF==="all"||stOf(x)===WF)
    .filter(([,x])=>!q||x.k.includes(q)||BYID[x.ch].dict[x.k][0].toLowerCase().includes(q));
  $("wList").innerHTML=all.length?all.map(([id,x])=>{const d=BYID[x.ch].dict[x.k], s=STAT[stOf(x)];return `<li><div><b>${esc(x.k)}</b> <span class="mute" style="font-size:14px">/${esc(d[1])}/</span><div>${esc(d[0])}</div><span class="box st-${stOf(x)}"><i class="sico">${s.ic}</i>${s.t} · сатҳи ${x.box}</span></div><button class="icon" data-del="${esc(id)}" aria-label="${stOf(x)==="unknown"?"Нест кардан":"Ба такрор баргардонидан"}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`;}).join("")
    :`<li class="mute" style="display:block">${WF==="all"?"Ҳоло калима нест. Ҳангоми хондан калимаро пахш кунед ва «Ба такрор»-ро интихоб кунед.":"Дар ин раздел ҳоло калима нест."}</li>`;
  document.querySelectorAll("#wFilt [data-f]").forEach(b=>b.classList.toggle("on",b.dataset.f===WF));
}
$("wFilt").addEventListener("click",e=>{const b=e.target.closest("[data-f]");if(b){WF=b.dataset.f;renderWords();}});
$("wSearch").addEventListener("input",renderWords);
// Крестик: в «Медонам» и «Душвор» слово возвращается в повторение, в «Дар омӯзиш» удаляется
$("wList").addEventListener("click",e=>{
  const b=e.target.closest("[data-del]"); if(!b) return;
  const id=b.dataset.del, it=S.saved[id];
  if(it&&(it.status==="know"||it.status==="hard")){ it.status="unknown"; it.due=Date.now(); }
  else delete S.saved[id];
  save(); renderWords();
});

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
