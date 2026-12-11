import test from 'node:test';
import assert from 'node:assert/strict';
import {score,parseChannel,normalizeFeed,parseSerial,mergeHistory,filterHistory,historyCSV} from './core.mjs';
test('missing or malformed readings never become Poor or Great',()=>{
  for(const v of [null,undefined,'',' ',false,true,'NaN','<script>',-1,3,0.5])assert.equal(score(v),null);
  assert.deepEqual(['0','1','2'].map(score),[0,1,2]);
});
test('channel parsing permits only known HTTPS ThingSpeak hosts',()=>{
  assert.deepEqual(parseChannel('123456'),{id:'123456',key:''});
  assert.deepEqual(parseChannel('https://api.thingspeak.com/channels/123/feeds.json?api_key=READKEY'),{id:'123',key:'READKEY'});
  assert.equal(parseChannel('https://thingspeak.mathworks.com/channels/123').id,'123');
  for(const text of ['https://thingspeak.com.evil.test/channels/123','javascript:alert(1)','http://thingspeak.com/channels/123','0','https://example.com/123'])assert.throws(()=>parseChannel(text));
});
test('V6 follows the weaker zone and requires both sensors',()=>{
  const feed={created_at:'2026-01-01T12:00:00Z',entry_id:1,field1:'2',field2:'0',field3:'2',field6:'7'};
  assert.equal(normalizeFeed(feed,'v6').overall,0);assert.equal(normalizeFeed(feed,'v6').triggers,7);
  assert.equal(normalizeFeed({...feed,field2:null},'v6').overall,null);
  assert.equal(normalizeFeed({...feed,field1:''},'v6').upper,null);
  assert.equal(normalizeFeed({...feed,created_at:'invalid'}),null);
  assert.equal(normalizeFeed({...feed,created_at:'2099-01-01'}),null);
  assert.equal(normalizeFeed(feed,'legacy').overall,2);
});
test('V7 supports overall in Field 1 with optional zone fields',()=>{
  const feed={created_at:'2026-01-01T12:00:00Z',field1:'1',field2:'2',field3:'1',field6:'4'};
  const row=normalizeFeed(feed,'v7');assert.equal(row.overall,1);assert.equal(row.upper,2);assert.equal(row.lower,1);assert.equal(row.triggers,4);
  const onlyOverall=normalizeFeed({...feed,field2:null,field3:null},'v7');assert.equal(onlyOverall.overall,1);assert.equal(onlyOverall.upper,null);
  assert.equal(normalizeFeed({...feed,field1:''},'v7').overall,null);
});
test('USB parses the actual V6 normal output including offline and uncalibrated states',()=>{
  const row=parseSerial('upper fwd +2.2 side -3.0 [good] | lower fwd +10.0 side +1.0 [good]',1000);
  assert.equal(row.upper,2);assert.equal(row.lower,1);assert.equal(row.overall,1);
  assert.equal(parseSerial('upper fwd +22.0 side +1.0 [slouch] | lower fwd +1.0 side +1.0 [good]').overall,0);
  assert.equal(parseSerial('upper NO SENSOR | lower fwd +1.0 side +1.0 [good]').overall,null);
  assert.equal(parseSerial('upper UNCALIBRATED (type c) fwd +1.0 side +1.0 [good] | lower fwd +1.0 side +1.0 [good]').upper,null);
  assert.equal(parseSerial('upper_fwd:2,lower_fwd:1,fwd_limit:15'),null);
  assert.equal(parseSerial('STEP 1/2: hold still'),null);
});
test('history deduplicates overlapping polls, sorts timestamps, and bounds storage',()=>{
  const row=(id,at)=>({id,at,overall:2,upper:2,lower:2,source:'ThingSpeak'});
  const data=mergeHistory([row('a',1),row('c',3)],[row('b',2),row('a',1)],2);
  assert.deepEqual(data.map(x=>x.id),['b','c']);
  assert.equal(mergeHistory([row('a',1)],[row('a',1)]).length,1);
});
test('time filters and CSV preserve missing states and label simulations',()=>{
  const rows=[{id:'a',at:1,overall:null,upper:0,lower:null,triggers:null,source:'Demo (simulated)'},{id:'b',at:10000000,overall:2,upper:2,lower:2,triggers:3,source:'ThingSpeak'}];
  assert.equal(filterHistory(rows,'1',10000000).length,1);
  assert.equal(filterHistory(rows,'all').length,2);
  const csv=historyCSV(rows);assert.match(csv,/No reading/);assert.match(csv,/Demo \(simulated\)/);assert.match(csv,/Great/);
});
