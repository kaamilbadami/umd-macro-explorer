// ==UserScript==
// @name         UMD Macro Explorer
// @namespace    https://github.com/kaamilbadami/umd-macro-explorer
// @version      1.2.0
// @description  Compare UMD dining hall menus and nutrition.
// @match        https://marrowhealthapp.com/campus/umd
// @match        https://marrowhealthapp.com/campus/umd/*
// @grant        GM.getValue
// @grant        GM.setValue
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/kaamilbadami/umd-macro-explorer/main/umd-macro-explorer.user.js
// @downloadURL  https://raw.githubusercontent.com/kaamilbadami/umd-macro-explorer/main/umd-macro-explorer.user.js
// ==/UserScript==

(()=>{
'use strict';
// Group only identical published nutrition and serving records, after filtering.
function groupFoods(rows) {
  const groups = new Map();
  for (const r of rows) {
    const o = r.original || r;
    const key = JSON.stringify([r.food.trim().toLowerCase(),r.serving.toLowerCase(),r.grams,o.cal,o.p,o.carb,o.fat,o.umdCal,o.umdP,o.umdCarb,o.umdFat,r.reference,r.severity,r.flags,r.tags]);
    const loc = {hall:r.hall,meal:r.meal,station:r.station};
    if (!groups.has(key)) groups.set(key,{...r,locations:[]});
    const g=groups.get(key);
    if (!g.locations.some(x=>x.hall===loc.hall&&x.meal===loc.meal&&x.station===loc.station)) g.locations.push(loc);
  }
  return [...groups.values()];
}
function compactLocations(locations) {
  const grouped=new Map();
  for(const loc of locations){const key=JSON.stringify([loc.hall,loc.station]);if(!grouped.has(key))grouped.set(key,{hall:loc.hall,station:loc.station,meals:new Set()});grouped.get(key).meals.add(loc.meal);}
  const order=['Breakfast','Brunch','Lunch','Dinner','Unknown'];
  return [...grouped.values()].map(g=>[g.hall,[...g.meals].sort((a,b)=>order.indexOf(a)-order.indexOf(b)).join(' / '),g.station].join(' • '));
}
function portionWarning(food,serving,cal) {
  if (/\b(wrap|sandwich|burger|burrito)\b/i.test(food) && /^(1)\s*(each|ea|piece)\b/i.test(serving) && cal>1500) return 'Unusually high calories for one portion; possible recipe yield error';
  if (/\bpizza\b/i.test(food) && /^1\s*slice\b/i.test(serving) && cal>800) return 'Unusually high calories for one pizza slice; verify portion';
  return '';
}
function isPlainPotatoDish(food) {
  return /\bpotato(?:es)?\b/i.test(food) && !/\b(?:roll|bread|chips?|soup|fish|swai|cod|salmon|tilapia|catfish|tuna|chicken|beef|pork|turkey|shrimp|lamb|sausage|stew|casserole|curry|tangine|tagine|pie|salad|hash|beans?|lentils?)\b/i.test(food) && /^(?:(?:fresh|seasoned|roasted|baked|mashed|boiled|steamed|grilled|garlic|herb|red|white|sweet|baby|gold|yukon|russet|fingerling|butter|buttered|diced|sliced|wedges|home|fried|breakfast)\s+)*potato(?:es)?(?:\s+(?:wedges|roasted|mashed|baked|boiled|steamed|with herbs))?$/i.test(food.trim());
}
async function openExplorer(preferences) {
  window.__umdMacroClose?.();
  document.getElementById('umd-explorer-v2')?.remove();
  document.getElementById('umd-explorer-v3')?.remove();
  document.getElementById('umd-explorer-v4')?.remove();
  document.getElementById('umd-explorer-v6')?.remove();
  const rows=[];
  // Curated USDA SR Legacy reference values per 100 g. Exact names only.
  const references=[{match:/^(?:(?:sliced|pickled|canned) )?jalape[nñ]os?(?: peppers?)?$/i,cal:27,p:0.92,carb:4.74,fat:0.94,source:"USDA FDC 170080 — canned jalapeños, solids and liquids (approximate match)",url:"https://fdc.nal.usda.gov/food-details/170080/nutrients",eligible:r=>r.cal===0||r.ratio>8},{match:/^(fresh )?steamed broccoli$/i,cal:35,p:2.38,carb:7.18,fat:0.41,source:'USDA FDC 169967 — broccoli, boiled, drained, without salt',url:'https://fdc.nal.usda.gov/food-details/169967/nutrients'}];
  function applyReference(r){
    const ref=references.find(x=>x.match.test(r.food));
    if(!ref || !r.grams || !r.severity || !(ref.eligible ? ref.eligible(r) : r.cal*100/r.grams<15)) return r;
    const original={cal:r.cal,p:r.p,carb:r.carb,fat:r.fat};
    const values=Object.fromEntries(['cal','p','carb','fat'].map(k=>[k,ref[k]*r.grams/100]));
    return {...r,...values,ratio:100*ref.p/ref.cal,umdCal:original.cal,umdP:original.p,umdCarb:original.carb,umdFat:original.fat,reference:ref.source,referenceUrl:ref.url};
  }
  const mealRe=/^(Breakfast|Brunch|Lunch|Dinner)(?:\s+\d+\s+items?)?$/i;
  const mealName=s=>s[0].toUpperCase()+s.slice(1).toLowerCase();
  const servingRe=/\s+(\d+(?:\.\d+)?(?:\s+\d+\/\d+|\/\d+)?)\s*(`?oz|grams?|g|each|ea|slices?|pieces?|cups?|tbsp|tsp|fl\s*oz)\b/i;
  const clean=s=>s.trim().replace(/\s+/g,' ');
  function context(table,doc){
    let meal='',station='';
    // Search preceding headings and disclosure summaries in document order.
    for(const el of doc.querySelectorAll('h1,h2,h3,h4,h5,h6,summary')){
      if(!(el.compareDocumentPosition(table)&Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const t=clean(el.textContent); const m=t.match(mealRe);
      if(m && (el.tagName==='SUMMARY' || /\d+\s+items?$/i.test(t) || !meal)){meal=mealName(m[1]);station='';}
      else if(/picks from|higher in protein|lighter, with protein|usually serves|quick answers/i.test(t)){meal='';station='';}
      else if(meal && t && t.length<100) station=t;
    }
    // Prefer explicit enclosing meal disclosure, if present.
    for(let p=table.parentElement;p;p=p.parentElement){
      const s=p.querySelector(':scope > summary'); const m=s&&clean(s.textContent).match(mealRe);
      if(m){meal=mealName(m[1]);break;}
    }
    return {meal:meal||'Unknown',station:station.replace(/^Mongolian Grill Made to Ord$/i,'Mongolian Grill Made to Order')||'Unknown'};
  }
  const num=s=>{const t=s.trim().replace(/,/g,'');return /^\d+(?:\.\d+)?(?:\s*g)?$/i.test(t)?parseFloat(t):null;};
  function parseMenu(doc,hall){
  const stats={unassigned:0,unexpectedColumns:0,missingCalories:0,parsed:0};diagnostics.set(hall,stats);
  for(const table of doc.querySelectorAll('table')){
    const ctx=context(table,doc);
    if(ctx.meal==='Unknown'){stats.unassigned+=table.querySelectorAll('tr:has(td)').length;continue;}
    for(const tr of table.querySelectorAll('tr')){
      const c=[...tr.querySelectorAll('td')].map(td=>clean(td.textContent));
      if(!c.length)continue;
      if(c.length!==5){stats.unexpectedColumns++;continue;}
      const [cal,p,carb,fat]=c.slice(1).map(num); if(cal===null){stats.missingCalories++;continue;}
      stats.parsed++;
      const raw=c[0], m=raw.match(servingRe);
      const food=m?raw.slice(0,m.index).trim():raw;
      const serving=m?m[0].trim().replace('`',''):'Unknown';
      const tags=m?raw.slice(m.index+m[0].length).trim():'';
      let grams=null;
      if(m){const n=m[1].split(' ').reduce((a,b)=>{const [x,y]=b.split('/').map(Number);return a+(y?x/y:x);},0);const u=m[2].toLowerCase().replace('`','');if(u==='oz')grams=n*28.349523125;else if(/^(g|grams?)$/.test(u))grams=n;if(!(grams>0))grams=null;}
      const flags=[]; let severity=0;
      const flag=(level,message)=>{severity=Math.max(severity,level);flags.push(message);};
      if([p,carb,fat].some(v=>v===null))flag(1,'Missing macros');
      else {
        const implied=4*p+4*carb+9*fat;
        const diff=Math.abs(implied-cal);
        if(diff>Math.max(40,cal*.5))flag(2,'Large calorie/macro discrepancy');
        else if(diff>Math.max(20,cal*.2))flag(1,'Calorie/macro discrepancy (fiber or rounding may explain)');
        if(grams&&p+carb+fat>grams*1.05)flag(2,'Macros exceed serving weight');
        if(cal===0&&implied>5)flag(2,'Zero calories with substantial macros');
      }
      if(/^(?:(?:sliced|pickled|canned) )?jalape[nñ]os?(?: peppers?)?$/i.test(food)&&p!==null&&(cal===0&&p>0||cal>0&&100*p/cal>8))flag(1,'Unusually high protein efficiency for jalapeños');
      if(grams){
        const density=100*cal/grams, protein=p===null?null:100*p/grams, carbs=carb===null?null:100*carb/grams;
        if(/steamed broccoli/i.test(food)&&density<15)flag(1,'Unusually low energy density for steamed broccoli');
        if(density>920)flag(2,'Energy exceeds plausible mass-based maximum');
        if(/pepperoni|salami/i.test(food)&&density<50)flag(2,'Extremely low energy for cured meat');
        if(/soft serve ice cream/i.test(food)&&density<60)flag(1,'Low energy density for ice cream');
        if(isPlainPotatoDish(food)&&carbs!==null&&carbs<5)flag(1,'Low carbohydrate density for potato dish');
        if(/chicken|beef|turkey|pork|shrimp|cod|salmon/i.test(food)&&!/soup|sauce|gravy|broth|dressing/i.test(food)&&density<30)flag(1,'Low energy density for meat dish');
        if(protein!==null&&protein>90)flag(2,'Extremely high protein by weight');
      }
      if(/cheesecake/i.test(food)&&/each|ea\b|slice/i.test(serving)&&cal<80)flag(1,'Low calories for a cheesecake portion; size may vary');
      const portionIssue=portionWarning(food,serving,cal);if(portionIssue)flag(cal>1500?2:1,portionIssue);
      const quality=['Plausible','Questionable','Likely erroneous'][severity];
      rows.push({hall,food,serving,tags,grams,cal,p,carb,fat,ratio:cal>0&&p!==null?100*p/cal:null,...ctx,quality,severity,flags:flags.join('; ')});
    }
  }
  }
  const halls=[['South Campus','south-campus'],['Yahentamitsi','yahentamitsi-dining-hall'],['251 North','251-north']];
  const current=halls.find(([,slug])=>location.pathname.replace(/\/$/,'').endsWith('/'+slug));
  const failures=[];
  const loaded=[];
  const advertised=new Map();
  const diagnostics=new Map();
  if(location.hostname!=='marrowhealthapp.com'&&location.hostname!=='www.marrowhealthapp.com'){console.warn('Open a Marrow UMD menu first.');return;}
  for(const [hall,slug] of halls){
    try{
      let doc=document;
      if(current?.[1]!==slug){const response=await fetch('/campus/umd/'+slug,{signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('HTTP '+response.status);doc=new DOMParser().parseFromString(await response.text(),'text/html');}
      const headline=doc.body?.textContent.match(/has\s+([\d,]+)\s+items\s+on today[’']s menu/i);advertised.set(hall,headline?Number(headline[1].replace(/,/g,'')):null);
      const before=rows.length;parseMenu(doc,hall);if(rows.length===before)throw Error('No meal rows found');loaded.push(hall);
    }catch(e){failures.push(hall+': '+e.message);}
  }
  const data=[...new Map(rows.map(r=>[JSON.stringify(r),r])).values()].map(applyReference);
  if(!data.length){throw new Error('No compatible nutrition tables found. '+failures.join('; '));}
  const host=document.createElement('div');host.id='umd-explorer-v6';host.style.cssText='position:fixed;inset:12px;z-index:2147483647;background:white;color:#17212b;border:1px solid #bbb;border-radius:12px;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;box-shadow:0 10px 40px #0005';document.body.append(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>*{box-sizing:border-box}[hidden]{display:none!important}main{font:14px system-ui;padding:20px}h2{margin:0 0 8px} .controls{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:16px 0}label{display:grid;gap:4px;font-size:12px}input,select,button{font:inherit;padding:8px;border:1px solid #bbb;border-radius:6px;background:white;color:#17212b}input[type=number]{width:100px}button{cursor:pointer}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px;border-bottom:1px solid #ddd}th{position:sticky;top:0;background:#f1f3f5;cursor:pointer;white-space:nowrap}td.n{text-align:right;font-variant-numeric:tabular-nums}tr.warn{background:#fff4df}tr.error{background:#ffe3e3}.muted{color:#56616c;font-size:12px} .top{display:flex;justify-content:space-between;gap:8px}#station{width:min(360px,75vw);max-width:100%}#table td:nth-child(5){min-width:190px;white-space:normal;overflow-wrap:normal}#table td:first-child{min-width:200px}#table td:last-child{min-width:100px}.exclusion-list{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.exclusion-list label{display:flex;align-items:center;gap:5px;border:1px solid #ddd;padding:5px 8px;border-radius:6px}.remove{font-size:12px;padding:4px 7px;margin:3px}.chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #ccc;padding:4px 8px;border-radius:8px}.table-wrap{overflow-x:auto}details{margin:10px 0}summary{cursor:pointer;font-weight:600}#table{table-layout:fixed}#table th,#table td{min-width:0!important;white-space:normal;overflow-wrap:anywhere;padding:7px 5px}#table th{font-size:12px}#table th:first-child{width:36%}#table th:last-child{width:80px}#table td:last-child button{display:block;margin:3px 0;width:100%;padding:3px;font-size:11px}#table .foodname{font-weight:600}#table .meta{font-size:12px;color:#56616c;margin-top:3px}#table .quality{font-size:11px;margin-top:4px}#table details{margin:4px 0;font-size:12px}#table summary{font-weight:400} .table-wrap{overflow-x:visible}main{padding:14px}.controls{gap:8px}label{min-width:0;max-width:100%}input,select{max-width:100%}@media(max-width:650px){#table th:first-child{width:34%}#table th:last-child{width:55px}#table th,#table td{font-size:11px;padding:4px 2px}#table .meta{font-size:10px}#table td:last-child button{font-size:10px;padding:2px}main{padding:7px}}#table th.n,#table td.n{text-align:right;padding-right:8px;font-variant-numeric:tabular-nums}#table th:last-child{text-align:center}#table td{vertical-align:middle}main{background:#f4f7fa;min-height:100%;color:#172b3d;font-size:14px;padding:clamp(8px,2vw,22px)}.top{align-items:center}h2{font-size:23px;letter-spacing:-.5px;color:#163c49}.controls{background:#fff;border:1px solid #dbe4ec;border-radius:12px;padding:12px;gap:10px}label{color:#475569;font-weight:600}input,select,button{border-color:#cbd5e1;border-radius:8px}button:hover{border-color:#447b89;background:#eaf4f5}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #237a91;outline-offset:2px}#csv{background:#1d4d58;color:white;border-color:#1d4d58}#exclusions{background:white;border:1px solid #dbe4ec;padding:10px;border-radius:10px}button[data-mode]{font-weight:650;margin:3px 3px 3px 0}#method,#count{line-height:1.5}#table{background:#fff;border:1px solid #dbe4ec;border-radius:10px;border-collapse:separate;border-spacing:0}#table th{background:#e7eef4;color:#334155;top:0}#table td{border-color:#e5ebf0;padding-top:12px;padding-bottom:12px}#table tbody tr:nth-child(even):not(.warn):not(.error){background:#f8fafc}#table tbody tr:hover{box-shadow:inset 3px 0 #72a5af}#table .foodname{color:#182e40;line-height:1.35}#table .meta{color:#52677a;line-height:1.4}#table .quality{color:#854b09;line-height:1.4}#table .metric-p,#table .metric-ratio{color:#17634e;font-weight:650}#table .metric-carb{color:#875416}#table .metric-fat{color:#80518b}#table .metric-density,#table .metric-cal{color:#24578a;font-weight:650}#table .metric-score{color:#24578a;font-weight:650}#table td:last-child button{background:#fff;color:#536577;border-color:#dbe4ec}#table td:last-child button:hover{background:#fff1f1;color:#a23535;border-color:#e3a5a5}#table th:first-child{width:37%}#table th:last-child{width:clamp(55px,12vw,110px)}@media(max-width:650px){#table th:first-child{width:35%}#table th:last-child{width:55px}#table th.n,#table td.n{padding-right:3px}h2{font-size:18px}}#table td.metric-cal,#table td.metric-density{background:#eaf2ff;color:#234a83}#table th.metric-cal,#table th.metric-density{background:#dbe9ff;color:#234a83}#table td.metric-p,#table td.metric-ratio{background:#fff0e7;color:#924626}#table th.metric-p,#table th.metric-ratio{background:#ffdfcc;color:#924626}#table td.metric-fat{background:#fff6d9;color:#715409}#table th.metric-fat{background:#ffedb3;color:#715409}#table td.metric-carb{background:#e7f5ed;color:#226347}#table th.metric-carb{background:#d2efdf;color:#226347}#table th.n,#table td.n{text-align:center;padding-left:5px;padding-right:5px}#table th:last-child,#table td:last-child{text-align:center}</style><main><div class="top"><h2>UMD Macro Explorer • 1.2.0</h2><button id="close">Close</button></div><div class="muted">Marrow public menu • UMD published values unless labeled USDA reference estimate • Quality checks are heuristics. Original published values retained in CSV. Recipe ingredients and allergens: <a href="https://nutrition.umd.edu/" target="_blank" rel="noopener noreferrer">UMD Nutrition</a>.</div><div class="controls"><label>Search<input id="search" placeholder="Food name"></label><label>Dining hall<select id="hall"></select></label><label>Meal<select id="meal"></select></label><label>Station<select id="station"></select></label><label>Display basis<select id="basis"><option value="serving">Per serving</option><option value="100g">Per 100 g</option></select></label><label>Min protein (g)<input id="minP" type="number" min="0" value="0"></label><label>Max calories<input id="maxC" type="number" min="0" placeholder="Any"></label><label>Max fat (g)<input id="maxF" type="number" min="0" placeholder="Any"></label><label>Data quality<select id="quality"><option value="all">All rows</option><option value="clean">Plausible only</option><option value="questionable">Questionable only</option><option value="error">Likely erroneous only</option><option value="noerror">Hide likely erroneous</option><option value="flag">All flagged</option></select></label><button id="csv">Export CSV</button></div><details id="exclusions"><summary id="excludeSummary">Exclude stations or foods</summary><p class="muted">Uncheck stations to hide them across all dining halls (same station name). Use × Exclude food in any row to hide that food from all meals and stations. Exclusions are saved locally until you restore them or reset.</p><div class="exclusion-list" id="stationChecks"></div><button id="resetExclusions">Reset all exclusions</button><div class="exclusion-list" id="foodChips"></div></details><div class="controls" id="tabs"><button data-mode="all">All foods</button><button data-mode="protein">Lean protein</button><button data-mode="volume">High volume</button><button data-mode="carbs">Satiating carbs</button></div><label id="volumeControl" hidden>Volume category<select id="volumeCategory"><option value="cooked">Cooked vegetable sides</option><option value="raw">Raw vegetables and salad</option><option value="fruit">Fruit</option></select></label><p id="loadStatus" class="muted"></p><p id="method" class="muted"></p><p id="count"></p><button id="restoreRank" hidden>Restore suggested order</button><button id="rankToggle" hidden>Show all ranked options</button><div class="table-wrap"><table id="table"></table></div></main>`;
  const $=id=>root.getElementById(id);
  function options(el,values,previous=''){el.replaceChildren(new Option('All',''));const order=['Breakfast','Brunch','Lunch','Dinner','Unknown'];for(const v of [...new Set(values)].sort((a,b)=>el.id==='meal'?(order.indexOf(a)<0?99:order.indexOf(a))-(order.indexOf(b)<0?99:order.indexOf(b)):a.localeCompare(b)))el.add(new Option(v,v));if([...el.options].some(o=>o.value===previous))el.value=previous;}
  const strings=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'):[];
  const excludedFoods=new Set(strings(preferences.foods)),excludedStations=new Set(strings(preferences.stations));
  const foodKey=r=>r.food.trim().toLowerCase().replace(/^diced green peppers?$/, "diced green pepper");
  const clockParts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(new Date());
  const minutes=Number(clockParts.find(p=>p.type==='hour').value)*60+Number(clockParts.find(p=>p.type==='minute').value);
  const defaultMeal=minutes<630?'Breakfast':minutes<960?'Lunch':'Dinner';
  options($('hall'),loaded,typeof preferences.hall==='string' && (preferences.hall===''||loaded.includes(preferences.hall))?preferences.hall:current?.[0]||'');
  $('hall').options[0].textContent='All dining halls';
  const mealMatches=r=>!$('meal').value||r.meal===$('meal').value||(!$('hall').value&&['Breakfast','Lunch'].includes($('meal').value)&&r.meal==='Brunch');
  const hallRows=()=>data.filter(r=>!$('hall').value||r.hall===$('hall').value);
  function refreshMeals(preferred=defaultMeal){
    const meals=hallRows().map(r=>r.meal);
    if(!meals.includes(preferred)&&['Breakfast','Lunch'].includes(preferred)&&meals.includes('Brunch'))preferred='Brunch';
    options($('meal'),meals,preferred);
    refreshStations();
  }
  function refreshStations(){options($('station'),hallRows().filter(mealMatches).map(r=>r.station),$('station').value);}
  refreshMeals();
  $('loadStatus').textContent='Loaded '+loaded.join(', ')+(failures.length?' • Unavailable: '+failures.join('; '):'')+' • Public menu coverage only (not a guarantee of completeness). All-halls breakfast/lunch includes brunch where listed.';
  const coverage=document.createElement('div');coverage.className='muted';coverage.textContent=loaded.map(h=>{const n=data.filter(r=>r.hall===h).length,a=advertised.get(h);return h+': '+n+' parsed placements'+(a===null||a===undefined?' (advertised count unavailable)':' / '+a+' advertised items');}).join(' • ');$('loadStatus').after(coverage);const diagnosticDetails=document.createElement('details');const diagnosticTitle=document.createElement('summary');diagnosticTitle.textContent='Menu coverage diagnostics';diagnosticDetails.append(diagnosticTitle);for(const h of loaded){const d=diagnostics.get(h),n=data.filter(r=>r.hall===h).length;const line=document.createElement('div');line.className='muted';line.textContent=h+': '+d.parsed+' accepted table rows; '+(d.parsed-n)+' exact duplicates removed; '+d.unexpectedColumns+' unexpected-column rows; '+d.missingCalories+' rows without numeric calories; '+d.unassigned+' rows outside recognized meal sections (may include editorial picks).';diagnosticDetails.append(line);}const note=document.createElement('div');note.className='muted';note.textContent='Advertised counts may include items not present in public tables. These diagnostics distinguish parser skips from missing source rows where possible; they do not prove that every skipped row is a menu item.';diagnosticDetails.append(note);coverage.after(diagnosticDetails);
  const stations=[...new Set(data.map(r=>r.station))].sort();
  function exclusionUI(){
    $('excludeSummary').textContent=`Exclude stations or foods (${excludedStations.size} stations, ${excludedFoods.size} foods hidden)`;
    $('stationChecks').replaceChildren();
    for(const name of stations){const label=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.checked=!excludedStations.has(name);cb.onchange=()=>{if(cb.checked)excludedStations.delete(name);else excludedStations.add(name);render();};label.append(cb,document.createTextNode(name));$('stationChecks').append(label);}
    $('foodChips').replaceChildren();
    for(const name of excludedFoods){const chip=document.createElement('span');chip.className='chip';const button=document.createElement('button');button.textContent='Restore';button.className='remove';button.onclick=()=>{excludedFoods.delete(name);render();};chip.append(document.createTextNode(data.find(r=>foodKey(r)===name)?.food||name),button);$('foodChips').append(chip);}
  }
  $('resetExclusions').onclick=()=>{excludedFoods.clear();excludedStations.clear();render();};
  let key='ratio',desc=true,shown=[],mode='all',showAllRanked=false,rankedCount=0;
  const basisByMode={all:'serving',protein:'serving',volume:'100g',carbs:'100g'};
  for(const k of Object.keys(basisByMode))if(['serving','100g'].includes(preferences.basis?.[k]))basisByMode[k]=preferences.basis[k];
  $('basis').value=basisByMode.all;
  function persist(){GM.setValue('preferences',{foods:[...excludedFoods],stations:[...excludedStations],hall:$('hall').value,basis:{...basisByMode}}).catch(console.warn);}
  const clamp=x=>Math.max(0,Math.min(1,x));
  function isFruit(n){return /^(?:(?:fresh|sliced|diced|whole|cut)\s+)*(?:apples?|bananas?|oranges?|pears?|grapes?|pineapple|watermelon|cantaloupe|honeydew|melon|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|blackberr(?:y|ies)|peaches?|plums?|kiwi|mango|fruit)(?:\b|$)/i.test(n)&&!/juice|smoothie|syrup|cake|sauce|dried|topping|sorbet|cookie|pie/i.test(n);}
  function volumeGroup(n){
    if(isFruit(n))return 'fruit';
    if(/\b(sauce|dressing|gravy|aioli|mayonnaise|mustard|vinegar|oil|syrup|seasoning|topping|pickles?|pickled|jalapenos?|banana peppers|herbs?|basil|cilantro|ginger|garlic|scallions|green onions)\b/.test(n) && !/^(garlic roasted|garlic ginger)/.test(n))return null;
    if(/soup|broth|smoothie|juice|milk|yogurt|cheese|bread|rice|pasta|cookie|cake|ice cream|sorbet|meat|chicken|beef|shrimp|turkey|fish|egg|tofu|potato|quinoa|polenta|farro|tempura/.test(n))return null;
    
    if(!/broccoli|carrot|squash|zucchini|cabbage|lettuce|romaine|spinach|kale|pepper|mushroom|cucumber|tomato|salad|green bean|cauliflower|sprout|celery|beet|brussel|peas|onion|artichoke|turnip|parsnip/.test(n))return null;
    if(/roast|steam|boil|grill|saut[eé]|stir fry|blister|cooked|brown butter|braised|baked|wilted|hash/.test(n))return 'cooked';
    if(/^(sliced red onion|diced onion|chopped onion|sliced mushroom|bean sprouts)$/.test(n))return null;
    return 'raw';
  }
  function volumeOrder(a,b){return a.density-b.density;}
  function recommendation(r){
    if((r.severity===2&&!r.reference) || (mode==='protein'?r.p===null:[r.p,r.carb,r.fat].some(v=>v===null))||r.cal<=0)return null;
    const n=r.food.toLowerCase(), density=r.grams?100*r.cal/r.grams:null;
    const penalty=r.severity===1&&!r.reference?15:0;
    const condiment=/sauce|dressing|gravy|aioli|mayonnaise|mustard|vinegar|oil|syrup|butter$|seasoning|topping|pickle|chopped (garlic|ginger|basil|cilantro|green onions)|jalapeno/;
    if(mode==='carbs' && condiment.test(n) && !/chicken|fish|shrimp|potato|rice|lentil|beans/.test(n))return null;
    if(mode==='protein'){
      if(r.severity&&!r.reference)return null;
      return {score:r.ratio,reason:`${r.ratio.toFixed(2)} g protein/100 kcal${r.severity===1?' • Questionable published values':''}`};
    }
    if(mode==='volume'){
      if(r.severity && !r.reference)return null;
      const group=volumeGroup(n);
      if(!group||group!==$('volumeCategory').value||density===null)return null;
      return {density, fatDensity:100*r.fat/r.grams, score:-density, reason:`${group}; ${density.toFixed(1)} kcal/100 g; ${(100*r.fat/r.grams).toFixed(1)} g fat/100 g`};
    }
    if(mode==='carbs'){
      if(r.severity && !r.reference)return null;
      if(/banana peppers?|cookie|cake|brownie|pie\b|donut|doughnut|pastry|wrap|burger|chowder|soup|ice cream|sorbet|smoothie|crusted|breaded/.test(n))return null;
      if((!isFruit(n)&&density!==null&&100*r.carb/r.grams<8)||r.carb<=0||4*r.carb/r.cal<0.35||condiment.test(n))return null;
      let baseline=0,category='';
      if(/lentil|chickpea|garbanzo|black bean|red bean|anasazi|kidney bean|white bean/.test(n)){baseline=1;category='legume';}
      else if(/potato|yam/.test(n)&&!/roll|bread|chip|fries|biscuit/.test(n)){baseline=.95;category='potato';}
      else if(/oatmeal|oats|barley|farro/.test(n)){baseline=.85;category='whole grain';}
      else if(isFruit(n)){baseline=.8;category='fruit';}
      else if(/brown rice|quinoa|whole wheat/.test(n)){baseline=.7;category='whole grain';}
      else if(/rice|pasta|noodle|bread|bagel|tortilla|plantain|corn|polenta/.test(n)){baseline=.45;category='starch';}
      else return null;
      if(/fried|fries|chip|crispy/.test(n))baseline*=.55;
      return {score:40*baseline+30*(density===null?.35:clamp(1-density/350))+15*clamp(r.ratio/10)+15*clamp(1-9*r.fat/r.cal)-penalty,reason:`${category}; ${density===null?'weight unknown':density.toFixed(0)+' kcal/100 g'}; ${(100*9*r.fat/r.cal).toFixed(0)}% of listed calories from fat; ${r.ratio.toFixed(1)} g protein/100 kcal; fiber not available`};
    }
    return null;
  }
  const cols=[['hall','Dining hall'],['food','Food'],['serving','Serving'],['grams','Weight (g)'],['meal','Meal'],['station','Station'],['cal','Calories'],['p','Protein (g)'],['carb','Carbs (g)'],['fat','Fat (g)'],['ratio','P/100 kcal'],['quality','Data quality'],['flags','Data flags'],['score','Recommendation score'],['reason','Why recommended']];
  function render(){const basis=$('basis').value;const min=Number($('minP').value||0),maxC=$('maxC').value===''?Infinity:Number($('maxC').value),maxF=$('maxF').value===''?Infinity:Number($('maxF').value);const q=$('quality').value;
    persist();
    exclusionUI();
    const selected=hallRows().filter(r=>!excludedFoods.has(foodKey(r))&&!excludedStations.has(r.station)&&mealMatches(r)&&(!$('station').value||r.station===$('station').value));
    const excluded=selected.filter(r=>!r.grams).length;
    shown=selected.filter(r=>basis==='serving'||r.grams).map(base=>{const r=base;const f=basis==='100g'?100/r.grams:1;return {...r,original:r,published:base,...Object.fromEntries(['cal','p','carb','fat'].map(k=>[k,r[k]===null?null:r[k]*f]))};}).filter(r=>r.food.toLowerCase().includes($('search').value.toLowerCase())&&(mode==='protein'||min===0||r.p!==null&&r.p>=min)&&r.cal<=maxC&&(maxF===Infinity||r.fat!==null&&r.fat<=maxF)&&(q==='all'||q==='clean'&&r.severity===0||q==='questionable'&&r.severity===1||q==='error'&&r.severity===2||q==='noerror'&&r.severity<2||q==='flag'&&r.severity>0));
    if(mode!=='all'){
      shown=shown.map(r=>{const rec=recommendation(r.original);return rec?{...r,...rec}:null;}).filter(Boolean);
      shown.sort((a,b)=>mode==='volume'?volumeOrder(a,b):b.score-a.score);
    }
    shown=groupFoods(shown);
    rankedCount=shown.length;
    shown.sort((a,b)=>{if(mode==='volume'&&key==='volumeOrder')return volumeOrder(a,b);const x=a[key],y=b[key];if(x==null)return y==null?0:1;if(y==null)return -1;return (typeof x==='string'?x.localeCompare(y):x-y)*(desc?-1:1);});
    if(mode!=='all'&&!showAllRanked)shown=shown.slice(0,5);
    $('rankToggle').hidden=mode==='all'||rankedCount<=5; $('restoreRank').hidden=mode==='all'||key===(mode==='volume'?'volumeOrder':mode==='protein'?'ratio':'score');
    $('rankToggle').textContent=showAllRanked?'Show top 5':`Show all ${rankedCount} ranked options`;
    $('minP').disabled=mode==='protein'; $('volumeControl').hidden=mode!=='volume';
    $('method').textContent=({all:'Browse published and labeled reference values.',protein:'All food categories ranked solely by grams of protein per 100 kcal. Zero-protein foods may appear at the bottom; zero-calorie entries cannot be ranked.',volume:'Choose cooked sides, raw salad or fruit. Ranked by calories per 100 g. Cooking oil may vary; published calories are estimates. Macros use the selected display basis. Known weight required. Fruit without a published weight remains in All foods and may appear in Satiating carbs.',carbs:'Suggested order (not measured satiety): food category 40%, calorie density 30%, protein efficiency 15%, low fat share 15%. Fiber is unavailable. Compare per 100 g by default; switch to per serving for foods without known weights. Click a macro header to sort by that value.'})[mode]+(mode==='all'?'':mode==='protein'?' Flagged rows without a suitable reference are excluded from this ranking and remain in All foods.':' Likely erroneous rows and unmatched questionable rows excluded; reference estimates labeled.');
    for(const b of root.querySelectorAll('[data-mode]')){b.style.background=b.dataset.mode===mode?'#1d4d58':'#fff';b.style.color=b.dataset.mode===mode?'#fff':'#334155';b.setAttribute('aria-pressed',String(b.dataset.mode===mode));}
    shown.sort((a,b)=>{if(mode==='volume'&&key==='volumeOrder')return volumeOrder(a,b);const x=a[key],y=b[key];if(x==null)return y==null?0:1;if(y==null)return -1;return (typeof x==='string'?x.localeCompare(y):x-y)*(desc?-1:1);});
    $('count').textContent=`${shown.length}${mode==='all'?'':` of ${rankedCount} ranked options`} grouped food options / ${data.length} distinct menu placements (all meals and halls) • ${shown.filter(r=>r.severity===0).length} plausible / ${shown.filter(r=>r.severity===1).length} questionable / ${shown.filter(r=>r.severity===2).length} likely erroneous`+(basis==='100g'?` • ${excluded} selected rows lack weight and are excluded`:'')+(data.some(r=>r.meal==='Unknown'||r.station==='Unknown')?' • Some meal/station labels could not be determined.':'');
    const t=$('table');t.replaceChildren();
    const visible=mode==='volume'?[['food','Food / location'],['density','Cal/100 g'],...(basis==='serving'?[['cal','Cal/serving']]:[]),['p','P (g)'],['carb','C (g)'],['fat','F (g)']]:[['food','Food / location'],['cal',basis==='100g'?'Cal/100 g':'Cal/serving'],['p','P (g)'],['carb','C (g)'],['fat','F (g)'],['ratio','P/100']]; if(mode==='carbs')visible.splice(visible.findIndex(c=>c[0]==='ratio'),1);
    const h=t.createTHead().insertRow();
    for(const [k,label] of visible){const th=document.createElement('th');if(k!=='food')th.className='n metric-'+k;th.textContent=label+(k==='density'&&key==='volumeOrder'?' ↑':k===key?(desc?' ↓':' ↑'):'');th.onclick=()=>{desc=key===k?!desc:!['food','density','fatDensity'].includes(k);key=k;render();};h.append(th);}
    const actionHeader=document.createElement('th');actionHeader.textContent='Hide';h.append(actionHeader);
    const b=t.createTBody();
    for(const r of shown){const tr=b.insertRow();if(r.severity)tr.className=r.severity===2?'error':'warn';
      for(const [k] of visible){const td=tr.insertCell();const v=r[k];
        if(k==='food'){
          const name=document.createElement('div');name.className='foodname';name.textContent=r.food;td.append(name);
          const meta=document.createElement('div');meta.className='meta';meta.textContent=basis==='serving'?r.serving+(r.grams?' ('+Math.round(r.grams)+' g)':''):'';td.append(meta);for(const locationText of compactLocations(r.locations)){const line=document.createElement('div');line.className='meta';line.textContent=locationText;td.append(line);}
          if(r.severity){const q=document.createElement('div');q.className='quality';q.textContent=r.quality+': '+r.flags;td.append(q);}
          if(r.reference){const note=document.createElement('div');note.className='quality';note.textContent='Reference estimate used ('+r.reference+'). UMD per serving: '+r.umdCal+' kcal, '+r.umdP+' g P, '+r.umdCarb+' g C, '+r.umdFat+' g F. ';const link=document.createElement('a');link.href=r.referenceUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Source';note.append(link);td.append(note);}


          if(mode==='carbs'&&r.reason){const d=document.createElement('details'),sum=document.createElement('summary');sum.textContent='Why this option';d.append(sum,document.createTextNode(r.reason));td.append(d);}
        }else{td.textContent=v==null?'—':typeof v==='number'?(v>0&&v<1?'<1':String(Math.round(v))):v||'—';td.className='n metric-'+k;td.title=typeof v==='number'?String(v):'';}
      }
      const actions=tr.insertCell();const exclude=document.createElement('button');exclude.className='remove';exclude.textContent='× Food';exclude.title='Exclude this food from all stations and meals';exclude.onclick=()=>{excludedFoods.add(foodKey(r));render();};actions.append(exclude);
      const stationSelect=document.createElement('select');stationSelect.className='remove';stationSelect.style.width='100%';stationSelect.setAttribute('aria-label','Exclude station for '+r.food);stationSelect.title='Exclude a station across all halls and meals';stationSelect.add(new Option('Hide station…',''));for(const name of [...new Set(r.locations.map(l=>l.station))].sort())stationSelect.add(new Option(name,name));stationSelect.onchange=()=>{if(stationSelect.value){excludedStations.add(stationSelect.value);render();}};actions.append(stationSelect);
    }
  }
  $('restoreRank').onclick=()=>{key=mode==='volume'?'volumeOrder':mode==='protein'?'ratio':'score';desc=mode!=='volume';render();};
  $('rankToggle').onclick=()=>{showAllRanked=!showAllRanked;render();};
  for(const b of root.querySelectorAll('[data-mode]'))b.onclick=()=>{basisByMode[mode]=$('basis').value;mode=b.dataset.mode;$('basis').value=basisByMode[mode];showAllRanked=false;key=mode==='volume'?'volumeOrder':mode==='all'||mode==='protein'?'ratio':'score';desc=mode!=='volume';render();};
  $('hall').onchange=()=>{refreshMeals($('meal').value);render();};
  $('meal').onchange=()=>{refreshStations();render();};
  for(const id of ['station','search','minP','maxC','maxF','quality','volumeCategory'])$(id).oninput=render;
  $('basis').oninput=()=>{basisByMode[mode]=$('basis').value;if(mode==='volume'&&key==='cal'&&$('basis').value==='100g'){key='volumeOrder';desc=false;}render();};
  const scrollX = window.scrollX, scrollY = window.scrollY;
  const saved = [];
  function lockStyle(el, key, value) {
    saved.push([el,key,el.style.getPropertyValue(key),el.style.getPropertyPriority(key)]);
    el.style.setProperty(key,value,'important');
  }
  lockStyle(document.documentElement,'overflow','hidden');
  lockStyle(document.documentElement,'overscroll-behavior','none');
  lockStyle(document.body,'overflow','hidden');
  lockStyle(document.body,'overscroll-behavior','none');
  function preventOutside(e) { if (!e.composedPath().includes(host)) e.preventDefault(); }
  window.addEventListener('wheel',preventOutside,{capture:true,passive:false});
  window.addEventListener('touchmove',preventOutside,{capture:true,passive:false});
  function closeExplorer() {
    window.removeEventListener('wheel',preventOutside,true);
    window.removeEventListener('touchmove',preventOutside,true);
    saved.reverse().forEach(([el,key,value,priority])=>value?el.style.setProperty(key,value,priority):el.style.removeProperty(key));
    host.remove();
    window.scrollTo({left:scrollX,top:scrollY,behavior:'instant'});
    delete window.__umdMacroClose;
  }
  window.__umdMacroClose=closeExplorer;
  $('close').onclick=closeExplorer;
  $('csv').onclick=()=>{const fields=[...cols.map(c=>c[0]),'tags','density','fatDensity','reference','referenceUrl','umdCal','umdP','umdCarb','umdFat'];const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv=[['basis',...fields].map(quote).join(','),...shown.flatMap(g=>g.locations.map(loc=>({...g,...loc}))).map(r=>[$('basis').value,...fields.map(k=>k==='score'&&mode==='volume'?'':typeof r[k]==='number'?+r[k].toFixed(4):(['umdCal','umdP','umdCarb','umdFat'].includes(k)?(r.published[k]??r.published[{umdCal:'cal',umdP:'p',umdCarb:'carb',umdFat:'fat'}[k]]):r[k]))].map(quote).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='umd-macros-'+$('basis').value+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  render();
}


(() => {
  if(document.getElementById('umd-macro-launcher'))return;
  const shell=document.createElement('div');shell.id='umd-macro-launcher';
  shell.style.cssText='position:fixed;bottom:20px;right:20px;z-index:2147483646';
  const shadow=shell.attachShadow({mode:'closed'});
  const button=document.createElement('button');button.textContent='Open Macro Explorer';
  button.style.cssText='font:600 14px system-ui;background:#1d4d58;color:white;padding:12px 18px;border:1px solid #fff;border-radius:10px;box-shadow:0 3px 12px #0004;cursor:pointer';
  const status=document.createElement('div');status.setAttribute('role','status');status.style.cssText='font:13px system-ui;max-width:290px;background:white;color:#17212b;overflow-wrap:anywhere';
  shadow.append(status,button);document.body.append(shell);
  button.addEventListener('click',async()=>{
    button.disabled=true;button.textContent='Loading menus…';status.textContent='';
    try {const preferences=await GM.getValue('preferences',{});await openExplorer(preferences||{});}
    catch(e){status.textContent='Unable to open: '+e.message;console.error(e);}
    finally{button.disabled=false;button.textContent='Open Macro Explorer';}
  });
})();

})();
