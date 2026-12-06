// Build a deduplicated review queue from the actual production ranking logic.
const {normalizeSnapshot,rankDecision,classifyProteinRecipe,proteinRecipeFingerprint,proteinRankBlock,proactiveNutritionReview}=require('../docs/explorer.js');
function buildReviewQueue(menus){
 const queue=new Map();
 for(const menu of menus)for(const r of normalizeSnapshot(menu)){
   const classification=classifyProteinRecipe(r);
   if(classification.decision==='exclude')continue;
   const rank=rankDecision(r,'protein');
   const block=proteinRankBlock(r,0,'serving');
   if(block==='Excluded by preference')continue;
   const reasons=proactiveNutritionReview(r);
   if(classification.decision==='review')reasons.push(classification.reason);
   if(block)reasons.push(block);
   if(rank.confidence?.tier==='uncertain')reasons.push(...rank.confidence.reasons.filter(x=>x!=='Serving weight unknown'));
   if(!reasons.length)continue;
   const fingerprint=proteinRecipeFingerprint(r);
   // Nutrition changes are separate from classification changes; do not conflate portions.
   const nutrition=[r.serving,r.umdCal??r.cal,r.umdP??r.p,r.umdCarb??r.carb,r.umdFat??r.fat];
   const key=JSON.stringify([r.recipe_portion,fingerprint,nutrition]);
   if(!queue.has(key))queue.set(key,{key,recipe:r.recipe_portion,food:r.food,fingerprint,nutrition,ingredients:r.ingredients,url:r.url,classification,priority:classification.decision==='review'||r.severity===2?1:block?2:3,reasons:[],appearances:[]});
   const item=queue.get(key);
   item.reasons=[...new Set([...item.reasons,...reasons])];item.priority=Math.min(item.priority,classification.decision==='review'||r.severity===2?1:block?2:3);
   const loc={date:menu.date,hall:r.hall,meal:r.meal,station:r.station};
   if(!item.appearances.some(x=>JSON.stringify(x)===JSON.stringify(loc)))item.appearances.push(loc);
 }
 return [...queue.values()].sort((a,b)=>a.priority-b.priority||a.appearances[0].date.localeCompare(b.appearances[0].date)||a.food.localeCompare(b.food));
}
module.exports={buildReviewQueue};
