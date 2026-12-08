// Run from the repository root: node scripts/audit-menu.cjs [output.json]
// Exercise the browser's actual parsing, quality and ranking logic on every snapshot row.
const fs = require('node:fs');
const source = fs.readFileSync('docs/explorer.js', 'utf8');
const snapshot = JSON.parse(fs.readFileSync('docs/data.json', 'utf8'));
const {normalizeSnapshot,rankDecision,classifyProteinRecipe,proteinRecipeFingerprint,isProteinDish,fryingOilWarning,lateBreakfast,grillComponent,saladTuna,saladComponent,proteinRankBlock}=require('../docs/explorer.js');
function assert(condition,message){if(!condition)throw new Error(message);}
assert(Array.isArray(snapshot.labels)&&snapshot.labels.length>0,'Empty or invalid snapshot');
for(const [food,ingredients,cal,p,carb,fat] of [
 ['Filipino Grilled Barbecue Chicken','Chicken Thigh Boneless Skinless, Banana, Brown Sugar, Olive Oil',141.2,19,7.2,4.4],
 ['Garlic Chili Roasted Tilapia','Tilapia Fish, Chili Garlic Paste, Olive Blend Shortening',101.7,14,0,4.5],
 ['Vegan Garlic Chili Chicken with Broccoli','Vegan Chicken Strip, Soy Protein Isolate, Broccoli, Sesame Seed Oil',93.5,14.8,6.2,1.6]
]){
 const row={food,ingredients,ingredientsChecked:true,cal,p,carb,fat,grams:113.4,ratio:100*p/cal,severity:0};
 const standard=rankDecision(row,'protein'),stress=rankDecision(row,'protein',{plan:'stress'});
 assert(!standard.excluded&&!standard.proteinScenario&&Math.abs(standard.ratio-row.ratio)<1e-9,'Default must retain published macros: '+food);
 assert(standard.preparation&&standard.cuttingTier===0,'Preparation caveat must not alone demote: '+food);
 assert(!stress.excluded&&stress.proteinScenario&&stress.ratio<standard.ratio,'Optional oil stress test regression: '+food);
}
const bbqObserved={recipe_portion:'080871*4',food:'Filipino Grilled Barbecue Chicken',ingredients:'Chicken Thigh Boneless Skinless, Extra Virgin Olive Oil',ingredientsChecked:true,cal:141.2,p:19,carb:7.2,fat:4.4,grams:113.4,ratio:100*19/141.2,severity:0};
const bbqDefault=rankDecision(bbqObserved,'protein');
const {proteinTrackingNote}=require('../docs/explorer.js');
assert(proteinTrackingNote({...bbqObserved,...bbqDefault}).includes('152 kcal')&&proteinTrackingNote({...bbqObserved,...bbqDefault}).includes('172 kcal per published serving'),'BBQ tracking allowance regression');
assert(!proteinTrackingNote({...bbqObserved,preparation:null}),'No tracking allowance for unrelated recipes');
assert(!bbqDefault.excluded&&bbqDefault.preparation.reason.includes('2026-12-08')&&!bbqDefault.proteinScenario&&Math.abs(bbqDefault.ratio-bbqObserved.ratio)<1e-9,'Observed BBQ preparation must retain published macros');
assert(!rankDecision({...bbqObserved,recipe_portion:'999999*4'},'protein').preparation.reason.includes('2026-12-08'),'Observation must not leak to other recipes');
function evaluate(snapshot){
  const data=normalizeSnapshot(snapshot);
  const fryingFixtures=[['Georgia Gold Fried Chicken Legs','Chicken Drumstick, BBQ Sauce',true],['Fried Tofu','Tofu, Cornstarch',true],['Fried Sweet Plantains','Plantain, Salt',true],['Fried Chicken','Chicken, Canola Oil',false],['Air-Fried Chicken','Chicken',false],['Oven Fried Chicken','Chicken',false],['Grilled Chicken','Chicken',false],['Fried Chicken','',false]];
  const timeFixtures=[['Yahentamitsi Dining Hall','Lunch','Breakfast','2026-12-03',839,false],['Yahentamitsi Dining Hall','Lunch','Breakfast','2026-12-03',840,true],['South Campus','Lunch','Breakfast','2026-12-04',900,true],['251 North','Lunch','Breakfast','2026-12-03',900,false],['Yahentamitsi Dining Hall','Dinner','Breakfast','2026-12-03',1000,false],['Yahentamitsi Dining Hall','Lunch','Woks','2026-12-03',900,false],['Yahentamitsi Dining Hall','Lunch','Breakfast','2026-12-05',900,false]];
  const grillFixtures=[['Asian Chicken Mongolian Grill','Woks',true],['Tofu','Woks',true],['Edamame','Woks',true],['Teriyaki-Chili Tofu','Woks',false],['Tofu and Edamame Salad','Woks',false],['Moo Goo Gai Pan Chicken','Woks',false],['Steamed Edamame Pods','Roaster',false],['Tofu','Salad Bar',false]];
  const saladFixtures=[['American Grilled Cheese Sandwich',false],['Black Beans',false],['Chicken Strips',false],['Eggs',false],['Plain Tuna',false],['Fried Tofu',false],['Cantaloupe',false],['Chopped Lettuce',true],['Ranch Dressing',true],['Shredded Cheddar Cheese',true],['Crouton',true]];
  const fixtures=[
    ['Pollo Asado',true],['Pollo Saltado',true],['Cottage Cheese',true],
    ['Vanilla Greek Yogurt',true],['French Dip',true],['Cuban Sandwich',true],
    ['Southwest Veggie Frittata',true],['Millet & Chia Burger Buns',false],
    ['Beef Au Jus',false],['Chicken Ramen/Pho Broth',false],
    ['Creamy Basil Pesto Sauce',false],['Tilapia Mushroom Tomato Herb Butter Sauce',true],
    ['Fresh Turkey Burger',true],['Moo Goo Gai Pan Chicken',true],
    ['Paneer Tikka',true],['Pork Al Pastor',true],['Dal Makhani',true],
    ['Burger Bun',false],['Plain Tofu',true],['Collard Green with Smoked Turkey',false],['Tomato Bacon Cream Cheese Dip',false],['Meatball no sauce',true],['Salisbury Steak',true],['Western Fritatta',true],['Chicken with Oyster Sauce',true],['String Bean Chicken',true],['Fish Sauce',false]
  ];
  return {fryingFixtures:fryingFixtures.map(([food,ingredients,expected])=>({food,expected,actual:!!fryingOilWarning({food,ingredients})})),timeFixtures:timeFixtures.map(([hall,meal,station,date,minute,expected])=>({hall,meal,station,date,minute,expected,actual:lateBreakfast({hall,meal,station},date,minute)})),grillFixtures:grillFixtures.map(([food,station,expected])=>({food,station,expected,actual:grillComponent({food,station},new Set())})),tunaFixtures:[saladTuna({food:'Plain Tuna',station:'Salad Bar'}),!saladTuna({food:'Grilled Tuna',station:'Salad Bar'}),!saladTuna({food:'Plain Tuna',station:'Woks'})],saladFixtures:saladFixtures.map(([food,expected])=>({food,expected,actual:saladComponent({food,station:'Salad Bar'})})),fixtures:fixtures.map(([food,expected])=>({food,expected,actual:isProteinDish(food)})),
    rows:data.map(r=>{
      const recFor=(mode,opts={})=>{const v=rankDecision(r,mode,opts);return v.excluded?null:v;};
      const rec=recFor('protein',{plan:'conservative'}),protein=!!rec;
      const estimateRec=recFor('protein',{plan:'estimate'}),publishedRec=recFor('protein',{plan:'published'});
      const cookedFruit=!!recFor('volume',{volumeCategory:'cookedFruit'}),raw=!!recFor('volume',{volumeCategory:'raw'}),carbs=!!recFor('carbs');
      return {recipe:r.recipe_portion,food:r.food,hall:r.hall,meal:r.meal,station:r.station,
        serving:r.serving,grams:r.grams,protein,cookedFruit,raw,carbs,
        fryingWarning:fryingOilWarning(r),preparation:estimateRec?.preparation||null,
        confidence:rec?.confidence||null,cuttingTier:rec?.cuttingTier??null,
        planning:rec?{ratio:rec.ratio,estimateRatio:estimateRec?.ratio,publishedRatio:publishedRec?.ratio,extraCal:rec.proteinScenario?.extraCal||0,extraFat:rec.proteinScenario?.extraFat||0,assumption:rec.proteinScenario?.reason||null}:null,
        quality:r.quality,flags:r.flags,proteinClassification:classifyProteinRecipe(r),proteinBlock:proteinRankBlock(r,0,'serving'),
        ingredientsAvailable:!!r.ingredients,reference:r.reference||null,
        published:{cal:'umdCal' in r?r.umdCal:r.cal,protein:'umdP' in r?r.umdP:r.p,
          carbs:'umdCarb' in r?r.umdCarb:r.carb,fat:'umdFat' in r?r.umdFat:r.fat},
        effective:{cal:r.cal,protein:r.p,carbs:r.carb,fat:r.fat}};
    })};
}
const {fixtures,rows,saladFixtures,grillFixtures,tunaFixtures,timeFixtures,fryingFixtures}=evaluate(snapshot);
assert(fryingFixtures.every(x=>x.actual===x.expected),'Frying oil warning regression');
assert(timeFixtures.every(x=>x.actual===x.expected),'Late breakfast regression');
assert(grillFixtures.every(x=>x.actual===x.expected)&&tunaFixtures.every(Boolean),'Grill or tuna filter regression');
assert(saladFixtures.every(x=>x.actual===x.expected),'Salad filter regression: '+JSON.stringify(saladFixtures));
assert(fixtures.every(x=>x.actual===x.expected),'Protein classifier regression: '+JSON.stringify(fixtures.filter(x=>x.actual!==x.expected)));
assert(rows.length>0,'No rows evaluated');
const reviewed=normalizeSnapshot(snapshot).find(r=>classifyProteinRecipe(r).source==='reviewed recipe');
if(reviewed)assert(classifyProteinRecipe({...reviewed,ingredients:reviewed.ingredients+' changed'}).source!=='reviewed recipe','Changed recipe reused stale reviewed classification');
// Regression cases for missing weight, fat-sensitive carbohydrate ranking, and
// scale invariance (changing serving size must not change normalized rankings).
const base={station:'Mezza Sides',severity:0,flags:'',ingredientsChecked:true,reference:null};
const baked={...base,food:'Baked Potato',grams:null,cal:199.2,p:4.8,carb:44.5,fat:0.7,ratio:100*4.8/199.2,ingredients:'Potato'};
const roasted={...base,food:'Chili Garlic Roasted Potatoes with Fresh Herbs',grams:100,cal:110.7,p:1.9,carb:17.4,fat:3.7,ratio:100*1.9/110.7,ingredients:'Potatoes, oil, garlic'};
assert(rankDecision(baked,'carbs').score>rankDecision(roasted,'carbs').score,'Plain baked potato ranking regression');
assert(rankDecision(baked,'carbs').provisionalDensity===true,'Unknown weight must mark rank provisional');
for(const r of normalizeSnapshot(snapshot)){
  for(const [mode,opts] of [['protein',{}],['volume',{volumeCategory:'cookedFruit'}],['volume',{volumeCategory:'raw'}],['carbs',{}]]){
    const first=rankDecision(r,mode,opts);
    if(first.excluded)continue;
    assert(Number.isFinite(first.score),'Nonfinite ranking: '+r.food+' '+mode);
    const scaled={...r};for(const k of ['grams','cal','p','carb','fat'])if(Number.isFinite(scaled[k]))scaled[k]*=2;
    const second=rankDecision(scaled,mode,opts);
    assert(!second.excluded&&Math.abs(first.score-second.score)<1e-8,'Serving-scale ranking regression: '+r.food+' '+mode);
  }
}
const {nutritionDisplayStatus}=require('../docs/explorer.js');
assert(nutritionDisplayStatus({severity:2,reference:'USDA raw cantaloupe'})==='','Reference display warning regression');
assert(nutritionDisplayStatus({severity:2})==='Do not use listed macros','Unusable label display regression');
assert(nutritionDisplayStatus({severity:1,reference:'recipe proxy',recipePlanningProxy:true}).includes('cautiously'),'Recipe estimate warning regression');
const sourceIds=new Set(snapshot.labels.map(x=>x.recipe_portion));
assert(rows.length<=snapshot.labels.length,'Unexpected increase in parsed placements');
assert(new Set(rows.map(r=>r.recipe)).size===sourceIds.size,'Recipe coverage mismatch');
assert(rows.every(r=>!r.protein||Number.isFinite(r.effective.cal)&&r.effective.cal>0&&Number.isFinite(r.effective.protein)&&r.effective.protein>0),'Invalid protein recommendation');
assert(rows.every(r=>!(r.cookedFruit||r.raw)||Number.isFinite(r.grams)&&r.grams>0),'Volume recommendation without weight');
assert(rows.every(r=>!r.planning||r.planning.ratio<=r.planning.publishedRatio+1e-9),'Planning efficiency exceeds published efficiency');
assert(rows.every(r=>!r.planning||Math.abs(r.planning.ratio-r.planning.estimateRatio)<1e-9&&r.planning.extraCal===0&&r.planning.extraFat===0),'Default cutting mode must not add hypothetical fat');
assert(rows.every(r=>!r.planning||Math.abs(r.planning.estimateRatio-r.planning.publishedRatio)<1e-9),'Unsupported default correction');
assert(rows.every(r=>!r.protein||r.cuttingTier===(r.confidence.tier==='uncertain'?1:0)),'Invalid cutting confidence tier');
const recipes=[...new Map(rows.map(r=>[r.recipe,r])).values()];
function counts(items){return {total:items.length,protein:items.filter(r=>r.protein).length,
  cookedFruit:items.filter(r=>r.cookedFruit).length,raw:items.filter(r=>r.raw).length,
  carbs:items.filter(r=>r.carbs).length,quality:Object.fromEntries(['Plausible','Questionable','Likely erroneous'].map(q=>[q,items.filter(r=>r.quality===q).length])),
  lowerConfidenceProtein:items.filter(r=>r.cuttingTier===1).length,
  lessUncertainProtein:items.filter(r=>r.cuttingTier===0).length,
  fryingWarnings:items.filter(r=>r.fryingWarning).length,
  planningScenarios:items.filter(r=>r.planning?.extraFat>0).length,
  ingredientsAvailable:items.filter(r=>r.ingredientsAvailable).length,
  knownEffectiveWeight:items.filter(r=>r.grams>0).length};}
const summary={snapshotDate:snapshot.date,retrievedAt:snapshot.retrieved_at,sourcePlacements:snapshot.labels.length,
  recipeCounts:counts(recipes),placementCounts:counts(rows),classifierTests:fixtures.length,saladFilterTests:saladFixtures.length,grillFilterTests:grillFixtures.length,tunaFilterTests:tunaFixtures.length,timeFilterTests:timeFixtures.length,fryingWarningTests:fryingFixtures.length,
  note:'Recipe counts use one representative placement per recipe ID. Eligibility is before user filters. Heuristics do not establish recipe accuracy.'};
fs.writeFileSync(process.argv[2]||'nutrition-audit.json',JSON.stringify({summary,fixtures,rows},null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
