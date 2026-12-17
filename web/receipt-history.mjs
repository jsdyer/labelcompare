import {receipt, measure, changes, parseFile} from './receipt-model.mjs';

// All project paths share the origin. This key must not depend on optional HTML attributes.
const key='coolcode:labelcompare:receipt-history:v1';
const legacyKey='coolcode:undefined:receipt-history:v1';
const schema='coolcode-receipt-history-v1';
const $=id=>document.getElementById('rh-'+id);
const fields=['family','barcode','date','store','quantity','unit','packs','paid','basis','note'];
const status=t=>{$('status').textContent=t};
const money=n=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(n);
const fmt=n=>new Intl.NumberFormat('en-CA',{maximumFractionDigits:2,signDisplay:'exceptZero'}).format(n)+'%';
let rows=[];

function el(tag,text){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}

function sendPair(a,b){
  // A single deliberate comparison. Store, notes and record IDs stay here.
  const records=[a,b].map(({family,barcode,quantity,unit,packs,paid,basis,date,confirmed})=>
    ({family,barcode,quantity,unit,packs,paid,basis,date,confirmed}));
  try{
    sessionStorage.setItem('coolcode:priceatlas:receipt-pair:v1',
      JSON.stringify({schema,currency:'CAD',created:Date.now(),records}));
    location.assign('/priceatlas/shrinkflation/#receipt-pair');
  }catch{
    status('Tab storage is unavailable. Use Export history JSON and open the file in Price Atlas.');
  }
}

function comparison(a,b){
  const change=changes(a,b);
  if(!change.comparable)return;
  const card=el('div'), details=el('p');
  card.append(el('strong',b.family+' · '+a.date+' → '+b.date));
  function show(){
    details.textContent='Package size '+fmt(change.sizePercent)+', unit price '+
      (change.unitPricePercent===null?'not calculable from a zero-price starting receipt':fmt(change.unitPricePercent))+
      '. '+(a.store===b.store?'Same recorded store.':'Stores differ.')+
      (change.sizePercent<0?' Smaller recorded package. Check the variant and sales before drawing conclusions.':'');
  }
  const action=el('button','Compare this pair in Price Atlas →');
  action.type='button';
  action.onclick=()=>sendPair(a,b);
  if(a.barcode!==b.barcode){
    const label=el('label'), check=el('input');
    check.type='checkbox';
    check.autocomplete='off';
    label.append(check,document.createTextNode(' Different or missing barcode. I checked the labels and these products are equivalent.'));
    card.append(label);
    action.disabled=true;
    check.onchange=()=>{
      action.disabled=!check.checked;
      if(check.checked)show();else details.textContent='';
    };
  }else show();
  card.append(details,action);
  $('changes').append(card);
}

function render(){
  $('list').replaceChildren();
  const term=$('filter').value.toLowerCase();
  const filtered=rows.filter(r=>!term||[r.family,r.barcode,r.store].join(' ').toLowerCase().includes(term))
    .sort((a,b)=>b.date.localeCompare(a.date));
  $('count').textContent=rows.length+' recorded purchases';
  const table=el('table'),head=el('tr'),thead=el('thead'),body=el('tbody');
  for(const title of ['Purchase','Package','Paid','Unit price','Evidence',''])head.append(el('th',title));
  thead.append(head);table.append(thead);
  for(const r of filtered){
    const m=measure(r),tr=el('tr'),a=el('td');
    a.append(el('strong',r.family),el('p',r.date+' · '+r.store));
    if(r.barcode)a.append(el('small','Barcode '+r.barcode));
    const evidence=el('td',r.note||'Receipt transcribed. No reference entered');
    const remove=el('button','Remove');
    remove.type='button';
    remove.onclick=()=>{
      rows=rows.filter(x=>x.id!==r.id);
      render();status('Removed from the current list. Select Save history to update browser storage.');
    };
    const last=el('td');last.append(remove);
    tr.append(a,el('td',r.quantity+' '+r.unit+' × '+r.packs),el('td',money(r.paid)+' '+r.basis),
      el('td',money(m.unitPrice)+' / '+m.reference),evidence,last);
    body.append(tr);
  }
  table.append(body);$('list').append(table);
  $('changes').replaceChildren();
  const groups=new Map();
  for(const r of rows){
    const k=JSON.stringify([r.family.toLowerCase(),measure(r).dimension,r.basis]);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(r);
  }
  for(const group of groups.values()){
    group.sort((a,b)=>a.date.localeCompare(b.date));
    if(group.length>=2)comparison(group[0],group.at(-1));
  }
  if(!$('changes').children.length)$('changes').append(el('p','Add purchases on different dates in the same comparison group, quantity dimension and tax basis to see changes.'));
  $('export').disabled=!rows.length;
}

$('form').onsubmit=e=>{
  e.preventDefault();
  try{
    if(rows.length>=5000)throw Error('Maximum 5,000 purchase records.');
    const raw=Object.fromEntries(fields.map(f=>[f,$(f).value]));
    raw.confirmed=$('confirmed').checked;
    rows.push(receipt(raw));
    render();status('Purchase added to this session. Save history or export to retain it.');
    $('confirmed').checked=false;
  }catch(e){status(e.message)}
};
$('filter').oninput=render;
$('save').onclick=()=>{
  try{
    localStorage.setItem(key,JSON.stringify({schema,currency:'CAD',records:rows}));
    status('Receipt history saved on this device for Label Compare only.');
  }catch{status('Browser storage unavailable. Export JSON instead.')}
};
function merge(imported){
  const byId=new Map(rows.map(r=>[r.id,r]));
  for(const r of imported){
    const existing=byId.get(r.id);
    if(existing && JSON.stringify(existing)!==JSON.stringify(r))
      throw Error('A record ID has two different purchases. Export your current list and review both copies first.');
    byId.set(r.id,r);
  }
  if(byId.size>5000)throw Error('Combined history exceeds 5,000 purchases.');
  const added=byId.size-rows.length;
  rows=[...byId.values()];
  render();
  status('Added '+added+' purchases to this session. Save explicitly to retain them.');
}
$('load').onclick=()=>{
  try{
    const saved=localStorage.getItem(key);
    if(!saved)return status('No history saved for Label Compare. For an earlier version, see Recover older receipts.');
    rows=parseFile(JSON.parse(saved));render();status('Loaded saved Label Compare history.');
  }catch(e){status('Could not load. '+e.message)}
};
$('recover').onclick=()=>{
  try{
    const saved=localStorage.getItem(legacyKey);
    if(!saved)return status('No older shared history was found.');
    merge(parseFile(JSON.parse(saved)));
  }catch(e){status('Could not recover. '+e.message)}
};
$('forget').onclick=()=>{
  try{
    localStorage.removeItem(key);status('Removed saved Label Compare history. The current list and older shared copy are unchanged.');
  }catch{status('Browser storage unavailable.')}
};
$('clear').onclick=()=>{rows=[];render();status('Current session cleared. Saved history is unchanged.')};
$('export').onclick=()=>{
  const a=el('a'),data={schema,exportedAt:new Date().toISOString(),currency:'CAD',records:rows};
  const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.href=u;a.download='coolcode-receipt-history.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
};
$('import').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  try{
    if(file.size>5000000)throw Error('File is over 5 MB.');
    const data=JSON.parse(await file.text());
    if(data?.currency && data.currency!=='CAD')throw Error('Use a Canadian dollar history.');
    merge(parseFile(data));
  }catch(e){status('Import failed. '+e.message)}
  finally{e.target.value=''}
};
render();
