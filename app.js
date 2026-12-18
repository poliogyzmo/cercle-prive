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
const SPACE_TYPES = ["gage","gage","chance","gage","gage","gage","gage","gage","gage","chance","gage","gage","gage","gage","gage","gage","gage","gage","gage","gage"];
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
    state.categories=makeCategoryAssignments(pool);
    $("setup").classList.add("hidden");$("game").classList.remove("hidden");
    renderBoard();renderAll();log("La partie commence. Chaque joueur dispose de 3 jetons Initiative.");
    $("game-message").textContent=`Au tour de ${state.players[0].name}.`;
    $("roll").disabled=false;
  }catch(e){$("setup-error").textContent=e.message;}
});
$("restart").addEventListener("click",()=>{closeModal();$("game").classList.add("hidden");$("setup").classList.remove("hidden");});
function makeCategoryAssignments(pool){
  // Deux cases garanties par préférence, puis 14 cases réparties aléatoirement.
  const preferences=state.players.map(p=>pool.includes(p.prefer)?p.prefer:(pool[0]||"mutuel"));
  const assigned=[preferences[0],preferences[0],preferences[1],preferences[1]];
  const weighted=[];
  preferences.forEach(cat=>{for(let n=0;n<7;n++) weighted.push(cat);});
  while(assigned.length<18){
    let candidate=pick(weighted);
    // Évite autant que possible trois cases consécutives de même catégorie.
    if(assigned.length>=2 && assigned.at(-1)===candidate && assigned.at(-2)===candidate){
      const other=preferences.find(x=>x!==candidate);
      if(other) candidate=other;
    }
    assigned.push(candidate);
  }
  // Mélange les positions tout en garantissant deux occurrences de chaque préférence.
  const reserved=[preferences[0],preferences[0],preferences[1],preferences[1]];
  const rest=assigned.slice(4);
  for(let i=rest.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]];}
  const result=[...reserved,...rest];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
function pick(a){return a[Math.floor(Math.random()*a.length)]}
function renderBoard(){
  const container=$("spaces");container.innerHTML="";
  let g=0;
  SPACE_TYPES.forEach((type,i)=>{
    const angle=(-90+i*18)*Math.PI/180,rad=.425;
    const x=50+Math.cos(angle)*rad*100,y=50+Math.sin(angle)*rad*100;
    const el=document.createElement("div");el.className=`space ${type}`;
    if(type==="gage"){
      const category=state.categories[g]||state.players[0].prefer;
      el.innerHTML=`<b>${i+1}</b><small class="space-category">${escapeHtml(categoryLabel(category))}</small>`;g++;
    } else el.innerHTML=`<b>${i+1}</b><small>CHANCE</small>`;
    el.style.left=`${x}%`;el.style.top=`${y}%`;container.appendChild(el);
  });
  const box=$("pawns");box.innerHTML="";
  state.players.forEach((player,p)=>{
    const pawn=document.createElement("div");pawn.className=`pawn ${p===0?"p1":"p2"}`;pawn.title=player.name;
    pawn.innerHTML=p===0
      ? `<svg viewBox="0 0 64 100" aria-hidden="true"><circle class="medallion" cx="32" cy="50" r="29"/><path class="figure" d="M32 9c-7 0-11 5-11 12 0 6 4 11 11 11s11-5 11-11C43 14 39 9 32 9Zm-9 25-9 8-5 23 7 3 8-16-2 17-5 15h29l-5-15-2-17 8 16 7-3-5-23-9-8-7 8h-8Z"/><path class="detail" d="m25 35 7 9 7-9-7-4zM25 35l-5 12 12 10 12-10-5-12-7 9z"/><path class="detail" d="m26 63-4 30m16-30 4 30"/></svg>`
      : `<svg viewBox="0 0 64 100" aria-hidden="true"><circle class="medallion" cx="32" cy="50" r="29"/><path class="figure" d="M32 8c-8 0-12 6-12 13 0 6 5 11 12 11s12-5 12-11C44 14 40 8 32 8Zm-8 25c-8 3-12 10-13 18l-3 15 9 4 8-17-2 14-10 27h38L41 67l-2-14 8 17 9-4-3-15c-1-8-5-15-13-18l-8 8Z"/><path class="detail" d="M24 35 32 45 40 35M32 45l-8 12 8 8 8-8z"/><path class="detail" d="M22 48 15 88m27-40 7 40"/></svg>`;
    box.appendChild(pawn);
  });
  renderPawns();
}
function renderPawns(){
  const pawns=$("pawns").children;
  state.positions.forEach((pos,p)=>{
    const a=(-90+pos*18)*Math.PI/180,rad=.425,x=50+Math.cos(a)*rad*100,y=50+Math.sin(a)*rad*100;
    const pawn=pawns[p];if(!pawn)return;
    pawn.style.left=`${x+(p===0?-2.0:2.0)}%`;pawn.style.top=`${y+(p===0?-2.0:2.0)}%`;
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
}
async function openGageSpace(index){
  const gageOrdinal=SPACE_TYPES.slice(0,index+1).filter(t=>t==="gage").length-1;
  const p=state.active,player=state.players[p];
  const phase=PHASE_KEYS[state.phase]==="anal"&&!player.anal?"avance":PHASE_KEYS[state.phase];
  let category=state.categories[gageOrdinal]||player.prefer;
  try{
    const client=await getSupabase();
    if(!client) throw new Error("Supabase n'est pas configuré. Ajoute ta clé anon dans supabase.js.");
    const {data,error}=await client.from("gages").select("*").in("genre",[player.genre,"mixte"]).eq("niveau",phase).eq("lieu","interieur").limit(1000);
    if(error) throw new Error(error.message);
    const rows=(data||[]).filter(row=>!state.used.has(String(row.id)));
    const hasCategory=cat=>rows.some(row=>row[cat]===true||row[cat]==="true"||row.type_special===cat||row.categorie===cat);
    const excluded=new Set(state.players.map(pl=>pl.exclude).filter(Boolean));
    const validPool=CATEGORIES.map(c=>c[0]).filter(cat=>!excluded.has(cat)&&hasCategory(cat));
    if(!hasCategory(category)){
      const otherPreference=state.players[1-p].prefer;
      category=validPool.includes(otherPreference)?otherPreference:(validPool.includes(state.players[p].prefer)?state.players[p].prefer:pick(validPool));
      if(!category){
        showModal("Aucun gage disponible",`<p class="modal-text">Aucun gage compatible avec ${escapeHtml(player.name)}, son genre et la phase ${PHASES[state.phase]} n'est disponible dans les catégories autorisées.</p>`,[{label:"Passer",action:nextTurn}]);
        return;
      }
      state.categories[gageOrdinal]=category;
      renderBoard();renderPawns();
      log(`La catégorie de la case est remplacée par ${categoryLabel(category)} : aucun gage disponible dans la catégorie initiale.`);
    }
  }catch(e){
    showModal("Vérification impossible",`<p class="modal-text">${escapeHtml(e.message||String(e))}</p><p class="modal-text">Le jeu ne propose pas de gage sans avoir pu vérifier sa disponibilité.</p>`,[{label:"Réessayer",action:()=>openGageSpace(index)},{label:"Passer",action:nextTurn}]);
    return;
  }
  drawGage(category);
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
  const partnerName=state.players[1-state.active].name;
  showModal(`Gage · ${categoryLabel(category)}`,`${gifHtml}<div class="gage-text"><strong>${escapeHtml(partnerName)} :</strong> « ${escapeHtml(row.texte||"Gage sans texte")} »</div>${paramText?`<p class="parameter">${paramText}</p>`:""}`,[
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
