import {barcode,identity} from './model.mjs';

const gateway='https://coolcode-visitor-api.jeffdyer.workers.dev/api/';
export function checkDigits(value) {
  const code=barcode(value);
  if(![8,12,13,14].includes(code.length)||/^0+$/.test(code)) throw new Error('Use an 8, 12, 13 or 14 digit GTIN for the second check.');
  const weighted=[...code.slice(0,-1)].reverse().reduce((sum,n,i)=>sum+Number(n)*(i%2?1:3),0);
  const expected=(10-weighted%10)%10;
  if(code.length===8 && expected!==Number(code.at(-1))) throw new Error('This is not a valid GTIN-8. If the package uses a compact UPC-E or a store code, check the full barcode before comparing sources.');
  if(expected!==Number(code.at(-1))) throw new Error('Check the printed digits. This prefix would need a final '+expected+'.');
  return code;
}

export function secondRecord(answer,code) {
  const data=answer?.data;
  if(!data || data.barcode!==code || !data.title || typeof data.title!=='string' ||
     !Array.isArray(data.flagged) || !Array.isArray(data.evidence) ||
     !Number.isFinite(Date.parse(answer.fetched_at))) throw new Error('No verified second record. Check the package.');
  return data;
}

export function connectSecondSource(getProducts) {
  const $=id=>document.getElementById(id);
  const panel=$('second-source'), input=$('check-code'), status=$('check-status');
  const submit=$('check-second'), results=$('second-result');
  let version=0, ready=false, configured=false, timer;
  const field=(title,value)=>{
    const line=document.createElement('p'), heading=document.createElement('strong');
    heading.textContent=title+' · ';
    line.append(heading,document.createTextNode(value));
    results.append(line);
  };
  const clear=()=>{
    clearTimeout(timer);
    version++;
    results.replaceChildren();
  };
  const update=()=>{
    clear();
    submit.disabled=true;
    $('sample-page').hidden=true;
    if(!input.value.trim()){status.textContent='Pick a label or enter the barcode on your package.'; return;}
    try {
      const code=checkDigits(input.value);
      $('sample-page').hidden=identity(code)!=='8000500227848';
      status.textContent='Check digit matches. The 14-digit form is '+code.padStart(14,'0')+'. This checks the number only.';
      submit.disabled=!configured;
    } catch(error){status.textContent=error.message;}
  };
  function choose(code) {
    panel.open=true;
    input.value=code;
    update();
    input.focus({preventScroll:true});
    panel.scrollIntoView({block:'nearest'});
  }
  $('check-example').onclick=()=>choose('8000500227848');
  input.oninput=update;
  panel.ontoggle=async()=>{
    if(!panel.open){clear();return;}
    update();
    if(ready) return;
    try {
      const response=await fetch(gateway+'status',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(5000)});
      configured=response.ok && (await response.json()).configured?.labelcompare===true;
    } catch {configured=false;}
    ready=configured;
    $('check-availability').textContent=configured
      ? 'Only the barcode goes through CoolCode to NutriGraphAPI when you request a live check.'
      : 'Live second checks are unavailable. The local digit check and public example still work.';
    submit.hidden=!configured;
    update();
  };
  $('check-form').onsubmit=async event=>{
    event.preventDefault();
    if(!configured || submit.disabled) return;
    clear();
    const request=version;
    submit.disabled=true;
    status.textContent='Checking a second record…';
    try {
      const code=checkDigits(input.value);
      const r=await fetch(gateway+'labelcompare/check',{method:'POST',credentials:'omit',cache:'no-store',
        referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({barcode:code}),signal:AbortSignal.timeout(13000)});
      if(!r.ok) throw new Error(r.status===429?'The shared check limit has been reached. Try again later.':
        r.status===404?'No second listing for this barcode.':'The second source is unavailable.');
      const answer=await r.json(), data=secondRecord(answer,code);
      if(request!==version) return;
      const first=getProducts().find(p=>identity(p.code)===identity(code));
      status.textContent='NutriGraphAPI checked '+code+' · '+new Date(answer.fetched_at).toLocaleString('en-CA');
      if(first) field('Open Food Facts · '+first.name+' · '+first.origin+' · '+
        (first.capturedAt?new Date(first.capturedAt).toLocaleDateString('en-CA'):'date unknown'),
        first.allergens.join(', ')||'No allergen tags reported');
      field('NutriGraphAPI · '+data.title+' · product flags',data.flagged.join(', ')||'No positive flags returned. Coverage may be incomplete.');
      if(data.qualified?.length) field('Additional AI analysis',data.qualified.join(', '));
      for(const row of data.evidence) field(row.ingredient+(row.source?' · '+row.source:''),row.flags.join(', '));
      for(const row of data.provenance||[]) field(row.key,String(row.value));
      field('Trace statement',data.traces||'Not reported');
      timer=setTimeout(()=>{clear();status.textContent='The temporary result has expired.';},10*60*1000);
    } catch(error) {
      if(request===version){
        results.replaceChildren();
        status.textContent=(error instanceof TypeError || error.name==='TimeoutError'?'The second source could not be reached.':error.message)+' Your labels are unchanged.';
      }
    } finally {if(request===version) submit.disabled=false;}
  };
  window.addEventListener('pagehide',clear);
  return {choose,reset:update};
}
