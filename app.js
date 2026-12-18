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
    // Jetons figuratifs Art déco : silhouette de smoking et robe de soirée, sur médaillon doré.
    pawn.innerHTML=p===0
      ? `<svg viewBox="0 0 80 120" role="img" aria-label="Pion homme en smoking"><defs><linearGradient id="goldMan" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f6e5b6"/><stop offset=".55" stop-color="#c49a58"/><stop offset="1" stop-color="#80603a"/></linearGradient><linearGradient id="suitMan" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f3d9b2"/><stop offset="1" stop-color="#9c6a50"/></linearGradient></defs><ellipse cx="40" cy="111" rx="25" ry="5" fill="#080609" opacity=".55"/><path d="M40 3C17 3 6 19 6 47v35c0 20 14 31 34 31s34-11 34-31V47C74 19 63 3 40 3Z" fill="#21151e" stroke="url(#goldMan)" stroke-width="2.5"/><path d="M40 9c-9 0-14 7-14 16 0 10 6 17 14 17s14-7 14-17C54 16 49 9 40 9Z" fill="#d9ad89"/><path d="M25 25c-1-12 5-19 15-19 11 0 16 8 15 20-4-4-8-7-15-7-6 0-10 2-15 6Z" fill="#241923"/><path d="M30 42 21 47 13 70l7 4 9-16-2 29-8 20h42l-8-20-2-29 9 16 7-4-8-23-9-5-10 8-10-8Z" fill="url(#suitMan)" stroke="#e8d2aa" stroke-width="1.2"/><path d="m30 42 10 11 10-11-10-6Z" fill="#f2e7d4"/><path d="m30 42-7 9 12 16 5-14 5 14 12-16-7-9-10 11Z" fill="#30212b" stroke="url(#goldMan)" stroke-width="1.3"/><path d="m37 52 3 5 3-5-3-3Z" fill="#b84e69"/><path d="M28 66 25 99m27-33 3 33" stroke="#f3dfb2" stroke-width="1.4"/><path d="M18 105h44" stroke="url(#goldMan)" stroke-width="2" stroke-linecap="round"/></svg>`
      : `<svg viewBox="0 0 80 120" role="img" aria-label="Pion femme en robe de soirée"><defs><linearGradient id="goldWoman" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7e7bd"/><stop offset=".55" stop-color="#c9a765"/><stop offset="1" stop-color="#80603a"/></linearGradient><linearGradient id="dressWoman" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d78a9e"/><stop offset=".55" stop-color="#8d3e5b"/><stop offset="1" stop-color="#4a2038"/></linearGradient></defs><ellipse cx="40" cy="111" rx="25" ry="5" fill="#080609" opacity=".55"/><path d="M40 3C17 3 6 19 6 47v35c0 20 14 31 34 31s34-11 34-31V47C74 19 63 3 40 3Z" fill="#21151e" stroke="url(#goldWoman)" stroke-width="2.5"/><path d="M40 10c-9 0-14 7-14 16 0 10 6 17 14 17s14-7 14-17C54 17 49 10 40 10Z" fill="#e2b99a"/><path d="M25 28c-5-19 4-24 15-24 14 0 20 11 14 27l-5-8-7-8-9 2-5 12Z" fill="#35202c"/><path d="M27 43 20 48 13 67l7 4 9-13 3 12-15 30h46L48 70l3-12 9 13 7-4-7-19-7-5-13 8-13-8Z" fill="url(#dressWoman)" stroke="#e7b6c1" stroke-width="1.2"/><path d="M27 43 40 56 53 43l-5-3-8 7-8-7Z" fill="#f0d7c6"/><path d="M40 48 35 61l5 8 5-8Z" fill="#f0d7c6"/><path d="M31 68 20 101m18-32 2 32m9-33 11 33" stroke="#e9c2c7" stroke-width="1.2"/><path d="M17 101h46" stroke="url(#goldWoman)" stroke-width="2" stroke-linecap="round"/><path d="M23 51 17 73m40-22 6 22" stroke="#d8a1b1" stroke-width="2" stroke-linecap="round"/></svg>`;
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
  const player=state.players[state.active];
  const phase=PHASE_KEYS[state.phase]==="anal"&&!player.anal?"avance":PHASE_KEYS[state.phase];
  let categories=[...(state.categories[index]||[])];
  try{
    const client=await getSupabase();
    if(!client) throw new Error("Supabase n'est pas configuré. Ajoute ta clé anon dans supabase.js.");
    const {data,error}=await client.from("gages").select("*").in("genre",[player.genre,"mixte"]).eq("niveau",phase).eq("lieu","interieur").limit(1000);
    if(error) throw new Error(error.message);
    const rows=(data||[]).filter(row=>!state.used.has(String(row.id)));
    const excluded=new Set(state.players.map(pl=>pl.exclude).filter(Boolean));
    const hasCategory=cat=>!excluded.has(cat)&&rows.some(row=>row[cat]===true||row[cat]==="true"||row.type_special===cat||row.categorie===cat);
    const available=CATEGORIES.map(c=>c[0]).filter(hasCategory);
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
  showModal(`Case ${index+1} · Choisissez une catégorie`,`<p class="modal-text">Deux catégories sont disponibles pour cette case. Choisissez celle du prochain gage.</p>`,categories.map((category,i)=>({label:categoryLabel(category),primary:i===0,action:()=>drawGage(category)})));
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
