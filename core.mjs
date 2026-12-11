export const LABELS = ['Poor', 'Good', 'Great'];
export const COLORS = ['#af364b', '#946112', '#087a64'];
export function score(value) {
  if (value === null || value === undefined || typeof value === 'boolean' || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 2 ? n : null;
}
export function count(value) {
  if (value === null || value === undefined || typeof value === 'boolean' || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
export function parseChannel(input) {
  const text = input.trim();
  if (/^[1-9]\d{0,11}$/.test(text)) return {id:text, key:''};
  let url;
  try { url = new URL(text); } catch { throw new Error('Enter a numeric Channel ID or a ThingSpeak channel link.'); }
  if (!['thingspeak.com','www.thingspeak.com','thingspeak.mathworks.com','api.thingspeak.com'].includes(url.hostname) || url.protocol !== 'https:') throw new Error('Use an HTTPS link from ThingSpeak, or just enter the numeric Channel ID.');
  const match = url.pathname.match(/^\/channels\/([1-9]\d{0,11})(?:\/|$)/);
  if (!match) throw new Error('That link does not contain a ThingSpeak Channel ID.');
  return {id:match[1], key:url.searchParams.get('api_key') || ''};
}
export function normalizeFeed(feed, layout='v7') {
  const at = Date.parse(feed?.created_at);
  if (!Number.isFinite(at) || at > Date.now() + 60000) return null;
  const upper = layout === 'v6' ? score(feed.field1) : layout === 'v7' ? score(feed.field2) : null;
  const lower = layout === 'v6' ? score(feed.field2) : layout === 'v7' ? score(feed.field3) : null;
  // V6 overall is valid only if both zone scores are present. Do not mask a missing zone.
  const overall = layout === 'legacy' || layout === 'v7' ? score(feed.field1) : upper !== null && lower !== null ? Math.min(upper,lower) : null;
  return {id:`cloud:${feed.entry_id ?? at}`, at, overall, upper, lower, triggers:layout !== 'legacy' ? count(feed.field6) : null, source:'ThingSpeak'};
}
export function parseSerial(line, at=Date.now()) {
  if (!line.includes('upper') || !line.includes('lower') || !line.includes(' | ')) return null;
  const zones = {};
  for (const part of line.split(' | ')) {
    const name = /^(upper|lower)\b/.exec(part)?.[1];
    if (!name) continue;
    if (/NO SENSOR|UNCALIBRATED/.test(part)) { zones[name] = {score:null, detail:/NO SENSOR/.test(part)?'Sensor offline. Check the wiring.':'Sensor needs calibration.'}; continue; }
    const match = part.match(/fwd\s+([+-]?\d+(?:\.\d+)?)\s+side\s+([+-]?\d+(?:\.\d+)?)\s+\[(good|slouch|bend|backward|side)\]/);
    if (!match) return null;
    const fwd = Number(match[1]), side = Number(match[2]), state = match[3];
    zones[name] = {score:state !== 'good' ? 0 : Math.abs(fwd) <= 7 && Math.abs(side) <= 7 ? 2 : 1, detail:`Forward ${fwd.toFixed(1)}° · Side ${side.toFixed(1)}° · ${state}`, forward:fwd, side};
  }
  if (!zones.upper || !zones.lower) return null;
  const upper=zones.upper.score, lower=zones.lower.score;
  return {id:`usb:${at}`,at,upper,lower,overall:upper !== null && lower !== null ? Math.min(upper,lower) : null,triggers:null,source:'USB',details:zones};
}
export function mergeHistory(existing,incoming,limit=3000) {
  const map=new Map();
  for(const row of [...existing,...incoming]) {
    if (!row || typeof row.id !== 'string' || !Number.isFinite(row.at)) continue;
    map.set(row.id,{...row,overall:score(row.overall),upper:score(row.upper),lower:score(row.lower),triggers:count(row.triggers)});
  }
  return [...map.values()].sort((a,b)=>a.at-b.at).slice(-limit);
}
export function filterHistory(rows,hours,now=Date.now()) {
  return hours === 'all' ? rows : rows.filter(r=>r.at >= now-Number(hours)*3600000);
}
export function historyCSV(rows) {
  const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
  return ['Timestamp (ISO),Overall,Upper back,Lower back,Reported triggers,Source',...rows.map(r=>[new Date(r.at).toISOString(),LABELS[r.overall]??'No reading',LABELS[r.upper]??'No reading',LABELS[r.lower]??'No reading',r.triggers,r.source].map(cell).join(','))].join('\r\n');
}
