// Run from repository root: node scripts/audit_menu.cjs
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {auditSnapshot}=require('../docs/explorer.js');
const current=JSON.parse(fs.readFileSync('docs/data.json','utf8'));
const future=fs.existsSync('docs/future.json')?JSON.parse(fs.readFileSync('docs/future.json','utf8')).menus||{}:{};
const keys=['protein','volume','rawVolume','carbs'];
const menus=[current,...Object.values(future).filter(m=>m.date>current.date&&Array.isArray(m.labels)&&m.labels.length)];
const reports=menus.map(menu=>{
  const rows=auditSnapshot(menu);
  assert(rows.length>0,'No audited placements for '+menu.date);
  const identity=r=>JSON.stringify([r.recipe_portion,r.food,r.hall,r.meal,r.station]);
  const source=new Set(menu.labels.map(identity)), audited=new Set(rows.map(identity));
  for(const id of source)assert(audited.has(id),'Missing source placement: '+id);
  for(const r of rows)for(const k of keys){
    assert.equal(typeof r.decisions[k].eligible,'boolean');
    assert(r.decisions[k].reason,'Missing decision reason');
    if(r.decisions[k].eligible)assert(Number.isFinite(r.decisions[k].score),'Invalid ranking score');
  }
  const summary=Object.fromEntries(keys.map(k=>[k,{eligible:rows.filter(r=>r.decisions[k].eligible).length,excluded:rows.filter(r=>!r.decisions[k].eligible).length}]));
  const review=rows.filter(r=>r.flags||(!r.decisions.carbs.rankingEligible&&/\b(?:beans?|lentils?|peas|potatoes?|potaoes|rice|arroz|oats?|oatmeal|barley|grits|cous\s?cous|macaroni)\b/i.test(r.food)&&!/\b(?:sauce|soup|burger|wrap|chips?|bread|sprouts|green beans)\b/i.test(r.food))||(!r.decisions.volume.rankingEligible&&/\b(?:roasted|steamed|grilled|mixed fruit|vegetable medley)\b/i.test(r.food)&&/\b(?:vegetables?|broccoli|cauliflower|caulifower|squash|zucchini|okra|bok choy|carrots?|fruit|cabbage)\b/i.test(r.food)&&!/\b(?:chicken|beef|pork|fish|salmon|potatoes?|rice|bread|pasta)\b/i.test(r.food)));
  return {date:menu.date,retrieved_at:menu.retrieved_at,placements:rows.length,unique_recipes:new Set(rows.map(r=>r.recipe_portion)).size,summary,review,rows};
});
fs.mkdirSync('audit-output',{recursive:true});
const {buildReviewQueue}=require('./protein-review-queue.cjs');
const proteinReview=buildReviewQueue(menus);
fs.writeFileSync('audit-output/protein-review-queue.json',JSON.stringify({generated_at:new Date().toISOString(),menu_dates:menus.map(m=>m.date),scope:'Unresolved protein candidates; priority 1=classification or severe issue, 2=blocked, 3=uncertain. No automatic approval.',count:proteinReview.length,items:proteinReview},null,2)+'\n');
console.log(JSON.stringify({protein_review_queue:proteinReview.length}));
fs.writeFileSync('audit-output/menu-audit.json',JSON.stringify({generated_at:new Date().toISOString(),scope:'Default ranking decisions, before personal filters; review candidates are heuristics, not verified errors.',menus:reports},null,2));
for(const r of reports)console.log(JSON.stringify({date:r.date,placements:r.placements,unique_recipes:r.unique_recipes,summary:r.summary,review_placements:r.review.length}));
