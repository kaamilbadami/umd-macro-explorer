// USDA SR Legacy raw edible portion, kcal, protein, carbohydrate, fat per 100 g.
// Strict whole-name matching: never substitute a prepared dish based on a fruit/vegetable substring.
const rawProduce=[
['apple', 'apples?',52,.26,13.81,.17,182],['banana','bananas?',89,1.09,22.84,.33,118],
['orange','oranges?',47,.94,11.75,.12,131],['pear','pears?',57,.36,15.23,.14,178],
['grape','grapes?',69,.72,18.1,.16],['pineapple','pineapple',50,.54,13.12,.12],
['watermelon','watermelon',30,.61,7.55,.15],['cantaloupe','cantaloupe',34,.84,8.16,.19],
['honeydew','honeydew(?: melon)?',36,.54,9.09,.14],['strawberry','strawberr(?:y|ies)',32,.67,7.68,.30],
['blueberry','blueberr(?:y|ies)',57,.74,14.49,.33],['raspberry','raspberr(?:y|ies)',52,1.2,11.94,.65],
['blackberry','blackberr(?:y|ies)',43,1.39,9.61,.49],['peach','peaches|peach',39,.91,9.54,.25,150],
['plum','plums?',46,.7,11.42,.28,66],['kiwi','kiwi(?:fruit)?',61,1.14,14.66,.52,69],
['mango','mango(?:es|s)?',60,.82,14.98,.38],['broccoli','broccoli(?: florets)?',34,2.82,6.64,.37],
['carrot','carrots?(?: sticks)?',41,.93,9.58,.24],['celery','celery(?: sticks)?',14,.69,2.97,.17],
['cucumber','cucumbers?',15,.65,3.63,.11],['iceberg lettuce','(?:iceberg )?lettuce',14,.9,2.97,.14],
['leaf lettuce','(?:green )?leaf lettuce',15,1.36,2.87,.15],['butterhead lettuce','bibb lettuce',13,1.35,2.23,.22],
['romaine','romaine(?: lettuce)?',17,1.23,3.29,.30],['spinach','spinach',23,2.86,3.63,.39],
['kale','kale',35,2.92,4.42,1.49],['white mushroom','(?:white |button )?mushrooms?',22,3.09,3.26,.34],
['green bell pepper','green (?:bell )?peppers?',20,.86,4.64,.17],['red bell pepper','red (?:bell )?peppers?',31,.99,6.03,.30],
['tomato','(?:roma |grape |cherry )?tomato(?:es)?',18,.88,3.89,.2],
['onion','(?:red |white |yellow )?onions?',40,1.1,9.34,.1],['green onion','green onions?|scallions?',32,1.83,7.34,.19],
['radish','radishes|radish',16,.68,3.4,.1],['green cabbage','(?:green )?cabbage',25,1.28,5.8,.1],
['red cabbage','red cabbage',31,1.43,7.37,.16],['cauliflower','cauliflower',25,1.92,4.97,.28],
['zucchini','zucchini',17,1.21,3.11,.32],['summer squash','yellow squash',16,1.21,3.35,.18],
['brussels sprouts','brussels? sprouts',43,3.38,8.95,.3],['mung bean sprouts','bean sprouts',30,3.04,5.94,.18],
['green beans','green beans|string beans',31,1.83,6.97,.22]
];
function normalizedFoodName(food){return food.trim().toLowerCase().replace(/\bpotaoes\b/g,'potatoes').replace(/\bcaulifower\b/g,'cauliflower').replace(/\s+/g,' ');}
function rawProduceMatch(food){
  const n=food.trim().toLowerCase().replace(/^(?:(?:fresh|raw|sliced|diced|whole|cut|chopped|shredded|julienne)\s+)+/,'').replace(/\s+(?:diced|sliced|wedges|chopped)$/,'');
  return rawProduce.find(x=>new RegExp('^(?:'+x[1]+')$','i').test(n));
}
function applyRawProduce(r){
  const ref=rawProduceMatch(r.food);if(!ref)return null;
  // Don't assume ambiguous vegetables served hot are raw; require a raw-cut name or salad/deli station for ambiguous entries.
  const fruit=rawProduce.indexOf(ref)<17;
  if(!fruit&&!/salad|deli|made to ord|woks|purple zone/i.test(r.station||'')&&!/^(?:raw|sliced|diced|chopped|shredded|julienne)\b|sticks$|wedges$| diced$/i.test(r.food))return null;
  if(r.ingredients&&/\b(?:oil|butter|shortening|syrup|sugar|salt|vinegar|dressing|sauce|cooked|roasted|steamed|pickled)\b/i.test(r.ingredients))return null;
  const [name,,cal,p,carb,fat,piece]=ref;
  // For ambiguous count portions, use a clearly labeled 100 g reference portion rather than invent a piece size.
  const whole=fruit&&piece&&/^\s*1\s*(?:each|ea|piece)\b/i.test(r.serving)&&/^(?:fresh |whole )?(?:apple|banana|orange|pear|peach|plum|kiwi)$/i.test(r.food);
  const grams=r.grams||(whole?piece:100);
  const serving=r.grams?r.serving:whole?'1 medium (estimated)':'100 g reference portion';
  return {...r,grams,serving,umdServing:r.serving,weightEstimated:!r.grams,cal:cal*grams/100,p:p*grams/100,carb:carb*grams/100,fat:fat*grams/100,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'USDA FoodData Central SR Legacy — '+name+', raw; standard edible portion'+(!r.grams?whole?'; estimated medium piece weight':'; 100 g reference portion, UMD portion weight unknown':''),referenceUrl:'https://fdc.nal.usda.gov/',rawProduceReference:true};
}

// Oil allowance is a tracking scenario, not a measured recipe correction or upper bound.
function volumeOilScreen(r) {
  const n=normalizedFoodName(r.food), ing=(r.ingredients||'').toLowerCase();
  const cooked=/roast|grill|saut[eé]|stir[- ]?fry|blister|brais|bak[e]|wilt|brown butter|steam/.test(n);
  const addedFat=/\b(?:oil|butter|ghee|shortening|margarine)\b/.test(ing)||/\b(?:butter|buttered|ghee|oil)\b/.test(n);
  if(!r.grams||!Number.isFinite(r.fat)||!Number.isFinite(r.cal))return null;
  if(cooked&&!ing&&!addedFat)return {unresolved:true,reason:'Cooking ingredients not yet available; added oil cannot be assessed.'};
  if(!addedFat)return null;
  const fat=100*r.fat/r.grams;
  if(fat>=2)return null;
  // Stress-test 0–5 g additional unaccounted fat per 100 g of reported food.
  return {extraFat:5,extraCal:45,reason:'Added cooking fat listed, but reported fat is below 2 g/100 g. Conservative tracking scenario: allow up to 5 g additional fat (45 kcal) per 100 g; actual oil is unknown.'};
}

// Group only identical published nutrition and serving records, after filtering.
function proteinComparison(rows){
  const isY=loc=>/^Yahentamitsi(?: Dining Hall)?$/i.test((loc.hall||'').trim());
  const eligibleStation=loc=>!(isY(loc)&&/^Good Food Gluten Free$/i.test((loc.station||'').trim()));
  const valid=rows.filter(r=>Number.isFinite(r.ratio)&&r.ratio>0);
  const trusted=valid.filter(r=>r.confidence?.tier==='less uncertain'&&(r.locations||[r]).some(eligibleStation));
  const scopedToY=rows.length>0&&rows.every(r=>(r.locations||[r]).every(isY));
  const label=scopedToY?'best non-GF':'best supported';
  const benchmark=trusted.length?Math.max(...trusted.map(r=>r.ratio)):null;
  return rows.map(r=>{
    if(!benchmark||!Number.isFinite(r.ratio)||r.ratio<=0)return {...r,proteinTradeoff:!benchmark?'No supported '+(scopedToY?'non-GF ':'')+'benchmark':null};
    const delta=Math.round(10000/r.ratio-10000/benchmark);
    const uncertain=r.confidence?.tier==='uncertain';
    const suffix=uncertain?' · uncertain':'';
    const isBenchmark=trusted.includes(r)&&r.ratio===benchmark;
    return {...r,proteinTradeoff:isBenchmark?(scopedToY?'Best supported non-GF option':'Best supported efficiency'):delta<0?Math.abs(delta)+' fewer kcal / 100 g protein vs '+label+suffix:delta===0?'Matches '+label+' / 100 g protein'+suffix:'+'+delta+' kcal / 100 g protein vs '+label+suffix};
  });
}
function groupFoods(rows) {
  const groups = new Map();
  for (const r of rows) {
    const o = r.original || r;
    const normalized=r.displayBasis==='100kcal'||r.displayBasis==='100g';
    // Only merge same base recipe and ingredients with essentially equivalent normalized nutrition.
    const key = normalized?JSON.stringify([(r.recipe_portion||'').split('*')[0],r.food.trim().toLowerCase(),r.displayBasis,r.reference,r.severity,r.flags,r.tags,r.ingredients,r.ingredientsChecked,r.proteinScenario?.reason,r.preparation?.reason]):JSON.stringify([r.recipe_portion,r.food.trim().toLowerCase(),r.serving.toLowerCase(),r.grams,o.cal,o.p,o.carb,o.fat,o.umdCal,o.umdP,o.umdCarb,o.umdFat,r.reference,r.severity,r.flags,r.tags,r.ingredients,r.ingredientsChecked,r.proteinScenario?.reason,r.preparation?.reason]);
    let groupKey=key;
    if(normalized){let i=0;while(groups.has(groupKey)&&!['cal','p','carb','fat'].every(k=>r[k]==null?groups.get(groupKey)[k]==null:Number.isFinite(groups.get(groupKey)[k])&&Math.abs(r[k]-groups.get(groupKey)[k])<=0.25)){groupKey=key+'#'+(++i);}}
    const loc = {hall:r.hall,meal:r.meal,station:r.station,serving:r.serving,recipe_portion:r.recipe_portion};
    if (!groups.has(groupKey)) groups.set(groupKey,{...r,locations:[]});
    const g=groups.get(groupKey);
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
  if (/\b(?:pizza|flatbread)\b/i.test(food) && /^1\s*slice\b/i.test(serving) && cal>800) return 'Unusually high calories for one pizza or flatbread slice; verify portion';
  return '';
}
function isPlainPotatoDish(food) {
  return /\bpotato(?:es)?\b/i.test(food) && !/\b(?:roll|bread|chips?|soup|fish|swai|cod|salmon|tilapia|catfish|tuna|chicken|beef|pork|turkey|shrimp|lamb|sausage|stew|casserole|curry|tangine|tagine|pie|salad|hash|beans?|lentils?)\b/i.test(food) && /^(?:(?:fresh|seasoned|roasted|baked|mashed|boiled|steamed|grilled|garlic|herb|red|white|sweet|baby|gold|yukon|russet|fingerling|butter|buttered|diced|sliced|wedges|home|fried|breakfast)\s+)*potato(?:es)?(?:\s+(?:wedges|roasted|mashed|baked|boiled|steamed|with herbs))?$/i.test(food.trim());
}
// Conservative screening thresholds, not measured recipe composition or corrections.
function proteinDensityWarning(food, grams, protein) {
  if (!Number.isFinite(grams) || grams<=0 || !Number.isFinite(protein) || protein<0) return null;
  const n=food.toLowerCase(), density=100*protein/grams;
  // Exclude dried/concentrated products and plant-based meat analogues from meat-specific rules.
  if (/\b(?:jerky|dried|dehydrated|powder|protein isolate|protein concentrate|vegan|vegetarian|plant[- ]based|seitan|meatless|imitation)\b/.test(n)) return null;
  const meat=/\b(?:chicken|turkey|beef|pork|lamb|tilapia|salmon|cod|shrimp|fish|tuna)\b/.test(n);
  if (!meat) return null;
  const mixed=/\b(?:string beans?|green beans?|broccoli|vegetables?|peppers?|onions?|stir[- ]?fry|with|rice|pasta|noodles?|salad|stew|curry|casserole|sandwich|wrap|burrito)\b/.test(n);
  const threshold=mixed?32:36;
  if(density>threshold) return {level:1,message:'Unusually high protein density for '+(mixed?'a mixed meat/vegetable dish':'a cooked meat or seafood dish')+': '+density.toFixed(1)+' g/100 g (screening threshold '+threshold+' g/100 g); verify serving weight and recipe yield. Published values retained.'};
  return null;
}

// Ingredient presence is evidence, not a recipe percentage or measured yield.
function ingredientWarnings(ingredients, grams, p, carb, fat) {
  if(typeof ingredients!=='string'||!ingredients.trim()||!Number.isFinite(grams)||grams<=0)return [];
  const n=ingredients.toLowerCase();
  const density=v=>Number.isFinite(v)?100*v/grams:null;
  const warnings=[];
  const concentrated=/\b(?:jerky|dried|dehydrated|powder|protein isolate|protein concentrate|protein blend|wheat gluten|seitan|textured vegetable protein|textured soy|vital wheat gluten)\b/.test(n);
  const meat=/\b(?:chicken|turkey|beef|pork|lamb|tilapia|salmon|cod|shrimp|fish|tuna)\b/.test(n.replace(/\b(?:chicken|beef|fish|turkey)\s+(?:stock|broth|flavor(?:ing)?|extract|bouillon|sauce)\b/g,''));
  const produce=/\b(?:green beans?|string beans?|broccoli|carrots?|onions?|bell peppers?|zucchini|cabbage|cauliflower|spinach|tomatoes?|potatoes?|rice|noodles?|pasta)\b/.test(n);
  if(meat&&produce&&!concentrated&&density(p)!==null&&density(p)>32)
    warnings.push('Ingredient-based screen: meat plus vegetables or starch with '+density(p).toFixed(1)+' g protein/100 g; unusually high for a mixed dish. Verify yield and serving weight.');
  // Oil is not proof of a large fat quantity. Only screen near-zero fat when oil is a leading ingredient.
  const leading=n.replace(/^\s*ingredients\s*:\s*/,'').split(/[,;]/).slice(0,3);
  const leadingOil=leading.some(x=>/^\s*(?:(?:canola|olive|soybean|vegetable|sunflower|sesame|corn|avocado|peanut|coconut|palm)\s+oil|butter|ghee|shortening)\b/.test(x));
  if(leadingOil&&density(fat)!==null&&density(fat)<0.5)
    warnings.push('Ingredient-based screen: oil or added fat appears early in the ingredient list, but reported fat is under 0.5 g/100 g. Check the label; ingredient quantities are unknown.');
  return warnings;
}

// Conservative food-density screens. A flag is not a measured recipe correction.
function foodDensityWarnings(food, ingredients, grams, cal, fat) {
  if(!Number.isFinite(grams)||grams<=0||!Number.isFinite(cal))return [];
  const n=food.trim().toLowerCase(), ing=ingredients||'', density=100*cal/grams, f=Number.isFinite(fat)?100*fat/grams:null, warnings=[];
  const produce=rawProduceMatch(food);
  if(produce&&rawProduce.indexOf(produce)<17&&!/\b(?:oil|butter|syrup|sugar|dressing|sauce|dried|cooked)\b/i.test(ing)){
    const ref=produce[2], ratio=density/ref;
    if(ratio>1.8||ratio<0.45)warnings.push({level:2,message:'Published fresh fruit energy density differs substantially from USDA raw reference ('+density.toFixed(0)+' vs '+ref+' kcal/100 g); possible serving-weight mismatch.'});
    else if(ratio>1.4||ratio<0.65)warnings.push({level:1,message:'Published fresh fruit energy density differs from USDA raw reference; verify serving weight.'});
  }
  if(/^(?:(?:spicy|seasoned|cooked|steamed|boiled|braised|plain|cuban|mexican|garlic)\s+)*black beans?$/.test(n)&&density<75)
    warnings.push({level:1,message:'Low energy density for cooked black beans ('+density.toFixed(0)+' kcal/100 g; plain boiled beans about 132). Liquid and vegetables may dilute the dish; verify serving weight and recipe yield.'});
  if(/\bsalmon\b/.test(n)&&/\b(?:grilled|roasted|baked|seared|broiled)\b/.test(n)&&!/\b(?:salad|soup|wrap|sandwich|burger|bowl|pasta|vegan|imitation|plant[- ]based)\b/.test(n)&&f!==null&&f<7&&/\b(?:oil|vinaigrette|butter)\b/i.test(ing))
    warnings.push({level:1,message:'Low fat density for cooked salmon with an oil-containing preparation ('+f.toFixed(1)+' g/100 g). Lean salmon species and small dressing amounts may explain this; verify recipe and preparation.'});
  return warnings;
}

// Name-based discovery, independent of cuisine or serving size.
function isProteinDish(food){
  if(/^(?:chopped turkey bacon|turkey bacon chopped)$/i.test(food.trim()))return false;
  const n=food.trim().toLowerCase().replace(/\s+/g,' ');
  // Exclude vegetable-first sides with meat used as flavoring, not meat-first entrees.
  if(/^(?:(?:braised|roasted|steamed|sauteed|sautéed|southern|smothered|fresh|cooked) )*(?:collard greens?|mustard greens?|turnip greens?|kale|cabbage|green beans?|string beans?|spinach|brussels sprouts|broccoli) (?:with|w\/|and) (?:smoked |chopped |diced |crumbled )?(?:turkey|ham|bacon|pork)(?:\b|$)/.test(n))return false;
  if(/\bdip(?:\s*\([^)]*\))?$/.test(n)&&! /\bfrench dip\b/.test(n))return false;
  // Standalone bread, condiments and small topping portions are not protein dishes.
  if(/\b(?:burger buns?|hamburger rolls?|hot dog (?:buns?|rolls?)|tortilla chips?|au jus|stock|broth)\b/.test(n))return false;
  if(/^(?:(?:sliced|diced|chopped|shredded|crumbled)\s+(?:deli\s+)?(?:turkey|ham|bacon|salami|pepperoni)|(?:turkey|ham|bacon|salami|pepperoni)\s+(?:sliced|diced|chopped|shredded|crumbled|bits))$/i.test(n))return false;
  if(/\b(?:green beans?|string beans?|bean sprouts)\b/.test(n)&&!/\b(?:chicken|beef|pork|turkey|tofu|fish|shrimp|salmon)\b/.test(n))return false;
  if(/\b(?:dressing|mayonnaise|aioli|mustard|vinegar|syrup|seasoning|topping|gravy)\s*$/.test(n))return false;
  // Recognize mixed meals and regional aliases without promoting plain cheese toppings or bread.
  const main=/\b(?:chicken|pollo|turkey|beef|pork|lamb|duck|veal|bison|ham|bacon|brisket|salmon|cod|tilapia|catfish|swai|haddock|pollock|trout|flounder|halibut|mahi|fish|tuna|shrimp|prawns?|scallops?|clams?|crab|tofu|tempeh|seitan|eggs?|frittatas?|fritattas?|omelettes?|omelets?|edamame|beans?|lentils?|chickpeas?|garbanzo|pigeon peas|paneer|dal|daal|dahl|chana|rajma|keema|kofta|kebab|kabob|burger|cheeseburger|hamburger|hot dog|meatballs?|salisbury steak|steak|meatloaf|sausage|bratwurst|chorizo|barbacoa|carnitas|al pastor|taco meat|fajitas?|enchiladas?|gyros?|shawarma|cottage cheese|yogurt|skyr|french dip|cuban sandwich|grilled cheese|vegan club sandwich|bolognese)\b/.test(n);
  if(!main)return false;
  if(/^(?:fish|oyster) sauce(?:\s*\([^)]*\))?$/.test(n))return false;
  if(/\byogurt\b/.test(n)&&/\b(?:smoothie|sauce|dressing|dip|parfait)\b/.test(n)&&! /\b(?:chicken|turkey|beef|pork|fish|lentils?|tofu|chickpeas?)\b/.test(n))return false;
  if(/\bsauce\s*$/.test(n)&&! /\b(?:no|without) sauce$/.test(n)&&!/^(?:(?:grilled|roasted|baked|seared|broiled|fried|steamed|blackened|wild|fresh)\s+)*(?:tilapia|salmon|cod|catfish|swai|haddock|pollock|trout|flounder|halibut|fish|chicken|turkey|beef|pork|shrimp|tofu)\b/.test(n)&&!/\b(?:with|in)\b/.test(n))return false;
  return true;
}
// Screen uncertain protein values without inventing a lower gram estimate.
// Food-specific screening only. A surprising value is not proof of a wrong label.
function proactiveNutritionReview(r){
  const n=normalizedFoodName(r.food),ing=r.ingredients||'', reasons=[];
  if(r.reference)return reasons; // existing estimates tracked separately, not re-corrected automatically
  const ratio=r.cal>0?100*r.p/r.cal:0, fat=r.fat, p=r.p;
  const added=/\b(?:oil|butter|ghee|shortening|margarine)\b/i.test(ing);
  const cut=/\b(?:chicken|turkey|pollo)\b/i.test(n)&&/\bthighs?\b/i.test(n+' '+ing);
  const breast=/\b(?:chicken|turkey|pollo)\b/i.test(n)&&/\bbreasts?\b/i.test(n+' '+ing);
  const simple=!/\b(?:sandwich|burger|wrap|pizza|pasta|rice|noodles?|stew|soup|salad|breaded|fried|pot pie|taco|casserole)\b/i.test(n);
  if(simple&&cut&&p>0&&added&&Number.isFinite(fat)&&fat/p<.36)reasons.push('Thigh with listed cooking fat: compare fat/protein ratio to cooked thigh baseline and retained-oil scenarios');
  if(simple&&breast&&ratio>0&&ratio<12)reasons.push('Low breast protein efficiency: investigate marinade, oil, cut and serving basis');
  if(simple&&breast&&ratio>20)reasons.push('Exceptional breast efficiency: verify cooked/raw basis and label');
  if(simple&&/\b(?:shrimp|cod|tilapia|swai|haddock|pollock|flounder|catfish)\b/i.test(n)&&ratio>0&&(ratio>23||ratio<8))reasons.push('White fish or shrimp efficiency outside broad screening range: verify species, sauce and oil');
  if(/\bcatfish\b/i.test(n)&&/\btilapia\b/i.test(ing))reasons.push('Menu species conflicts with listed fish ingredient');
  if(/\b(?:burger|sandwich)\b/i.test(n)&&/\b(?:bun|roll|bread|brioche)\b/i.test(ing)&&r.carb<10)reasons.push('Bread-containing sandwich reports very low carbohydrate: check omitted components');
  if(added&&r.grams>0&&Number.isFinite(fat)&&100*fat/r.grams<2&&/\b(?:potatoes?|dal|daal|lentils?|beans?|peas|roasted|steamed|grilled)\b/i.test(n))reasons.push('Listed added fat but less than 2 g total fat per 100 g: review preparation');
  if(!r.grams&&/\b(?:baked sweet potato|baked potato)\b/i.test(n)&&r.cal>350)reasons.push('Unusually large whole potato energy with unknown serving weight');
  if(simple&&/\b(?:beef|pork|turkey|chicken)\b/i.test(n)&&r.grams>0&&p>0&&100*p/r.grams<10)reasons.push('Low meat protein density: check recipe dilution and portion basis');
  return reasons;
}
function proteinConfidence(r,scenario){
  const n=r.food.toLowerCase(),ing=r.ingredients||'', reasons=[];
  if(!r.ingredientsChecked||!ing)reasons.push('Ingredient list unavailable');
  if(!r.grams)reasons.push('Serving weight unknown');
  // Review exceptional efficiency by food type; these are screening triggers, not nutritional ceilings.
  const efficiency=r.cal>0?100*r.p/r.cal:0;
  if(!r.reference&&/\b(?:sausage|bratwurst|chorizo)\b/.test(n)&&efficiency>14)
    reasons.push('Unusually lean sausage label; exact manufacturer nutrition or formulation not verified');
  if(!r.reference&&(/\b(?:chicken|turkey)\b/.test(n)||/\bpollo\b/.test(n))&&(/\bthighs?\b/.test(n)||/\b(?:chicken|turkey) thigh\b/i.test(ing))&&efficiency>15)
    reasons.push('Unusually high thigh protein efficiency; cut, skin and preparation quantities not verified');
  if(r.severity&&(!r.reference||r.recipePlanningProxy))reasons.push('Published nutrition flagged');
  if(r.recipePlanningProxy)reasons.push('Comparable product or recipe estimate; actual composition unverified');
  if(/^080447\*/.test(r.recipe_portion||'')&&/brown sugar bourbon seasoning/i.test(ing)&&r.carb===0)
    reasons.push('Sugar-containing seasoning listed; zero reported carbohydrate may reflect rounding or small quantity');
  const mixed=/\b(?:chicken|turkey|beef|pork|lamb|fish|salmon|shrimp|tofu)\b/.test(n)&&/\b(?:beans?|broccoli|vegetables?|peppers?|rice|noodles?|pasta|curry|stew|stir[- ]?fry|pan)\b/.test(n);
  if(mixed&&r.grams>0&&100*r.p/r.grams>28)reasons.push('High protein density for a mixed dish; recipe proportions unknown');
  if(!r.reference&&/\b(?:breaded|battered|fried)\b/.test(n)&&r.grams>0&&Number.isFinite(r.fat)&&100*r.fat/r.grams<3)
    reasons.push('Very low fat for breaded or fried preparation; cooking method and oil retention unverified');
  if(!r.reference&&/\b(?:salmon|trout)\b/.test(n)&&efficiency>15)
    reasons.push('Unusually high protein efficiency for oily fish; species and portion basis unverified');
  const prep=proteinPreparation(r);
  if(prep)reasons.push(prep.reason);
  // Minor rounding and explicit usable estimates must not override efficiency ordering.
  const usableEstimate=Boolean(r.reference&&[r.cal,r.p,r.carb,r.fat].every(Number.isFinite)&&r.cal>0&&r.p>0);
  const material=reasons.filter(x=>x!=='Serving weight unknown'&&!x.startsWith('Sugar-containing seasoning listed')&&!(prep&&x===prep.reason&&(scenario||prep.kind==='lowFat'))&&!(usableEstimate&&['Comparable product or recipe estimate; actual composition unverified','Published nutrition flagged'].includes(x))&&!(x==='Published nutrition flagged'&&r.severity===1&&/^Calorie\/macro discrepancy \(fiber or rounding may explain\)$/.test(r.flags||'')));
  const caution=material.length>0;
  return {tier:caution?'uncertain':'less uncertain',reasons, label:caution?'Backup option — material uncertainty':usableEstimate||scenario?'Estimated macros — ranked by estimated efficiency':reasons.length?'Eligible — minor uncertainty noted':'Eligible option — rank by protein efficiency'};
}
// Default food-level filter for salad-bar components, not whole stations.
// Identify made-to-order components by explicit name, station, or matching recipe ID.
// Director's stated weekday breakfast extension ends at 14:00 Eastern.
// Identify timing notes only; never filter published lunch entries.
function lateBreakfast(r,date,minute){
  if(!/^(?:South Campus|Yahentamitsi Dining Hall)$/i.test(r.hall)||r.meal!=='Lunch'||!/^breakfast$/i.test(r.station.trim())||minute<840)return false;
  const weekday=new Date(date+'T12:00:00Z').getUTCDay();
  return weekday>=1&&weekday<=5;
}
function grillComponent(r,componentIds){
  return /\bmongolian grill\b/i.test(r.food)||/mongolian grill\s+(?:made to ord(?:er)?|build your own)/i.test(r.station)||(/^woks$/i.test(r.station.trim())&&(componentIds.has(r.recipe_portion)||/^(?:tofu|edamame)$/i.test(r.food.trim())));
}
function saladTuna(r){return /^salad bar$/i.test(r.station.trim())&&/^(?:plain )?tuna$/i.test(r.food.trim());}
function saladComponent(r){
  if(!/^salad bar$/i.test(r.station.trim()))return false;
  const n=r.food.trim().toLowerCase();
  if(isProteinDish(n)||/^(?:fried tofu|tofu|eggs?|hard boiled eggs?|plain tuna|chicken strips|black beans|red beans|garbanzo beans|edamame|cottage cheese|(?:\w+ )?yogurt(?: plain)?|hummus|chipotle hummus)$/i.test(n))return false;
  if(rawProduceMatch(n))return rawProduce.indexOf(rawProduceMatch(n))>=17;
  return /\b(?:dressing|vinaigrette|vinegar|croutons?|bacon bits|shredded cheese|parmesan cheese|chow mein noodles|cubed bread|fried shallot|crispy garlic chips|oyster crackers|pumpkin seeds|sunflower seeds|sliced black olives|sliced lemons|spring mix|lettuce|romaine|chopped kale|shredded carrots|shredded cheddar|shredded jack|ham sliced|turkey sliced)\b/i.test(n)||/^(?:olive oil|ff italian|italian creamy|beets|artichoke hearts|kimchi)$/i.test(n);
}
// Persistent reviewed classifications, versioned by recipe ID and ingredient/name fingerprint.
// Decisions expire on recipe composition changes; they never override nutrition quality checks.
const reviewedProteinRecipes=[
  {
    "id": "135276",
    "fingerprint": "77b36230",
    "decision": "exclude",
    "reason": "Standalone dip",
    "food": "Tomato Bacon Cream Cheese Dip"
  },
  {
    "id": "050029",
    "fingerprint": "c9861bff",
    "decision": "include",
    "reason": "Reviewed protein dish; nutrition checks still apply",
    "food": "Salisbury Steak"
  },
  {
    "id": "090039",
    "fingerprint": "74c15715",
    "decision": "review",
    "reason": "Named pollock absent from ingredient list",
    "food": "Coconut Tumeric Pollock With Spinach Tomato Sauce"
  },
  {
    "id": "150304",
    "fingerprint": "a3eb9ced",
    "decision": "exclude",
    "reason": "Vegetable side with turkey seasoning",
    "food": "Collard Green with Smoked Turkey"
  },
  {
    "id": "050164",
    "fingerprint": "e965d705",
    "decision": "include",
    "reason": "Reviewed protein dish; nutrition checks still apply",
    "food": "Meatball no sauce"
  },
  {
    "id": "126782",
    "fingerprint": "b70e7f0b",
    "decision": "include",
    "reason": "Reviewed protein dish; nutrition checks still apply",
    "food": "Western Fritatta"
  }
];
function proteinRecipeFingerprint(r){
  const v=JSON.stringify([String(r.food||'').trim().toLowerCase(),String(r.ingredients||'').trim().toLowerCase().replace(/\s+/g,' ')]);
  let h=2166136261;for(let i=0;i<v.length;i++)h=Math.imul(h^v.charCodeAt(i),16777619);return (h>>>0).toString(16);
}
function classifyProteinRecipe(r){
  const id=String(r.recipe_portion||'').split('*')[0], ing=r.ingredients||'', n=r.food||'';
  const reviewed=ing&&reviewedProteinRecipes.find(x=>x.id===id&&x.fingerprint===proteinRecipeFingerprint(r));
  if(reviewed)return {decision:reviewed.decision,reason:reviewed.reason,source:'reviewed recipe'};
  // Resolve clear ingredient-supported naming ambiguities without fabricating macros.
  if(/^spanish style jacob trout beans$/i.test(n)&&/cranberry beans/i.test(ing))return {decision:'include',reason:'Jacob trout is the bean name here; cranberry beans listed',source:'ingredient screening'};
  if(/\byogurt\b/i.test(n)&&/coconutmilk|coconut cream/i.test(ing)&&! /\b(?:soy protein|pea protein|milk protein|whey protein)\b/i.test(ing)&&r.p===0)return {decision:'exclude',reason:'Coconut yogurt with zero published protein',source:'ingredient screening'};
  if(/^roasted corn[, ]+black beans and tomatoes$/i.test(n)&&/^whole kernel corn/i.test(ing))return {decision:'exclude',reason:'Corn-first vegetable side, not a primary protein',source:'ingredient screening'};
  if(/^polish turkey sausage & peppers$/i.test(n)&&r.ingredientsChecked&&ing&&!/\b(?:turkey|sausage)\b/i.test(ing))return {decision:'review',reason:'Named sausage missing from ingredient label',source:'ingredient screening'};
  if(!isProteinDish(n))return {decision:'exclude',reason:'Not a recognized protein dish',source:'name rules'};
  // A named fish with no fish evidence may actually be its accompanying sauce.
  const fish=/\b(?:pollock|tilapia|salmon|cod|swai|haddock|halibut|catfish|flounder|trout|mahi|tuna)\b/i;
  if(r.ingredientsChecked&&ing&&fish.test(n)&&! /\b(?:pollock|tilapia|salmon|cod|swai|haddock|halibut|catfish|flounder|trout|mahi|tuna|fish|surimi)\b/i.test(ing))return {decision:'review',reason:'Named fish missing from ingredient label; verify recipe',source:'ingredient screening'};
  return {decision:'include',reason:'Recognized protein dish',source:'name rules'};
}
function proteinRankBlock(r,minimum,basis){
  if(/\bedamame\b/i.test(r.food)&&!/\b(?:chicken|turkey|beef|pork|fish|salmon|shrimp|tofu|tempeh|seitan)\b/i.test(r.food))return 'Excluded by preference';
  if(/^(?:(?:scrambled|plain|cooked|liquid|pasteurized) )*egg whites?(?: scrambled)?$/i.test(r.food.trim().replace(/\s+/g,' ')))return 'Excluded by preference';
  const classification=classifyProteinRecipe(r);
  if(classification.decision!=='include')return classification.reason;
  if(!Number.isFinite(r.cal)||r.cal<=0||!Number.isFinite(r.p)||r.p<=0||!Number.isFinite(r.ratio))return 'Missing or unusable calories/protein';
  if(!r.reference&&(r.severity===2||r.severity&&/high protein|protein density|protein efficiency|missing/i.test(r.flags||'')))return 'Nutrition needs verification';
  if(basis==='100g'&&!r.grams)return 'Serving weight unknown; switch to per serving';
  if(minimum>0&&r.grams>0&&100*r.p/r.grams<minimum)return 'Below optional protein-density minimum';
  return '';
}

// Explicit sensitivity scenario, not a claim that published oil is missing.
// Evidence-first planning. No inferred oil quantities in the default mode.
// Missing listed frying fat is a preparation warning, not proof of omitted calories.
function fryingOilWarning(r){
  const n=r.food||'', ing=r.ingredients||'';
  if(!/\b(?:fried|deep[- ]fried|deep[- ]fry)\b/i.test(n)||/\b(?:air[- ]fried|oven[- ]fried)\b/i.test(n)||!ing.trim())return null;
  if(/\b(?:oil|butter|ghee|shortening|margarine|lard|tallow)\b/i.test(ing))return null;
  return 'Fried dish: no cooking oil or frying fat listed. Actual oil absorption and whether it is included in published nutrition are unknown; calories and fat may be understated.';
}
function proteinPreparation(r){
  if(r.reference||!isProteinDish(r.food))return null;
  const n=r.food.toLowerCase(),ing=r.ingredients||'';
  if(/\b(?:yogurt|cottage cheese|hard boiled|plain tuna)\b/.test(n))return null;
  const prepared=/\b(?:grilled|grill|roasted|roast|fried|stir[- ]?fry|saut[eé]ed|pan|seared|broiled|curry|tikka|tandoori|pollo|shawarma|marinated|teriyaki)\b/.test(n);
  const oil=/\b(?:oil|butter|ghee|shortening|margarine)\b/i.test(ing);
  const meat=/\b(?:chicken|pollo|turkey|beef|pork|lamb|salmon|tilapia|cod|catfish|fish|shrimp|tofu|tempeh|paneer)\b/.test(n);
  if(!meat)return null;
  const frying=fryingOilWarning(r);
  if(frying)return {kind:'fryingUnknown',reason:frying};
  if(/mongolian grill/i.test(n)&&ing&&!oil&&!/\b(?:sauce|marinade)\b/i.test(ing))return {kind:'component',reason:'Ingredient label appears to describe a protein component, not the final cooked meal. Added oil and sauces are separate and unknown.'};
  if(!ing&&prepared)return {kind:'unknown',reason:'Preparation ingredients unavailable. No automatic oil correction; final macros uncertain.'};
  if(/^080871\*/.test(r.recipe_portion||'')&&/^filipino grilled barbecue chicken$/i.test(n)&&/chicken thigh boneless skinless/i.test(ing)&&/extra virgin olive oil/i.test(ing))return {kind:'lowFat',trackingExtraFatPer100g:3,reason:'South Campus serving observation (2026-12-08): visible oily liquid on plate; may include rendered chicken fat or marinade. UMD lists skinless boneless thighs and olive oil. Retained fat and whether it is already included in the label are unknown. Published macros retained. For tracking, an optional +27 kcal and +3 g fat per 100 g allowance is a scenario, not a verified correction or upper bound.'};
  if(oil&&Number.isFinite(r.fat)&&r.grams>0&&100*r.fat/r.grams<7)return {kind:'lowFat',reason:'Cooking fat is listed and reported total fat is low. Ingredient quantities, meat species/cut and oil retention are unknown; no verified correction.'};
  return null;
}
function proteinTrackingNote(r){
  const extra=r.preparation?.trackingExtraFatPer100g, original=r.original||r;
  if(!extra||!(original.grams>0)||!Number.isFinite(original.cal)||!Number.isFinite(original.fat))return '';
  const c=100*original.cal/original.grams+9*extra, f=100*original.fat/original.grams+extra;
  return 'Optional tracking allowance: '+Math.round(c)+' kcal and '+f.toFixed(1)+' g fat / 100 g; '+Math.round(original.cal+9*extra*original.grams/100)+' kcal per published serving. Assumes +'+extra+' g fat / 100 g; not a measured value or upper bound. Do not add again to oil stress-test macros.';
}
function proteinOilScenario(r,plan='conservative'){
  const prep=proteinPreparation(r);
  if(plan!=='stress'||!prep||['unknown','fryingUnknown'].includes(prep.kind)||!Number.isFinite(r.fat)||!Number.isFinite(r.cal)||!Number.isFinite(r.p))return null;
  // Component: hypothetical added oil. Prepared dish: stress-test a total fat floor,
  // not an assertion that its label is missing all of the listed oil.
  if(!r.grams)return null;
  const extraFat=prep.kind==='component'?5*r.grams/100:Math.max(0,8*r.grams/100-r.fat);
  if(extraFat<=0)return null;
  return {extraFat,extraCal:9*extraFat,reason:prep.reason+' '+(prep.kind==='component'?'Scenario adds 5 g oil per 100 g component.':'Scenario tests 8 g total fat per 100 g, holding other macros fixed.')+' Assumed sensitivity scenario, not a measured recipe estimate or upper bound.'};
}
// Advice and conditional estimates are separate from UMD values and ranking.
function nutritionDisplayStatus(r){
  if(r.reference)return r.recipePlanningProxy?'Rough recipe estimate — track cautiously':'';
  if(r.severity===2)return 'Do not use listed macros';
  if(r.proteinScenario||r.oilScenario)return 'Use assumed macros — approximate';
  if(r.confidence?.tier==='uncertain')return 'Macros uncertain — prefer a better-supported option';
  if(r.severity===1)return 'Published nutrition has a discrepancy — see details';
  if([r.cal,r.p,r.carb,r.fat].some(v=>!Number.isFinite(v)))return 'Nutrition incomplete — avoid precise tracking';
  return '';
}
function qualityAdvice(r) {
  if(r.reference)return r.recipePlanningProxy?'Use the displayed rough recipe estimate only for approximate tracking; actual preparation is unknown.':'Use the displayed reference macros for approximate tracking instead of the flagged UMD label. The flag concerns nutrition data, not whether the food is safe to eat.';
  if(r.severity===2)return 'Do not rely on the published macros for tracking. This is a nutrition data warning, not a food safety warning.';
  const f=r.flags||'', advice=[];
  if(/high protein|protein density|protein efficiency/i.test(f))advice.push('Do not count on the full published protein amount; use a better-supported estimate or another protein source.');
  if(/low energy|low calories|zero calories|reported fat is under|low fat density/i.test(f))advice.push('Calories or fat may be understated. Allow for preparation oil and avoid relying on the low value.');
  if(/serving weight|portion|yield|macros exceed/i.test(f))advice.push('Verify the serving size; weighing your portion alone cannot fix an incorrect recipe yield.');
  if(/missing or not yet collected/i.test(f))advice.push('Nutrition is incomplete; avoid precise tracking until the label is available.');
  if(/calorie\/macro discrepancy/i.test(f))advice.push('Check the official label; fiber and rounding may explain small discrepancies, but large differences warrant caution.');
  return advice.length?advice.join(' '):'Check the official label and treat the published numbers as uncertain.';
}
function conditionalMacroRange(r,basis) {
  if(!r.severity||!r.grams||!r.ingredients)return null;
  // A narrow pilot: chicken/green-bean stir fry. Explicit scenarios, not a confidence interval.
  if(!/^(?:string bean chicken|green bean chicken|chicken with (?:string|green) beans)$/i.test(r.food.trim()))return null;
  const n=r.ingredients.toLowerCase();
  if(!/\bchicken\b/.test(n)||!/\b(?:string|green)s? beans?\b/.test(n)||/\b(?:protein isolate|protein concentrate|dried chicken|breaded chicken|coconut milk|cream|peanut butter)\b/.test(n))return null;
  if(!/\b(?:oil|sauce)\b/.test(n))return null;
  const refs=[{cal:165,p:31.02,c:0,f:3.57},{cal:179,p:24.76,c:0,f:8.2}];
  const beans={cal:35,p:1.89,c:7.88,f:0.28};
  const samples=[];
  // Assumed cooked mass fractions: chicken 50–85%, added oil 0–10%,
  // added sugar/starch solids 0–5%; remaining mass approximated by cooked beans.
  for(const chicken of refs)for(const m of [.5,.85])for(const oil of [0,.10])for(const solids of [0,.05]){
    if(m+oil+solids>1)continue;
    const veg=1-m-oil-solids;
    samples.push({cal:m*chicken.cal+veg*beans.cal+900*oil+400*solids,p:m*chicken.p+veg*beans.p,c:veg*beans.c+100*solids,f:m*chicken.f+veg*beans.f+100*oil});
  }
  const factor=r.displayBasis==='100g'?1:r.grams/100;
  const ranges=Object.fromEntries(['cal','p','c','f'].map(k=>[k,[Math.floor(Math.min(...samples.map(x=>x[k]))*factor),Math.ceil(Math.max(...samples.map(x=>x[k]))*factor)]]));
  const fmt=k=>ranges[k].join('–');
  return {summary:fmt('cal')+' kcal · '+fmt('p')+' g protein · '+fmt('c')+' g carbs · '+fmt('f')+' g fat ('+(basis==='100g'?'per 100 g':'per published serving')+')',assumptions:'Illustrative low-confidence scenario, not a verified correction or guaranteed range. Assumes 50–85% cooked chicken breast/thigh, 0–10% added oil, 0–5% sugar/starch solids, remainder approximated by cooked green beans. Actual ingredient proportions, sauce and yield are unknown; values may fall outside this range. Nutrient endpoints need not occur together.',sources:[['USDA roasted chicken breast','https://fdc.nal.usda.gov/food-details/171477/nutrients'],['USDA roasted chicken thigh','https://fdc.nal.usda.gov/food-details/172388/nutrients'],['USDA cooked green beans','https://fdc.nal.usda.gov/food-details/169141/nutrients']]};
}
function appendQualityGuidance(parent,r,basis){
  if(!r.severity)return;
  const block=document.createElement('div');block.className='quality-guidance';
  const title=document.createElement('strong');title.textContent='What to do';block.append(title);
  const advice=document.createElement('p');advice.textContent=qualityAdvice(r);block.append(advice);
  const estimate=conditionalMacroRange(r.original||r,basis);
  const label=document.createElement('strong');label.textContent=estimate?'Illustrative macro range (low confidence)':'Alternative estimate';block.append(label);
  const body=document.createElement('p');body.textContent=estimate?estimate.summary:r.reference?'A labeled reference estimate is available; it is not a measured recipe range.':!r.ingredients?'Not available: official ingredient list has not been collected or is missing.':'Not available: no sufficiently matched reference model or ingredient quantities.';block.append(body);
  if(estimate){const note=document.createElement('p');note.textContent=estimate.assumptions;block.append(note);for(const [name,url] of estimate.sources){const a=document.createElement('a');a.textContent=name;a.href=url;a.target='_blank';a.rel='noopener noreferrer';block.append(a,document.createTextNode(' '));}}
  parent.append(block);
}

function normalizeSnapshot(snapshot){
  const rows=[];
  // Curated USDA SR Legacy reference values per 100 g. Exact names only.
  const references=[{match:/^(?:(?:sliced|pickled|canned) )?jalape[nñ]os?(?: peppers?)?$/i,cal:27,p:0.92,carb:4.74,fat:0.94,source:"USDA FDC 170080 — canned jalapeños, solids and liquids (approximate match)",url:"https://fdc.nal.usda.gov/food-details/170080/nutrients",eligible:r=>r.cal===0||r.ratio>8},{match:/^(fresh )?steamed broccoli$/i,cal:35,p:2.38,carb:7.18,fat:0.41,source:'USDA FDC 169967 — broccoli, boiled, drained, without salt',url:'https://fdc.nal.usda.gov/food-details/169967/nutrients'}];
  function applyReference(r){
    const raw=applyRawProduce(r);if(raw)return raw;
    // Manufacturer-matched base product, finished breading/cooking scenario (not verified).
    const recipe=(r.recipe_portion||'').split('*')[0], ing=r.ingredients||'';
    // Compare listed fat to the cut-specific baseline even when the piece weight is unknown.
    // Protein-implied meat weight is a planning assumption, not a measured serving weight.
    if(recipe==='126719'&&/^grilled blackened chicken thigh$/i.test(r.food.trim())&&/chicken thigh boneless skinless/i.test(ing)&&/shortening/i.test(ing)&&[r.cal,r.p,r.carb,r.fat].every(Number.isFinite)&&r.p>0){
      const meatGrams=r.p/24.76*100,baselineFat=meatGrams*8.15/100;
      const fat=Math.max(r.fat,baselineFat+meatGrams*3/100);
      if(fat>r.fat){
        const cal=r.cal+9*(fat-r.fat);
        return {...r,cal,fat,ratio:100*r.p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Conditional cooking-fat scenario: USDA cooked skinless thigh (24.76 g protein and 8.15 g fat per 100 g); infer meat quantity from listed protein and allow 3 g retained shortening per 100 g inferred meat. Preserve published protein and carbohydrate. Actual cut composition and oil retention unknown; no measured serving weight implied.',referenceUrl:'https://fdc.nal.usda.gov/food-details/172388/nutrients',recipePlanningProxy:true};
      }
    }

    // A whole sweet potato has no verified serving weight; use a clearly labeled reference-sized portion.
    if(recipe==='150358'&&/^baked sweet potato$/i.test(r.food.trim())&&/sweet potato/i.test(ing)&&/shortening/i.test(ing)&&!r.grams&&r.cal>350){
      const grams=180, [cal,p,carb,fat]=[114.3,1.95,20.09,3.15].map(v=>v*grams/100);
      return {...r,grams,weightEstimated:true,serving:r.serving+' (estimated 180 g)',cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,umdServing:r.serving,reference:'Planning estimate per 100 g finished food: 97% baked sweet potato (90 kcal, 2.01 g protein, 20.71 g carbohydrate, 0.15 g fat per 100 g) and 3% retained shortening. One 180 g portion is illustrative only; actual potato weight and oil unknown.',referenceUrl:'https://fdc.nal.usda.gov/',recipePlanningProxy:true};
    }
    if(recipe==='150306'&&/^fresh steamed green beans$/i.test(r.food.trim())&&/green beans/i.test(ing)&&!/\b(?:oil|butter|shortening|margarine|ghee)\b/i.test(ing)&&r.grams>0){
      const [cal,p,carb,fat]=[35,1.89,7.88,.28].map(v=>v*r.grams/100);
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Generic USDA cooked green beans, drained, without added fat; ingredients list beans, salt and pepper.',referenceUrl:'https://fdc.nal.usda.gov/food-details/169141/nutrients'};
    }
    if(recipe==='090110'&&/sundried tomato pesto baked catfish/i.test(r.food)&&/tilapia fish/i.test(ing)&&/tomato pesto/i.test(ing)&&r.grams>0){
      const [cal,p,carb,fat]=[.9*128+.07*250+.03*900,.9*26.2+.07*3,.07*12,.9*2.65+.07*21+3].map(v=>v*r.grams/100);
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Species discrepancy: menu says catfish; ingredient list says tilapia. Conditional estimate assumes 90% cooked tilapia, 7% tomato pesto and 3% retained oil by finished weight. Fish species and quantities unverified; confirm ingredients and allergens with dining staff.',referenceUrl:'https://fdc.nal.usda.gov/',recipePlanningProxy:true};
    }
    if(recipe==='151294'&&/^moong dal tadka$/i.test(r.food.trim())&&/lentils/i.test(ing)&&/butter/i.test(ing)&&r.grams>0&&Number.isFinite(r.fat)&&r.fat*100/r.grams<3){
      const fat=3*r.grams/100,cal=r.cal+9*(fat-r.fat);
      return {...r,cal,fat,ratio:100*r.p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Planning scenario: 3 g total fat per 100 g finished dal; listed butter quantity unknown.',recipePlanningProxy:true};
    }

    // Single-ingredient produce: use generic composition rather than rounding away trace fat.
    if(recipe==='150940'&&/^green peas$/i.test(r.food.trim())&&/^green peas\s*\(peas\)\s*$/i.test(ing.trim())&&r.grams>0){
      const [cal,p,carb,fat]=[105,5.15,14.26,3.27].map(v=>v*r.grams/100);
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Planning estimate: USDA plain cooked peas (78 kcal, 5.15 g protein, 14.26 g carbs, 0.27 g fat per 100 g) plus 3 g oil per 100 g peas. User observed glossy peas at Yahentamitsi; oil is not confirmed and gloss may be water.',referenceUrl:'https://fdc.nal.usda.gov/food-details/170017/nutrients',recipePlanningProxy:true};
    }
    if(recipe==='080447'&&/brown sugar bourbon chicken legs/i.test(r.food)&&/brown sugar bourbon seasoning/i.test(ing)&&r.carb===0&&/^1\s*(?:ea|each)$/i.test(r.serving.trim())){
      const carb=2,cal=r.cal+8;
      return {...r,cal,carb,ratio:100*r.p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Planning estimate: 2 g retained seasoning carbohydrate per leg, adding 8 kcal; actual seasoning quantity unknown.',recipePlanningProxy:true};
    }
    // Explicit oil allowance for unusually low-fat potato sides, not a measured correction.
    if(['141123','141111','141170','100391','141134'].includes(recipe)&&/potato/i.test(r.food)&&/shortening/i.test(ing)&&r.grams>0&&Number.isFinite(r.fat)&&r.fat*100/r.grams<3){
      const fat=Math.max(r.fat,3*r.grams/100),cal=r.cal+9*(fat-r.fat);
      return {...r,cal,fat,ratio:100*r.p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Planning scenario: 3 g total fat per 100 g finished potatoes; actual retained shortening unknown.',recipePlanningProxy:true};
    }

    // Preserve published macros but reconcile energy for this inconsistent label.
    // The ingredient list says plain nonfat yogurt; vanilla/sugar content is unverified.
    if(recipe==='903343'&&/^vanilla greek yogurt$/i.test(r.food.trim())&&/greek plain yogurt/i.test(ing)&&[r.cal,r.p,r.carb,r.fat].every(Number.isFinite)&&4*r.p+4*r.carb+9*r.fat>r.cal*1.08){
      const cal=4*r.p+4*r.carb+9*r.fat;
      return {...r,cal,ratio:100*r.p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,umdServing:r.serving,reference:'Macro-derived energy estimate (4 kcal/g protein and carbohydrate, 9 kcal/g fat); published ingredient list describes plain nonfat Greek yogurt, not vanilla. Actual formulation and energy unverified.',referenceUrl:'https://www.fda.gov/food/nutrition-facts-label/calories-nutrition-facts-label',recipePlanningProxy:true};
    }

    // Closely comparable foodservice product; actual UMD supplier and link size unconfirmed.
    if(['060035','080077'].includes(recipe)&&/^turkey (?:breakfast )?sausage link$/i.test(r.food.trim())&&/country turkey sausage link/i.test(ing)&&r.ratio>14&&/^1\s*each$/i.test(r.serving.trim())){
      const grams=r.grams||29,scale=grams/29,cal=60*scale,p=6*scale,carb=0,fat=4*scale;
      return {...r,grams,weightEstimated:!r.grams,serving:r.serving+(r.grams?'':' (estimated 29 g)'),cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,umdServing:r.serving,reference:'Comparable Jennie-O Country Recipe Turkey Sausage Link SKU 614003: 60 kcal, 6 g protein, 0 g carbs, 4 g fat per 29 g link. UMD supplier and portion weight unconfirmed; estimate, not exact match.',referenceUrl:'https://www.cashwa.com/ProductImages/pdfs/7296.PDF',recipePlanningProxy:true};
    }
    if(['126659','080287'].includes(recipe)&&/^grilled (?:chicken ter(?:i|y)aki thigh|teriyaki chicken)$/i.test(r.food.trim())&&/chicken thigh boneless skinless/i.test(ing)&&/sesame seed oil/i.test(ing)&&r.ratio>15){
      const grams=r.grams||80,scale=grams/100;
      // Finished dish scenario: 95% cooked skinless thigh, 3% retained oil, 2% sugar/carbohydrate equivalent.
      const cal=(.95*179+27+8)*scale,p=.95*24.76*scale,carb=2*scale,fat=(.95*8.2+3)*scale;
      return {...r,grams,weightEstimated:!r.grams,serving:r.serving+(r.grams?'':' (estimated 80 g)'),cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,umdServing:r.serving,reference:'Generic cooked skinless thigh (179 kcal, 24.76 g protein, 8.2 g fat per 100 g); illustrative finished dish assumes 95% thigh, 3% retained sesame oil, 2% carbohydrate equivalent from marinade. Estimated 80 g piece if weight unknown; actual recipe yield and oil retention unverified.',referenceUrl:'https://www.nationalchickencouncil.org/policy/nutrition-health/',recipePlanningProxy:true};
    }
    // Selectable meat-only portion, not a correction to the mixed recipe.
    if(recipe==='080464' && /^fajitas marinated chicken thigh$/i.test(r.food.trim()) && r.grams>0 && /chicken thigh boneless skinless/i.test(ing) && /green peppers/i.test(ing) && /onions/i.test(ing) && /olive blend shortening/i.test(ing)){
      const scale=r.grams/100,cal=215*scale,p=24.76*scale,carb=0,fat=12.2*scale;
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,umdServing:r.serving,serving:r.serving+' (meat-only estimate)',reference:'Selected cooked boneless skinless chicken thigh only, excluding peppers and onions; generic cooked reference 179 kcal, 24.76 g protein, 8.2 g fat per 100 g meat plus assumed 4 g retained oil (+36 kcal) per 100 g meat for conservative tracking. Actual oil retention unknown; not a verified upper bound or mixed-recipe correction.',referenceUrl:'https://fdc.nal.usda.gov/',recipePlanningProxy:true};
    }
    if(recipe==='100340' && /^vegan breaded chicken strips$/i.test(r.food.trim()) && r.grams>0 && r.p!==null && 100*r.p/r.grams>27 && /soy protein isolate/i.test(ing) && /vital wheat gluten/i.test(ing) && /panko/i.test(ing)){
      const scale=r.grams/(4*28.349523125);
      const cal=200*scale,p=22*scale,carb=19*scale,fat=4*scale;
      return {...r,cal,p,carb,fat,ratio:100*p/cal,severity:Math.max(1,r.severity),quality:r.severity===2?'Likely erroneous':'Questionable',flags:[r.flags,'High published protein density relative to manufacturer-matched unbreaded strips; cooked yield unknown'].filter(Boolean).join('; '),umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Gardein foodservice SKU 7426700010 base product (110 kcal, 20 g protein per manufacturer serving); illustrative finished breaded product assumption of 200 kcal, 22 g protein, 19 g carbs and 4 g fat per 4 oz. Actual breading and cooked yield unknown.',referenceUrl:'https://gardein.conagrafoodservice.com/chickn/gardein-chickn-strips-160-oz',recipePlanningProxy:true};
    }
    if(recipe==='060185' && /^turkey bacon chopped$/i.test(r.food.trim()) && r.grams>0 && r.cal!==null && 100*r.cal/r.grams<30 && /turkey bacon/i.test(ing)){
      const scale=r.grams/100,cal=368*scale,p=29.5*scale,carb=4.2*scale,fat=25.9*scale;
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'USDA SR Legacy turkey bacon, microwaved (FDC 171639); generic cooked reference, actual brand and cooking yield unknown.',referenceUrl:'https://fdc.nal.usda.gov/food-details/171639/nutrients'};
    }
    // Explicit ingredient-weight scenarios, not measured recipes. Only replace impossible
    // labels for the exact recipe ID/name and matching ingredients; retain published values.
    // Low-density taco meat label is plausible if heavily diluted; offer a conditional planning estimate only.
    if(recipe==='050146'&&/^beef taco meat$/i.test(r.food.trim())&&/ground beef/i.test(ing)&&/tomato puree/i.test(ing)&&r.grams>0&&r.p*100/r.grams<10){
      const [cal,p,carb,fat]=[.65*254+.35*35,.65*26+.35*1,.35*7,.65*17+.35*.2].map(v=>v*r.grams/100);
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Conditional planning estimate: 65% cooked ground beef (generic 80/20 proxy), 35% tomato and vegetable mixture. Actual beef fraction and fat content unknown; UMD label may be correct if heavily diluted. Beef provides heme iron; amount not verified.',referenceUrl:'https://fdc.nal.usda.gov/',recipePlanningProxy:true};
    }
    // Conditional preparation scenarios, not verified replacements for plausible published labels.
    const fishPlanningModels=[
      {id:'904818',name:/^masala baked fish$/i,requires:[/swai/i,/shortening/i],parts:[[.85,109,22,0,2.3],[.10,900,0,0,100],[.05,35,1,7,.2]],note:'85% baked swai, 10% retained oil, 5% vegetable seasoning; actual oil retention unknown'},
      {id:'090237',name:/^shrimp pad thai noodl(?:r|e|es)$/i,requires:[/shrimp/i,/canola oil/i,/pad thai noodles/i],parts:[[1,147,6.8,15.1,6.8]],note:'Generic seafood pad Thai comparison, not measured UMD recipe; actual oil and noodle proportions unknown'}
    ];
    const fishModel=fishPlanningModels.find(x=>x.id===(r.recipe_portion||'').split('*')[0]&&x.name.test(r.food.trim())&&x.requires.every(re=>re.test(r.ingredients||'')));
    if(fishModel&&r.grams>0&&r.fat*100/r.grams>15){
      const totals=[0,0,0,0];for(const [weight,...nutrients] of fishModel.parts)nutrients.forEach((v,i)=>totals[i]+=weight*v);
      const [cal,p,carb,fat]=totals.map(v=>v*r.grams/100);
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Conditional planning estimate: '+fishModel.note+'. Published values remain possible if heavily oiled; do not treat this as verified nutrition.',referenceUrl:'https://fdc.nal.usda.gov/',recipePlanningProxy:true};
    }
    // Full sandwich scenario: listed carbohydrate is inconsistent with a normal brioche bun.
    if(recipe==='126901'&&/^texmex turkey burgers/i.test(r.food.trim())&&/brioche roll/i.test(ing)&&/ground turkey/i.test(ing)&&/chipotle/i.test(ing)&&/pepper jack/i.test(ing)&&r.carb<10&&r.cal<250&&/^(?:1\s*(?:each|ea))$/i.test(r.serving.trim())){
      const parts=[[85,213,27.1,0,11],[55,310,9,50,8],[15,680,1,1,75],[15,370,23,1,30],[20,160,2,8.5,14.7],[3,900,0,0,100]];
      const totals=[0,0,0,0];for(const [weight,...nutrients] of parts)nutrients.forEach((v,i)=>totals[i]+=weight*v/100);
      const [cal,p,carb,fat]=totals;
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Full-burger planning scenario: 85 g cooked 93% lean turkey, 55 g brioche bun, 15 g chipotle mayo, 15 g pepper jack, 20 g avocado and 3 g retained cooking fat. Generic composition values; actual portions and turkey leanness unknown. Published label may omit components.',referenceUrl:'https://fdc.nal.usda.gov/',recipePlanningProxy:true};
    }
    // Preserve protein and carbohydrate from the label; test typical thigh fat relative to protein.
    if(recipe==='080629'&&/^honey-lacquered tso.s chicken$/i.test(r.food.trim())&&/chicken thigh boneless skinless/i.test(ing)&&/general tso/i.test(ing)&&r.p>0&&r.fat<r.p*0.25){
      const fat=Math.max(r.fat,r.p*8.15/24.76),cal=Math.max(r.cal,4*r.p+4*r.carb+9*fat);
      return {...r,cal,fat,ratio:100*r.p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Conservative thigh-fat scenario using USDA cooked skinless thigh (FDC 172388): 8.15 g fat per 24.76 g protein. Retains published protein and carbohydrate; no assumed frying oil. Actual trimming and preparation unknown.',referenceUrl:'https://fdc.nal.usda.gov/food-details/172388/nutrients',recipePlanningProxy:true};
    }
    const recipes=[
      {id:'090490',name:/^asian chili garlic shrimp$/i,requires:[/shrimp/i,/sesame seed oil/i,/canola oil/i],parts:[[.85,99,24,0.2,0.3],[.08,900,0,0,100],[.07,100,2,23,0]],note:'85% cooked shrimp, 8% retained oil, 7% sweet chili sauce proxy'},
      {id:'150088',name:/^spicy garlic edamame$/i,requires:[/edamame/i,/sesame seed oil/i],parts:[[.90,121,11.9,8.9,5.2],[.05,900,0,0,100],[.05,100,2,23,0]],note:'90% cooked shelled edamame, 5% retained oil, 5% seasoning sauce proxy; if served in pods, weigh edible beans only'},
      {id:'904806',name:/^curry fish$/i,requires:[/catfish/i,/coconut milk/i,/shortening/i],parts:[[.70,144,18.4,0,7.2],[.15,197,2,3,21],[.10,35,1,7,.2],[.05,900,0,0,100]],note:'70% cooked catfish, 15% coconut milk, 10% onion and liquid proxy, 5% retained oil'},
      {id:'080051',name:/^old bay chicken pot pie$/i,requires:[/chicken thigh/i,/biscuit/i,/cream/i],parts:[[.35,179,24.76,0,8.2],[.25,350,7,44,16],[.25,35,1,7,.2],[.10,340,2,3,36],[.05,717,.85,.06,81]],note:'35% cooked thigh, 25% biscuit, 25% vegetables and liquid, 10% cream, 5% butter; rough finished-dish scenario'},
      {id:'050244',name:/^barbacoa with consomme$/i,requires:[/beef/i,/tortillas/i,/salsa/i],parts:[[.60,180,29,0,7],[.20,310,8,52,8],[.20,35,1,7,.3]],note:'60% cooked lean beef round, 20% flour tortilla, 20% salsa/onion/broth proxy'},
      {id:'151509',name:/^crispy harissa chickpea caesar salad$/i,requires:[/garbanzo beans/i,/eggs/i,/parmesan/i,/caesar dressing/i],parts:[[.55,164,8.86,27.42,2.59],[.15,155,12.6,1.12,10.6],[.10,431,38,4.1,29],[.10,500,2,5,53],[.08,18,.88,3.89,.2],[.02,900,0,0,100]],note:'55% cooked chickpeas, 15% boiled egg, 10% Parmesan, 10% Caesar dressing, 8% tomatoes, 2% added oil; crisping and moisture loss unknown'},
      {id:'090385',name:/^moroccan fish tagine$/i,requires:[/\bcod\b/i,/olive oil/i,/garbanzo beans/i],parts:[[.65,105,22.8,0,.9],[.25,30,1,6,.2],[.05,164,8.86,27.42,2.59],[.05,900,0,0,100]],note:'65% cooked cod, 25% vegetable sauce, 5% cooked chickpeas, 5% added olive oil'}
    ];
    const model=recipes.find(x=>(r.recipe_portion||'').split('*')[0]===x.id&&x.name.test(r.food.trim())&&x.requires.every(re=>re.test(r.ingredients||'')));
    if(model&&r.grams>0&&r.severity===2&&/Macros exceed serving weight/.test(r.flags||'')){
      const totals=[0,0,0,0];for(const [weight,...nutrients] of model.parts)nutrients.forEach((v,i)=>totals[i]+=weight*v);
      const [cal,p,carb,fat]=totals.map(v=>v*r.grams/100);
      return {...r,cal,p,carb,fat,ratio:100*p/cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'Illustrative ingredient-weight scenario using rounded generic food-composition values: '+model.note+'. Actual recipe proportions, oil retention and serving yield unknown; not verified nutrition.',referenceUrl:'https://fdc.nal.usda.gov/',recipePlanningProxy:true};
    }
    // Recipe-specific planning proxy: plain cooked beans plus an explicit oil assumption.
    // Not a verified correction; preserve the official label and the original quality flag.
    if(/^150349\*/.test(r.recipe_portion||'') && /^spicy black beans$/i.test(r.food.trim()) && r.grams>0 && r.severity && r.cal!==null && r.cal*100/r.grams<75 && /black beans/i.test(r.ingredients||'') && /(?:oil|shortening)/i.test(r.ingredients||'')){
      const ref={cal:132*.97+900*.03,p:8.86*.97,carb:23.71*.97,fat:.54*.97+3};
      const values=Object.fromEntries(['cal','p','carb','fat'].map(k=>[k,ref[k]*r.grams/100]));
      return {...r,...values,ratio:100*ref.p/ref.cal,umdCal:r.cal,umdP:r.p,umdCarb:r.carb,umdFat:r.fat,reference:'USDA cooked black beans (FDC 173735) with assumed 3 g oil per 100 g finished dish; vegetables and liquid approximated as beans. Planning proxy only; actual oil, dilution and recipe yield unknown.',referenceUrl:'https://fdc.nal.usda.gov/food-details/173735/nutrients',recipePlanningProxy:true};
    }
    const ref=references.find(x=>x.match.test(r.food));
    if([r.cal,r.p,r.carb,r.fat].some(v=>v===null)||!ref || !r.grams || !r.severity || !(ref.eligible ? ref.eligible(r) : r.cal*100/r.grams<15)) return r;
    const original={cal:r.cal,p:r.p,carb:r.carb,fat:r.fat};
    const values=Object.fromEntries(['cal','p','carb','fat'].map(k=>[k,ref[k]*r.grams/100]));
    return {...r,...values,ratio:100*ref.p/ref.cal,umdCal:original.cal,umdP:original.p,umdCarb:original.carb,umdFat:original.fat,reference:ref.source,referenceUrl:ref.url};
  }
  const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  const servingRe=/^(\d+(?:\.\d+)?(?:\s+\d+\/\d+|\/\d+)?)\s*(oz|grams?|g)\b/i;
  // Date-scoped dining-room observation; preserve the official dinner placements.
  const entries=[...snapshot.labels];
  if(snapshot.date==='2026-12-09'){
    for(const id of ['080522*1','090044*4']){
      const match=entries.find(e=>e.hall==='South Campus'&&e.meal==='Dinner'&&e.recipe_portion===id);
      if(match&&!entries.some(e=>e.hall==='South Campus'&&e.meal==='Lunch'&&e.recipe_portion===id))
        entries.push({...match,meal:'Lunch',station:match.station+' (observed at lunch; recipe match provisional)'});
    }
    if(!entries.some(e=>e.hall==='South Campus'&&e.meal==='Lunch'&&/ginger.*chicken|chicken.*ginger/i.test(e.food)))
      entries.push({hall:'South Campus',meal:'Lunch',station:'Observed at lunch (station unconfirmed)',food:'Ginger Chicken (recipe unconfirmed)',serving:'Unknown',recipe_portion:'observed-20261209-ginger-chicken'});
  }
  for(const entry of entries){
      const hall=entry.hall||'Unknown',food=String(entry.food||'Unknown'),serving=String(entry.serving||'Unknown');
      const ctx={meal:entry.meal||'Unknown',station:entry.station||'Unknown'};
      const tags=[...(entry.dietary_labels||[]),...(entry.allergens||[]).map(a=>'Contains '+a)].join('; ');
      const [cal,p,carb,fat]=['calories','protein_g','carbs_g','fat_g'].map(k=>finite(entry[k]));
      const m=serving.match(servingRe);
      let grams=null;
      if(m){const n=m[1].split(' ').reduce((a,b)=>{const [x,y]=b.split('/').map(Number);return a+(y?x/y:x);},0);grams=m[2].toLowerCase()==='oz'?n*28.349523125:n;if(!(grams>0))grams=null;}
      const ingredients=typeof entry.ingredients==='string'&&entry.ingredients.trim()?entry.ingredients.trim():null;
      const ingredientsChecked=Boolean(entry.ingredients_checked_at);
      const flags=[]; let severity=0;
      const flag=(level,message)=>{severity=Math.max(severity,level);flags.push(message);};
      if([cal,p,carb,fat].some(v=>v===null))flag(1,'Missing or not yet collected nutrition');
      else {
        const implied=4*p+4*carb+9*fat;
        const diff=Math.abs(implied-cal);
        if(diff>Math.max(40,cal*.5))flag(2,'Large calorie/macro discrepancy');
        else if(diff>Math.max(20,cal*.2))flag(1,'Calorie/macro discrepancy (fiber or rounding may explain)');
        if(grams&&p+carb+fat>grams*1.05)flag(2,'Macros exceed serving weight');
        if(cal===0&&implied>5)flag(2,'Zero calories with substantial macros');
      }
      if(/^(?:(?:sliced|pickled|canned) )?jalape[nñ]os?(?: peppers?)?$/i.test(food)&&p!==null&&(cal===0&&p>0||cal>0&&100*p/cal>8))flag(1,'Unusually high protein efficiency for jalapeños');
      if(grams&&cal!==null){
        const density=100*cal/grams, protein=p===null?null:100*p/grams, carbs=carb===null?null:100*carb/grams;
        if(/steamed broccoli/i.test(food)&&density<15)flag(1,'Unusually low energy density for steamed broccoli');
        if(density>920)flag(2,'Energy exceeds plausible mass-based maximum');
        if(/pepperoni|salami/i.test(food)&&density<50)flag(2,'Extremely low energy for cured meat');
        if(/soft serve ice cream/i.test(food)&&density<60)flag(1,'Low energy density for ice cream');
        if(isPlainPotatoDish(food)&&carbs!==null&&carbs<5)flag(1,'Low carbohydrate density for potato dish');
        if(/chicken|beef|turkey|pork|shrimp|cod|salmon/i.test(food)&&!/soup|sauce|gravy|broth|dressing/i.test(food)&&density<30)flag(1,'Low energy density for meat dish');
        if(protein!==null&&protein>90)flag(2,'Extremely high protein by weight');
        const proteinWarning=proteinDensityWarning(food,grams,p);
        if(proteinWarning)flag(proteinWarning.level,proteinWarning.message);
      }
      if(cal!==null&&/cheesecake/i.test(food)&&/each|ea\b|slice/i.test(serving)&&cal<80)flag(1,'Low calories for a cheesecake portion; size may vary');
      const portionIssue=cal===null?'':portionWarning(food,serving,cal);if(portionIssue)flag(cal>1500?2:1,portionIssue);
      for(const message of ingredientWarnings(ingredients,grams,p,carb,fat))flag(1,message);
      for(const warning of foodDensityWarnings(food,ingredients,grams,cal,fat))flag(warning.level,warning.message);
      const oil=volumeOilScreen({food,ingredients,grams,fat,cal});
      if(oil&&/roast|grill|saut[eé]|stir[- ]?fry|blister|brais|bak[e]|wilt|brown butter|steam/i.test(food)&&!/chicken|beef|turkey|pork|fish|shrimp|salmon|tofu|bread|cake|rice|pasta/i.test(food))flag(1,oil.reason);
      const quality=['Plausible','Questionable','Likely erroneous'][severity];
      rows.push({hall,food,serving,tags,ingredients,ingredientsChecked,grams,cal,p,carb,fat,recipe_portion:entry.recipe_portion,url:entry.url,ratio:cal>0&&p!==null?100*p/cal:null,...ctx,quality,severity,flags:flags.join('; ')});
  }
  return [...new Map(rows.map(r=>[JSON.stringify(r),r])).values()].map(r=>applyReference(r));
}
  const clamp=x=>Math.max(0,Math.min(1,x));
  function isFruit(n){const ref=rawProduceMatch(n);return !!ref&&rawProduce.indexOf(ref)<17;}

  function volumeGroup(n){
    if(/\b(?:vinaigrette|dressing|vinegar|mayonnaise|aioli|mustard|syrup)\b/i.test(n))return null;
    if(isFruit(n)||/^mixed fruit(?: with mint)?$/.test(n))return 'fruit';
    if(/\b(?:pork|lamb|sausage|bacon|ham|biryani|jambalaya|pakora|breaded|battered|casserole|sandwich|melt|tacos?|shells|marinara|pesto sauce)\b/.test(n)||/\bsauce(?:\s*\([^)]*\))?$/.test(n))return null;
    if(/\b(sauce|dressing|gravy|aioli|mayonnaise|mustard|vinegar|oil|syrup|seasoning|topping|pickles?|pickled|jalapenos?|banana peppers|herbs?|basil|cilantro|ginger|garlic|scallions|green onions)\b/.test(n) && !/\b(?:roasted|steamed|grilled|baked|saut[eé]ed|braised|cooked|stir[- ]?fry)\b/.test(n))return null;
    if(/\b(?:soup|broth|smoothie|juice|milk|yogurt|cheese|mozzarella|feta|bread|rice|pasta|penne|noodles?|risotto|cookie|cake|ice cream|sorbet|meat|chicken|beef|shrimp|turkey|fish|eggs?|tofu|potato(?:es)?|quinoa|polenta|farro|barley|tempura|chickpeas?|lentils?|black beans?|kidney beans?|white beans?|red beans?|edamame|garbanzo)\b/.test(n))return null;
    
    if(!/broccoli|carrot|squash|zucchini|cabbage|lettuce|romaine|spinach|kale|pepper|mushroom|cucumber|tomato|salad|green bean|cauliflower|sprout|celery|beet|brussel|peas|onion|artichoke|turnip|parsnip|bok choy|okra|eggplant|vegetable|asparagus|collard|fennel|arugula/.test(n))return null;
    if(/roast|steam|boil|grill|saut[eé]|stir[- ]?fry|blister|cooked|brown butter|braised|baked|wilted|hash|stew|ratatouille|jalfrezi|garlicky cauliflower|^collard greens$|^garlic ginger (?:bok choy|green beans)/.test(n)||/^(?:spiced squash & zucchini|tomatoes and okra|filipino mushroom adobo|bok choy and peppers)$/.test(n))return 'cooked';
    if(/^(sliced red onion|diced onion|chopped onion|sliced mushroom|bean sprouts)$/.test(n))return null;
    return 'raw';
  }
  function volumeOrder(a,b){return a.density-b.density;}
  function rankDecision(r,mode,{minimum=0,plan='conservative',volumeCategory='cookedFruit'}={}){
    if((r.severity===2&&!r.reference) || (mode==='protein'?r.p===null:[r.p,r.carb,r.fat].some(v=>v===null))||r.cal<=0)return {excluded:"Unusable nutrition or severe quality flag"};
    const n=normalizedFoodName(r.food), density=r.grams?100*r.cal/r.grams:null;
    const penalty=r.severity===1&&!r.reference?15:0;
    const condiment=/sauce|dressing|gravy|aioli|mayonnaise|mustard|vinegar|oil|syrup|butter$|seasoning|topping|pickle|chopped (garlic|ginger|basil|cilantro|green onions)|jalapeno/;
    if(mode==='carbs' && condiment.test(n) && !/chicken|fish|shrimp|potato|rice|lentil|beans?|quinoa|barley|farro|peas|chickpea|arroz|grits/.test(n))return {excluded:"Condiment or topping name"};
    if(mode==='protein'){
      if(!Number.isFinite(r.ratio)||!Number.isFinite(r.cal)||r.cal<=0||!Number.isFinite(r.p)||r.p<=0)return {excluded:"Missing or unusable protein/calories"};
      const block=proteinRankBlock(r,minimum,'serving');if(block)return {excluded:block};
      const proteinDensity=r.grams>0?100*r.p/r.grams:null;
      const preparation=proteinPreparation(r);
      const proteinScenario=proteinOilScenario(r,plan);
      const ratio=proteinScenario?100*r.p/(r.cal+proteinScenario.extraCal):r.ratio;
      const confidence=proteinConfidence(r,proteinScenario);
      return {score:ratio,ratio,proteinScenario,preparation,confidence,cuttingTier:['conservative','stress'].includes(plan)&&confidence.tier==='uncertain'?1:0,reason:`${ratio.toFixed(2)} g protein/100 kcal • ${proteinDensity===null?'Weight unknown':proteinDensity.toFixed(1)+' g protein/100 g'}${r.severity===1?' • Questionable published values':''}`};
    }
    if(mode==='volume'){
      const group=volumeGroup(n);
      const category=volumeCategory;
      if(!group||density===null||!(category==='cookedFruit'?['cooked','fruit'].includes(group):group===category))return {excluded:"Wrong high-volume category or unknown weight"};
      const oil=volumeOilScreen(r);
      if(oil?.unresolved)return {excluded:"Cooking oil information unavailable"};
      if(r.severity&&!r.reference&&(!oil||r.flags!==oil.reason))return {excluded:"Unresolved nutrition quality flag"};
      const conservative=density+(oil?.extraCal||0);
      return {density:conservative, fatDensity:100*r.fat/r.grams+(oil?.extraFat||0), score:-conservative, oilScenario:oil, reason:oil?oil.reason:`${group}; ${density.toFixed(1)} kcal/100 g; ${(100*r.fat/r.grams).toFixed(1)} g fat/100 g`};
    }
    if(mode==='carbs'){
      if(/^salad bar$/i.test((r.station||'').trim())&&!isFruit(n)&&!/^mixed fruit(?: with mint)?$/.test(n))return {excluded:'Non-fruit Salad Bar item excluded by preference'};
      // Prepared potato sides may use the existing explicitly assumed oil allowance.
      const potatoSide=/\b(?:potatoes?|yams?)\b/.test(n)&&/roast|bak[e]|grill|saut[eé]|steam|boil/.test(n)&&!/\b(?:salad|soup|bread|roll|chips?|fries|chicken|beef|pork|fish|turkey|casserole)\b/.test(n);
      const legumeSide=/\b(?:baked beans?|lentils?|chickpeas?|garbanzo beans?|kidney beans?|white beans?|red beans?|black beans?|pigeon peas|charro beans?|borracho beans?|frijoles)\b/.test(n)&&!/\b(?:soup|pie|cake|burger|pasta|noodles?|rice|arroz|wrap|chicken|beef|pork|fish|turkey)\b/.test(n);
      const oil=(potatoSide||legumeSide)&&!r.reference?volumeOilScreen(r):null;
      if(oil?.unresolved)return {excluded:"Cooking oil information unavailable"};
      if(r.severity && !r.reference && (!oil || r.flags!==oil.reason))return {excluded:"Unresolved nutrition quality flag"};
      const effectiveCal=r.cal+(oil?oil.extraCal*r.grams/100:0);
      const effectiveFat=r.fat+(oil?oil.extraFat*r.grams/100:0);
      const effectiveDensity=density===null?null:density+(oil?.extraCal||0);
      const effectiveRatio=100*r.p/effectiveCal;
      if(/banana peppers?|cookie|cake|brownie|pie\b|donut|doughnut|pastry|wrap|burger|sandwich|panini|flatbread|pizza|chowder|soup|ice cream|sorbet|smoothie|crusted|breaded|cinnamon tortillas|tortilla (?:chips?|strips)/.test(n))return {excluded:"Excluded dish type"};
      if((!isFruit(n)&&!/^mixed fruit(?: with mint)?$/.test(n)&&density!==null&&100*r.carb/r.grams<8)||r.carb<=0||4*r.carb/effectiveCal<0.35||/\b(?:sauce|dressing|gravy|aioli|mayonnaise|mustard|vinegar|oil|syrup|seasoning|topping|pickle)\s*$/.test(n))return {excluded:"Insufficient carbohydrate density/share or condiment"};
      let baseline=0,category='';
      if(!/\b(?:noodles?|pasta|macaroni|rice|arroz)\b/.test(n)&&/lentil|chickpea|garbanzo|black bean|red bean|anasazi|kidney bean|white bean|pigeon peas|baked beans?|charro beans?|borracho beans?|frijoles|jacob trout beans?|pinto beans?|navy beans?|lima beans?|butter beans?|black[- ]eyed peas|split peas|great northern beans?|southwestern bean hash|\b(?:dal|daal|dahl|chana|rajma)\b|^(?:green )?peas(?: and (?:caramelized red|pearl) onions)?$/.test(n)){baseline=.85;category='legume';}
      else if(/potato|yam/.test(n)&&!/roll|bread|chip|fries|biscuit/.test(n)){baseline=1;category='potato';}
      else if(/oatmeal|oats|barley|farro/.test(n)){baseline=.85;category='whole grain';}
      else if(isFruit(n)||/^mixed fruit(?: with mint)?$/.test(n)){baseline=/\b(?:apples?|oranges?)\b/.test(n)?.75:/\bbananas?\b/.test(n)?.55:.65;category='fruit';}
      else if(/brown rice|quinoa|whole wheat|\b(?:bulgur|buckwheat|millet|kasha)\b/.test(n)){baseline=.7;category='whole grain';}
      else if(/rice|pasta|noodle|bread|bagel|tortilla|plantain|corn|polenta|\b(?:arroz|grits|cous\s?cous|macaroni|risotto|penne|linguine|rotini|lo mein|manicotti|biryani)\b/.test(n)){baseline=.45;category='starch';}
      else return {excluded:"Unrecognized carbohydrate category"};
      if(/fried|fries|chip|crispy/.test(n))baseline*=.55;
      // Missing density is unknown evidence, not an observed low density score.
      const other=55*baseline+15*clamp(effectiveRatio/10)+10*clamp(1-9*effectiveFat/effectiveCal);
      const score=(effectiveDensity===null?other/80*100:other+20*clamp(1-effectiveDensity/350))-(oil?0:penalty);
      return {score,provisionalDensity:effectiveDensity===null,ratio:effectiveRatio,oilScenario:oil,reason:`${category}; ${effectiveDensity===null?'weight unknown; density omitted and remaining weights normalized (provisional)':effectiveDensity.toFixed(0)+' kcal/100 g'}; ${(100*9*effectiveFat/effectiveCal).toFixed(0)}% of planning calories from fat; ${effectiveRatio.toFixed(1)} g protein/100 kcal; fiber not available${oil?' • '+oil.reason:''}`};
    }
    return {excluded:"Unknown recommendation mode"};
  }

function auditSnapshot(snapshot){
  const rows=normalizeSnapshot(snapshot);
  const grillIds=new Set(rows.filter(r=>/mongolian grill\s+(?:made to ord(?:er)?|build your own)/i.test(r.station)).map(r=>r.recipe_portion));
  return rows.map(r=>{
    const hidden=/^deli$/i.test(r.station)?'Deli default':grillComponent(r,grillIds)?'Mongolian Grill component':saladTuna(r)?'Salad Bar tuna':saladComponent(r)?'Salad component':null;
    const decisions={};
    for(const [key,mode,volumeCategory] of [['protein','protein','cookedFruit'],['volume','volume','cookedFruit'],['rawVolume','volume','raw'],['carbs','carbs','cookedFruit']]){
      const result=rankDecision(r,mode,{volumeCategory});
      const exclusion=/^salad bar$/i.test(r.station.trim())&&key==='protein'?'Salad Bar excluded from protein recommendations':/^salad bar$/i.test(r.station.trim())&&key==='carbs'&&!isFruit(normalizedFoodName(r.food))?'Salad Bar excluded from carb recommendations':hidden==='Salad component'&&key==='rawVolume'?null:hidden;
      decisions[key]={eligible:!result.excluded&&!exclusion,reason:exclusion||result.excluded||result.reason,rankingEligible:!result.excluded,score:result.score??null};
    }
    return {recipe_portion:r.recipe_portion,food:r.food,hall:r.hall,meal:r.meal,station:r.station,quality:r.quality,flags:r.flags,reference:r.reference||null,grams:r.grams,proteinClassification:classifyProteinRecipe(r),decisions};
  });
}
if(typeof module!=='undefined'&&module.exports)module.exports={proteinTrackingNote,proactiveNutritionReview,nutritionDisplayStatus,auditSnapshot,normalizeSnapshot,rankDecision,classifyProteinRecipe,proteinRecipeFingerprint,isProteinDish,fryingOilWarning,lateBreakfast,grillComponent,saladTuna,saladComponent,proteinRankBlock};

async function openExplorer(preferences) {
  const base='https://raw.githubusercontent.com/kaamilbadami/umd-macro-explorer/main/docs/';
  const validSnapshot=v=>!!v&&Array.isArray(v.labels)&&v.labels.length>0&&typeof v.date==='string';
  const validFuture=v=>!!v&&v.menus&&typeof v.menus==='object'&&!Array.isArray(v.menus);
  const readCache=(key,valid)=>{try{const v=JSON.parse(localStorage.getItem(key)||'null');return valid(v)?v:null;}catch{return null;}};
  const saveCache=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v));}catch(e){console.warn('Menu cache unavailable',e);}};
  async function requestMenu(url,timeout){
    const controller=typeof AbortController==='function'?new AbortController():null;
    let timer;
    try{
      return await Promise.race([
        (async()=>{const response=await fetch(url,{cache:'no-store',...(controller?{signal:controller.signal}:{})});if(!response.ok)throw Error('HTTP '+response.status);return response.json();})(),
        new Promise((_,reject)=>{timer=setTimeout(()=>{if(controller)controller.abort();reject(Error('Menu request timed out'));},timeout);})
      ]);
    }finally{clearTimeout(timer);}
  }
  async function getMenus(file,valid,key,timeout,retry){
    const urls=[base+file,'./'+file];
    let candidates=[];
    for(let attempt=0;attempt<(retry?2:1);attempt++){
      candidates=(await Promise.all(urls.map(async url=>{try{const v=await requestMenu(url,timeout);if(!valid(v))throw Error('Invalid menu data');return v;}catch(e){console.warn('Menu source unavailable',url,e);return null;}}))).filter(Boolean);
      if(candidates.length)break;
      if(retry&&attempt===0)await new Promise(resolve=>setTimeout(resolve,500));
    }
    const cached=readCache(key,valid);
    const stamp=v=>Date.parse(v.retrieved_at||v.date||'')||0;
    candidates.sort((a,b)=>stamp(b)-stamp(a));
    const live=candidates[0];
    if(cached&&(!live||stamp(cached)>stamp(live)))return {value:cached,cached:true};
    if(live){saveCache(key,live);return {value:live,cached:false};}
    return {value:null,cached:false};
  }
  const [currentResult,futureResult]=await Promise.all([
    getMenus('data.json',validSnapshot,'umd-menu-last-good-v1',12000,true),
    getMenus('future.json',validFuture,'umd-future-last-good-v1',7000,false)
  ]);
  let snapshot=currentResult.value;
  if(!snapshot)throw Error('Menu connection failed. Tap refresh to retry or use Official UMD Dining.');
  const currentSnapshot=snapshot;
  let futureMenus=futureResult.value?.menus||{};
  const dateParts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  const localToday=dateParts.year+'-'+dateParts.month+'-'+dateParts.day;
  const dates=new Map([[currentSnapshot.date,currentSnapshot]]);
  for(const [date,menu] of Object.entries(futureMenus))if(date>localToday&&date>currentSnapshot.date&&menu.date===date&&Array.isArray(menu.labels)&&menu.labels.length)dates.set(date,menu);
  const requestedDate=new URL(location.href).searchParams.get('menuDate');
  if(requestedDate&&dates.has(requestedDate))snapshot=dates.get(requestedDate);
  const rows=normalizeSnapshot(snapshot);
  const loaded=[...new Set(rows.map(r=>r.hall))],current=null;
  const data=rows;
  if(!data.length)throw Error('No menu records available.');
  const host=document.createElement('div');host.id='umd-explorer-v6';const footer=document.querySelector('body > footer');if(footer)document.body.insertBefore(host,footer);else document.body.append(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>*{box-sizing:border-box}[hidden]{display:none!important}main{font:14px system-ui;padding:20px}h2{margin:0 0 8px} .controls{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:16px 0}label{display:grid;gap:4px;font-size:12px}input,select,button{font:inherit;padding:8px;border:1px solid #bbb;border-radius:6px;background:white;color:#17212b}input[type=number]{width:100px}button{cursor:pointer}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px;border-bottom:1px solid #ddd}th{position:sticky;top:0;background:#f1f3f5;cursor:pointer;white-space:nowrap}td.n{text-align:right;font-variant-numeric:tabular-nums}tr.warn{background:#fff4df}tr.error{background:#ffe3e3}.muted{color:#56616c;font-size:12px} .top{display:flex;justify-content:space-between;gap:8px}#station{width:min(360px,75vw);max-width:100%}#table td:nth-child(5){min-width:190px;white-space:normal;overflow-wrap:normal}#table td:first-child{min-width:200px}#table td:last-child{min-width:100px}.exclusion-list{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.exclusion-list label{display:flex;align-items:center;gap:5px;border:1px solid #ddd;padding:5px 8px;border-radius:6px}.remove{font-size:12px;padding:4px 7px;margin:3px}.chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #ccc;padding:4px 8px;border-radius:8px}.table-wrap{overflow-x:auto}details{margin:10px 0}summary{cursor:pointer;font-weight:600}#table{table-layout:fixed}#table th,#table td{min-width:0!important;white-space:normal;overflow-wrap:anywhere;padding:7px 5px}#table th{font-size:12px}#table th:first-child{width:36%}#table th:last-child{width:80px}#table td:last-child button{display:block;margin:3px 0;width:100%;padding:3px;font-size:11px}#table .foodname{font-weight:600}#table .meta{font-size:12px;color:#56616c;margin-top:3px}#table .quality{font-size:11px;margin-top:4px}#table details{margin:4px 0;font-size:12px}#table summary{font-weight:400} .table-wrap{overflow-x:visible}main{padding:14px}.controls{gap:8px}label{min-width:0;max-width:100%}input,select{max-width:100%}@media(max-width:650px){#table th:first-child{width:34%}#table th:last-child{width:55px}#table th,#table td{font-size:11px;padding:4px 2px}#table .meta{font-size:10px}#table td:last-child button{font-size:10px;padding:2px}main{padding:7px}}#table th.n,#table td.n{text-align:right;padding-right:8px;font-variant-numeric:tabular-nums}#table th:last-child{text-align:center}#table td{vertical-align:middle}main{background:#f4f7fa;min-height:100%;color:#172b3d;font-size:14px;padding:clamp(8px,2vw,22px)}.top{align-items:center}h2{font-size:23px;letter-spacing:-.5px;color:#163c49}.controls{background:#fff;border:1px solid #dbe4ec;border-radius:12px;padding:12px;gap:10px}label{color:#475569;font-weight:600}input,select,button{border-color:#cbd5e1;border-radius:8px}button:hover{border-color:#447b89;background:#eaf4f5}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #237a91;outline-offset:2px}#csv{background:#1d4d58;color:white;border-color:#1d4d58}#exclusions{background:white;border:1px solid #dbe4ec;padding:10px;border-radius:10px}button[data-mode]{font-weight:650;margin:3px 3px 3px 0}#method,#count{line-height:1.5}#table{background:#fff;border:1px solid #dbe4ec;border-radius:10px;border-collapse:separate;border-spacing:0}#table th{background:#e7eef4;color:#334155;top:0}#table td{border-color:#e5ebf0;padding-top:12px;padding-bottom:12px}#table tbody tr:nth-child(even):not(.warn):not(.error){background:#f8fafc}#table tbody tr:hover{box-shadow:inset 3px 0 #72a5af}#table .foodname{color:#182e40;line-height:1.35}#table .meta{color:#52677a;line-height:1.4}#table .quality{color:#854b09;line-height:1.4}#table .metric-p,#table .metric-ratio{color:#17634e;font-weight:650}#table .metric-carb{color:#875416}#table .metric-fat{color:#80518b}#table .metric-density,#table .metric-cal{color:#24578a;font-weight:650}#table .metric-score{color:#24578a;font-weight:650}#table td:last-child button{background:#fff;color:#536577;border-color:#dbe4ec}#table td:last-child button:hover{background:#fff1f1;color:#a23535;border-color:#e3a5a5}#table th:first-child{width:37%}#table th:last-child{width:clamp(55px,12vw,110px)}@media(max-width:650px){#table th:first-child{width:35%}#table th:last-child{width:55px}#table th.n,#table td.n{padding-right:3px}h2{font-size:18px}}#table td.metric-cal,#table td.metric-density{background:#eaf2ff;color:#234a83}#table th.metric-cal,#table th.metric-density{background:#dbe9ff;color:#234a83}#table td.metric-p,#table td.metric-ratio{background:#fff0e7;color:#924626}#table th.metric-p,#table th.metric-ratio{background:#ffdfcc;color:#924626}#table td.metric-fat{background:#fff6d9;color:#715409}#table th.metric-fat{background:#ffedb3;color:#715409}#table td.metric-carb{background:#e7f5ed;color:#226347}#table th.metric-carb{background:#d2efdf;color:#226347}#table th.n,#table td.n{text-align:center;padding-left:5px;padding-right:5px}#table th:last-child,#table td:last-child{text-align:center}@media(max-width:650px){.controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.controls input,.controls select{width:100%;min-height:44px}#tabs button{min-height:44px}#table th:first-child{width:34%}#table td:last-child button{min-height:36px}}  
#mobileSort{display:none}.filter-toggle{display:none}#table td .foodname{margin-bottom:4px}
@media(max-width:650px){
main{padding:12px;max-width:100%;overflow-wrap:anywhere}
.top h2{font-size:24px;margin:6px 0 10px}
.controls{padding:10px;gap:10px;margin:10px 0}
.controls input,.controls select,button,select{font-size:16px;min-height:44px}
.controls label{font-size:12px;min-width:0}
#primaryFilters label:first-child{grid-column:1/-1}
#advancedFilters{margin:8px 0}#advancedFilters summary{padding:12px;background:white;border:1px solid #dbe4ec;border-radius:10px;min-height:44px}
#tabs{position:sticky;top:0;z-index:5;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;background:#f4f7fa;border:none;padding:8px 0;box-shadow:0 5px 8px -8px #172b3d}
#tabs button{margin:0;font-size:14px;min-height:44px}
#mobileSort{display:flex;align-items:center;gap:8px;margin:12px 0}#mobileSort label{flex:1}#mobileSort select{width:100%}
#table{display:block;background:transparent;border:none;width:100%}#table thead{display:none}#table tbody{display:grid;gap:12px;width:100%}
#table tbody tr{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;padding:14px;border:1px solid #dbe4ec;border-radius:14px;background:white;box-shadow:0 1px 2px #172b3d0b}
#table tbody tr.warn{background:#fff8e9}#table tbody tr.error{background:#fff0ee}
#table tbody tr td{display:block;border:0;padding:8px 3px;width:auto;font-size:18px;white-space:normal;text-align:center;border-radius:7px;min-width:0}
#table tbody tr td:first-child{grid-column:1/-1;text-align:left;padding:0 0 5px;width:auto}
#table .foodname{font-size:19px;line-height:1.3}
#table .meta,#table .quality,#table details{font-size:13px;line-height:1.5}
#table td:first-child a{font-size:13px;color:#155b64}
#table tbody tr td.n::before{content:attr(data-label);display:block;font-size:11px;font-weight:500;line-height:1.3;margin-bottom:4px}
#table tbody tr td:last-child{grid-column:1/-1;display:flex;gap:8px;align-items:center;padding:0;width:auto}
#table td:last-child button,#table td:last-child select{font-size:13px;min-height:44px;width:auto!important;flex:1;margin:0;min-width:0}
#exclusions summary{min-height:44px;padding:8px 0}
#stationChecks input{width:20px;height:20px}#stationChecks label{font-size:13px}
#count,#loadStatus,#method{font-size:13px;line-height:1.5}
#volumeControl select{width:100%;min-height:44px}
}
@media(min-width:651px){#advancedFilters>summary{cursor:pointer}#advancedFilters .controls{margin-top:8px}}

/* UMD-inspired dark theme, shared by desktop and mobile. */
:host{color-scheme:dark;display:block;color:#f1f5f9;--bg:#111217;--panel:#1d2028;--line:#363b48;--text:#f1f5f9;--muted:#b1bac9;--red:#e33a46;--gold:#ffd166}
main{background:var(--bg);color:var(--text);max-width:1440px;margin:auto;min-height:100vh}
.top{background:linear-gradient(125deg,#a30d25,#5a1425 65%,#26212a);border:1px solid #e34b55;border-radius:18px;padding:22px 18px;margin-bottom:14px;position:relative;overflow:hidden}
.top::after{content:'';position:absolute;right:-24px;top:-38px;width:150px;height:150px;border:18px solid #ffd16626;transform:rotate(45deg);pointer-events:none}
.top h2{color:#fff;font-size:clamp(24px,4vw,34px);font-weight:800;letter-spacing:-1px;margin:0}
.brand-kicker{color:#ffd166;font-size:11px;font-weight:750;text-transform:uppercase;letter-spacing:2px;margin-bottom:5px}
.brand-sub{color:#f2d9de;font-size:13px;margin-top:6px}
.muted,label,#table .meta{color:var(--muted)}
.controls,#exclusions{background:var(--panel);border-color:var(--line)}
input,select,button{background:#161920;color:var(--text);border-color:#454b5b}
input::placeholder{color:#a1a9b8}
button:hover{background:#343946;border-color:#f5bd51}
button:focus-visible,input:focus-visible,select:focus-visible{outline-color:var(--gold)}
a,#table td:first-child a{color:#f9cf79;text-underline-offset:3px}
#csv{background:#8d2033;border-color:#b94b59;color:#fff}
#tabs{background:var(--bg);border-color:var(--line)}
#tabs button[aria-pressed=true]{background:#c41e3a;color:#fff;border-color:#f25f6d;box-shadow:0 2px 8px #0005}
#tabs button[aria-pressed=false]{background:#252a35;color:#d7deeb;border-color:#414858}
#loadStatus{background:#202932;border:1px solid #42566a;padding:12px;border-radius:12px;color:#d8e8f8;font-weight:500}
#count{color:#d4dbe8;font-weight:600}
#table{background:var(--panel);border-color:var(--line)}
#table th{background:#292e39;color:#e1e6ef}
#table td{border-color:var(--line)}
#table tbody tr:nth-child(even):not(.warn):not(.error){background:#222630}
#table tbody tr.warn{background:#302717}
#table tbody tr.error{background:#35212a}
#table tbody tr:hover{box-shadow:inset 3px 0 var(--gold)}
#table .foodname{color:#f8fafc}
#table .quality{color:#ffcf85}
#table td.metric-cal,#table td.metric-density,#table th.metric-cal,#table th.metric-density{background:#233653;color:#b9d7ff}
#table td.metric-p,#table td.metric-ratio,#table th.metric-p,#table th.metric-ratio{background:#4b2633;color:#ffb9c4}
#table td.metric-carb,#table th.metric-carb{background:#203e35;color:#9be8c0}
#table td.metric-fat,#table th.metric-fat{background:#46381e;color:#ffe09a}
#table td:last-child button{background:#292d37;color:#e4e8ef;border-color:#464c5b}
#table td:last-child button:hover{background:#542b36;color:#ffd4dc;border-color:#c45867}
.chip,.exclusion-list label{border-color:var(--line)}
@media(max-width:650px){
.top{padding:18px 14px}.top h2{font-size:26px}
#advancedFilters summary{background:var(--panel);border-color:var(--line)}
#tabs{background:var(--bg);box-shadow:0 5px 9px #0007}
#table{background:transparent}
#table tbody tr,#table tbody tr:nth-child(even):not(.warn):not(.error){background:var(--panel);border-color:var(--line);box-shadow:0 4px 14px #0003}
#table tbody tr.warn{background:#302717;border-color:#795b32}
#table tbody tr.error{background:#35212a;border-color:#854554}
#table tbody tr td.n::before{opacity:.9}
#table .metric-ratio{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;padding:10px 12px}
#table .metric-ratio::before{margin:0}
}

:host{color-scheme:dark;--bg:#101115;--panel:#191b20;--line:#292c34;--text:#f5f5f6;--muted:#a2a7b2;--accent:#ff5b63}
main{max-width:1180px;padding:24px 28px 100px;background:var(--bg)}
.top{background:none;border:0;border-radius:0;padding:0;overflow:visible;margin:0 0 20px;align-items:center}
.top::after{display:none}.top h2{font-size:26px;letter-spacing:-.9px}.brand-kicker{color:var(--accent);letter-spacing:1.8px;font-size:10px}.brand-sub{display:none}
.top button{background:#22242c;border-color:#343741;border-radius:12px;font-size:14px;padding:10px 14px}
#primaryFilters{background:none;border:0;padding:0;display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;margin:12px 0}
#primaryFilters input,#primaryFilters select{background:#1b1d23;border:1px solid #30323b;border-radius:12px;min-height:46px;font-size:16px;width:100%}
#primaryFilters label{font-size:11px;color:#a7abb5}
#filtersDialog{color:var(--text);background:#191b20;border:1px solid #343741;border-radius:20px;padding:20px;width:min(560px,calc(100% - 24px));max-height:85dvh;overflow:auto}
#filtersDialog::backdrop{background:#0009;backdrop-filter:blur(4px)}
.drawer-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.drawer-head h3{margin:0;font-size:22px}
#filtersDialog .controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));background:none;border:0;padding:0}
#filtersDialog input,#filtersDialog select,#filtersDialog button{min-height:44px;font-size:16px;width:100%}
#filtersDialog .exclusion-list input{width:20px;min-height:20px}
#filtersDialog .chip button{width:auto}
#tabs{display:flex;background:none;border:0;padding:0;gap:6px;margin:20px 0}
#tabs button{flex:1;min-height:45px;border-radius:12px}
#tabs button[aria-pressed=true]{background:#f14b54;border-color:#f14b54;box-shadow:none;color:#101115}
#tabs button[aria-pressed=false]{background:#1b1d23;border-color:#30323b;color:#b5b9c4}
#tabs .nav-icon{display:none}
#loadStatus{border:0;border-radius:0;background:none;padding:0;color:#9ca3af;font-size:12px}
#method{margin:5px 0;color:#a2a7b2}
#count{font-size:12px;color:#a2a7b2}
#sourceInfo{font-size:12px;color:#a2a7b2}
#sectionTitle{font-size:24px;letter-spacing:-.6px;margin:16px 0 2px;color:#f5f5f6}
#mobileList{display:none}
@media(max-width:650px){
main{padding:22px 16px calc(100px + env(safe-area-inset-bottom))}
.top{margin:0 0 18px}.top h2{font-size:25px}.top button{padding:8px 12px;min-height:44px}
#primaryFilters{grid-template-columns:1fr 1fr}#primaryFilters label:first-child{grid-column:1/-1}
#tabs{position:fixed;bottom:0;top:auto;left:0;right:0;margin:0;z-index:20;background:#17191ff5;backdrop-filter:blur(18px);border-top:1px solid #343741;padding:8px 10px calc(8px + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;border-radius:0;box-shadow:none}
#tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border:0;background:transparent!important;box-shadow:none;font-size:11px;min-height:52px;padding:4px 0;color:#969ca8!important}
#tabs button[aria-pressed=true]{color:#ff6a72!important}
#tabs .nav-icon{display:block;width:23px;height:23px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#sourceInfo{margin:10px 0}#loadStatus{margin:8px 0}
#sectionTitle{font-size:25px;margin:20px 0 4px}
#mobileSort{margin:12px 0;align-items:end}#mobileSort label{font-size:11px}#mobileSort select{min-height:44px;border-radius:10px}#mobileDirection{min-height:44px}
.table-wrap{display:none}
#mobileList{display:block}
.food-list{border-top:1px solid #30323b}
.food-row{padding:14px 0;border-bottom:1px solid #30323b}
.food-row .row-main{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.food-row h4{font-size:16px;line-height:1.3;margin:0 0 5px;font-weight:650;color:#f5f5f6}
.food-row .location{font-size:12px;color:#a2a7b2;line-height:1.4}
.food-row .calorie{text-align:right;white-space:nowrap;font-size:22px;letter-spacing:-.6px;font-weight:700}
.food-row .calorie small{display:block;font-size:10px;font-weight:500;color:#a2a7b2;letter-spacing:0}
.macro-line{display:flex;flex-wrap:wrap;gap:7px 14px;align-items:center;margin:10px 0 0;font-size:13px;font-variant-numeric:tabular-nums}
.macro-line .p{color:#ff9ba1}.macro-line .c{color:#8fe1b5}.macro-line .f{color:#efd18b}.macro-line .ratio{color:#aeb9cc;margin-left:auto}
.macro-line strong{font-weight:700}
.food-row .warning{color:#ffd18e;font-size:11px;margin-top:6px}
.food-row details{margin:6px 0 0;color:#a2a7b2;font-size:12px}.food-row summary{font-weight:500;padding:7px 0}
.food-row .detail-content{display:grid;gap:8px;line-height:1.5}
.food-row .detail-actions{display:flex;gap:8px}.food-row .detail-actions>*{flex:1;min-width:0;font-size:13px;min-height:44px}
.food-row a{color:#f1cc88}
#filtersDialog{margin:auto auto 0;max-height:88dvh;width:100%;border-radius:22px 22px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom))}
}
@media(max-width:650px){
.food-row .primary-metric{text-align:right;flex:0 0 auto;max-width:42%;font-size:25px;letter-spacing:-.8px;font-weight:750;color:#ff9ba1;font-variant-numeric:tabular-nums}
.food-row .primary-metric small{display:block;font-size:10px;font-weight:500;line-height:1.35;color:#a2a7b2;letter-spacing:0;white-space:normal}
.macro-line{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-top:10px}
.macro-line span{font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.macro-line .energy{color:#c4d7f7}
}
#primaryFilters{grid-template-columns:2fr 1fr 1fr 1fr}@media(max-width:650px){#primaryFilters{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#primaryFilters label:first-child,#primaryFilters label:has(#meal){grid-column:1/-1}#primaryFilters label{min-width:0}#primaryFilters select{font-size:13px;min-width:0}#primaryFilters #meal{font-size:14px}} 
.quality-guidance{padding:10px;border-left:2px solid #d6a85a;background:#252329;border-radius:6px;font-size:12px;line-height:1.5;color:#e5d8bb}.quality-guidance p{margin:5px 0 10px}.quality-guidance a{display:inline-block;margin:3px 8px 3px 0}
.estimate-label{font-size:12px;font-weight:650;color:#9be8c0;margin:7px 0 3px;line-height:1.45;overflow-wrap:anywhere}
#table .desktop-detail{display:grid;gap:6px;padding:6px 0;line-height:1.5}#table td{padding-top:8px;padding-bottom:8px}#table td:last-child details{font-size:12px}#table td:last-child select{max-width:100%}#table .foodname{font-size:14px}#table .quality,.food-row .warning{margin-top:3px}.food-row .meta{font-size:12px;color:var(--muted)}@media(max-width:650px){.food-row{padding:11px 0}.food-row details{margin-top:3px}.food-row summary{padding:5px 0}}
</style><main><div class="top"><div><div class="brand-kicker">UMD DINING</div><h2>Macro Explorer</h2></div><button id="openFilters" aria-haspopup="dialog">Filters ☷</button></div><div class="controls" id="primaryFilters"><label>Search<input id="search" placeholder="Food name"></label><label>Menu date<select id="menuDate"></select></label><label>Dining hall<select id="hall"></select></label><label>Meal<select id="meal"></select></label></div><dialog id="filtersDialog" aria-labelledby="filterTitle"><div class="drawer-head"><h3 id="filterTitle">Filters</h3><button id="closeFilters">Done</button></div><div id="advancedFilters"><div class="controls"><label>Station<select id="station"></select></label><label>Display basis<select id="basis"><option value="serving">Per serving</option><option value="100g">Per 100 g</option><option value="100kcal">Per 100 kcal</option></select></label><label>Min protein (g)<input id="minP" type="number" min="0" value="0"></label><label>Protein planning basis<select id="proteinPlan"><option value="estimate">Best-supported values</option><option value="published">Published values</option><option value="conservative">Cutting / evidence-first</option><option value="stress">Optional oil stress test</option></select><small>Cutting mode retains usable nutrition without assuming extra oil; material concerns are backup options. The optional oil stress test is hypothetical, not a recipe estimate. Unknown weight alone does not lower rank.</small></label><label>Lean protein: minimum g/100 g<input id="minProteinDensity" type="number" min="0" max="100" step="0.5" value="0"><small>Optional: 0 ranks all recognized protein dishes. Known weights must meet any positive minimum; unknown weights remain labeled.</small></label><label>Max calories<input id="maxC" type="number" min="0" placeholder="Any"></label><label>Max fat (g)<input id="maxF" type="number" min="0" placeholder="Any"></label><label>Data quality<select id="quality"><option value="all">All rows</option><option value="clean">Plausible only</option><option value="questionable">Questionable only</option><option value="error">Likely erroneous only</option><option value="noerror">Hide likely erroneous</option><option value="flag">All flagged</option></select></label><button id="csv">Export CSV</button></div></div><details id="exclusions"><summary id="excludeSummary">Exclude stations or foods</summary><p class="muted">Deli and made-to-order Mongolian Grill are initially hidden. Salad Bar entrées and protein foods are included. Raw salad components and toppings can be hidden individually by category. Recheck them here to restore them. Uncheck stations to hide them across all dining halls (same station name). Use × Exclude food in any row to hide that food from all meals and stations. Exclusions are saved locally until you restore them or reset.</p><label><input type="checkbox" id="hideSaladComponents" checked> Hide raw salad components and toppings</label><label><input type="checkbox" id="hideGrillComponents" checked> Hide Mongolian Grill and build-your-own components</label><label><input type="checkbox" id="hideSaladTuna" checked> Hide Salad Bar plain tuna</label><div class="exclusion-list" id="stationChecks"></div><button id="resetExclusions">Reset all exclusions</button><div class="exclusion-list" id="foodChips"></div></details></dialog><div class="controls" id="tabs"><button data-mode="protein"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 5 13h7l-1 9 8-11h-7z"/></svg><span>Lean protein</span></button><button data-mode="volume"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16c0 6-3.6 9-8 9s-8-3-8-9Z"/><path d="M8 8c-1-2 1-3 1-5M12 8c-1-2 1-3 1-5M16 8c-1-2 1-3 1-5"/></svg><span>High volume</span></button><button data-mode="carbs"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V3M12 8C7 8 5 5 5 3c5 0 7 3 7 5ZM12 13c5 0 7-3 7-5-5 0-7 3-7 5ZM12 18c-5 0-7-3-7-5 5 0 7 3 7 5Z"/></svg><span>Satiating carbs</span></button><button data-mode="all"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><span>Browse</span></button></div><label id="volumeControl" hidden>Volume category<select id="volumeCategory"><option value="cookedFruit">Cooked vegetables &amp; fruit</option><option value="raw">Raw vegetables and salad</option></select></label><p id="loadStatus" class="muted"></p><h3 id="sectionTitle">Lean protein</h3><details id="sourceInfo"><summary>Ranking method &amp; data notes</summary><p id="method" class="muted"></p><p>UMD published values unless labeled USDA reference estimate. Quality checks are heuristics. Do not rely on this site for allergen safety. <a href="https://nutrition.umd.edu/">Official UMD nutrition</a>.</p></details><div id="incompleteProtein" class="quality-guidance" role="status" hidden></div><p id="count"></p><button id="restoreRank" hidden>Restore suggested order</button><button id="rankToggle" hidden>Show all ranked options</button><div id="mobileSort"><label>Sort by<select id="mobileSortKey"></select></label><button id="mobileDirection" aria-label="Change sort direction">↓</button></div><section id="mobileList" class="food-list"></section><div class="table-wrap"><table id="table"></table></div></main>`;
  const $=id=>root.getElementById(id);
  for(const date of [...dates.keys()].sort()){
    const label=date===localToday?'Today':new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
    $('menuDate').add(new Option(label,date));
  }
  $('menuDate').value=snapshot.date;
  $('menuDate').onchange=()=>{const url=new URL(location.href);url.searchParams.set('menuDate',$('menuDate').value);location.replace(url.href);};
  $('openFilters').onclick=()=>$('filtersDialog').showModal();
  $('closeFilters').onclick=()=>$('filtersDialog').close();
  function options(el,values,previous=''){el.replaceChildren(new Option('All',''));const order=['Breakfast','Brunch','Lunch','Dinner','Unknown'];for(const v of [...new Set(values)].sort((a,b)=>el.id==='meal'?(order.indexOf(a)<0?99:order.indexOf(a))-(order.indexOf(b)<0?99:order.indexOf(b)):a.localeCompare(b)))el.add(new Option(el.id==='hall'?v.replace(/^Yahentamitsi Dining Hall$/i,'Yahentamitsi'):v,v));if([...el.options].some(o=>o.value===previous))el.value=previous;}
  const strings=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'):[];
  const excludedFoods=new Set(strings(preferences.foods)),excludedStations=new Set(strings(preferences.stations));
  if(!(Number(preferences.foodDefaultsVersion)>=1))excludedFoods.add('watermelon');
  if(!(Number(preferences.foodDefaultsVersion)>=2))excludedFoods.add('cottage cheese');
  let hideSaladComponents=preferences.hideSaladComponents!==false;
  let hideGrillComponents=preferences.hideGrillComponents!==false,hideSaladTuna=preferences.hideSaladTuna!==false;
  const grillIds=new Set(data.filter(r=>/mongolian grill\s+(?:made to ord(?:er)?|build your own)/i.test(r.station)).map(r=>r.recipe_portion));
  // Apply once to existing and new installations; users may restore stations afterward.
  if(!(Number(preferences.stationDefaultsVersion)>=1)){
    for(const station of ['Deli','Mongolian Grill Made to Ord','Mongolian Grill Made to Order'])excludedStations.add(station);
    for(const station of new Set(data.map(r=>r.station))){
      if(/^mongolian grill\s+(?:made to ord(?:er)?|build your own)$/i.test(station.trim())||/^deli$/i.test(station.trim()))excludedStations.add(station);
    }
  }
  if(!(Number(preferences.stationDefaultsVersion)>=2)){
    excludedStations.add('Salad Bar');
    for(const station of new Set(data.map(r=>r.station)))if(/^salad bar$/i.test(station.trim()))excludedStations.add(station);
  }
  // Restore Woks once for existing installations; retain subsequent user exclusions.
  if(!(Number(preferences.stationDefaultsVersion)>=5)){
    for(const station of excludedStations)if(/^salad bar$/i.test(station.trim()))excludedStations.delete(station);
  }
  if(!(Number(preferences.stationDefaultsVersion)>=4)){
    for(const station of excludedStations)if(/^woks$/i.test(station.trim()))excludedStations.delete(station);
  }
  const foodKey=r=>r.food.trim().toLowerCase().replace(/^(?:(?:fresh|cut|sliced|diced|seedless)\s+)*watermelon(?:\s+(?:wedges|chunks|cubes|slices))?$/, 'watermelon').replace(/^diced green peppers?$/, "diced green pepper");
  const clockParts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(new Date());
  const minutes=Number(clockParts.find(p=>p.type==='hour').value)*60+Number(clockParts.find(p=>p.type==='minute').value);
  const defaultMeal=minutes<630?'Breakfast':minutes<960?'Lunch':'Dinner';
  options($('hall'),loaded,typeof preferences.hall==='string' && (preferences.hall===''||loaded.includes(preferences.hall))?preferences.hall:current?.[0]||'');
  $('hall').options[0].textContent='All halls';
  // Use common time windows rather than overlapping source meal labels.
  const mealMatches=r=>!$('meal').value||r.meal===$('meal').value||(['Breakfast','Lunch'].includes($('meal').value)&&r.meal==='Brunch')||r.meal==='Unknown';
  const hallRows=()=>data.filter(r=>!$('hall').value||r.hall===$('hall').value);
  function refreshMeals(preferred=defaultMeal){
    const meals=hallRows().map(r=>r.meal);
    const brunch=meals.includes('Brunch');
    const el=$('meal');
    el.replaceChildren(new Option('All day',''));
    el.add(new Option('Breakfast (open–10:30 am)'+(brunch?' + brunch':''),'Breakfast'));
    el.add(new Option('Lunch (10:30 am–4 pm)'+(brunch?' + brunch':''),'Lunch'));
    el.add(new Option('Dinner (4 pm–close)','Dinner'));
    el.value=[...el.options].some(o=>o.value===preferred)?preferred:'';
    refreshStations();
  }
  function refreshStations(){options($('station'),hallRows().filter(mealMatches).map(r=>r.station),$('station').value);}
  refreshMeals();
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));const today=parts.year+'-'+parts.month+'-'+parts.day;
  $('loadStatus').textContent='Menu date: '+(snapshot.date||snapshot.retrieved_at?.slice(0,10)||'Unknown')+' • '+(snapshot.complete_recipes===undefined?'Pilot samples only':snapshot.complete_recipes+' of '+snapshot.unique_recipes+' recipes have complete macros')+' • '+loaded.join(', ')+(snapshot.date&&snapshot.date>today?' • Upcoming menu; subject to change.':snapshot.date&&snapshot.date<today?' • Older snapshot; check official source.':'')+(snapshot.refresh_error?' • Refresh stopped early.':'')+' • Missing nutrition shown as —. Ingredient lists: '+new Set(data.filter(r=>r.ingredients).map(r=>r.recipe_portion)).size+' recipes.';
  const diagnosticDetails=document.createElement('details'),diagnosticTitle=document.createElement('summary');diagnosticTitle.textContent='Menu coverage diagnostics';diagnosticDetails.append(diagnosticTitle);
  for(const hall of loaded){const items=data.filter(r=>r.hall===hall);const line=document.createElement('div');line.className='muted';line.textContent=hall.replace(/^Yahentamitsi Dining Hall$/i,'Yahentamitsi')+': '+items.length+' distinct placements; '+items.filter(r=>[r.cal,r.p,r.carb,r.fat].every(v=>v!==null)).length+' with complete nutrition';diagnosticDetails.append(line);}
  if(currentResult.cached||futureResult.cached)$('loadStatus').textContent+=' • Saved menu data used; check official source for changes.';
  const fullStatus=$('loadStatus').textContent;
  const statusLine=document.createElement('div');statusLine.textContent=fullStatus;diagnosticDetails.insertBefore(statusLine,diagnosticTitle.nextSibling);
  $('loadStatus').textContent=(snapshot.complete_recipes===undefined?'Pilot menu':snapshot.complete_recipes+'/'+snapshot.unique_recipes+' recipes complete')+(snapshot.date&&snapshot.date>today?' · Upcoming menu':snapshot.date&&snapshot.date<today?' · Older snapshot':'')+(snapshot.refresh_error?' · Refresh stopped early':'');
  if(currentResult.cached||futureResult.cached)$('loadStatus').textContent+=' · Saved menu data';
  // Also inspect old snapshots that predate collector coverage metadata.
  const coverageNotices=[...(snapshot.menu_coverage||[])];
  for(const hall of loaded)for(const meal of ['Lunch','Dinner']){
    if(coverageNotices.some(n=>n.hall===hall&&n.meal===meal))continue;
    const names=new Set(snapshot.labels.filter(r=>r.hall===hall&&r.meal===meal).map(r=>r.station.trim().toLowerCase()));
    const missing=[...names].filter(s=>s.endsWith(' sides')).map(s=>s.slice(0,-6)).map(s=>s==='good food gf'?'good food gluten free':s).filter(s=>!names.has(s));
    if(missing.length>=2)coverageNotices.push({hall,meal,missing_stations:missing});
  }
  if(coverageNotices.length){
    const warning=document.createElement('div');warning.setAttribute('role','status');
    warning.style.cssText='padding:10px 12px;margin:8px 0;border:1px solid #c79a50;border-radius:8px;color:#ffd28a;font-size:13px';
    warning.textContent=coverageNotices.map(n=>n.hall.replace(' Dining Hall','')+' '+n.meal+': potentially incomplete menu; missing entrée stations ('+n.missing_stations.join(', ')+').'+(n.fallback?' Showing earlier same-day menu from '+(n.source_retrieved_at?new Date(n.source_retrieved_at).toLocaleString('en-US',{timeZone:'America/New_York'}):'unknown time')+' ET.':'')).join(' • ')+' Verify availability with dining staff.';
    $('loadStatus').after(warning);
  }
  $('sourceInfo').append(diagnosticDetails);
  const stations=[...new Set(data.map(r=>r.station))].sort();
  function exclusionUI(){
    $('excludeSummary').textContent=`Exclude stations or foods (${excludedStations.size} stations, ${excludedFoods.size} foods hidden)`;
    $('stationChecks').replaceChildren();
    for(const name of stations){const label=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.checked=!excludedStations.has(name);cb.onchange=()=>{if(cb.checked)excludedStations.delete(name);else excludedStations.add(name);render();};label.append(cb,document.createTextNode(name));$('stationChecks').append(label);}
    $('foodChips').replaceChildren();
    for(const name of excludedFoods){const chip=document.createElement('span');chip.className='chip';const button=document.createElement('button');button.textContent='Restore';button.className='remove';button.onclick=()=>{excludedFoods.delete(name);render();};chip.append(document.createTextNode(data.find(r=>foodKey(r)===name)?.food||name),button);$('foodChips').append(chip);}
  }
  $('hideGrillComponents').checked=hideGrillComponents;
  $('hideSaladTuna').checked=hideSaladTuna;
  $('hideGrillComponents').onchange=()=>{hideGrillComponents=$('hideGrillComponents').checked;render();};
  $('hideSaladTuna').onchange=()=>{hideSaladTuna=$('hideSaladTuna').checked;render();};
  $('hideSaladComponents').checked=hideSaladComponents;
  $('hideSaladComponents').onchange=()=>{hideSaladComponents=$('hideSaladComponents').checked;render();};
  $('resetExclusions').onclick=()=>{excludedFoods.clear();excludedStations.clear();hideSaladComponents=false;hideGrillComponents=false;hideSaladTuna=false;$('hideGrillComponents').checked=false;$('hideSaladTuna').checked=false;$('hideSaladComponents').checked=false;render();};
  let key='ratio',desc=true,shown=[],mode='protein',showAllRanked=false,rankedCount=0;
  const basisByMode={all:'serving',protein:'100kcal',volume:'100g',carbs:'100g'};
  for(const k of Object.keys(basisByMode))if((k!=='protein'||preferences.basisVersion===2)&&['serving','100g','100kcal'].includes(preferences.basis?.[k]))basisByMode[k]=preferences.basis[k];
  $('basis').value=basisByMode[mode];
  $('proteinPlan').value=preferences.proteinPlanVersion===3&&['published','estimate','conservative','stress'].includes(preferences.proteinPlan)?preferences.proteinPlan:'conservative';
  const savedDensity=!(Number(preferences.proteinDefaultsVersion)>=1)&&[8,10].includes(preferences.minProteinDensity)?0:preferences.minProteinDensity;
  $('minProteinDensity').value=typeof savedDensity==='number'&&Number.isFinite(savedDensity)&&savedDensity>=0&&savedDensity<=100?savedDensity:0;
  const minProteinDensity=()=>{const v=$('minProteinDensity').valueAsNumber;return Number.isFinite(v)?Math.max(0,Math.min(100,v)):0;};
  function persist(){try{localStorage.setItem('umd-macro-preferences',JSON.stringify({foods:[...excludedFoods],stations:[...excludedStations],stationDefaultsVersion:5,foodDefaultsVersion:2,hideSaladComponents,hideGrillComponents,hideSaladTuna,proteinDefaultsVersion:1,proteinPlanVersion:3,proteinPlan:$('proteinPlan').value,minProteinDensity:minProteinDensity(),hall:$('hall').value,basisVersion:2,basis:{...basisByMode}}));}catch(e){console.warn(e);}}
  function recommendation(r){const result=rankDecision(r,mode,{minimum:minProteinDensity(),plan:$('proteinPlan').value,volumeCategory:$('volumeCategory').value});return result.excluded?null:result;}
  const cols=[['hall','Dining hall'],['food','Food'],['serving','Serving'],['grams','Weight (g)'],['meal','Meal'],['station','Station'],['cal','Calories'],['p','Protein (g)'],['carb','Carbs (g)'],['fat','Fat (g)'],['ratio','P/100 kcal'],['quality','Data quality'],['flags','Data flags'],['score','Recommendation score'],['reason','Why recommended']];

  const fmt=v=>v==null?'—':String(+v.toFixed(1));
  function displayLocations(r){
    return compactLocations(r.locations).map(full=>({full,short:full.split(' • ').filter((p,i)=>i===0?p!==$('hall').value:i===1?p!==$('meal').value:true).join(' • ').replace(/^Yahentamitsi Dining Hall(?= • |$)/i,'Yahentamitsi')}));
  }
  function compactWarnings(r){
    const notes=[];
    if(r.locations?.some(l=>l.meal==='Brunch'))notes.push('Brunch · serving times may vary');
    if(r.locations?.some(l=>l.meal==='Unknown'))notes.push('Meal time unconfirmed');
    const status=nutritionDisplayStatus(r);if(status)notes.push(status);
    if(r.provisionalDensity)notes.push('Provisional rank · weight unknown');
    if(mode==='protein'&&r.confidence?.tier==='uncertain'&&r.reference&&r.recipePlanningProxy)notes.push('Backup option');
    if(r.preparation&&!r.proteinScenario&&!r.oilScenario)notes.push(r.preparation.trackingExtraFatPer100g?'Optional tracking allowance in details':'Preparation uncertain');
    if(fryingOilWarning(r))notes.push('Frying oil uncertain');
    return [...new Set(notes)].join(' · ');
  }
  function renderMobile(){
    const list=$('mobileList');
    list.replaceChildren();
    $('sectionTitle').textContent=({all:'Browse foods',protein:'Lean protein',volume:'High volume',carbs:'Satiating carbs'})[mode];
    const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
    const location=r=>compactLocations(r.locations).join(' · ');
    const basisLabel=r=>r.displayBasis==='100g'?'per 100 g':r.displayBasis==='100kcal'?'per 100 kcal':'per serving';
    const metricFor=r=>{
      const metrics={ratio:[r.ratio,'g protein / 100 kcal'],volumeOrder:[r.density,'kcal / 100 g'],density:[r.density,'kcal / 100 g'],score:[r.score,'satiety score'],cal:[r.cal,'kcal · '+basisLabel(r)],p:[r.p,'g protein · '+basisLabel(r)],carb:[r.carb,'g carbs · '+basisLabel(r)],fat:[r.fat,'g fat · '+basisLabel(r)]};
      return metrics[key]||[null,''];
    };
    const macroLine=r=>{
      const line=el('div','macro-line');
      for(const [k,l,cls] of [['cal','kcal','energy'],['p','P','p'],['carb','C','c'],['fat','F','f']]){
        const item=el('span',cls);
        item.append(el('strong','',fmt(r[k])+(k!=='cal'&&r[k]!=null?'g':'')),document.createTextNode(' '+l));
        line.append(item);
      }
      line.setAttribute('aria-label','Calories and macros '+basisLabel(r));
      return line;
    };
    if(!shown.length){list.append(el('p','muted','No matching foods. Try changing your filters or display basis.'));return;}
    for(const r of shown){
      const article=el('article','food-row'), main=el('div','row-main'), left=el('div','');
      left.append(el('h4','',r.food));for(const {full:line,short} of displayLocations(r)){const loc=el('div','location',short);loc.title=line;if(/^Yahentamitsi Dining Hall\s*•.*•\s*Good Food Gluten Free$/i.test(line))loc.style.color='#7dd3fc';left.append(loc);}
      const [metric,unit]=metricFor(r);
      main.append(left);
      if(unit){const primary=el('div','primary-metric',fmt(metric));primary.append(el('small','',unit));main.append(primary);}
      article.append(main);
      if(mode==='protein'&&r.proteinTradeoff)article.append(el('div','meta',r.proteinTradeoff));
      if(r.reference&&!r.recipePlanningProxy)article.append(el('div','meta','USDA reference'+(r.weightEstimated?' · portion estimated':'')));
      const warning=compactWarnings(r);if(warning)article.append(el('div','warning',warning));
      if(r.locations.some(l=>lateBreakfast(l,snapshot.date,840)))article.append(el('div','warning','Typically until 2 PM weekdays'));
      if(r.displayBasis!==$('basis').value)article.append(el('div','meta',basisLabel(r)+' · weight unavailable'));
      article.append(macroLine(r));
      const details=el('details',''),summary=el('summary','','Serving & details'),body=el('div','detail-content');
      body.append(el('div','','Serving: '+r.serving+(r.grams?' ('+Math.round(r.grams)+' g)':'')));
      if(r.planningServing){const o=r.planningServing;body.append(el('div','','Planning macros per serving: '+fmt(o.cal)+' kcal · '+fmt(o.p)+' g P · '+fmt(o.carb)+' g C · '+fmt(o.fat)+' g F'));}
      if(r.confidence)body.append(el('div','',r.confidence.label));
      if(r.preparation)body.append(el('div','',r.preparation.reason));
      if(proteinTrackingNote(r))body.append(el('div','',proteinTrackingNote(r)));
      if(fryingOilWarning(r))body.append(el('div','',fryingOilWarning(r)));
      if(r.locations.some(l=>lateBreakfast(l,snapshot.date,840)))body.append(el('div','','Breakfast station lunch service: typically until 2 PM on weekdays. Availability may vary.'));
      if(r.confidence?.reasons.length)body.append(el('div','','Nutrition caveats: '+r.confidence.reasons.join(' • ')));
      if(r.flags)body.append(el('div','warning',r.flags));
      if(r.proteinScenario){const o=r.original;body.append(el('div','','Published UMD per serving: '+fmt(o.cal)+' kcal · '+fmt(o.p)+' g P · '+fmt(o.carb)+' g C · '+fmt(o.fat)+' g F. '+r.proteinScenario.reason));}
      if(r.oilScenario){const o=r.original;body.append(el('div','','Original UMD per serving: '+fmt(o.cal)+' kcal · '+fmt(o.fat)+' g fat. '+r.oilScenario.reason));}
      appendQualityGuidance(body,r,r.displayBasis==='100g'?'100g':'serving');
      if(r.tags)body.append(el('div','',r.tags));
      body.append(el('div','',r.ingredients?'Ingredients (UMD): '+r.ingredients:r.ingredientsChecked?'Ingredient list unavailable from UMD.':'Ingredient list not yet collected.'));
      if(r.ingredients)body.append(el('div','','Ingredient checks are screening heuristics, not measured composition.'));
      if(r.reason)body.append(el('div','',r.reason));
      if(r.reference){
        body.append(el('div','','Reference estimate: '+r.reference+'; published values per original serving ('+(r.umdServing||r.serving)+'): '+fmt(r.umdCal)+' kcal, '+fmt(r.umdP)+'g P, '+fmt(r.umdCarb)+'g C, '+fmt(r.umdFat)+'g F.'));
        const a=el('a','','Reference source');a.href=r.referenceUrl;a.target='_blank';a.rel='noopener noreferrer';body.append(a);
      }
      if(r.url&&r.url.startsWith('https://nutrition.umd.edu/label.aspx?')){const a=el('a','','Official nutrition label');a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
      const actions=el('div','detail-actions'),hide=el('button','','Hide food'),station=el('select','');
      hide.onclick=()=>{excludedFoods.add(foodKey(r));render();};
      station.setAttribute('aria-label','Hide station for '+r.food);station.add(new Option('Hide station…',''));
      for(const n of [...new Set(r.locations.map(l=>l.station))].sort())station.add(new Option(n,n));
      station.onchange=()=>{if(station.value){excludedStations.add(station.value);render();}};
      actions.append(hide,station);body.append(actions);details.append(summary,body);article.append(details);list.append(article);
    }
  }
  function render(){const basis=$('basis').value;const min=Number($('minP').value||0),maxC=$('maxC').value===''?Infinity:Number($('maxC').value),maxF=$('maxF').value===''?Infinity:Number($('maxF').value);const q=$('quality').value;
    persist();
    exclusionUI();
    const scoped=hallRows().filter(r=>mealMatches(r)&&(!$('station').value||r.station===$('station').value));
    const hiddenReason=r=>mode==='protein'&&/^salad bar$/i.test(r.station.trim())?'Salad Bar excluded from protein recommendations':mode==='carbs'&&/^salad bar$/i.test(r.station.trim())&&!isFruit(normalizedFoodName(r.food))?'Salad Bar excluded from carb recommendations':excludedFoods.has(foodKey(r))?'Food excluded in preferences':excludedStations.has(r.station)?'Station excluded in preferences: '+r.station:hideGrillComponents&&grillComponent(r,grillIds)?'Mongolian Grill / build-your-own component':hideSaladTuna&&saladTuna(r)?'Salad Bar tuna excluded in preferences':hideSaladComponents&&saladComponent(r)&&!(mode==='volume'&&$('volumeCategory').value==='raw')?'Raw salad component or topping': '';
    const selected=scoped.filter(r=>!hiddenReason(r));
    const notice=$('incompleteProtein');
    notice.replaceChildren();
    const unranked=new Map();
    if(mode==='protein')for(const r of selected){
      if(classifyProteinRecipe(r).decision==='exclude'||!r.food.toLowerCase().includes($('search').value.toLowerCase()))continue;
      const reason=proteinRankBlock(r,minProteinDensity(),basis);
      if(reason&&reason!=='Excluded by preference')unranked.set(r.food+' — '+reason,{food:r.food,reason,row:r});
    }
    const hidden=new Map();
    for(const r of scoped){const reason=hiddenReason(r);if(reason&&r.food.toLowerCase().includes($('search').value.toLowerCase()))hidden.set(JSON.stringify([r.food,r.station,reason]),{food:r.food,station:r.station,reason});}
    notice.hidden=!(mode==='protein'&&unranked.size)&&!hidden.size;
    if(mode==='protein'&&unranked.size){
      const title=document.createElement('strong');title.textContent=unranked.size+' additional protein options (unranked)';notice.append(title);
      const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Show available dishes and why not scored';details.open=true;details.append(summary);
      for(const {food,reason,row} of [...unranked.values()].sort((a,b)=>a.food.localeCompare(b.food))){const line=document.createElement('div');line.textContent=food+' — '+reason+' · '+row.serving; if(row.url&&row.url.startsWith('https://nutrition.umd.edu/label.aspx?')){const link=document.createElement('a');link.href=row.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=' Official label';line.append(link);}details.append(line);}
      notice.append(details);
    }
    if(hidden.size){
      const details=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent=hidden.size+' hidden food/station entries — review exclusions';
      details.open=false;details.append(summary);
      const note=document.createElement('div');note.textContent='Preference exclusions, not nutrition errors. Includes every hidden food in the selected hall, meal, station and search.';
      details.append(note);
      for(const {food,station,reason} of [...hidden.values()].sort((a,b)=>a.food.localeCompare(b.food)||a.station.localeCompare(b.station))){
        const line=document.createElement('div');line.textContent=food+' · '+station+' — '+reason;details.append(line);
      }
      notice.append(details);
    }
    const excluded=selected.filter(r=>!r.grams).length;
    shown=selected.filter(r=>basis==='100g'?(r.grams||mode==='carbs'):basis==='100kcal'?Number.isFinite(r.cal)&&r.cal>0:true).map(base=>{const r=base;const f=basis==='100g'&&r.grams?100/r.grams:1;return {...r,displayBasis:basis==='100g'&&!r.grams?'serving':basis,original:r,published:base,...Object.fromEntries(['cal','p','carb','fat'].map(k=>[k,r[k]===null?null:r[k]*f]))};}).filter(r=>r.food.toLowerCase().includes($('search').value.toLowerCase())&&(basis==='100kcal'||mode==='protein'||min===0||r.p!==null&&r.p>=min)&&(basis==='100kcal'||maxC===Infinity||r.cal!==null&&r.cal<=maxC)&&(basis==='100kcal'||maxF===Infinity||r.fat!==null&&r.fat<=maxF)&&(q==='all'||q==='clean'&&r.severity===0||q==='questionable'&&r.severity===1||q==='error'&&r.severity===2||q==='noerror'&&r.severity<2||q==='flag'&&r.severity>0));
    if(mode!=='all'){
      shown=shown.map(r=>{const rec=recommendation(r.original);if(!rec)return null; const factor=basis==='100g'?1:r.grams/100;return rec.proteinScenario?{...r,...rec,cal:r.cal+rec.proteinScenario.extraCal*(basis==='100g'?100/r.grams:1),fat:r.fat+rec.proteinScenario.extraFat*(basis==='100g'?100/r.grams:1)}:rec.oilScenario?{...r,...rec,cal:r.cal+rec.oilScenario.extraCal*factor,fat:r.fat+rec.oilScenario.extraFat*factor}: {...r,...rec};}).filter(Boolean).filter(r=>basis==='100kcal'||r.cal<=maxC&&r.fat<=maxF);
      shown.sort((a,b)=>mode==='volume'?volumeOrder(a,b):b.score-a.score);
    }
    if(basis==='100kcal')shown=shown.filter(r=>Number.isFinite(r.cal)&&r.cal>0).map(r=>({...r,planningServing:{cal:r.cal,p:r.p,carb:r.carb,fat:r.fat},...Object.fromEntries(['cal','p','carb','fat'].map(k=>[k,r[k]===null?null:100*r[k]/r.cal])),cal:100})).filter(r=>(min===0||mode==='protein'||r.p>=min)&&(maxC===Infinity||r.cal<=maxC)&&(maxF===Infinity||r.fat!==null&&r.fat<=maxF));
    shown=groupFoods(shown);
    if(mode==='protein')shown=proteinComparison(shown);
    rankedCount=shown.length;
    shown.sort((a,b)=>{if(mode==='protein'&&key==='ratio'&&desc&&['conservative','stress'].includes($('proteinPlan').value)&&a.cuttingTier!==b.cuttingTier)return a.cuttingTier-b.cuttingTier;if(mode==='volume'&&key==='volumeOrder')return volumeOrder(a,b);const x=a[key],y=b[key];if(['cal','p','carb','fat'].includes(key)&&a.displayBasis!==b.displayBasis){if(a.displayBasis===basis)return -1;if(b.displayBasis===basis)return 1;}if(x==null)return y==null?0:1;if(y==null)return -1;return (typeof x==='string'?x.localeCompare(y):x-y)*(desc?-1:1);});
    if(mode!=='all'&&mode!=='protein'&&!showAllRanked)shown=shown.slice(0,5);
    $('rankToggle').hidden=mode==='all'||mode==='protein'||rankedCount<=5; $('restoreRank').hidden=mode==='all'||key===(mode==='volume'?'volumeOrder':mode==='protein'?'ratio':'score');
    $('rankToggle').textContent=showAllRanked?'Show top 5':`Show all ${rankedCount} ranked options`;
    $('minP').disabled=mode==='protein'; $('volumeControl').hidden=mode!=='volume';
    $('method').textContent=({all:'Browse all available foods alphabetically by default, including questionable records. Search by food name or change the sort order to compare macros. Station and food exclusions still apply.',protein:'Recognized protein dishes across cuisines, ranked by protein per 100 kcal. Extra calories compare the same 100 g protein against the highest-efficiency sufficiently supported option in the current filtered results, excluding Good Food Gluten Free at Yahentamitsi only; this is a comparison, not a meal target. Cutting mode is the default: less uncertain labels rank first, using published values or supported references without adding hypothetical fat. Listed oil with low reported fat is a preparation caveat, not proof of missing calories. The optional oil stress test applies a hypothetical total-fat floor or component oil. Suspicious protein values are screened, not arbitrarily reduced. Best-supported and published modes remain available. '+(minProteinDensity()>0?'Minimum '+minProteinDensity()+' g protein per 100 g where weight is known; qualifying entrées with unknown weights included and labeled.':'No density minimum; unknown weights included.')+' Adjust the density minimum in Filters. Deli-style sliced meats and diced meat toppings are excluded from recommendations but remain in Browse when station filters allow. Zero-calorie entries cannot be ranked.',volume:'Cooked vegetables and fruit are ranked together by calories per 100 g (lowest first). Raw vegetables and salad are available separately. Plain fruit remains eligible from Salad Bar unless explicitly excluded. Plain produce uses USDA reference nutrition; unknown weights use labeled estimated medium pieces or a 100 g reference portion. Low reported fat with listed cooking oil may receive an explicit +5 g fat/+45 kcal per 100 g tracking allowance. This is a planning assumption, not a verified upper bound. Cooked dishes with unresolved oil information or other questionable values are excluded. Macros use the selected display basis. Known weight required. ',carbs:'Suggested order (not measured satiety): research-informed food category 55%, calorie density 20%, protein efficiency 15%, low fat share 10%. When weight is unknown, omit the density component and normalize remaining weights; ranking is provisional. Category weights are heuristic, not measured satiety indices (Holt et al., 1995, PMID 7498104). Fiber is unavailable. Compare per 100 g by default; switch to per serving for foods without known weights. Use a macro header or the mobile sort menu to change ordering.'})[mode]+(mode==='all'?'':mode==='protein'?' Standalone condiments are excluded. Questionable entrées with usable protein and calories remain visible with warnings; likely erroneous values and unreliable protein/calorie ratios without a reference remain in Browse.':(mode==='volume'?' Unresolved questionable rows excluded; reference estimates and oil allowances labeled.':' Likely erroneous rows and unmatched questionable rows excluded; reference estimates and prepared potato or legume oil allowances labeled.'));
    for(const b of root.querySelectorAll('[data-mode]')){b.setAttribute('aria-pressed',String(b.dataset.mode===mode));}
    // Preserve the earlier confidence-aware ordering and top-five selection.
    $('count').textContent=`${shown.length}${mode==='all'?'':` of ${rankedCount} ranked options`} grouped food options · ${$('hall').value.replace(/^Yahentamitsi Dining Hall$/i,'Yahentamitsi')||'All dining halls'} · ${$('meal').value||'All meals'} · ${selected.length} matching menu placements • ${shown.filter(r=>r.severity===0).length} plausible / ${shown.filter(r=>r.severity===1).length} questionable / ${shown.filter(r=>r.severity===2).length} likely erroneous`+(basis==='100g'?` • ${excluded} selected rows lack weight${mode==='carbs'?' (eligible carbs shown per serving)':' and are excluded'}`:'')+(data.some(r=>r.meal==='Unknown'||r.station==='Unknown')?' • Some meal/station labels could not be determined.':'');
    const fullCount=$('count').textContent;
    $('count').title=fullCount;
    $('count').textContent=shown.length+(mode==='all'?' foods':' of '+rankedCount+' options')+(shown.some(r=>r.severity&&!r.reference)?' · '+shown.filter(r=>r.severity&&!r.reference).length+' uncertain labels':'')+(basis==='100g'&&excluded?' · '+excluded+' without weight':'')+(data.some(r=>r.meal==='Unknown'||r.station==='Unknown')?' · Unknown locations':'');
    let countDetails=$('countDetails');if(!countDetails){countDetails=document.createElement('p');countDetails.id='countDetails';countDetails.className='muted';$('sourceInfo').append(countDetails);}countDetails.textContent=fullCount;
    renderMobile();
    const t=$('table');t.replaceChildren();
    const visible=mode==='volume'?[['food','Food / location'],['density','Cal/100 g'],...(basis==='serving'?[['cal','Cal/serving']]:[]),['p','P (g)'],['carb','C (g)'],['fat','F (g)']]:[['food','Food / location'],['cal',basis==='100g'?(mode==='carbs'?'Calories (see basis)':'Cal/100 g'):basis==='100kcal'?'Cal/100 kcal':'Cal/serving'],['p','P (g)'],['carb','C (g)'],['fat','F (g)'],['ratio','P/100']]; if(mode==='carbs')visible.splice(visible.findIndex(c=>c[0]==='ratio'),1);
    const sortOptions=visible.map(([k,label])=>[k==='density'?'density':k,label]);
    if(mode!=='all'&&mode!=='protein'&&mode!=='volume')sortOptions.unshift(['score','Suggested ranking']);
    if(mode==='protein'&&!sortOptions.some(([k])=>k==='ratio'))sortOptions.unshift(['ratio','Protein efficiency']);
    const ms=$('mobileSortKey');ms.replaceChildren(...sortOptions.map(([k,label])=>new Option(label,k)));
    if(sortOptions.some(([k])=>k===(key==='volumeOrder'?'density':key)))ms.value=key==='volumeOrder'?'density':key;
    $('mobileDirection').textContent=desc?'↓':'↑';
    $('mobileDirection').setAttribute('aria-label',desc?'Descending; change to ascending':'Ascending; change to descending');
    const h=t.createTHead().insertRow();
    for(const [k,label] of visible){const th=document.createElement('th');if(k!=='food')th.className='n metric-'+k;th.textContent=label+(k==='density'&&key==='volumeOrder'?' ↑':k===key?(desc?' ↓':' ↑'):'');th.onclick=()=>{desc=key===k?!desc:!['food','density','fatDensity'].includes(k);key=k;render();};h.append(th);}
    const actionHeader=document.createElement('th');actionHeader.textContent='Actions';h.append(actionHeader);
    const b=t.createTBody();
    for(const r of shown){const tr=b.insertRow();if(r.severity&&!r.reference)tr.className=r.severity===2?'error':'warn';
      for(const [k,label] of visible){const td=tr.insertCell();td.dataset.label=label;const v=r[k];
        if(k==='food'){
          const name=document.createElement('div');name.className='foodname';name.textContent=r.food;td.append(name);const detail=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');summary.textContent='Details';body.className='desktop-detail';detail.append(summary,body);if(r.url&&r.url.startsWith('https://nutrition.umd.edu/label.aspx?')){const official=document.createElement('a');official.href=r.url;official.textContent='Official label';official.target='_blank';official.rel='noopener noreferrer';body.append(official);}
          const meta=document.createElement('div');meta.className='meta';meta.textContent=r.displayBasis==='serving'?'Per serving: '+r.serving+(r.grams?' ('+Math.round(r.grams)+' g)':''):r.displayBasis==='100g'?'Per 100 g':'Per 100 kcal';body.append(meta);if(r.displayBasis!==basis)td.append(meta.cloneNode(true));for(const {full:locationText,short} of displayLocations(r)){const line=document.createElement('div');line.className='meta';line.textContent=short;line.title=locationText;if(/^Yahentamitsi Dining Hall\s*•.*•\s*Good Food Gluten Free$/i.test(locationText))line.style.color='#7dd3fc';td.append(line);}
          if(mode==='protein'&&r.proteinTradeoff){const note=document.createElement('div');note.className='meta';note.textContent=r.proteinTradeoff;td.append(note);}
          if(r.reference&&!r.recipePlanningProxy){const source=document.createElement('div');source.className='meta';source.textContent='USDA reference'+(r.weightEstimated?' · portion estimated':'');td.append(source);}
          const warning=compactWarnings(r);if(warning){const note=document.createElement('div');note.className='quality';note.textContent=warning;td.append(note);}
          if(mode==='protein'&&r.confidence){const note=document.createElement('div');note.className=r.confidence.tier==='uncertain'?'quality':'estimate-label';note.textContent=r.confidence.label;note.title=r.confidence.reasons.join(' • ');body.append(note);}
          if(fryingOilWarning(r)&&!(mode==='protein'&&r.confidence?.reasons.some(x=>x===fryingOilWarning(r)))){const note=document.createElement('div');note.className='quality';note.textContent=fryingOilWarning(r);body.append(note);}
          if(r.locations.some(l=>lateBreakfast(l,snapshot.date,840))){const note=document.createElement('div');note.className='meta';note.textContent='Breakfast station lunch service: typically until 2 PM on weekdays. Availability may vary.';body.append(note);const short=document.createElement('div');short.className='quality';short.textContent='Typically until 2 PM weekdays';td.append(short);}
          if(r.preparation&&!r.proteinScenario){const note=document.createElement('div');note.className='quality';note.textContent=r.preparation.reason;body.append(note);}
          if(proteinTrackingNote(r)){const note=document.createElement('div');note.className='estimate-label';note.textContent=proteinTrackingNote(r);body.append(note);}
          if(r.proteinScenario){const note=document.createElement('div');note.className='estimate-label';note.textContent='Planning scenario. Published UMD per serving: '+fmt(r.original.cal)+' kcal, '+fmt(r.original.p)+' g P, '+fmt(r.original.carb)+' g C, '+fmt(r.original.fat)+' g F. '+r.proteinScenario.reason;body.append(note);}
          if(r.oilScenario){const note=document.createElement('div');note.className='estimate-label';note.textContent='Conservative oil allowance (assumed): +45 kcal and +5 g fat per 100 g. UMD per serving: '+fmt(r.original.cal)+' kcal, '+fmt(r.original.fat)+' g fat.';body.append(note);}
          if(r.severity){const q=document.createElement('div');q.className='quality';q.textContent='Original UMD label — '+r.quality+': '+r.flags;body.append(q);appendQualityGuidance(body,r,r.displayBasis==='100g'?'100g':'serving');}
          if(r.reference){const badge=document.createElement('div');badge.className='estimate-label';badge.textContent=r.recipePlanningProxy?'Recipe planning estimate · assumed ingredient proportions; not verified':'USDA estimate · displayed macros and ranking use reference values';body.append(badge);const note=document.createElement('div');note.className='quality';note.textContent='Reference estimate used ('+r.reference+'). UMD per original serving ('+(r.umdServing||r.serving)+'): '+r.umdCal+' kcal, '+r.umdP+' g P, '+r.umdCarb+' g C, '+r.umdFat+' g F. ';const link=document.createElement('a');link.href=r.referenceUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Source';note.append(link);body.append(note);}


          {const d=document.createElement('details'),sum=document.createElement('summary');sum.textContent='Ingredients';d.append(sum,document.createTextNode(r.ingredients|| (r.ingredientsChecked?'Unavailable from UMD.':'Not yet collected.')));body.append(d);}if(r.tags){const tags=document.createElement('div');tags.className='meta';tags.textContent=r.tags;body.append(tags);}if(r.reason){const d=document.createElement('details'),sum=document.createElement('summary');sum.textContent='Why this option';d.append(sum,document.createTextNode(r.reason));body.append(d);}
          td.append(detail);
        }else{td.textContent=v==null?'—':typeof v==='number'?String(+v.toFixed(1)):v||'—';td.className='n metric-'+k;td.title=typeof v==='number'?String(v):'';}
      }
      const actions=tr.insertCell();const exclude=document.createElement('button');exclude.className='remove';exclude.textContent='× Food';exclude.title='Exclude this food from all stations and meals';exclude.onclick=()=>{excludedFoods.add(foodKey(r));render();};const menu=document.createElement('details'),menuTitle=document.createElement('summary');menuTitle.textContent='Hide…';menu.append(menuTitle,exclude);actions.append(menu);
      const stationSelect=document.createElement('select');stationSelect.className='remove';stationSelect.style.width='100%';stationSelect.setAttribute('aria-label','Exclude station for '+r.food);stationSelect.title='Exclude a station across all halls and meals';stationSelect.add(new Option('Hide station…',''));for(const name of [...new Set(r.locations.map(l=>l.station))].sort())stationSelect.add(new Option(name,name));stationSelect.onchange=()=>{if(stationSelect.value){excludedStations.add(stationSelect.value);render();}};menu.append(stationSelect);
    }
  }
  $('mobileSortKey').onchange=()=>{key=$('mobileSortKey').value;desc=!['food','density','volumeOrder','fatDensity'].includes(key);render();};
  $('mobileDirection').onclick=()=>{if(key==='volumeOrder')key='density';desc=!desc;render();};
  $('restoreRank').onclick=()=>{key=mode==='volume'?'volumeOrder':mode==='protein'?'ratio':'score';desc=mode!=='volume';render();};
  $('rankToggle').onclick=()=>{showAllRanked=!showAllRanked;render();};
  for(const b of root.querySelectorAll('[data-mode]'))b.onclick=()=>{window.scrollTo(0,0);basisByMode[mode]=$('basis').value;mode=b.dataset.mode;$('basis').value=basisByMode[mode];showAllRanked=false;key=mode==='volume'?'volumeOrder':mode==='all'?'food':mode==='protein'?'ratio':'score';desc=mode!=='volume'&&mode!=='all';render();};
  let renderedHall=$('hall').value;
  const changeHall=()=>{const hall=$('hall').value;if(hall===renderedHall)return;const meal=$('meal').value;$('station').value='';refreshMeals(meal);showAllRanked=false;render();renderedHall=hall;};
  $('hall').addEventListener('input',changeHall);
  $('hall').addEventListener('change',changeHall);
  $('meal').onchange=()=>{refreshStations();render();};
  for(const id of ['station','search','minP','minProteinDensity','proteinPlan','maxC','maxF','quality','volumeCategory'])$(id).oninput=render;
  $('basis').oninput=()=>{basisByMode[mode]=$('basis').value;if(mode==='volume'&&key==='cal'&&$('basis').value==='100g'){key='volumeOrder';desc=false;}render();};
  $('csv').onclick=()=>{const fields=[...cols.map(c=>c[0]),'recipe_portion','url','tags','ingredients','ingredientsChecked','density','fatDensity','reference','referenceUrl','umdServing','weightEstimated','confidence','preparation','proteinScenario','umdCal','umdP','umdCarb','umdFat'];const quote=v=>'"'+(typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'"+v:String(v??'')).replace(/"/g,'""')+'"';const csv=[['basis',...fields].map(quote).join(','),...shown.flatMap(g=>g.locations.map(loc=>({...g,...loc}))).map(r=>[r.displayBasis||$('basis').value,...fields.map(k=>k==='score'&&mode==='volume'?'':k==='confidence'?(r.confidence?.reasons.join(' | ')||''):k==='preparation'?(r.preparation?.reason||''):k==='proteinScenario'?(r.proteinScenario?.reason||''):typeof r[k]==='number'?+r[k].toFixed(4):(['umdCal','umdP','umdCarb','umdFat'].includes(k)?(r.published[k]??r.published[{umdCal:'cal',umdP:'p',umdCarb:'carb',umdFat:'fat'}[k]]):r[k]))].map(quote).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='umd-macros-'+$('basis').value+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  render();
}

if(typeof document!=='undefined')(async()=>{try{let preferences={};try{preferences=JSON.parse(localStorage.getItem('umd-macro-preferences')||'{}')||{};}catch{}await openExplorer(preferences);document.getElementById('loading').remove();}catch(e){document.getElementById('loading').textContent='Unable to load menu: '+e.message;console.error(e);}})();
