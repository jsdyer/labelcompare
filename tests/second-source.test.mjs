import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkDigits,secondRecord} from '../web/second-source.mjs';

test('GTIN lengths, leading zeroes and check digit',()=>{
  for(const code of ['069000019832','96385074','8000500227848','08000500227848']) assert.equal(checkDigits(code),code);
  assert.throws(()=>checkDigits('04963406'),/compact UPC-E/);
  assert.equal(checkDigits('069-000 019832'),'069000019832');
  for(const code of ['8000500227849','123456789','00000000','x8000500227848']) assert.throws(()=>checkDigits(code));
});
test('a second response must match the exact submitted code',()=>{
  const r={data:{barcode:'069000019832',title:'Label',flagged:[],evidence:[]},fetched_at:'2026-12-17T12:00:00Z'};
  assert.equal(secondRecord(r,r.data.barcode),r.data);
  assert.throws(()=>secondRecord(r,'04963406'));
  assert.throws(()=>secondRecord({},r.data.barcode));
});
