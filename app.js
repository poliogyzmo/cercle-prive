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
const SPACE_TYPES = ["gage","gage","chance","gage","defi","gage","gage","elegance","gage","chance","gage","defi","gage","gage","joker","gage","gage","gage","gage","gage"];
const state = {players:[],active:0,phase:0,mode:"court",quotas:[2,2,2,2,2],positions:[0,0],tokens:[3,3],counts:[[0,0,0,0,0],[0,0,0,0,0]],used:new Set(),categories:[],pending:null,finished:false,log:[],chanceVisited:[0,0],deck:[]};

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
    state.categories=makeCategoryPairs(pool);
    $("setup").classList.add("hidden");$("game").classList.remove("hidden");
    renderBoard();renderAll();log("La partie commence. Chaque joueur dispose de 3 jetons Initiative.");
    $("game-message").textContent=`Au tour de ${state.players[0].name}.`;
    $("roll").disabled=false;
  }catch(e){$("setup-error").textContent=e.message;}
});
$("restart").addEventListener("click",()=>{closeModal();$("game").classList.add("hidden");$("setup").classList.remove("hidden");});
function makeCategoryPairs(pool){
  const weighted=[];
  const prefs=state.players.map(p=>p.prefer).filter(Boolean);
  pool.forEach(c=>{let w=1+(prefs.filter(x=>x===c).length*2);for(let i=0;i<w;i++)weighted.push(c)});
  const pairs=[];
  for(let i=0;i<14;i++){
    let first=pick(weighted),second=pick(weighted.filter(c=>c!==first));
    if(!second)second=pool.find(c=>c!==first)||first;
    // Favor categories not used on the immediately preceding Gage space.
    const prev=pairs[i-1]||[];
    if(prev.includes(first)||prev.includes(second)){
      const alternatives=pool.filter(c=>c!==first&&c!==second&&!prev.includes(c));
      if(alternatives.length){if(prev.includes(first))first=pick(alternatives);else second=pick(alternatives.filter(c=>c!==first))||alternatives[0];}
    }
    pairs.push([first,second]);
  }
  return pairs;
}
function pick(a){return a[Math.floor(Math.random()*a.length)]}
function renderBoard(){
  const container=$("spaces");container.innerHTML="";
  const gageIndices=[0,1,3,5,6,8,10,12,13,15,16,17,18,19];let g=0;
  SPACE_TYPES.forEach((type,i)=>{
    const angle=(-90+i*18)*Math.PI/180,rad=.425;
    const x=50+Math.cos(angle)*rad*100,y=50+Math.sin(angle)*rad*100;
    const el=document.createElement("div");el.className=`space ${type==="chance"?"chance":type==="defi"?"defi":["elegance","joker"].includes(type)?"special":""}`;
    let label=type==="gage"?"GAGE":type==="chance"?"CHANCE":type==="defi"?"DÉFI":type==="elegance"?"ÉLÉG.":"JOKER";
    let sub=type==="gage"?`${categoryLabel(state.categories[g][0])} / ${categoryLabel(state.categories[g][1])}`:label;
    if(type==="gage"){
      const [catA,catB]=state.categories[g]||["?","?"];
      el.innerHTML=`<b>${i+1}</b><small class="space-category">${escapeHtml(categoryLabel(catA))}</small><small class="space-category">${escapeHtml(categoryLabel(catB))}</small>`;g++;
    } else el.innerHTML=`<b>${i+1}</b><small>${label}</small>`;
    el.style.left=`${x}%`;el.style.top=`${y}%`;container.appendChild(el);
  });
  renderPawns();
}
function renderPawns(){
  const box=$("pawns");box.innerHTML="";
  state.positions.forEach((pos,p)=>{
    const a=(-90+pos*18)*Math.PI/180,rad=.425,x=50+Math.cos(a)*rad*100,y=50+Math.sin(a)*rad*100;
    const pawn=document.createElement("div");pawn.className=`pawn ${p===0?"p1":"p2"}`;
    pawn.style.left=`${x+(p===0?-2.2:2.2)}%`;pawn.style.top=`${y+(p===0?-2.2:2.2)}%`;
    pawn.title=state.players[p].name;
    pawn.innerHTML=p===0
      ? `<svg viewBox="0 0 48 76" aria-hidden="true"><circle cx="24" cy="9" r="7"/><path d="M16 19 Q24 15 32 19 L36 42 L31 44 L30 72 L23 72 L21 48 L18 72 L11 72 L13 43 L9 42 Z"/><path d="M16 22 L5 43 L10 46 L20 31 M32 22 L43 43 L38 46 L28 31" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>`
      : `<svg viewBox="0 0 48 76" aria-hidden="true"><circle cx="24" cy="9" r="7"/><path d="M17 19 Q24 15 31 19 L35 35 L30 41 L36 72 L27 72 L24 49 L21 72 L12 72 L18 41 L13 35 Z"/><path d="M17 22 L5 43 L10 46 L21 31 M31 22 L43 43 L38 46 L27 31" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>`;
    box.appendChild(pawn);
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
    renderAll();activateSpace(next,type);
  })();
});
async function activateSpace(index,type){
  if(type==="gage"){await openGageSpace(index);return;}
  if(type==="chance"){state.chanceVisited[state.active]++;drawChance();return;}
  if(type==="defi"){drawChallenge();return;}
  if(type==="elegance"){showSimpleCard("Élégance","✦","Une halte au salon. Le tour passe au joueur suivant.");return;}
  if(type==="joker"){showSimpleCard("Joker","♠","Le Joker vous laisse choisir : gagner un jeton Initiative ou passer votre tour.");return;}
}
async function openGageSpace(index){
  const gageOrdinal=SPACE_TYPES.slice(0,index+1).filter(t=>t==="gage").length-1;
  const p=state.active,player=state.players[p];
  const phase=PHASE_KEYS[state.phase]==="anal"&&!player.anal?"avance":PHASE_KEYS[state.phase];
  let pair=[...(state.categories[gageOrdinal]||state.categories[0]||[])];
  try{
    const client=await getSupabase();
    if(!client) throw new Error("Supabase n'est pas configuré. Ajoute ta clé anon dans supabase.js.");
    const {data,error}=await client.from("gages").select("*").in("genre",[player.genre,"mixte"]).eq("niveau",phase).eq("lieu","interieur").limit(1000);
    if(error) throw new Error(error.message);
    const rows=(data||[]).filter(row=>!state.used.has(String(row.id)));
    const hasCategory=cat=>rows.some(row=>row[cat]===true||row[cat]==="true"||row.type_special===cat||row.categorie===cat);
    const excluded=new Set(state.players.map(pl=>pl.exclude).filter(Boolean));
    const validPool=CATEGORIES.map(c=>c[0]).filter(cat=>!excluded.has(cat)&&hasCategory(cat));
    pair=pair.filter(cat=>hasCategory(cat));
    while(pair.length<2){
      const candidates=validPool.filter(cat=>!pair.includes(cat));
      if(!candidates.length) break;
      pair.push(pick(candidates));
    }
    if(pair.length===0){
      showModal("Aucun gage disponible",`<p class="modal-text">Aucun gage compatible avec ${escapeHtml(player.name)}, son genre et la phase ${PHASES[state.phase]} n'est disponible dans les catégories autorisées.</p>`,[{label:"Passer",action:nextTurn}]);
      return;
    }
    if(pair.length===1){
      showModal("Une seule catégorie disponible",`<p class="modal-text">Une seule catégorie possède encore des gages compatibles pour ${escapeHtml(player.name)} dans cette phase : ${escapeHtml(categoryLabel(pair[0]))}. La seconde catégorie ne peut pas être proposée.</p><div class="category-choices"><button class="choice-button" data-cat="${pair[0]}">${escapeHtml(categoryLabel(pair[0]))}</button></div>`,[{label:"Renouveler les catégories (1 jeton)",disabled:state.tokens[p]<1,action:()=>{spendToken();state.categories[gageOrdinal]=randomPair();closeModal();openGageSpace(index); }},{label:"Passer",action:nextTurn}]);
      document.querySelectorAll("[data-cat]").forEach(b=>b.addEventListener("click",()=>drawGage(b.dataset.cat)));
      return;
    }
    state.categories[gageOrdinal]=pair;
  }catch(e){
    showModal("Vérification impossible",`<p class="modal-text">${escapeHtml(e.message||String(e))}</p><p class="modal-text">Le jeu ne propose pas de catégorie sans avoir pu vérifier les gages disponibles.</p>`,[{label:"Réessayer",action:()=>openGageSpace(index)},{label:"Passer",action:nextTurn}]);
    return;
  }
  const choices=pair.map(c=>`<button class="choice-button" data-cat="${c}">${escapeHtml(categoryLabel(c))}</button>`).join("");
  showModal("Choisissez une catégorie",`<p class="modal-text">Ces deux catégories contiennent des gages disponibles pour ${escapeHtml(player.name)} en phase ${PHASES[state.phase]}.</p><div class="category-choices">${choices}</div><p class="modal-text">Renouveler les deux catégories coûte 1 jeton Initiative.</p>`,[
    {label:"Renouveler les catégories (1 jeton)",disabled:state.tokens[p]<1,action:()=>{spendToken();state.categories[gageOrdinal]=randomPair();log(`${player.name} renouvelle les catégories de la case.`);closeModal();openGageSpace(index);}},
    {label:"Passer",action:()=>{log(`${player.name} passe cette case Gage.`);nextTurn();}}
  ]);
  document.querySelectorAll("[data-cat]").forEach(b=>b.addEventListener("click",()=>drawGage(b.dataset.cat)));
}
function randomPair(){
  const excluded=new Set(state.players.map(p=>p.exclude).filter(Boolean));
  const pool=CATEGORIES.map(c=>c[0]).filter(c=>!excluded.has(c));
  const a=pick(pool),b=pick(pool.filter(x=>x!==a));return [a,b||a];
}
async function fetchGage(category){
  let client=null;
  try{client=await getSupabase();}catch(e){console.error(e);}
  if(!client)return {error:"Supabase n'est pas configuré. Ajoute ta clé anon dans supabase.js."};
  const p=state.players[state.active],phase=PHASE_KEYS[state.phase]==="anal"&&!p.anal?"avance":PHASE_KEYS[state.phase];
  const {data,error}=await client.from("gages").select("*").in("genre",[p.genre,"mixte"]).eq("niveau",phase).eq("lieu","interieur").limit(500);
  if(error)return {error:error.message};
  let rows=(data||[]).filter(row=>row[category]===true||row[category]==="true"||row.type_special===category||row.categorie===category);
  rows=rows.filter(row=>!state.used.has(String(row.id)));
  if(!rows.length)return {error:`Aucun gage disponible pour ${categoryLabel(category)} en phase ${phase}. Vérifie les colonnes de ta table Supabase.`};
  return {row:pick(rows)};
}
async function drawGage(category){
  closeModal();
  const result=await fetchGage(category);
  if(result.error){showModal("Aucun gage disponible",`<p class="modal-text">${escapeHtml(result.error)}</p>`,[{label:"Passer",action:nextTurn}]);return;}
  const row=result.row;state.used.add(String(row.id));state.pending={row,category,rerolls:0};
  showGageCard();
}
function showGageCard(){
  const {row,category}=state.pending;
  let param="";let paramText="";
  if(row.parametre==="duree"){param=`${3+Math.floor(Math.random()*3)} minutes`;paramText=`Durée : ${param}`;}
  if(row.parametre==="nombre"){param=String(5+Math.floor(Math.random()*16));paramText=`Nombre : ${param}`;}
  state.pending.param=param;
  const gifUrl=String(row.gif_url||"").trim();
  const gifHtml=/^https?:\/\//i.test(gifUrl)
    ? `<img class="gage-image" src="${escapeHtml(gifUrl)}" alt="Illustration du gage" loading="eager" onerror="this.hidden=true">`
    : "";
  showModal(`Gage · ${categoryLabel(category)}`,`${gifHtml}<div class="gage-text">${escapeHtml(row.texte||"Gage sans texte")}</div>${paramText?`<p class="parameter">${paramText}</p>`:""}`,[
    {label:"Valider le gage",primary:true,action:()=>{state.counts[state.active][state.phase]++;state.pending=null;log(`${state.players[state.active].name} valide un gage (${categoryLabel(category)}).`);closeModal();advancePhaseIfReady();nextTurn();}},
    {label:"Changer le gage (1 jeton)",disabled:state.tokens[state.active]<1,action:async()=>{spendToken();const result=await fetchGage(category);if(result.error){showModal("Aucun autre gage",`<p class="modal-text">${escapeHtml(result.error)}</p>`,[{label:"Revenir au gage",action:showGageCard}]);return;}state.used.add(String(result.row.id));state.pending.row=result.row;state.pending.rerolls=0;showGageCard();}},
    {label:"Passer",action:()=>{log(`${state.players[state.active].name} passe un gage.`);state.pending=null;closeModal();nextTurn();}}
  ]);
  if(row.parametre==="duree"||row.parametre==="nombre"){
    addModalButton("Relancer le paramètre (1 jeton)",state.tokens[state.active]<1,()=>{spendToken();showGageCardWithReroll();});
  }
}
function showGageCardWithReroll(){
  const row=state.pending.row;
  let param=row.parametre==="duree"?`${3+Math.floor(Math.random()*3)} minutes`:String(5+Math.floor(Math.random()*16));
  state.pending.param=param;
  $("modal-body").querySelector(".parameter").textContent=(row.parametre==="duree"?"Durée : ":"Nombre : ")+param;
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
  $("modal-title").textContent=title;$("modal-body").innerHTML=body;$("modal-buttons").innerHTML="";
  buttons.forEach(b=>addModalButton(b.label,b.disabled,b.action,b.primary));
  $("modal").classList.remove("hidden");
}
function addModalButton(label,disabled,action,primary=false){
  const b=document.createElement("button");b.className=`choice-button ${primary?"primary":""}`;b.textContent=label;b.disabled=!!disabled;b.addEventListener("click",action);$("modal-buttons").appendChild(b);
}
function closeModal(){$("modal").classList.add("hidden");}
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
function finishGame(){
  state.finished=true;$("roll").disabled=true;
  const [a,b]=state.tokens;
  const winner=a===b?"Égalité":state.players[a>b?0:1].name;
  showModal("Fin de la partie",`<div class="card-face"><div class="symbol">✦</div><h3>${winner==="Égalité"?"La partie se termine sur une égalité":`${escapeHtml(winner)} remporte la partie`}</h3><p>${escapeHtml(state.players[0].name)} : ${a} jeton(s) Initiative<br>${escapeHtml(state.players[1].name)} : ${b} jeton(s) Initiative</p><p>Cases Chance visitées : ${state.chanceVisited[0]} / ${state.chanceVisited[1]}</p></div>`,[{label:"Nouvelle partie",primary:true,action:()=>{$("modal").classList.add("hidden");$("game").classList.add("hidden");$("setup").classList.remove("hidden");}}]);
}
