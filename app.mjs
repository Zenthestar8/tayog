import {LABELS,COLORS,parseChannel,normalizeFeed,parseSerial,mergeHistory,filterHistory,historyCSV,score} from './core.mjs';
const $=id=>document.getElementById(id);
const dialog=$('connect-dialog');
let mode='none', rows=[], latest=null, page=0, storeKey='', generation=0, cloudConfig=null;
let pollTimer=null,demoTimer=null,request=null,port=null,reader=null,serialTask=null;
let lastUSBSave=0,lastUSBState='',serialSession='',cloudFailed=false;
const PAGE_SIZE=12;
const dateFmt=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const timeFmt=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'});
function readSaved(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
function setFeedback(message,error=false){$('reading-feedback').textContent=message;$('reading-feedback').classList.toggle('error',error);}
function connection(state,detail,style=''){$('connection-state').textContent=state;$('connection-state').className='status-pill '+style;$('connection-detail').textContent=detail;}
function connectMessage(text,error=false){$('connect-status').textContent=text;$('connect-status').classList.toggle('error',error);}
function showConnect(){connectMessage('');dialog.showModal();}
document.querySelectorAll('[data-connect]').forEach(b=>b.addEventListener('click',showConnect));
$('close-dialog').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
function tab(name){for(const id of ['usb','cloud']){$(id+'-tab').setAttribute('aria-selected',String(id===name));$(id+'-panel').hidden=id!==name;}connectMessage('');}
$('usb-tab').onclick=()=>tab('usb');$('cloud-tab').onclick=()=>tab('cloud');
for(const id of ['usb-tab','cloud-tab'])$(id).onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const other=id==='usb-tab'?'cloud':'usb';tab(other);$(other+'-tab').focus();}};
const saved=readSaved('tayog.connection',null);
if(saved?.id && /^[1-9]\d*$/.test(saved.id)){$('channel').value=saved.id;$('layout').value=['legacy','v6','v7'].includes(saved.layout)?saved.layout:'v7';$('saved-channel-note').textContent=`Channel ${saved.id} remembered on this browser. Enter a read key again if the channel is private.`;}
if(!('serial' in navigator)){$('connect-usb').disabled=true;$('usb-support').textContent='USB is unavailable in this browser. Open this page in desktop Chrome or Edge, or use the Wi-Fi / ThingSpeak tab.';tab('cloud');}

function selectedRows(){return filterHistory(rows,$('time-range').value);}
function badge(value){const v=score(value),el=document.createElement('span');el.className='score-badge'+(v===null?'':' '+LABELS[v].toLowerCase());el.textContent=v===null?'No reading':`${v} · ${LABELS[v]}`;return el;}
function renderReading(){
  const value=latest?.overall??null;
  $('overall-score').textContent=value===null?'—':value+' / 2';
  $('overall-word').textContent=value===null?'Waiting':LABELS[value];
  $('posture-ring').style.setProperty('--state',value===null?'#92aeb6':COLORS[value]);
  $('posture-ring').style.setProperty('--fill',value===null?'0deg':`${[85,220,360][value]}deg`);
  $('posture-hint').textContent=value===null?'Waiting for a valid posture reading.':[
    'A cue to notice your posture and adjust comfortably.',
    'Within range. Keep noticing your position and moving regularly.',
    'Close to your calibrated position. Keep comfortable and mobile.'
  ][value];
  if(mode==='cloud'&&cloudConfig?.layout==='legacy'&&value===null)$('posture-hint').textContent='Waiting for an overall score in Field 1.';
  for(const zone of ['upper','lower']){
    const v=latest?.[zone]??null,el=$(zone+'-word');
    el.className='score-badge'+(v===null?'':' '+LABELS[v].toLowerCase());el.textContent=v===null?'No reading':LABELS[v];
    $(zone+'-meter').style.width=v===null?'0%':[15,60,100][v]+'%';$(zone+'-meter').style.background=v===null?'#92aeb6':COLORS[v];
    $(zone+'-detail').textContent=latest?.details?.[zone]?.detail??(v===null?(cloudConfig?.layout==='legacy'?'Not supplied by the original one-field example.':cloudConfig?.layout==='v7'?'Not supplied. Enable extra fields in V7, or use USB.':'No valid zone reading received.'):`${v} / 2 · ${LABELS[v]}${mode==='cloud'?' across the upload window.':' in this simulated sample.'}`);
  }
  $('source-label').textContent=mode==='demo'?'Simulated':mode==='cloud'?'ThingSpeak':mode==='usb'?'USB serial':latest?`Saved · ${latest.source}`:'No source';
  $('last-reading').textContent=latest?dateFmt.format(latest.at):'No reading received';
  updateAge();
}
function updateAge(){
  if(!latest){$('reading-age').textContent='—';return;}
  if(mode==='demo'){$('reading-age').textContent='Simulated';return;}
  const seconds=Math.max(0,Math.floor((Date.now()-latest.at)/1000));
  $('reading-age').textContent=seconds<60?`${seconds}s ago`:seconds<3600?`${Math.floor(seconds/60)}m ago`:`${Math.floor(seconds/3600)}h ago`;
  const stale=seconds>(mode==='usb'?8:90);
  if(stale&&(mode==='cloud'||mode==='usb'))connection('Readings are old',`Last received ${$('reading-age').textContent}. ${mode==='usb'?'Check the USB connection or finish calibration.':'The channel may be offline. Check board power and its Wi-Fi.'}`,'warning');
  else if(!stale&&latest.overall!==null&&mode==='cloud'&&!cloudFailed)connection('Live · cloud',`Channel ${cloudConfig.id} · checks every 20 seconds`,'live');
  else if(!stale&&latest.overall!==null&&mode==='usb')connection('Live · USB','Direct reading from the Arduino · 115200 baud','live');
}
function renderHistory(){
  const data=selectedRows(); const valid=data.filter(r=>r.overall!==null);
  $('good-percent').textContent=valid.length?Math.round(valid.filter(r=>r.overall>=1).length/valid.length*100)+'%':'—';
  $('reading-count').textContent=String(valid.length);
  $('trigger-count').textContent=latest?.triggers??'—';
  $('history-total').textContent=`${data.length} readings in view · ${rows.length} saved`;
  $('export').disabled=!data.length;$('clear-history').disabled=!rows.length;
  const pages=Math.max(1,Math.ceil(data.length/PAGE_SIZE));page=Math.min(page,pages-1);
  $('page-number').textContent=`Page ${page+1} of ${pages}`;$('prev-page').disabled=page===0;$('next-page').disabled=page>=pages-1;
  const tbody=$('history-body');tbody.replaceChildren();
  if(!data.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.className='empty';td.textContent=rows.length?'No readings in this time range. Try All saved.':'No saved readings yet. Connect the wearable or try the presentation demo.';tr.append(td);tbody.append(tr);}
  for(const row of [...data].reverse().slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)){
    const tr=document.createElement('tr');
    const td=document.createElement('td');td.textContent=dateFmt.format(row.at);td.title=new Date(row.at).toISOString();tr.append(td);
    for(const k of ['overall','upper','lower']){const td=document.createElement('td');td.append(badge(row[k]));tr.append(td);}
    for(const text of [row.triggers??'—',row.source]){const td=document.createElement('td');td.textContent=String(text);tr.append(td);}tbody.append(tr);
  }
  drawChart(data);
}
function svgEl(tag,attrs,text){const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attrs))el.setAttribute(k,String(v));if(text!==undefined)el.textContent=text;return el;}
function drawChart(data){
  const chart=$('history-chart');chart.replaceChildren();
  const all=data.slice(-120);const points=all.filter(r=>r.overall!==null);
  for(const s of [0,1,2]){const y=170-s*65;chart.append(svgEl('line',{x1:75,x2:975,y1:y,y2:y,stroke:'#deedf1','stroke-dasharray':'4 5'}));chart.append(svgEl('text',{x:5,y:y+4,fill:COLORS[s],'font-size':12,'font-family':'Arial'},LABELS[s]));}
  if(!points.length){chart.append(svgEl('text',{x:520,y:105,'text-anchor':'middle',fill:'#476b73','font-size':16,'font-family':'Arial'},'Your timeline starts with the first valid reading.'));chart.setAttribute('aria-label','No valid overall posture readings to chart.');$('chart-caption').textContent='The timeline shows up to 120 recent samples. All saved readings remain available in the table and CSV.';return;}
  const start=all[0].at,end=all.at(-1).at,span=Math.max(1,end-start),x=r=>start===end?525:85+(r.at-start)/span*880,y=r=>170-r.overall*65;
  // Missing measurements split the line rather than inventing continuity.
  let segment=[];const flush=()=>{if(segment.length>1)chart.append(svgEl('polyline',{points:segment.join(' '),fill:'none',stroke:'#289da8','stroke-width':2,'stroke-linejoin':'round'}));segment=[];};
  for(const r of all){if(r.overall===null){flush();continue;}segment.push(`${x(r)},${y(r)}`);}flush();
  for(const r of points){const circle=svgEl('circle',{cx:x(r),cy:y(r),r:4,fill:COLORS[r.overall],stroke:'white','stroke-width':1.5});circle.append(svgEl('title',{},`${dateFmt.format(r.at)}: ${LABELS[r.overall]}`));chart.append(circle);}
  chart.append(svgEl('text',{x:85,y:207,fill:'#476b73','font-size':12,'font-family':'Arial'},timeFmt.format(start)));
  chart.append(svgEl('text',{x:965,y:207,'text-anchor':'end',fill:'#476b73','font-size':12,'font-family':'Arial'},timeFmt.format(end)));
  chart.setAttribute('aria-label',`${points.length} valid samples from ${dateFmt.format(start)} to ${dateFmt.format(end)}. Last overall status: ${LABELS[points.at(-1).overall]}. Exact readings are in the table below.`);
  $('chart-caption').textContent=`${mode==='demo'?'Simulated timeline. ':''}Showing the latest ${all.length} samples in this filter. Horizontal position follows reading time. Exact values are in the table below.`;
}
function persist(){if(mode!=='demo'&&storeKey&&!save(storeKey,rows))setFeedback('Readings are visible, but browser storage is full or unavailable. Export CSV to keep this session.',true);}
function accept(incoming){rows=mergeHistory(rows,incoming);latest=rows.at(-1)??null;persist();renderReading();renderHistory();}
function loadHistory(key){storeKey=key;const restored=readSaved(key,[]);rows=mergeHistory([],Array.isArray(restored)?restored:[]);latest=rows.at(-1)??null;page=0;renderReading();renderHistory();}

async function stopConnection({retain=true}={}){
  const wasDemo=mode==='demo';
  generation++;clearTimeout(pollTimer);clearInterval(demoTimer);pollTimer=null;demoTimer=null;
  request?.abort();request=null;
  const oldReader=reader,oldPort=port,task=serialTask;reader=null;port=null;serialTask=null;
  mode='none';cloudConfig=null;cloudFailed=false;
  if(oldReader){try{await oldReader.cancel();}catch{}}
  if(task){try{await task;}catch{}}
  if(oldPort){try{await oldPort.close();}catch{}}
  $('demo-banner').hidden=true;$('usb-tools').hidden=true;$('disconnect').hidden=true;$('refresh').hidden=true;
  if(!retain||wasDemo){rows=[];latest=null;storeKey='';}
  connection('Disconnected','Saved readings remain in this browser. Connect again to resume.');renderReading();renderHistory();
}
$('disconnect').onclick=()=>stopConnection();
$('stop-demo').onclick=()=>stopConnection({retain:false});
async function demo(){
  await stopConnection({retain:false});mode='demo';rows=[];latest=null;page=0;
  $('demo-banner').hidden=false;$('disconnect').hidden=false;
  connection('Demo · simulated','Illustrative samples for your presentation. No device is connected.','demo');
  const sample=[2,2,1,1,0,0,1,2,2,1,2,2],now=Date.now();let i=0;
  accept(sample.map((v,j)=>({id:`demo:${j}`,at:now-(sample.length-1-j)*20000,upper:v,lower:Math.min(2,v+(j%3===0?1:0)),overall:v,triggers:null,source:'Demo (simulated)'})));
  setFeedback('Presentation demo is running. All values and history in this view are simulated.');
  demoTimer=setInterval(()=>{const v=sample[i++%sample.length],at=Date.now();accept([{id:`demo:${at}`,at,overall:v,upper:v,lower:Math.min(2,v+1),triggers:null,source:'Demo (simulated)'}]);},4000);
  dialog.close();$('dashboard').scrollIntoView({behavior:'smooth'});
}
$('demo').onclick=demo;$('dialog-demo').onclick=demo;

$('cloud-form').addEventListener('submit',async e=>{
  e.preventDefault();let config;
  try{const parsed=parseChannel($('channel').value);config={id:parsed.id,key:$('read-key').value.trim()||parsed.key,layout:$('layout').value};}catch(err){connectMessage(err.message,true);return;}
  $('connect-cloud').disabled=true;connectMessage('Checking your channel and loading recent readings…');
  await stopConnection({retain:false});mode='cloud';cloudConfig=config;const gen=generation;
  save('tayog.connection',{id:config.id,layout:config.layout});$('channel').value=config.id;$('read-key').value='';
  loadHistory(`tayog.cloud.${config.id}.${config.layout}`);
  connection('Connecting',`Reading ThingSpeak channel ${config.id}…`);
  $('disconnect').hidden=false;
  const ok=await fetchCloud(gen,true);
  if(ok&&gen===generation){dialog.close();$('dashboard').scrollIntoView({behavior:'smooth'});}
  $('connect-cloud').disabled=false;
});
async function fetchCloud(gen,initial=false){
  if(gen!==generation||mode!=='cloud')return false;
  clearTimeout(pollTimer);const controller=new AbortController();request=controller;
  const timeout=setTimeout(()=>controller.abort(),12000);let ok=false;
  try{
    const url=new URL(`https://api.thingspeak.com/channels/${cloudConfig.id}/feeds.json`);
    url.searchParams.set('results',initial?'8000':'100');if(cloudConfig.key)url.searchParams.set('api_key',cloudConfig.key);
    const res=await fetch(url,{signal:controller.signal,cache:'no-store',referrerPolicy:'no-referrer'});
    if(!res.ok)throw new Error(res.status===401||res.status===403||res.status===404?'Channel unavailable. Check its Channel ID and Read API Key.':`ThingSpeak returned HTTP ${res.status}. Try again shortly.`);
    const data=await res.json();
    if(!data||!Array.isArray(data.feeds))throw new Error('The channel could not be read. Check the Channel ID and Read API Key.');
    if(gen!==generation||mode!=='cloud')return false;
    const incoming=data.feeds.map(f=>normalizeFeed(f,cloudConfig.layout)).filter(Boolean);
    cloudFailed=false;accept(incoming);ok=true;
    $('refresh').hidden=false;
    if(!incoming.length){connection('Connected · no data','Channel reached. Waiting for the Arduino to upload a reading.','warning');setFeedback('Your channel is reachable but has no timestamped readings yet. Power the board and check its Wi-Fi connection.');}
    else if(latest?.overall===null){setFeedback('Channel reached, but the latest reading is missing a valid score. Check the selected firmware layout and both sensors.',true);connection('Connected · incomplete data','The latest upload does not have valid scores for the selected layout.','warning');}
    else{setFeedback('Channel connected. Upper and lower values come from your firmware’s upload window. History is kept on this browser.');updateAge();}
    connectMessage('Channel connected.');
  }catch(err){
    if(gen!==generation||mode!=='cloud')return false;
    cloudFailed=true;const message=err.name==='AbortError'?'Connection timed out. Check your Internet connection and try again.':err instanceof TypeError?'Could not reach ThingSpeak. Check Internet access, channel settings, and the Read API Key.':err.message;
    connection('Connection needs attention','No new reading received. Previously saved data is shown.','warning');setFeedback(message,true);connectMessage(message,true);
  }finally{
    clearTimeout(timeout);if(request===controller)request=null;
    if(gen===generation&&mode==='cloud')pollTimer=setTimeout(()=>fetchCloud(gen),20000);
  }
  return ok;
}
$('refresh').onclick=()=>{if(mode==='cloud'&&!request)fetchCloud(generation);};

$('connect-usb').onclick=async()=>{
  let selected;
  try{selected=await navigator.serial.requestPort();}catch(err){connectMessage(err.name==='NotFoundError'?'No device selected. Choose the Arduino when you are ready.':'The browser could not request a serial device. Use desktop Chrome or Edge over HTTPS.',true);return;}
  $('connect-usb').disabled=true;
  await stopConnection({retain:false});
  try{
    await selected.open({baudRate:115200});port=selected;mode='usb';const gen=generation;
    const info=port.getInfo();loadHistory(`tayog.usb.${info.usbVendorId??'serial'}.${info.usbProductId??'board'}`);
    serialSession=String(Date.now());lastUSBSave=0;lastUSBState='';latest=null;renderReading();
    connection('USB open · waiting','Follow calibration prompts; readings appear when the board is ready.','warning');
    setFeedback('USB port opened. The board may restart and calibrate. Close Serial Monitor if no readings arrive.');
    $('usb-tools').hidden=false;$('disconnect').hidden=false;$('serial-message').textContent='Waiting for V6 serial readings…';
    reader=port.readable.getReader();serialTask=readSerial(reader,gen);
    connectMessage('USB port opened.');dialog.close();$('dashboard').scrollIntoView({behavior:'smooth'});
  }catch(err){
    if(port){try{await port.close();}catch{}}port=null;mode='none';
    connection('USB unavailable','The port could not be opened.','warning');connectMessage('Could not open the Arduino. Close Serial Monitor / Plotter, check the USB cable, and reconnect.',true);
  }finally{$('connect-usb').disabled=false;}
};
async function readSerial(localReader,gen){
  const decoder=new TextDecoder();let buffer='';let failure='';
  try{
    while(gen===generation&&mode==='usb'){
      const {value,done}=await localReader.read();if(done)break;
      buffer+=decoder.decode(value,{stream:true});const lines=buffer.split(/\r?\n/);buffer=lines.pop().slice(-6000);
      for(const line of lines){if(gen!==generation)break;handleSerial(line);}
    }
  }catch{failure='USB was interrupted. Check the cable and reconnect.';}
  finally{
    try{localReader.releaseLock();}catch{}
    if(gen===generation&&mode==='usb'){
      const endedPort=port;port=null;reader=null;mode='none';$('usb-tools').hidden=true;$('disconnect').hidden=true;
      try{await endedPort?.close();}catch{}
      connection('USB disconnected','Last saved readings remain available.','warning');setFeedback(failure||'The USB stream ended. Connect the Arduino again to continue.',true);
    }
  }
}
function handleSerial(line){
  if(/STEP 1\/2/.test(line)){$('serial-message').textContent='Calibration 1/2: hold your comfortable upright position.';setFeedback('Calibration step 1 of 2: hold still in your comfortable upright position.');latest=null;renderReading();return;}
  if(/STEP 2\/2/.test(line)){$('serial-message').textContent='Calibration 2/2: lean forward about 30° and hold still.';setFeedback('Calibration step 2 of 2: lean forward about 30° and hold still.');return;}
  if(/Calibration done/.test(line)){$('serial-message').textContent='Calibration complete. Return upright; monitoring begins shortly.';return;}
  if(/Calibration failed|Can't calibrate|barely moved/.test(line)){setFeedback(line,true);$('serial-message').textContent=line;return;}
  if(/upper_fwd:|gyro\(dps\)/.test(line)){setFeedback('The Arduino is in Plotter or raw dump mode. In Serial Monitor, turn that mode off, close Serial Monitor, then reconnect.',true);return;}
  const row=parseSerial(line);if(!row)return;
  latest=row;const state=`${row.upper}:${row.lower}`;
  if(Date.now()-lastUSBSave>=5000||state!==lastUSBState){row.id=`usb:${serialSession}:${row.at}`;rows=mergeHistory(rows,[row]);lastUSBSave=Date.now();lastUSBState=state;persist();renderHistory();}
  renderReading();
  if(row.overall===null){setFeedback('A sensor is offline or uncalibrated. Check both sensors and recalibrate.',true);connection('USB · sensor needs attention','Both calibrated zones are needed for an overall reading.','warning');}
  else{setFeedback('Live USB readings. History saves every 5 seconds and whenever a posture level changes.');$('serial-message').textContent='Direct USB monitoring · calibration controls available';}
}
$('calibrate').onclick=async()=>{
  if(!port?.writable)return;const writer=port.writable.getWriter();
  try{await writer.write(new TextEncoder().encode('c'));latest=null;renderReading();setFeedback('Calibration requested. Follow the two steps shown in the monitor.');$('serial-message').textContent='Starting calibration…';}catch{setFeedback('Could not send the calibration request. Reconnect the Arduino.',true);}finally{writer.releaseLock();}
};
$('time-range').onchange=()=>{page=0;renderHistory();};
$('prev-page').onclick=()=>{page=Math.max(0,page-1);renderHistory();};$('next-page').onclick=()=>{page++;renderHistory();};
$('export').onclick=()=>{const data=selectedRows();if(!data.length)return;const url=URL.createObjectURL(new Blob(['\ufeff'+historyCSV(data)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`TAYOG-${mode==='demo'?'SIMULATED':latest?.source??'readings'}-${new Date().toISOString().slice(0,10)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('clear-history').onclick=()=>{
  if(!confirm('Clear the saved readings for this connection from this browser? Your ThingSpeak channel will not be changed.'))return;
  rows=[];page=0;latest=null;if(storeKey&&mode!=='demo')save(storeKey,[]);renderReading();renderHistory();setFeedback('Local history cleared. New readings will be saved as they arrive.');
};
setInterval(updateAge,1000);renderReading();renderHistory();
