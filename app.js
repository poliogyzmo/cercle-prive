// Connexion Supabase chargée uniquement au moment du premier tirage de gage.
async function getSupabase(){
  const cfg = await import("./supabase.js");
  return cfg.getSupabase();
}

const CATEGORIES = [
  ["entrave","Entrave"],["laissecollier","Laisse / collier"],["shibari","Shibari"],["sensoriel","Sensoriel"],
  ["gifle","Gifle"],["fessee","Fessée"],["objetimpact","Objet d'impact"],["respiration","Respiration"],
  ["humiliation","Humiliation"],["boule","Boule"],["salive","Salive"],["bodywriting","Body writing"],
  ["griffure","Griffure"],["pince_teton","Pince-téton"],["lame","Lame"],["chaud_froid","Chaud / froid"],
  ["plug","Plug"],["crochet","Crochet"],["gode","Gode"],["double_gode","Double gode"],
  ["connecte","Connecté"],["womanizer","Womanizer"],["camera","Caméra"],["miroir","Miroir"],
  ["exhib","Exhibition"],["ludique","Ludique"],["mutuel","Mutuel"]
];
const PHASES = ["Début","Mains","Bouche","Avancé","Anal"];
const PHASE_KEYS = ["debut","mains","bouche","avance","anal"];
const MODES = {court:[2,2,2,2,2],progressif:[4,4,3,2,2],intense:[2,2,3,4,4],long:[4,4,4,4,4]};
// Plateau fixe de 20 cases : Chance en 7 et 13 ; préférences en 8, 9, 14 et 15.
const SPACE_TYPES = Array.from({length:20},(_,i)=>[6,12].includes(i)?"chance":"gage");
const state = {players:[],active:0,phase:0,mode:"court",quotas:[2,2,2,2,2],positions:[0,0],tokens:[3,3],counts:[[0,0,0,0,0],[0,0,0,0,0]],used:new Set(),categories:[],pending:null,finished:false,log:[],chanceVisited:[0,0],deck:[]};
let timerInterval = null;
let soundContext = null;
function prepareSound(){
  try{
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(AudioCtx&&!soundContext) soundContext=new AudioCtx();
    if(soundContext?.state==="suspended") soundContext.resume();
  }catch(error){console.warn("Son du timer indisponible",error);}
}
function playTimerSound(){
  try{
    if(!soundContext) return;
    if(soundContext.state==="suspended") soundContext.resume();
    const now=soundContext.currentTime;
    [0,0.32,0.64].forEach(offset=>{
      const oscillator=soundContext.createOscillator();
      const gain=soundContext.createGain();
      oscillator.type="sine";oscillator.frequency.value=880;
      gain.gain.setValueAtTime(0.0001,now+offset);
      gain.gain.exponentialRampToValueAtTime(0.22,now+offset+0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001,now+offset+0.22);
      oscillator.connect(gain);gain.connect(soundContext.destination);
      oscillator.start(now+offset);oscillator.stop(now+offset+0.24);
    });
  }catch(error){console.warn("Impossible de jouer le signal sonore",error);}
}
function stopGageTimer(){if(timerInterval){clearInterval(timerInterval);timerInterval=null;}}
function startGageTimer(totalSeconds){
  stopGageTimer();
  const bar=$("gage-timer-bar"),label=$("gage-timer-remaining"),status=$("gage-timer-status");
  if(!bar||!label||!status||!totalSeconds)return;
  const started=Date.now();
  const update=()=>{
    const elapsed=(Date.now()-started)/1000;
    const remaining=Math.max(0,totalSeconds-elapsed);
    const minutes=Math.floor(remaining/60),seconds=Math.floor(remaining%60);
    label.textContent=`${String(minutes).padStart(2,"0")}:${String(seconds).padStart(2,"0")}`;
    bar.style.width=`${Math.max(0,remaining/totalSeconds*100)}%`;
    if(remaining<=0){
      stopGageTimer();status.textContent="Temps écoulé";status.classList.add("finished");
      bar.style.width="0%";playTimerSound();
    }
  };
  status.textContent="Temps restant";status.classList.remove("finished");
  update();timerInterval=setInterval(update,250);
}

const $ = id => document.getElementById(id);
window.addEventListener("error", event => {
  const target = document.getElementById("setup-error");
  if (target) target.textContent = "Erreur de chargement : " + (event.message || "vérifie les fichiers du projet.");
});
window.addEventListener("unhandledrejection", event => {
  const target = document.getElementById("setup-error");
  if (target) target.textContent = "Erreur : " + (event.reason?.message || String(event.reason));
});
const categoryLabel = key => CATEGORIES.find(c=>c[0]===key)?.[1] || key;
function populateCategories(){
  document.querySelectorAll("select.category").forEach(select=>{
    select.innerHTML = '<option value="">Aucune</option>' + CATEGORIES.map(([v,l])=>`<option value="${v}">${l}</option>`).join("");
  });
  ["p1prefer","p2prefer"].forEach(id=>$(id).value="mutuel");
  ["p1exclude","p2exclude"].forEach(id=>$(id).value="");
}
populateCategories();
document.querySelectorAll('input[name="mode"]').forEach(r=>r.addEventListener("change",()=>{
  state.mode=r.value;
  $("custom-quotas").classList.toggle("hidden",r.value!=="custom");
  document.querySelectorAll(".mode").forEach(el=>el.classList.toggle("selected",el.querySelector("input").checked));
}));
function readSetup(){
  const players=[1,2].map(n=>({
    name:$(`p${n}name`).value.trim()||`Joueur ${n}`,
    genre:$(`p${n}genre`).value,
    prefer:$(`p${n}prefer`).value,
    exclude:$(`p${n}exclude`).value,
    anal:$(`p${n}anal`).checked
  }));
  if(players.some(p=>p.prefer && p.prefer===p.exclude)) throw new Error("Une catégorie ne peut pas être à la fois préférée et exclue.");
  const mode=document.querySelector('input[name="mode"]:checked').value;
  const quotas=mode==="custom"?[...document.querySelectorAll("[data-phase]")].map(x=>Math.max(0,Math.min(12,Number(x.value)||0))):[...MODES[mode]];
  return {players,mode,quotas};
}
$("start").addEventListener("click",()=>{
  try{
    const setup=readSetup();
    Object.assign(state,{players:setup.players,mode:setup.mode,quotas:setup.quotas,active:0,phase:0,positions:[0,0],tokens:[3,3],counts:[[0,0,0,0,0],[0,0,0,0,0]],used:new Set(),pending:null,finished:false,chanceVisited:[0,0],log:[],deck:[]});
    const excluded=new Set(setup.players.map(p=>p.exclude).filter(Boolean));
    const pool=CATEGORIES.map(c=>c[0]).filter(c=>!excluded.has(c));
    state.categories=makeCategoryAssignments(pool);
    $("setup").classList.add("hidden");$("game").classList.remove("hidden");
    renderBoard();renderAll();log("La partie commence. Chaque joueur dispose de 3 jetons Initiative.");
    $("game-message").textContent=`Au tour de ${state.players[0].name}.`;
    $("roll").disabled=false;
  }catch(e){$("setup-error").textContent=e.message;}
});
$("restart").addEventListener("click",()=>{closeModal();$("game").classList.add("hidden");$("setup").classList.remove("hidden");});
function makeCategoryAssignments(pool){
  // Chaque entrée est indexée par le numéro de case (0 à 19).
  const assigned=Array(20).fill(null);
  const p1=state.players[0].prefer;
  const p2=state.players[1].prefer;
  assigned[7]=[p1];   // case 8 : préférence joueur 1
  assigned[14]=[p1];  // case 15 : préférence joueur 1
  assigned[8]=[p2];   // case 9 : préférence joueur 2
  assigned[13]=[p2];  // case 14 : préférence joueur 2

  const weighted=[];
  pool.forEach(cat=>{
    weighted.push(cat);
    if(cat===p1) weighted.push(cat,cat);
    if(cat===p2) weighted.push(cat,cat);
  });
  SPACE_TYPES.forEach((type,index)=>{
    if(type!=="gage" || assigned[index]) return;
    const first=pick(weighted.length?weighted:pool);
    const alternatives=pool.filter(cat=>cat!==first);
    const second=alternatives.length?pick(alternatives):first;
    assigned[index]=[first,second];
  });
  return assigned;
}
function pick(a){return a[Math.floor(Math.random()*a.length)]}
function renderBoard(){
  const container=$("spaces");container.innerHTML="";
  SPACE_TYPES.forEach((type,i)=>{
    const angle=(-90+i*18)*Math.PI/180,rad=.425;
    const x=50+Math.cos(angle)*rad*100,y=50+Math.sin(angle)*rad*100;
    const el=document.createElement("div");el.className=`space ${type}`;
    if(type==="gage"){
      const categories=state.categories[i]||[];
      const labels=categories.map(categoryLabel);
      el.innerHTML=`<b>${i+1}</b>${labels.map(label=>`<small class="space-category">${escapeHtml(label)}</small>`).join("")}`;
      el.setAttribute("aria-label",`Case ${i+1} : ${labels.join(" ou ")}`);
    } else {
      el.innerHTML=`<b>${i+1}</b><small>CHANCE</small>`;
      el.setAttribute("aria-label",`Case ${i+1} : Chance`);
    }
    el.style.left=`${x}%`;el.style.top=`${y}%`;container.appendChild(el);
  });
  const box=$("pawns");box.innerHTML="";
  state.players.forEach((player,p)=>{
    const pawn=document.createElement("div");pawn.className=`pawn ${p===0?"p1":"p2"}`;pawn.title=player.name;
    pawn.innerHTML=pawnSvg(player.genre);
    box.appendChild(pawn);
  });
  renderPawns();
}
function pawnSvg(playerGenre){
  if(String(playerGenre).toLowerCase()==="homme") return `<svg viewBox="0 0 64 112" role="img" aria-label="Figurine 3D en smoking">
    <defs>
      <linearGradient id="baseM" x2="1" y2="1"><stop stop-color="#fff0c4"/><stop offset=".35" stop-color="#d4ad68"/><stop offset=".72" stop-color="#8d6336"/><stop offset="1" stop-color="#f1d99b"/></linearGradient>
      <linearGradient id="suitM" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#56505a"/><stop offset=".32" stop-color="#17151b"/><stop offset=".7" stop-color="#30232d"/><stop offset="1" stop-color="#09090d"/></linearGradient>
      <linearGradient id="skinM" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f0c7a2"/><stop offset=".55" stop-color="#bd8a6c"/><stop offset="1" stop-color="#805744"/></linearGradient>
      <linearGradient id="shirtM"><stop stop-color="#fff9e9"/><stop offset="1" stop-color="#c9bca8"/></linearGradient>
      <filter id="shadowM"><feGaussianBlur stdDeviation="2"/></filter>
    </defs>
    <ellipse cx="32" cy="105" rx="19" ry="4" fill="#000" opacity=".55" filter="url(#shadowM)"/>
    <path d="M13 99 Q32 94 51 99 L49 105 Q32 110 15 105Z" fill="#75502e"/><ellipse cx="32" cy="99" rx="19" ry="5" fill="url(#baseM)" stroke="#f5dfaa" stroke-width="1"/>
    <path d="M22 94 25 84 39 84 42 94Z" fill="#29212a" stroke="#9b7748" stroke-width="1"/>
    <path d="M26 29 Q20 35 18 47 L13 76 Q12 83 19 85 L45 85 Q52 83 51 76 L46 47 Q44 35 38 29Z" fill="url(#suitM)" stroke="#a88b68" stroke-width="1"/>
    <path d="M27 29 32 39 37 29 39 34 36 79 28 79 25 34Z" fill="url(#shirtM)"/>
    <path d="M25 31 32 40 27 52 20 39Z M39 31 32 40 37 52 44 39Z" fill="#17151b" stroke="#c6a36a" stroke-width=".8"/>
    <path d="M30 42 34 42 36 48 32 53 28 48Z" fill="#9d344e" stroke="#e8c98c" stroke-width=".8"/>
    <path d="M20 43 15 71 M44 43 49 71" stroke="#8d7b70" stroke-width="3" stroke-linecap="round"/>
    <path d="M24 80 22 96 29 97 32 82 35 97 42 96 40 80Z" fill="#17151b"/>
    <path d="M21 96 Q25 93 29 96 L30 100 19 100Z M35 96 Q40 93 43 96 L46 100 34 100Z" fill="#09090d" stroke="#c8a56b" stroke-width=".8"/>
    <path d="M32 8 Q22 8 22 19 Q22 29 32 30 Q42 29 42 19 Q42 8 32 8Z" fill="url(#skinM)" stroke="#805744" stroke-width=".7"/>
    <path d="M21 19 Q19 5 31 4 Q44 4 43 19 L40 16 Q35 12 30 14 Q25 14 21 19Z" fill="#211b20"/><path d="M25 23 Q32 28 39 23" fill="none" stroke="#8d5d50" stroke-width="1"/>
    <path d="M27 18h3 M35 18h3" stroke="#3b2928" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M26 34 32 40 38 34" fill="none" stroke="#f4e8d2" stroke-width="1.2"/>
    <path d="M18 45 14 73 M46 45 50 73" stroke="#d7b58a" stroke-width=".7" opacity=".7"/>
  </svg>`;
  return `<svg viewBox="0 0 64 112" role="img" aria-label="Figurine 3D en robe de soirée rouge">
    <defs>
      <linearGradient id="baseW" x2="1" y2="1"><stop stop-color="#fff0c4"/><stop offset=".35" stop-color="#d4ad68"/><stop offset=".72" stop-color="#8d6336"/><stop offset="1" stop-color="#f1d99b"/></linearGradient>
      <linearGradient id="dressW" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f2a0ad"/><stop offset=".25" stop-color="#a83e5c"/><stop offset=".65" stop-color="#681f3b"/><stop offset="1" stop-color="#2e1426"/></linearGradient>
      <linearGradient id="skinW" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe0c4"/><stop offset=".55" stop-color="#d8a88a"/><stop offset="1" stop-color="#95644e"/></linearGradient>
      <filter id="shadowW"><feGaussianBlur stdDeviation="2"/></filter>
    </defs>
    <ellipse cx="32" cy="105" rx="19" ry="4" fill="#000" opacity=".55" filter="url(#shadowW)"/>
    <path d="M13 99 Q32 94 51 99 L49 105 Q32 110 15 105Z" fill="#75502e"/><ellipse cx="32" cy="99" rx="19" ry="5" fill="url(#baseW)" stroke="#f5dfaa" stroke-width="1"/>
    <path d="M23 91 26 82 38 82 41 92Z" fill="#53243a" stroke="#9b7748" stroke-width="1"/>
    <path d="M26 29 Q20 34 18 45 L10 88 Q31 94 54 88 L46 45 Q44 34 38 29Z" fill="url(#dressW)" stroke="#e2a2ad" stroke-width="1"/>
    <path d="M32 38 26 48 31 55 35 47 39 39" fill="#f7d8ce" opacity=".9"/>
    <path d="M21 47 Q31 55 43 47" fill="none" stroke="#f5b5bf" stroke-width="1.2"/>
    <path d="M24 53 17 83 M42 52 48 83" stroke="#f1a0b0" stroke-width="1.3" opacity=".75"/>
    <path d="M32 55 28 87 36 87Z" fill="#351529" opacity=".75"/>
    <path d="M22 43 14 68 M42 43 50 68" stroke="url(#skinW)" stroke-width="4" stroke-linecap="round"/>
    <path d="M14 68 13 76 M50 68 51 76" stroke="#d8a88a" stroke-width="3" stroke-linecap="round"/>
    <path d="M32 8 Q22 8 22 19 Q22 29 32 30 Q42 29 42 19 Q42 8 32 8Z" fill="url(#skinW)" stroke="#95644e" stroke-width=".7"/>
    <path d="M21 21 Q18 3 32 4 Q47 4 43 24 L40 16 36 12 29 14 24 22Z" fill="#3a202b"/><path d="M24 23 Q32 29 40 23" fill="none" stroke="#a66b5d" stroke-width="1"/>
    <path d="M26 18h3 M35 18h3" stroke="#49302d" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M25 32 32 39 39 32" fill="none" stroke="#f5d6c6" stroke-width="1.5"/>
    <path d="M17 86 Q32 91 49 86" fill="none" stroke="#f4b4bf" stroke-width="1" opacity=".8"/>
  </svg>`;
}

function renderPawns(){
  const pawns=$("pawns").children;
  state.positions.forEach((pos,p)=>{
    const a=(-90+pos*18)*Math.PI/180,rad=.425,x=50+Math.cos(a)*rad*100,y=50+Math.sin(a)*rad*100;
    const pawn=pawns[p];if(!pawn)return;
    pawn.style.left=`calc(${x}% ${p===0?"-":"+"} clamp(8px, 1.8vw, 13px))`;pawn.style.top=`${y}%`;
    pawn.title=state.players[p].name;
  });
}
function renderAll(){
  const p=state.active; $("active-name").textContent=state.players[p].name;
  $("phase-name").textContent=`Phase : ${PHASES[state.phase]}`;
  $("player-summary").innerHTML=state.players.map((pl,i)=>`<div class="player-row"><strong>${escapeHtml(pl.name)}</strong><p>Jetons Initiative : <b style="color:var(--gold-light)">${state.tokens[i]}</b></p><p>Position : case ${state.positions[i]+1}</p></div>`).join("");
  $("progress").innerHTML=state.players.map((pl,i)=>`<div class="progress-item"><div class="progress-head"><span>${escapeHtml(pl.name)}</span><b>${state.counts[i].reduce((a,b)=>a+b,0)} / ${state.quotas.reduce((a,b)=>a+b,0)}</b></div>${PHASES.map((ph,k)=>`<div class="progress-head"><span>${ph}</span><span>${state.counts[i][k]} / ${state.quotas[k]}</span></div><div class="progress-track"><div class="progress-fill" style="width:${state.quotas[k]?Math.min(100,state.counts[i][k]/state.quotas[k]*100):100}%"></div></div>`).join("")}</div>`).join("");
  renderPawns();
}
function log(message){state.log.unshift(message);state.log=state.log.slice(0,12);$("log").innerHTML=state.log.map(x=>`<li>${escapeHtml(x)}</li>`).join("");}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("roll").addEventListener("click",()=>{
  if(state.finished||state.pending)return;
  prepareSound();
  const roll=1+Math.floor(Math.random()*6);$("die").textContent=roll;
  const p=state.active,old=state.positions[p],next=(old+roll)%20;
  const passed=old+roll>=20;$("roll").disabled=true;
  const type=SPACE_TYPES[next];
  log(`${state.players[p].name} avance de ${roll} case(s) et arrive sur la case ${next+1}.`);
  (async()=>{
    for(let step=1;step<=roll;step++){
      state.positions[p]=(old+step)%20;renderPawns();
      await new Promise(resolve=>setTimeout(resolve,190));
    }
    if(passed){state.tokens[p]++;log(`${state.players[p].name} passe par le départ : +1 jeton Initiative.`);}
    renderAll();
    // Attend explicitement l'activation de la case : toute erreur doit être visible.
    try {
      await activateSpace(next,type);
    } catch (error) {
      console.error("Erreur pendant l'activation de la case", error);
      showModal("Impossible d'activer cette case",`<p class="modal-text">${escapeHtml(error?.message || String(error))}</p><p class="modal-text">Vérifie la connexion Supabase et les colonnes de la table gages.</p>`,[{label:"Passer",primary:true,action:nextTurn},{label:"Réessayer",action:()=>activateSpace(next,type)}]);
    }
  })().catch(error=>{
    console.error("Erreur pendant le déplacement",error);
    showModal("Erreur de jeu",`<p class="modal-text">${escapeHtml(error?.message || String(error))}</p>`,[{label:"Continuer",primary:true,action:nextTurn}]);
  });
});
async function activateSpace(index,type){
  if(type==="gage"){await openGageSpace(index);return;}
  if(type==="chance"){state.chanceVisited[state.active]++;drawChance();return;}
}
async function openGageSpace(index){
  const player=state.players[state.active];
  const phase=PHASE_KEYS[state.phase]==="anal"&&!player.anal?"avance":PHASE_KEYS[state.phase];
  let categories=[...(state.categories[index]||[])];
  let available=[];
  try{
    const client=await getSupabase();
    if(!client) throw new Error("Supabase n'est pas configuré. Ajoute ta clé anon dans supabase.js.");
    const {data,error}=await client.from("gages").select("*").in("genre",[player.genre,"mixte"]).eq("niveau",phase).eq("lieu","interieur").limit(1000);
    if(error) throw new Error(error.message);
    const rows=(data||[]).filter(row=>!state.used.has(String(row.id)));
    const excluded=new Set(state.players.map(pl=>pl.exclude).filter(Boolean));
    const isEnabled=value=>value===true||value===1||value==="1"||String(value).toLowerCase()==="true";
    const hasCategory=cat=>!excluded.has(cat)&&rows.some(row=>isEnabled(row[cat])||row.type_special===cat||row.categorie===cat);
    available=CATEGORIES.map(c=>c[0]).filter(hasCategory);
    if(!available.length){
      showModal("Aucun gage disponible",`<p class="modal-text">Aucun gage compatible avec ${escapeHtml(player.name)}, son genre et la phase ${PHASES[state.phase]} n'est disponible dans les catégories autorisées.</p>`,[{label:"Passer",action:nextTurn}]);
      return;
    }
    const previous=[...categories];
    const fixedSingle=[7,8,13,14].includes(index);
    categories=[...new Set(categories.filter(cat=>hasCategory(cat)))];
    const wantedCount=fixedSingle?1:Math.min(2,available.length);
    while(categories.length<wantedCount){
      const choices=available.filter(cat=>!categories.includes(cat));
      if(!choices.length) break;
      categories.push(pick(choices));
    }
    if(!categories.length) categories=[pick(available)];
    state.categories[index]=categories;
    if(previous.join("|")!==categories.join("|")){
      renderBoard();renderPawns();
      log(`Case ${index+1} : catégorie(s) ajustée(s) selon les gages réellement disponibles pour ${player.name} en phase ${PHASES[state.phase]}.`);
    }
  }catch(e){
    showModal("Vérification impossible",`<p class="modal-text">${escapeHtml(e.message||String(e))}</p><p class="modal-text">Le jeu ne propose pas de gage sans avoir pu vérifier sa disponibilité.</p>`,[{label:"Réessayer",action:()=>openGageSpace(index)},{label:"Passer",action:nextTurn}]);
    return;
  }
  if(categories.length===1){drawGage(categories[0]);return;}
  showCategorySelection(index,categories,available);
}
function showCategorySelection(index,categories,available){
  showModal(`Case ${index+1} · Choisissez une catégorie`,`<div class="category-selection"><p class="modal-text">Choisissez la catégorie du prochain gage.</p><p class="category-selection-hint">Sélectionnez l’une des catégories proposées ci-dessous.</p></div>`,categories.map((category,i)=>({label:categoryLabel(category),primary:i===0,action:()=>drawGage(category)})));
  addModalButton("Renouveler les deux catégories (1 jeton)",state.tokens[state.active]<1||available.filter(cat=>!categories.includes(cat)).length<2,()=>{
    if(!spendToken())return;
    const alternatives=available.filter(cat=>!categories.includes(cat));
    const refreshed=[];
    while(refreshed.length<2&&refreshed.length<available.length){
      const pool=refreshed.length===0?alternatives:available.filter(cat=>!categories.includes(cat)&&!refreshed.includes(cat));
      if(!pool.length)break;
      refreshed.push(pick(pool));
    }
    if(refreshed.length<2){showCategorySelection(index,categories,available);return;}
    state.categories[index]=refreshed;renderBoard();
    log(`${state.players[state.active].name} renouvelle les catégories de la case ${index+1} pour 1 jeton.`);
    showCategorySelection(index,refreshed,available);
  });
}
async function fetchGage(category){
  let client=null;
  try{client=await getSupabase();}catch(e){console.error(e);}
  if(!client)return {error:"Supabase n'est pas configuré. Ajoute ta clé anon dans supabase.js."};
  // Le genre filtré est toujours celui du joueur qui vient de lancer le dé,
  // et non celui du partenaire qui reçoit le gage.
  const activePlayer=state.players[state.active];
  const phase=PHASE_KEYS[state.phase]==="anal"&&!activePlayer.anal?"avance":PHASE_KEYS[state.phase];
  const {data,error}=await client.from("gages").select("*")
    .in("genre",[activePlayer.genre,"mixte"])
    .eq("niveau",phase).eq("lieu","interieur").limit(500);
  if(error)return {error:error.message};
  const isEnabled=value=>value===true||value===1||value==="1"||String(value).toLowerCase()==="true";
  let rows=(data||[]).filter(row=>isEnabled(row[category])||row.type_special===category||row.categorie===category);
  rows=rows.filter(row=>!state.used.has(String(row.id)));
  if(!rows.length)return {error:`Aucun gage compatible avec le genre de ${activePlayer.name} pour ${categoryLabel(category)} en phase ${phase}.`};
  return {row:pick(rows)};
}
async function drawGage(category){
  closeModal();
  const result=await fetchGage(category);
  if(result.error){showModal("Aucun gage disponible",`<p class="modal-text">${escapeHtml(result.error)}</p>`,[{label:"Passer",action:nextTurn}]);return;}
  const row=result.row;state.used.add(String(row.id));state.pending={row,category,rerolls:0,param:null,durationSeconds:null};
  showGageCard();
}
function showGageCard(){
  const {row,category}=state.pending;
  if(!state.pending.param){
    if(row.parametre==="duree"){
      const minutes=3+Math.floor(Math.random()*3);
      state.pending.param=`${minutes} minutes`;state.pending.durationSeconds=minutes*60;
    }else if(row.parametre==="nombre"){
      state.pending.param=String(5+Math.floor(Math.random()*16));state.pending.durationSeconds=null;
    }else{state.pending.param="";state.pending.durationSeconds=null;}
  }
  const partnerName=state.players[1-state.active].name;
  const gifUrl=String(row.gif_url||"").trim();
  const visualHtml=/^https?:\/\//i.test(gifUrl)
    ? `<img class="gage-image" src="${escapeHtml(gifUrl)}" alt="Illustration du gage" loading="eager" onerror="this.hidden=true">`
    : `<div class="gage-image-placeholder"><span>✦</span><small>LE CERCLE PRIVÉ</small></div>`;
  let instruction="";
  if(row.parametre==="nombre"){
    instruction=`<div class="parameter parameter-number">Tu dois recevoir <strong>${escapeHtml(state.pending.param)}</strong> coups, compte-les à voix haute.</div>`;
  }else if(row.parametre==="duree"){
    instruction=`<div class="parameter parameter-duration">Durée prévue : ${escapeHtml(state.pending.param)}</div>
      <div class="gage-timer"><div class="gage-timer-heading"><span id="gage-timer-status">Temps restant</span><strong id="gage-timer-remaining">${Math.floor(state.pending.durationSeconds/60)}:00</strong></div><div class="gage-timer-track"><div id="gage-timer-bar" class="gage-timer-bar"></div></div></div>`;
  }
  const body=`<div class="gage-layout"><div class="gage-visual">${visualHtml}</div><div class="gage-details"><div class="gage-text"><strong>${escapeHtml(partnerName)} :</strong> ${escapeHtml(row.texte||"Gage sans texte")}</div>${instruction}</div></div>`;
  showModal(`Gage · ${categoryLabel(category)}`,body,[
    {label:"Valider le gage",primary:true,action:()=>{stopGageTimer();state.counts[state.active][state.phase]++;state.pending=null;log(`${state.players[state.active].name} valide un gage (${categoryLabel(category)}).`);closeModal();advancePhaseIfReady();nextTurn();}},
    {label:"Changer le gage (1 jeton)",disabled:state.tokens[state.active]<1,action:async()=>{if(!spendToken())return;stopGageTimer();const result=await fetchGage(category);if(result.error){showModal("Aucun autre gage",`<p class="modal-text">${escapeHtml(result.error)}</p>`,[{label:"Revenir au gage",action:showGageCard}]);return;}state.used.add(String(result.row.id));state.pending.row=result.row;state.pending.param=null;state.pending.durationSeconds=null;state.pending.rerolls=0;showGageCard();}},
    {label:"Passer",action:()=>{stopGageTimer();log(`${state.players[state.active].name} passe un gage.`);state.pending=null;closeModal();nextTurn();}}
  ]);
  if(row.parametre==="duree"&&state.pending.durationSeconds)startGageTimer(state.pending.durationSeconds);
  if(row.parametre==="nombre"||row.parametre==="duree"){
    addModalButton("Relancer le paramètre (1 jeton)",state.tokens[state.active]<1,()=>{
      if(!spendToken())return;
      stopGageTimer();state.pending.param=null;state.pending.durationSeconds=null;showGageCard();
    });
  }
}
function drawChance(){
  const cards=[
    ["Bonne fortune","✦","Vous gagnez 2 jetons Initiative.",()=>{state.tokens[state.active]+=2;}],
    ["Un nouvel élan","✧","Vous gagnez 1 jeton Initiative.",()=>{state.tokens[state.active]++;}],
    ["Le hasard","◇","Vous gagnez 1 jeton Initiative.",()=>{state.tokens[state.active]++;}],
    ["À votre rythme","♢","Vous pouvez simplement poursuivre votre tour.",()=>{}]
  ];
  const c=pick(cards);showSimpleCard(c[0],c[1],c[2],()=>{c[3]();log(`${state.players[state.active].name} pioche « ${c[0]} ».`);renderAll();nextTurn();});
}
function drawChallenge(){
  const cards=[
    ["Défi de mémoire","◇","Citez trois souvenirs heureux partagés."],
    ["Défi d'observation","✦","Chacun cite un détail qu'il apprécie chez l'autre."],
    ["Défi de hasard","♧","Lancez le dé : pair, le joueur actif gagne un jeton ; impair, le tour passe sans bonus."]
  ];
  const c=pick(cards);showSimpleCard(c[0],c[1],c[2],()=>{if(c[0]==="Défi de hasard"&&Math.random()<.5)state.tokens[state.active]++;log(`${state.players[state.active].name} pioche « ${c[0]} ».`);renderAll();nextTurn();});
}
function showSimpleCard(title,symbol,text,callback){
  showModal(title,`<div class="card-face"><div class="symbol">${symbol}</div><h3>${title}</h3><p>${text}</p></div>`,[{label:"Continuer",primary:true,action:callback||nextTurn}]);
}
function showModal(title,body,buttons=[]){
  const modal=$("modal"),buttonContainer=$("modal-buttons");
  // Remet le conteneur des boutons à sa place avant de reconstruire une fenêtre.
  if(buttonContainer.parentElement!==modal) modal.appendChild(buttonContainer);
  $("modal-title").textContent=title;$("modal-body").innerHTML=body;buttonContainer.innerHTML="";
  buttons.forEach(b=>addModalButton(b.label,b.disabled,b.action,b.primary));
  const details=$("modal-body").querySelector(".gage-details");
  const categorySelection=$("modal-body").querySelector(".category-selection");
  buttonContainer.classList.toggle("category-buttons",!!categorySelection);
  if(details) details.appendChild(buttonContainer);
  else if(categorySelection) categorySelection.appendChild(buttonContainer);
  modal.classList.remove("hidden");
}
function addModalButton(label,disabled,action,primary=false){
  const b=document.createElement("button");b.className=`choice-button ${primary?"primary":""}`;b.textContent=label;b.disabled=!!disabled;b.addEventListener("click",action);$("modal-buttons").appendChild(b);
}
function closeModal(){stopGageTimer();$("modal").classList.add("hidden");}
$("modal-close").addEventListener("click",closeModal);
function spendToken(){if(state.tokens[state.active]>0){state.tokens[state.active]--;renderAll();return true;}return false;}
function advancePhaseIfReady(){
  const done=state.players.every((p,i)=>state.counts[i][state.phase]>=state.quotas[state.phase]);
  if(done){
    if(state.phase===4){finishGame();return;}
    state.phase++;log(`Les deux joueurs passent à la phase ${PHASES[state.phase]}.`);
  }
}
function nextTurn(){
  closeModal();
  if(state.finished)return;
  // Skip phase-complete players only when their partner still has quota to complete.
  let candidate=1-state.active;
  if(state.counts[candidate][state.phase]>=state.quotas[state.phase] && state.counts[state.active][state.phase]<state.quotas[state.phase])candidate=state.active;
  state.active=candidate;
  renderAll();
  $("roll").disabled=false;
  $("game-message").textContent=`Au tour de ${state.players[state.active].name}.`;
  if(state.players.every((p,i)=>state.counts[i].every((v,k)=>v>=state.quotas[k]))){finishGame();}
}
async function finishGame(){
  if(state.finished)return;
  state.finished=true;$("roll").disabled=true;
  const [a,b]=state.tokens;
  if(a===b){
    showEndSummary(null,null);
    return;
  }
  const winnerIndex=a>b?0:1,loserIndex=1-winnerIndex;
  const winner=state.players[winnerIndex],loser=state.players[loserIndex];
  log(`${winner.name} remporte la partie avec ${state.tokens[winnerIndex]} jetons Initiative.`);
  await drawFinalGage(loserIndex,winner.name);
}
async function drawFinalGage(loserIndex,winnerName){
  const loser=state.players[loserIndex];
  try{
    const client=await getSupabase();
    if(!client) throw new Error("Supabase n'est pas configuré.");
    const {data,error}=await client.from("gages").select("*").eq("final","oui").in("genre",[loser.genre,"mixte"]).limit(1000);
    if(error) throw new Error(error.message);
    const rows=(data||[]).filter(row=>!state.used.has(String(row.id)));
    if(!rows.length) throw new Error("Aucun gage final compatible n'est disponible. Vérifie que des lignes ont final = oui et le bon genre.");
    const row=pick(rows);state.used.add(String(row.id));
    const gifUrl=String(row.gif_url||"").trim();
    const gifHtml=/^https?:\/\//i.test(gifUrl)?`<img class="gage-image" src="${escapeHtml(gifUrl)}" alt="Illustration du gage final" loading="eager" onerror="this.hidden=true">`:"";
    const category=CATEGORIES.find(([key])=>row[key]===true||row[key]==="true")?.[1]||"Gage final";
    const param=row.parametre==="duree"?`${3+Math.floor(Math.random()*3)} minutes`:row.parametre==="nombre"?String(5+Math.floor(Math.random()*16)):"";
    showModal("Le dernier défi",`<p class="modal-text">${escapeHtml(winnerName)} remporte la partie. ${escapeHtml(loser.name)}, tu as deux semaines pour réaliser le gage suivant.</p>${gifHtml}<div class="gage-text"><strong>${escapeHtml(loser.name)} :</strong> « ${escapeHtml(row.texte||"Gage final sans texte")} »</div>${param?`<p class="parameter">${row.parametre==="duree"?"Durée":"Nombre"} : ${param}</p>`:""}`,[{label:"Terminer la partie",primary:true,action:()=>showEndSummary(winnerName,loser.name)}]);
  }catch(e){
    showModal("Gage final indisponible",`<p class="modal-text">${escapeHtml(e.message||String(e))}</p><p class="modal-text">${escapeHtml(winnerName)} remporte néanmoins la partie avec ${state.tokens[1-loserIndex]} jetons Initiative.</p>`,[{label:"Voir le résultat",primary:true,action:()=>showEndSummary(winnerName,loser.name)}]);
  }
}
function showEndSummary(winner,loser){
  const [a,b]=state.tokens;
  const heading=winner?`${escapeHtml(winner)} remporte la partie`:"La partie se termine sur une égalité";
  showModal("Fin de la partie",`<div class="card-face"><div class="symbol">✦</div><h3>${heading}</h3><p>${escapeHtml(state.players[0].name)} : ${a} jeton(s) Initiative<br>${escapeHtml(state.players[1].name)} : ${b} jeton(s) Initiative</p><p>Cases Chance visitées : ${state.chanceVisited[0]} / ${state.chanceVisited[1]}</p>${loser?`<p>Gage final réalisé par : ${escapeHtml(loser)}</p>`:""}</div>`,[{label:"Nouvelle partie",primary:true,action:()=>{$("modal").classList.add("hidden");$("game").classList.add("hidden");$("setup").classList.remove("hidden");}}]);
}
