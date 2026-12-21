import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nutrientDifference,comparisonBars,formatAmount,barcode,identity,normalize,NUTRIENTS,visibleNutrients,amount,basisUnit,comparisonNote,validateConfig,validateReceipt,csv,productURL} from '../web/model.mjs';
const fixture=JSON.parse(readFileSync(new URL('../web/data/examples.json',import.meta.url)));
const config=JSON.parse(readFileSync(new URL('../web/config.json',import.meta.url)));
const base=()=>({status:'success',product:{code:'12345678',product_name:'Test food',serving_size:'30 g',product_quantity_unit:'g',nutriments:{fat_100g:0,fat_serving:0,sodium_100g:.2}}});
test('barcodes preserve leading zeros and accept spacing but reject URL/control syntax',()=>{assert.equal(barcode('0 69000-019832'),'069000019832');assert.equal(identity('0069000019832'),identity('069000019832'));assert.throws(()=>barcode('https://example.com'));assert.throws(()=>barcode('1234'));});
test('missing nutrient is not zero, and explicit zero survives',()=>{const p=normalize(base(),'2026-01-01');assert.equal(amount(p,NUTRIENTS.find(n=>n.id==='fat')),0);assert.equal(amount(p,NUTRIENTS.find(n=>n.id==='sugars')),null);});
test('standardized sodium grams convert to mg without using raw input unit',()=>{const raw=base();raw.product.nutriments.sodium_unit='mg';assert.equal(amount(normalize(raw,'2026-01-01'),NUTRIENTS.find(n=>n.id==='sodium')),200);});
test('serving requires an actual description and never derives missing values',()=>{let raw=base();delete raw.product.serving_size;assert.equal(amount(normalize(raw,'2026-01-01'),NUTRIENTS[1],'serving'),null);assert.equal(amount(normalize(base(),'2026-01-01'),NUTRIENTS[7],'serving'),null);});
test('explicit liquid nutrition basis overrides contradictory package mass',()=>{assert.equal(basisUnit({nutrition_data_per:'100ml',product_quantity_unit:'g'}),'mL');assert.equal(basisUnit({nutrition_data_per:'100g'}),null);assert.equal(basisUnit({serving_size:'1 bottle (355 ml)'}),'mL');});
test('mixed or unknown mass-volume basis is disclosed',()=>{assert.match(comparisonNote([{basisUnit:'g'},{basisUnit:'mL'}],'per100'),/mixes/);assert.match(comparisonNote([{basisUnit:null}],'per100'),/do not establish/);assert.match(comparisonNote([{serving:'20 g'},{serving:'40 g'}], 'serving'),/sizes differ/);});
test('source markup is data and untrusted image URLs never become links',()=>{const raw=base();raw.product.product_name='<img src=x onerror=alert(1)>';raw.product.image_front_small_url='javascript:alert(1)';const p=normalize(raw,'2026-01-01');assert.equal(p.name,raw.product.product_name);assert.equal(p.image,null);assert.match(p.source,/^https:\/\/world.openfoodfacts.org\/product\/12345678$/);});
test('empty allergen fields remain unknown, never a free-from claim',()=>{const p=normalize(base(),'2026-01-01');assert.deepEqual(p.allergens,[]);assert.deepEqual(p.traces,[]);});
test('receipt validation accepts real baseline and rejects duplicate UPC aliases',()=>{assert.equal(validateReceipt(fixture,24).length,fixture.records.length);const dupe={...fixture,records:[fixture.records[0],fixture.records[0]]};assert.throws(()=>validateReceipt(dupe,24),/duplicate/);assert.throws(()=>validateReceipt({...fixture,tool:'other'},24));});
test('capacity and starter shelf can expand without changing app code or fixed fixture assertions',()=>{const expanded={...config,maxProducts:8,exampleBarcodes:[...config.exampleBarcodes,'3017620422003'],initialBarcodes:[...config.initialBarcodes,'3017620422003']};assert.equal(validateConfig(expanded).maxProducts,8);assert.equal(validateConfig(expanded).initialBarcodes.length,config.initialBarcodes.length+1);assert.doesNotThrow(()=>validateConfig({...config,exampleBarcodes:[],initialBarcodes:[]}));});
test('unsafe request budgets and duplicate example aliases are rejected',()=>{assert.throws(()=>validateConfig({...config,requestsPerMinute:100}));assert.throws(()=>validateConfig({...config,requestIntervalMs:10}));assert.throws(()=>validateConfig({...config,exampleBarcodes:['069000019832','0069000019832']}));});
test('lookup accepts barcodes outside starter configuration and identifies the app',()=>{const url=new URL(productURL('3017620422003'));assert.equal(url.pathname,'/api/v3/product/3017620422003');assert.match(url.searchParams.get('User-Agent'),/CoolCode-LabelCompare/);});
test('CSV has units, qualifiers, source licence and formula-safe product text',()=>{const raw=base();raw.product.product_name='=1+1';raw.product.nutriments.sodium_modifier='<';const output=csv([normalize(raw,'2026-01-01')],'per100');assert.match(output,/Sodium \(mg\)/);assert.match(output,/"'=1\+1"/);assert.match(output,/,"200","<"$/);assert.match(output,/Open Food Facts contributors/);});
test('real milk record preserves the UPC alias, source photos and missing origins',()=>{const r=JSON.parse(readFileSync(new URL('./fixtures/milk.json',import.meta.url))),p=normalize(r.raw,r.capturedAt);assert.equal(identity(p.code),identity('68700104060'));assert.equal(p.brand,'Dairyland');assert.equal(p.quantity,'1 l');assert.equal(p.photos.length,3);assert.equal(p.origins,'');assert.equal(p.manufacturing,'');assert.equal(p.countries[0],'canada');assert.equal(p.categories,'Milks');});
test('real milk minerals and vitamins convert standardized grams with correct units',()=>{const r=JSON.parse(readFileSync(new URL('./fixtures/milk.json',import.meta.url))),p=normalize(r.raw,r.capturedAt);for(const [id,value,unit] of [['calcium',500,'mg'],['vitamin-d',5,'µg'],['vitamin-b12',2.1,'µg'],['cholesterol',25,'mg']]){const n=NUTRIENTS.find(x=>x.id===id);assert.equal(n.unit,unit);assert.ok(Math.abs(amount(p,n,'serving')-value)<1e-9);}assert.match(csv([p],'serving'),/Calcium \(mg\)/);assert.match(csv([p],'serving'),/Vitamin D \(µg\)/);});
test('optional nutrients only appear when reported, without turning missing into zero',()=>{const raw=base();let p=normalize(raw,'2026-01-01');assert.equal(visibleNutrients([p]).some(n=>n.id==='calcium'),false);raw.product.nutriments.calcium_100g=0;p=normalize(raw,'2026-01-01');assert.equal(visibleNutrients([p]).some(n=>n.id==='calcium'),true);assert.equal(amount(p,NUTRIENTS.find(n=>n.id==='calcium'),'serving'),null);});
test('additional photo links reject non-provider and executable URLs',()=>{const raw=base();raw.product.image_front_url='https://images.openfoodfacts.org.evil.test/front.jpg';raw.product.image_ingredients_url='javascript:alert(1)';raw.product.image_nutrition_url='https://images.openfoodfacts.org/images/products/test.jpg';assert.deepEqual(normalize(raw,'2026-01-01').photos,[{label:'Nutrition photo',url:raw.product.image_nutrition_url}]);});

test('small nonzero amounts stay distinct from zero and missing values',()=>{
  assert.equal(formatAmount(.000012345),'0.0000123');
  assert.equal(formatAmount(0),'0');
  assert.equal(formatAmount(null),'Not reported');
});
test('bars compare reported values only on a shared, known basis',()=>{
  const a=normalize(base()), b=normalize(base()), c=normalize(base());
  const sodium=NUTRIENTS.find(n=>n.id==='sodium');
  b.nutrients.sodium.per100=0;c.nutrients.sodium.per100=null;
  assert.deepEqual(comparisonBars([a,b,c],sodium,'per100'),[1,0,null]);
  assert.equal(comparisonBars([a,c],sodium,'per100'),null);
  assert.equal(comparisonBars([a,b],sodium,'serving'),null);
  b.basisUnit='mL';assert.equal(comparisonBars([a,b],sodium,'per100'),null);
  b.basisUnit='g';b.nutrients.sodium.modifier='<';
  assert.equal(comparisonBars([a,b],sodium,'per100'),null);
});
test('compact units and identical serving descriptions are handled explicitly',()=>{
  assert.equal(basisUnit({serving_size:'250mL'}),'mL');
  assert.equal(basisUnit({serving_size:'30g'}),'g');
  assert.equal(basisUnit({serving_size:'30g (25mL)'}),null);
  assert.doesNotMatch(comparisonNote([{serving:'20 g'},{serving:'20 g'}],'serving'),/differ/);
});

test('blank serving descriptions never unlock per-serving values', ()=>{
  const p=normalize({product:{code:'12345678',serving_size:'   ',nutriments:{fat_serving:5}}});
  assert.equal(amount(p,{id:'fat'},'serving'),null);
});

test('differences keep a real zero and exclude missing, qualified or mismatched values',()=>{
  const n=NUTRIENTS.find(n=>n.id==='sodium');
  const record=(per100,basisUnit='mL',modifier='')=>({basisUnit,nutrients:{sodium:{per100,modifier}}});
  const diff=(a,b)=>nutrientDifference(a,b,n,'per100');
  assert.deepEqual(diff(record(.01),record(0)),{difference:10});
  assert.deepEqual(diff(record(0),record(.01)),{difference:-10});
  assert.deepEqual(diff(record(0),record(0)),{difference:0});
  assert.equal(diff(record(1),record(null)).reason,'Reference missing');
  assert.equal(diff(record(null),record(1)).reason,'Missing amount');
  assert.equal(diff(record(1),record(2,'g')).reason,'Different units');
  assert.equal(diff(record(1,null),record(2)).reason,'Unit unknown');
  assert.equal(diff(record(1),record(2,'mL','<')).reason,'Qualified amount');
  assert.equal(nutrientDifference(record(1),record(2),n,'serving').reason,'Serving amounts only');
});
