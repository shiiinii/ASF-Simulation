/* UI and API bridge. The CSS/canvas preview remains usable when the Three.js CDN is offline. */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const API_BASE_URL=(window.ASF_API_BASE_URL||new URLSearchParams(location.search).get('apiBase')||document.querySelector('meta[name="api-base-url"]')?.content||'').trim().replace(/\/+$/,'');
const defaults = {population:120,pens:10,initially_infectious:2,days:60,pathway:'direct',timing:'early',seed:42,
  latent_days:3,infectious_days:6,mortality:.93,direct_beta:1.55,indirect_beta:1.55,vector_beta:1.65,
  direct_effectiveness:.78,indirect_effectiveness:.84,vector_effectiveness:.84};
let sessionId=null, snapshot=null, backendOK=false, running=false, busy=false, startingSession=false, labRunning=false, dirty=false, speed=1, timer=null, experimentData=null, runRecord=null, selectedRunId=null, selectedRecord=null, recordedRuns=new Map(), renderedRunId=null, renderedRecordLengths=new Map();
const chartSeries=[['S','Susceptible','#e990aa'],['E','Exposed','#e6b747'],['I','Infectious','#f3263d'],['D','Dead','#7e8c96'],['R','Removed','#a878d1'],['V','Survivors','#4dadd9']];
const clearedRunIds=new Set();
const initials = {direct:['⟷','Direct contact'],indirect:['◉','Indirect exposure'],vector:['✣','Vector-borne'],all:['✦','Mixed pathways']};
const stateColors={S:'#f2a8ba',E:'#ffcf5d',I:'#ff1828',D:'#9b9fa5',R:'#c699ee',V:'#6fbeec'};
function settings(){return {...defaults,population:+$('#population').value,pens:+$('#pens').value,initially_infectious:+$('#initial').value,days:+$('#days').value,
  seed:parseInt($('#seed').value,10)||0,pathway:($('input[name="pathway"]:checked')||{}).value||'direct',timing:($('input[name="timing"]:checked')||{}).value||'early',
  latent_days:+$('#latentDays').value,infectious_days:+$('#infectiousDays').value,mortality:+$('#mortality').value,direct_beta:+$('#directBeta').value,indirect_beta:+$('#indirectBeta').value,vector_beta:+$('#vectorBeta').value,
  direct_effectiveness:+$('#directEffectiveness').value,indirect_effectiveness:+$('#indirectEffectiveness').value,vector_effectiveness:+$('#vectorEffectiveness').value};}
function setText(selector, text){const el=$(selector);if(el)el.textContent=text;}
function shortRunId(id){return id?String(id).slice(0,8):'';}
class ApiError extends Error{constructor(message,status){super(message);this.status=status;}}
async function api(path,payload,timeoutMs=30000,method=null){let resp;try{resp=await fetch(API_BASE_URL+path,{method:method||(payload===undefined?'GET':'POST'),headers:{'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.timeout(timeoutMs)});}catch(error){throw new ApiError(error.name==='TimeoutError'?'The API request timed out. Try again or check the backend.':'Could not reach the API. Check the backend URL and connection.');}
 let body={};try{body=await resp.json();}catch{}
 if(!resp.ok){const detail=body.detail;const message=Array.isArray(detail)?detail.map(item=>`${(item.loc||[]).slice(1).join('.')||'Request'}: ${item.msg}`).join('; '):detail||`API request failed (${resp.status})`;throw new ApiError(message,resp.status);}return body;}
function setConnection(connected,message){backendOK=connected;const dot=$('#apiDot');if(dot)dot.className='dot '+(connected?'connected':'offline');setText('#apiStatus',message||(connected?'Backend connected':'Connection error'));const experimentButton=$('#experimentBtn');if(experimentButton)experimentButton.disabled=!connected||labRunning;}
function setSimulationStatus(value){setText('#simulationStatus',value);}
function markDirty(){if(labRunning)return;if(running)pause();dirty=true;$('#resetBtn').textContent='↺ Apply & restart';setSimulationStatus('Settings changed · restart to apply');updateScenarioBadges();}
function updateLabels(){setText('#populationValue',$('#population').value+' pigs');setText('#pensValue',$('#pens').value+' pens');$('#initial').max=$('#population').value;if(+$('#initial').value>+$('#population').value)$('#initial').value=$('#population').value;setText('#initialValue',$('#initial').value+' pigs');}
const savedDisabled=new WeakMap();
let controlLockCount=0;
function lockSimulationControls(locked){const nodes=[...$('.controls-panel').querySelectorAll('input,select,button'),$('#playBtn'),$('#stepBtn'),...$$('.speed-select button')];if(locked){controlLockCount++;if(controlLockCount>1)return;for(const node of nodes){if(!savedDisabled.has(node))savedDisabled.set(node,node.disabled);node.disabled=true;}return;}controlLockCount=Math.max(0,controlLockCount-1);if(controlLockCount)return;for(const node of nodes){if(savedDisabled.has(node)){node.disabled=savedDisabled.get(node);savedDisabled.delete(node);}}}
function updateScenarioBadges(){const cfg=settings();setText('#pathIcon',initials[cfg.pathway][0]);setText('#pathLabel',initials[cfg.pathway][1]);
 const active=snapshot?.intervention_active&&!dirty;
 setText('#interventionLabel',cfg.timing==='none'?'Not scheduled':active?'Active · exposure reduced':'Scheduled: Day '+(cfg.timing==='early'?'3':'15'));
 $('#interventionDot').style.background=active?'#7df0ae':'#ffc76e';
}
async function syncRunHistory(){try{const result=await api('/api/records'),items=result.records||[],valid=new Set(items.map(item=>item.run_id));for(const id of recordedRuns.keys())if(!valid.has(id))recordedRuns.delete(id);for(const item of items){if(clearedRunIds.has(item.run_id))continue;const old=recordedRuns.get(item.run_id);if(!old)recordedRuns.set(item.run_id,{run_id:item.run_id,settings:item.settings,history:[],events:[],result:{},summary:item});else old.summary=item;}renderRecorder(true);return items;}catch{return [];}}
async function restart(){if(startingSession||labRunning)return false;const invalid=$('.controls-panel').querySelector(':invalid');if(invalid){invalid.reportValidity();setSimulationStatus('Check the highlighted setting');return false;}pause();startingSession=true;lockSimulationControls(true);const cfg=settings();setSimulationStatus('Starting simulation…');
 try{const response=await api('/api/session',cfg);if(sessionId&&runRecord&&!clearedRunIds.has(sessionId))recordedRuns.set(sessionId,runRecord);sessionId=response.session_id;runRecord=response.record;clearedRunIds.delete(sessionId);recordedRuns.set(sessionId,runRecord);selectedRunId=sessionId;selectedRecord=runRecord;snapshot=response.data;dirty=false;$('#resetBtn').textContent='↺ Reset scenario';setConnection(true);await syncRunHistory();selectedRecord=recordedRuns.get(sessionId)||runRecord;updateUI();renderRecorder(true);setSimulationStatus('Simulation ready');return true;}
 catch(error){setConnection(error.status!=null&&error.status<500,error.status!=null&&error.status<500?'Backend connected':'Connection error');notify(error.message);return false;}
 finally{startingSession=false;lockSimulationControls(false);renderRecorder();}}
async function step(){if(busy||labRunning||startingSession)return;if(dirty||!sessionId){if(!await restart())return;}if(snapshot?.finished){pause();return;}
 busy=true;lockSimulationControls(true);const steppingSession=sessionId;try{const res=await api('/api/session/'+steppingSession+'/step?steps=1',{});if(sessionId!==steppingSession){if(!clearedRunIds.has(steppingSession))recordedRuns.set(steppingSession,res.record);renderRecorder(true);return;}snapshot=res.data;if(clearedRunIds.has(sessionId)){runRecord=null;selectedRecord=null;}else{runRecord=res.record;runRecord.summary={...(runRecord.summary||{}),day:snapshot.day,hour:snapshot.hour,finished:snapshot.finished};recordedRuns.set(sessionId,runRecord);if(selectedRunId===sessionId)selectedRecord=runRecord;}updateUI();renderRecorder();if(snapshot.finished)pause();else setSimulationStatus(running?'Simulation running':'Simulation paused');}
 catch(error){if(sessionId!==steppingSession)return;if(error.status===404){pause();setSimulationStatus('Session expired · creating a new run');dirty=true;await restart();}else{pause();if(error.status==null||error.status>=500)setConnection(false);notify(error.message);}}
 finally{busy=false;lockSimulationControls(false);renderRecorder();}}
function pause(){running=false;clearInterval(timer);timer=null;setText('#playBtn','▶');setText('#playSideBtn','▶ Start simulation');if(snapshot?.finished)setSimulationStatus('Simulation completed');else if(sessionId&&snapshot?.step>0)setSimulationStatus('Simulation paused');else if(sessionId)setSimulationStatus('Simulation ready');}
async function toggle(){if(labRunning||busy||startingSession)return;if(running){pause();return;}if(dirty||!sessionId){if(!await restart())return;}if(!sessionId)return;running=true;setText('#playBtn','Ⅱ');setText('#playSideBtn','Ⅱ Pause simulation');setSimulationStatus('Simulation running');
 timer=setInterval(step,Math.max(150,1200/speed));}
function notify(msg){setSimulationStatus(msg);}
function updateUI(){if(!snapshot)return;const cfg=settings(),s=snapshot;
 setText('#dayLabel','DAY '+String(s.day).padStart(2,'0')+' / '+cfg.days);
 setText('#hourLabel',String(s.hour).padStart(2,'0')+':00');
 const symbols={'Resting':'🌙','Feeding time':'🌽','Worker rounds':'🧰','Drinking':'💧','Cleaning & delivery':'🚚','Evening rest':'🌙'};
 setText('#activityLabel',(symbols[s.situation]||'●')+' '+s.situation);
 setText('#statPopulation',cfg.population);setText('#statInfected',s.infections);setText('#statPeak',s.peak_infectious);setText('#statDeaths',s.deaths);
 if(s.finished)setSimulationStatus('Simulation completed');
 const counts=s.counts||{};for(const state of ['S','E','I','D','R','V'])setText('#health'+state,counts[state]??0);
 const total=Object.values(s.routes||{}).reduce((a,b)=>a+b,0);for(const [k,id] of [['direct','Direct'],['indirect','Indirect'],['vector','Vector']]){const n=s.routes?.[k]||0;setText('#route'+id,n);$('#bar'+id).style.width=(total?100*n/total:0)+'%';}
 const events=$('#events');if(!s.events?.length){events.innerHTML='<div class="empty-events">Events will appear as the outbreak progresses.</div>';}
 else events.innerHTML=s.events.slice(0,7).map(e=>{const type=e.event_type||'infection',pathway=e.pathway||e.route||'',pig=e.pig_id??e.pig;const label=type==='infection'?`Pig #${pig} exposed · ${pathway}`:type==='initial_infection'?`Pig #${pig} initially infectious`:type==='state_transition'?`Pig #${pig}: ${e.from_state} → ${e.to_state}`:'Intervention activated';return `<div class="event-item ${pathway}"><i></i><div><span>DAY ${String(e.day).padStart(2,'0')} · ${String(e.hour).padStart(2,'0')}:00${e.pen?` · PEN ${e.pen}`:''}</span><strong>${label}${e.situation?` · ${e.situation}`:''}</strong></div></div>`;}).join('');
 drawChart();updateScenarioBadges();if(selectedRecord&&selectedRunId!==sessionId)showRecordAnalytics(selectedRecord);window.ASFThree?.update(s,cfg);
 if(window.FarmFallback)window.FarmFallback.update(s,cfg);
}
function chartX(item){return Math.max(0,(item.day-1)+(item.hour||0)/24);}
function niceStep(value){const power=Math.pow(10,Math.floor(Math.log10(Math.max(1,value)))),fraction=value/power;return (fraction<=1?1:fraction<=2?2:fraction<=5?5:10)*power;}
function chartHistory(){if(selectedRunId&&selectedRecord)return selectedRecord.history||[];return [];}
function drawChart(){const canvas=$('#chartCanvas');if(!canvas)return;const history=chartHistory(),rect=canvas.getBoundingClientRect();if(rect.width<10||rect.height<10)return;const dpr=Math.min(2,devicePixelRatio||1),w=rect.width,h=rect.height;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const ml=48,mr=16,mt=14,mb=33,ww=w-ml-mr,hh=h-mt-mb;if(ww<=0||hh<=0)return;
 if(!history.length){ctx.fillStyle='#718791';ctx.font='12px DM Sans, sans-serif';ctx.textAlign='center';ctx.fillText(selectedRunId?'Loading run history…':'Select a run to display its outbreak timeline',w/2,h/2);return;}
 const first=chartX(history[0]),last=chartX(history[history.length-1]),xMin=Math.min(first,last),xMax=last<=first?first+1:last,xSpan=Math.max(.0001,xMax-xMin);let peak=0;for(const [key] of chartSeries)for(const item of history)peak=Math.max(peak,+item[key]||0);const yStep=niceStep(Math.max(1,peak)/5),yMax=Math.max(yStep,Math.ceil(Math.max(1,peak)*1.08/yStep)*yStep),xAt=x=>ml+(x-xMin)/xSpan*ww,yAt=y=>mt+hh-(y/yMax)*hh;
 ctx.font='10px DM Sans, sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillStyle='#718791';for(let y=0;y<=yMax+.001;y+=yStep){const py=yAt(y);ctx.strokeStyle='#dce6e6';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(ml,py);ctx.lineTo(w-mr,py);ctx.stroke();ctx.fillText(String(Math.round(y)),ml-7,py);}
 const xStep=niceStep(xSpan/6);for(let x=Math.ceil(xMin/xStep)*xStep;x<=xMax+.001;x+=xStep){const px=xAt(x),day=Math.min(Math.floor(x)+1,selectedRecord?.settings?.days||Math.floor(x)+1);ctx.strokeStyle='#e5ecec';ctx.beginPath();ctx.moveTo(px,mt);ctx.lineTo(px,mt+hh);ctx.stroke();ctx.textAlign='center';ctx.textBaseline='top';ctx.fillStyle='#718791';ctx.fillText('D'+String(day).padStart(2,'0'),px,mt+hh+8);}
 for(const [key,label,color] of chartSeries){ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=2.4;ctx.lineJoin='round';ctx.lineCap='round';let started=false;for(const item of history){const px=xAt(chartX(item)),py=yAt(+item[key]||0);if(!started){ctx.moveTo(px,py);started=true;}else ctx.lineTo(px,py);}ctx.stroke();}
}
const pathwayNames={direct:'Direct',indirect:'Indirect',vector:'Vector-borne',all:'Mixed'};
function timingName(timing){return timing==='none'?'None':timing==='early'?'Early · Day 3':'Late · Day 15';}
function renderRecorder(reset=false){
 const body=$('#recordRows'),currentButton=$('#currentCsvBtn'),eventsButton=$('#eventsCsvBtn'),clearButton=$('#clearRunBtn'),clearAllButton=$('#clearAllRunsBtn'),picker=$('#runHistorySelect');
 const entries=[...recordedRuns.entries()],query=$('#recordSearch').value.trim().toLowerCase();let changed=reset||renderedRunId!==selectedRunId||query;
 const prior=picker.value;picker.innerHTML='';const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent=entries.length?'Select a run to review':'No saved runs';picker.appendChild(placeholder);for(const [id,record] of entries){const option=document.createElement('option');option.value=id;const meta=record.summary||{},cfg=record.settings||meta.settings||{};option.textContent=`${shortRunId(id)} · ${pathwayNames[cfg.pathway]||cfg.pathway||'Run'} · ${timingName(cfg.timing||'none')} · Day ${meta.day??record.history?.at(-1)?.day??1}${meta.finished?' · Complete':''}`;picker.appendChild(option);}picker.value=selectedRunId&&recordedRuns.has(selectedRunId)?selectedRunId:(entries.some(([id])=>id===prior)?prior:'');
 if(!picker.value&&selectedRunId){selectedRunId=null;selectedRecord=null;}else if(picker.value!==selectedRunId){selectedRunId=picker.value||null;selectedRecord=selectedRunId?recordedRuns.get(selectedRunId)||null:null;}
 selectedRecord=selectedRunId?recordedRuns.get(selectedRunId)||selectedRecord:null;
 const record=selectedRecord,history=record?.history||[],last=history.at(-1)||{},config=record?.settings;changed=changed||renderedRecordLengths.get(selectedRunId)!==history.length;
 if(record&&config){setText('#recordRunId',shortRunId(selectedRunId));setText('#recordSeed',config.seed);setText('#recordPathway',pathwayNames[config.pathway]||config.pathway);setText('#recordTiming',timingName(config.timing));setText('#recordClock',`Day ${String(last.day||record.summary?.day||1).padStart(2,'0')} · ${String(last.hour??record.summary?.hour??0).padStart(2,'0')}:00`);setText('#recordDuration',`${last.outbreak_duration??record.result?.duration??0} days`);setText('#recorderStatus',selectedRunId===sessionId?(snapshot?.finished?'Active simulation complete · backend record synced':clearedRunIds.has(sessionId)?'Recorder cleared · simulation session remains active':running?'Recording active simulation from FastAPI':`Active simulation · backend record synced`):record.summary?.finished?'Reviewing completed FastAPI run':'Reviewing saved FastAPI run');}
 else{for(const id of ['#recordRunId','#recordSeed','#recordPathway','#recordTiming','#recordClock','#recordDuration'])setText(id,'—');setText('#recorderStatus',recordedRuns.size?'Recorder is empty. Start or reset the simulation for a new run, or select a saved run to review.':'No saved runs. Start or reset the simulation to begin recording.');}
 changed=changed||renderedRunId!==selectedRunId;
 const blocked=busy||startingSession||labRunning;currentButton.disabled=!record||!history.length;eventsButton.disabled=!record||!record.events?.length;clearButton.disabled=!selectedRunId||blocked;clearAllButton.disabled=!entries.length||blocked;
 if(changed){const rebuild=reset||renderedRunId!==selectedRunId||Boolean(query),start=rebuild?0:(renderedRecordLengths.get(selectedRunId)||0);if(rebuild)body.innerHTML='';const fragment=document.createDocumentFragment();for(let i=start;i<history.length;i++){const item=history[i],pathway=pathwayNames[config?.pathway]||config?.pathway||'',timing=timingName(config?.timing||'none'),searchText=[selectedRunId,shortRunId(selectedRunId),config?.seed,pathway,timing,...Object.values(item)].join(' ').toLowerCase();if(query&&!searchText.includes(query))continue;const cells=[shortRunId(selectedRunId),config?.seed,pathway,timing,String(item.day).padStart(2,'0'),`${String(item.hour).padStart(2,'0')}:00`,item.S,item.E,item.I,item.D,item.R,item.V,item.new_infections,item.daily_new_infections,item.total_infections,item.total_disease_deaths,item.peak_infectious,item.peak_day,item.outbreak_duration];const tr=document.createElement('tr');for(const value of cells){const td=document.createElement('td');td.textContent=value??'';tr.appendChild(td);}fragment.appendChild(tr);}body.appendChild(fragment);if(query&&!body.children.length)body.innerHTML='<tr><td colspan="19" class="recorder-empty">No records match this search.</td></tr>';if(!history.length)body.innerHTML='<tr><td colspan="19" class="recorder-empty">This run has no visible recorder data.</td></tr>';renderedRunId=selectedRunId;renderedRecordLengths.set(selectedRunId,history.length);}
 currentButton.disabled=!record||!history.length;eventsButton.disabled=!record||!record.events?.length;setText('#chartRunLabel',selectedRunId?`RUN ${shortRunId(selectedRunId)}`:'POPULATION');drawChart();
}
async function selectRun(runId){if(!runId||!recordedRuns.has(runId)||busy||startingSession||labRunning)return;if(running)pause();busy=true;renderRecorder();try{const result=await api(`/api/session/${runId}/record`);selectedRunId=runId;selectedRecord=result.record;recordedRuns.set(runId,result.record);renderRecorder(true);if(runId!==sessionId)showRecordAnalytics(result.record);else if(snapshot)updateUI();}catch(error){if(error.status===404){recordedRuns.delete(runId);if(selectedRunId===runId){selectedRunId=null;selectedRecord=null;}renderRecorder(true);}else notify(error.message);}finally{busy=false;renderRecorder();}}
function showRecordAnalytics(record){const last=record?.history?.at(-1);if(!last)return;setText('#statPopulation',record.settings.population);setText('#statInfected',last.total_infections);setText('#statPeak',last.peak_infectious);setText('#statDeaths',last.total_disease_deaths);for(const state of ['S','E','I','D','R','V'])setText('#health'+state,last[state]??0);setText('#dayLabel','DAY '+String(last.day).padStart(2,'0')+' / '+record.settings.days);setText('#hourLabel',String(last.hour).padStart(2,'0')+':00');const routes={direct:0,indirect:0,vector:0};for(const event of record.events||[])if(event.event_type==='infection'&&Object.hasOwn(routes,event.pathway))routes[event.pathway]++;const total=Object.values(routes).reduce((a,b)=>a+b,0);for(const [key,id] of [['direct','Direct'],['indirect','Indirect'],['vector','Vector']]){setText('#route'+id,routes[key]);$('#bar'+id).style.width=(total?100*routes[key]/total:0)+'%';}const events=$('#events'),recent=(record.events||[]).slice(-7).reverse();events.innerHTML=recent.length?recent.map(event=>{const label=event.event_type==='infection'?`Pig #${event.pig_id} exposed · ${event.pathway}`:event.event_type==='initial_infection'?`Pig #${event.pig_id} initially infectious`:event.event_type==='state_transition'?`Pig #${event.pig_id}: ${event.from_state} → ${event.to_state}`:'Intervention activated';return `<div class="event-item ${event.pathway||''}"><i></i><div><span>DAY ${String(event.day).padStart(2,'0')} · ${String(event.hour).padStart(2,'0')}:00${event.pen?` · PEN ${event.pen}`:''}</span><strong>${label}</strong></div></div>`;}).join(''):'<div class="empty-events">No events recorded in this run.</div>';}
async function clearCurrentRun(){if(!selectedRunId||busy||startingSession||labRunning)return;if(running)pause();const id=selectedRunId;busy=true;renderRecorder();try{await api(`/api/session/${id}/record`,undefined,30000,'DELETE');clearedRunIds.add(id);recordedRuns.delete(id);if(id===sessionId)runRecord=null;if(selectedRunId===id){selectedRunId=null;selectedRecord=null;}await syncRunHistory();renderRecorder(true);drawChart();setSimulationStatus(id===sessionId?'Run record cleared · simulation remains unchanged':'Saved run record cleared');}catch(error){notify(`Could not clear run record: ${error.message}`);}finally{busy=false;renderRecorder();}}
async function clearAllRuns(){if(busy||startingSession||labRunning||!recordedRuns.size)return;if(!window.confirm('Clear all saved run records from the recorder? This will not clear experiment results or change any simulation session.'))return;if(running)pause();busy=true;renderRecorder();const ids=[...recordedRuns.keys()];if(sessionId)ids.push(sessionId);try{await api('/api/records',undefined,30000,'DELETE');for(const id of ids)clearedRunIds.add(id);recordedRuns.clear();selectedRunId=null;selectedRecord=null;runRecord=null;await syncRunHistory();renderRecorder(true);drawChart();setSimulationStatus('All run records cleared · experiment results and simulations remain unchanged');}catch(error){notify(`Could not clear run records: ${error.message}`);}finally{busy=false;renderRecorder();}}
const csvCell=value=>`"${String(value??'').replaceAll('"','""')}"`;
function downloadCsv(filename,columns,rows){if(!rows.length)return;const content='\ufeff'+[columns.map(csvCell).join(','),...rows.map(row=>columns.map(column=>csvCell(row[column])).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportCurrentRun(){if(!selectedRecord||!selectedRunId)return;const source=selectedRecord,s=source.settings,columns=['run_id','random_seed','pathway','intervention_timing','population','pens','initially_infectious','simulation_days','latent_days','infectious_days','mortality','direct_beta','indirect_beta','vector_beta','direct_effectiveness','indirect_effectiveness','vector_effectiveness','day','time_hour','step','susceptible','exposed','infectious','dead','removed','survivors','new_infections_step','daily_new_infections','cumulative_infections','total_disease_deaths','peak_infectious','peak_infectious_day','outbreak_duration_days'];
 const rows=source.history.map(row=>({run_id:selectedRunId,random_seed:s.seed,pathway:s.pathway,intervention_timing:s.timing,population:s.population,pens:s.pens,initially_infectious:s.initially_infectious,simulation_days:s.days,latent_days:s.latent_days,infectious_days:s.infectious_days,mortality:s.mortality,direct_beta:s.direct_beta,indirect_beta:s.indirect_beta,vector_beta:s.vector_beta,direct_effectiveness:s.direct_effectiveness,indirect_effectiveness:s.indirect_effectiveness,vector_effectiveness:s.vector_effectiveness,day:row.day,time_hour:row.hour,step:row.step,susceptible:row.S,exposed:row.E,infectious:row.I,dead:row.D,removed:row.R,survivors:row.V,new_infections_step:row.new_infections,daily_new_infections:row.daily_new_infections,cumulative_infections:row.total_infections,total_disease_deaths:row.total_disease_deaths,peak_infectious:row.peak_infectious,peak_infectious_day:row.peak_day,outbreak_duration_days:row.outbreak_duration}));downloadCsv('asf_run_'+selectedRunId.slice(0,10)+'.csv',columns,rows);}
function exportEventLog(){if(!selectedRecord||!selectedRunId)return;const source=selectedRecord,s=source.settings,columns=['run_id','random_seed','selected_pathway','intervention_timing','event_type','step','day','hour','pig_id','pen','from_state','to_state','transmission_pathway','situation','cumulative_infections'];
 const rows=source.events.map(event=>({run_id:selectedRunId,random_seed:s.seed,selected_pathway:s.pathway,intervention_timing:s.timing,event_type:event.event_type,step:event.step,day:event.day,hour:event.hour,pig_id:event.pig_id,pen:event.pen,from_state:event.from_state,to_state:event.to_state,transmission_pathway:event.pathway,situation:event.situation,cumulative_infections:event.cumulative_infections}));downloadCsv('asf_event_log_'+selectedRunId.slice(0,10)+'.csv',columns,rows);}
function exportExperiment(){if(!experimentData)return;const columns=['condition','pathway','intervention_timing','repetition_number','random_seed','total_infections','infection_percentage','disease_related_deaths','peak_infectious_population','peak_infection_day','outbreak_duration_days','final_susceptible'];
 const rows=experimentData.runs.map(row=>({condition:`${row.pathway}_${row.timing}`,pathway:row.pathway,intervention_timing:row.timing,repetition_number:row.repetition,random_seed:row.seed,total_infections:row.total_infections,infection_percentage:row.infection_pct,disease_related_deaths:row.deaths,peak_infectious_population:row.peak_infectious,peak_infection_day:row.peak_day,outbreak_duration_days:row.duration,final_susceptible:row.susceptible}));downloadCsv('asf_3x3_experiment_results.csv',columns,rows);}
function drawTable(){if(!experimentData)return;const metric=$('#labMetric').value;
 for(const path of ['direct','indirect','vector']){const tr=document.querySelector(`tr[data-pathway="${path}"]`);if(!tr)continue;
 for(const [i,timing] of ['none','early','late'].entries()){const row=experimentData.summary.find(r=>r.pathway===path&&r.timing===timing);tr.children[i+1].innerHTML=row?`<b>${row[metric].mean.toFixed(1)}</b> <span style="color:#769bab">± ${row[metric].sd.toFixed(1)}</span>`:'—';}}
}
async function runLab(){if(!backendOK){notify('FastAPI is not connected. Check the configured API URL.');return;}if(busy||startingSession||labRunning){notify('Wait for the current simulation request to finish.');return;}
 const invalid=$('.controls-panel').querySelector(':invalid');if(invalid){invalid.reportValidity();notify('Check the highlighted setting before starting the experiment.');return;}
 if(running)pause();labRunning=true;lockSimulationControls(true);const btn=$('#experimentBtn');btn.disabled=true;setSimulationStatus('Running 270 experiments…');setText('#experimentBtn','◌ Calculating…');setText('#labProgressTitle','Running in Python…');setText('#labProgressDesc','Nine conditions · 30 repetitions each.');$('#labProgress').style.width='12%';
 try{const res=await api('/api/experiment',{settings:settings(),repetitions:30},300000);experimentData=res;$('#labProgress').style.width='100%';setText('#labProgressTitle',res.total_runs+' simulations complete');setText('#labProgressDesc','Results computed · summary shows mean ± standard deviation.');setText('#labFooterStatus','Results calculated · '+res.total_runs+' runs');$('#experimentCsvBtn').disabled=false;drawTable();}
 catch(error){$('#labProgress').style.width='0%';setText('#labProgressTitle','Could not complete experiment');setText('#labProgressDesc',error.message.slice(0,220));if(error.status==null||error.status>=500)setConnection(false);notify(error.message);}
 finally{labRunning=false;lockSimulationControls(false);btn.disabled=!backendOK;setText('#experimentBtn','↻ Re-run 270 trials');if(snapshot?.finished)setSimulationStatus('Simulation completed');else if(sessionId)setSimulationStatus(snapshot?.step?'Simulation paused':'Simulation ready');renderRecorder();}}
function selectPen(pen){const pi=snapshot?.pen_info?.find(p=>p.pen===pen);if(!pi)return;setText('#selectedTitle','PEN '+String(pen).padStart(2,'0')+' · '+pi.count+' pigs');setText('#selectedDetails',`${pi.infectious} infectious · ${pi.exposed} exposed · environment ${Math.round(pi.env*100)}% (illustrative index)`);}
window.ASFSelectPen=selectPen;
window.addEventListener('asf-three-ready',()=>{setText('#sceneMode','Real 3D · drag to orbit');if(snapshot)window.ASFThree.update(snapshot,settings());});
for(const id of ['population','pens','initial'])$('#'+id).addEventListener('input',()=>{updateLabels();markDirty();});
for(const name of ['pathway','timing'])$$(`input[name="${name}"]`).forEach(input=>input.addEventListener('change',markDirty));
for(const id of ['seed','days','latentDays','infectiousDays','mortality','directBeta','indirectBeta','vectorBeta','directEffectiveness','indirectEffectiveness','vectorEffectiveness'])$('#'+id).addEventListener('input',markDirty);
$('#resetBtn').addEventListener('click',restart);$('#playBtn').addEventListener('click',toggle);$('#playSideBtn').addEventListener('click',toggle);$('#stepBtn').addEventListener('click',async()=>{pause();await step();});
$$('.speed-select button').forEach(btn=>btn.addEventListener('click',()=>{speed=+btn.dataset.speed;$$('.speed-select button').forEach(b=>b.classList.toggle('active',b===btn));if(running){clearInterval(timer);timer=setInterval(step,Math.max(150,1200/speed));}}));
$('#cameraBtn').addEventListener('click',()=>{window.ASFThree?.resetCamera();});$('#experimentBtn').addEventListener('click',runLab);$('#experimentCsvBtn').addEventListener('click',exportExperiment);$('#currentCsvBtn').addEventListener('click',exportCurrentRun);$('#eventsCsvBtn').addEventListener('click',exportEventLog);$('#recordSearch').addEventListener('input',()=>renderRecorder(true));$('#labMetric').addEventListener('change',drawTable);
$('#runHistorySelect').addEventListener('change',event=>selectRun(event.target.value));$('#clearRunBtn').addEventListener('click',clearCurrentRun);$('#clearAllRunsBtn').addEventListener('click',clearAllRuns);
const fullscreenButton=$('#fullscreenBtn'),simulationPanel=$('#simulationPanel');
function syncFullscreenButton(){const active=document.fullscreenElement===simulationPanel;fullscreenButton.textContent=active?'⊡':'⛶';fullscreenButton.title=active?'Exit fullscreen':'Enter fullscreen';fullscreenButton.setAttribute('aria-label',fullscreenButton.title);}
fullscreenButton.addEventListener('click',async()=>{try{if(document.fullscreenElement===simulationPanel)await document.exitFullscreen();else await simulationPanel.requestFullscreen();}catch{notify('Fullscreen is unavailable in this browser.');}});
document.addEventListener('fullscreenchange',syncFullscreenButton);
window.addEventListener('resize',drawChart);

// Self-contained stylized fallback for file:// viewing or blocked CDNs. In the
// running app, a genuine perspective Three.js scene overlays this canvas.
function initFallback(){const canvas=$('#fallbackCanvas'),ctx=canvas.getContext('2d');let current=null,cfg=defaults,phase=0;
 const scene=()=>{const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);if(!w||!h)return;const dpr=Math.min(2,devicePixelRatio||1);canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#8acdd7');sky.addColorStop(.4,'#b2d7a6');sky.addColorStop(1,'#5e9a42');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const scale=Math.min(w/142,h/88),cx=w*.53,cy=h*.48;const proj=(x,z,y=0)=>[cx+(x-z)*scale,cy+(x+z)*scale*.50-y*scale];
  const path=(pts,fill,stroke=null,lw=1)=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.lineWidth=lw;ctx.strokeStyle=stroke;ctx.stroke();}};
  const tile=(x,z,wd,dp,color)=>path([proj(x,z),proj(x+wd,z),proj(x+wd,z+dp),proj(x,z+dp)],color);
  function block(x,z,w0,d0,height,top,side){const bl=proj(x,z),br=proj(x+w0,z),rr=proj(x+w0,z+d0),ll=proj(x,z+d0);const ht=-height*scale;
   path([bl,br,[br[0],br[1]+ht],[bl[0],bl[1]+ht]],side);
   path([br,rr,[rr[0],rr[1]+ht],[br[0],br[1]+ht]],side);
   path([ll,rr,[rr[0],rr[1]+ht],[ll[0],ll[1]+ht]],side);
   path([[bl[0],bl[1]+ht],[br[0],br[1]+ht],[rr[0],rr[1]+ht],[ll[0],ll[1]+ht]],top,'#ffffff30');}
  tile(-53,-34,108,68,'#80c850');
  for(let j=-34;j<=32;j+=4)for(let i=-53;i<=53;i+=4){const [x,y]=proj(i,j);ctx.fillStyle=(i+j)%3?'#a1e07e29':'#376d2930';ctx.fillRect(x-1,y-1,2,2);}
  tile(-55,29,111,8,'#405766');for(let i=-54;i<55;i+=9)tile(i,33,4,.7,'#e4f5e6');
  tile(-38,-3,77,6,'#b8c5b5');
  const cols=Math.min(5,Math.ceil(cfg.pens/2)),rows=Math.ceil(cfg.pens/cols),pitchX=14.5,pitchZ=17.5;
  const penCenters=[];
  for(let p=0;p<cfg.pens;p++){const col=p%cols,row=Math.floor(p/cols);penCenters.push({x:(col-(cols-1)/2)*pitchX,z:(row-(rows-1)/2)*pitchZ});}
  function tree(x,z,sz=1){block(x-.45,z-.45,.9,.9,2.6*sz,'#8f5837','#654321');block(x-1.6*sz,z-1.6*sz,3.2*sz,3.2*sz,2.6*sz,'#3f9d46','#277b3f');block(x-1.1*sz,z-1.1*sz,2.2*sz,2.2*sz,3.6*sz,'#57b94e','#24874a');}
  for(let i=0;i<9;i++)tree(-45+i*10,-29,i%3===0?1:.8);
  for(let i=0;i<10;i++)tree(-49+i*10,25,i%3===2?1:.75);
  // Barn: white walls and bright red toy-block roof.
  block(-51,-20,12,13,9,'#edbb9e','#c69a76');block(-52,-21,14,15,1.8,'#dc5760','#a63444');
  block(-48,-6,4,1,4,'#5e392e','#4d2d24');block(-51,-11,1,1,3,'#a2e7ff','#78b6b9');
  block(-51,6,10,10,3,'#d4eaf0','#9badbc');block(-51,6,10,10,1,'#e6f3f9','#a7bed2');
  // Back row first to preserve overlaps.
  for(let p=0;p<cfg.pens;p++){
   const c=penCenters[p],halfX=6.35,halfZ=7.3;
   tile(c.x-halfX,c.z-halfZ,halfX*2,halfZ*2,p%2===0?'#d58b55':'#d89b5f');
   for(let y=-5;y<6;y+=2.5)for(let x=-5;x<6;x+=2.5){const [ax,ay]=proj(c.x+x,c.z+y);ctx.fillStyle='#f6b27d68';ctx.beginPath();ctx.arc(ax,ay,scale*.4,0,Math.PI*2);ctx.fill();}
   block(c.x-5.3,c.z-5.4,3.1,1.4,.9,'#35b9dd','#137e99');block(c.x+2.5,c.z-5.4,2,1.4,.8,'#f6ca4b','#9e7b2f');
   const members=(current?.pigs||[]).filter(pig=>pig.pen===p+1);
   members.forEach((pig,j)=>{if(pig.state==='D'||pig.state==='R')return;const columns=Math.ceil(Math.sqrt(members.length*1.1));let x=(j%columns)-(columns-1)/2,z=Math.floor(j/columns)-Math.floor(members.length/columns/2);
    const animate=Math.sin(phase*.7+j*2+p);const px=c.x+Math.max(-5,Math.min(5,x*1.35+animate*.23));const pz=c.z+Math.max(-5,Math.min(5,z*1.45+Math.cos(phase*.3+j)*.2));
    block(px-.35,pz-.43,.8,.9,.7,stateColors[pig.state]||'#f2a8ba','#675b4a');block(px+.22,pz-.3,.45,.5,.6,stateColors[pig.state]||'#f2a8ba','#8d6060');});
   // Fence posts and rails as block bricks.
   for(let j=0;j<=4;j++){let x=c.x-halfX+j*halfX/2;block(x-.13,c.z-halfZ-.13,.25,.25,1.8,'#fafdfc','#97b4bd');block(x-.13,c.z+halfZ-.13,.25,.25,1.8,'#fafdfc','#97b4bd');}
   for(let j=0;j<=4;j++){let z=c.z-halfZ+j*halfZ/2;block(c.x-halfX-.13,z-.13,.25,.25,1.8,'#fafdfc','#97b4bd');block(c.x+halfX-.13,z-.13,.25,.25,1.8,'#fafdfc','#97b4bd');}
   block(c.x-halfX,c.z-halfZ,halfX*2,.17,1.05,'#ecf5f4','#a5bec7');block(c.x-halfX,c.z+halfZ,halfX*2,.17,1.05,'#ecf5f4','#a5bec7');
   block(c.x-halfX,c.z-halfZ,.17,halfZ*2,1.05,'#ecf5f4','#a5bec7');block(c.x+halfX,c.z-halfZ,.17,halfZ*2,1.05,'#ecf5f4','#a5bec7');
   const [tx,ty]=proj(c.x,c.z-halfZ,3.4);ctx.font='bold '+Math.max(9,11*scale/6)+'px DM Sans';let label='PEN '+String(p+1).padStart(2,'0');ctx.textAlign='center';const tw=ctx.measureText(label).width+14;ctx.fillStyle='#092330e8';ctx.fillRect(tx-tw/2,ty-15,tw,19);ctx.strokeStyle='#d1fbdf';ctx.strokeRect(tx-tw/2,ty-15,tw,19);ctx.fillStyle='#e8f6f4';ctx.fillText(label,tx,ty-2);
  }
  function worker(x,z){block(x-.6,z-.5,1.2,1.2,2,'#48a9ef','#286db1');block(x-.43,z-.35,.8,.7,3,'#ffd87e','#e1ad4d');block(x-.8,z-.8,1.6,1.6,.45,'#efc347','#b28f32');}
  worker(-25+Math.sin(phase*.3)*16,1);worker(27+Math.cos(phase*.15)*6,1);
  // Service truck
  block(-33+Math.sin(phase*.15)*4,33,9,4,4,'#f6faff','#beced8');block(-25+Math.sin(phase*.15)*4,33,4,4,3,'#58bdde','#2d7e97');
  ctx.fillStyle='#eaf5e5';ctx.fillRect(0,h-1,w,1);
 };
 let lastFrame=0;function frame(ts){requestAnimationFrame(frame);if(window.ASFThree||ts-lastFrame<85)return;lastFrame=ts;phase+=.10;scene();}requestAnimationFrame(frame);
 window.FarmFallback={update(s,c){current=s;cfg=c;}};
 const canvasSelector=ev=>{if(window.ASFThree)return;const w=canvas.getBoundingClientRect().width,h=canvas.getBoundingClientRect().height,scale=Math.min(w/142,h/88),cx=w*.53,cy=h*.48;const mx=ev.offsetX-cx,my=ev.offsetY-cy;
  const x=(mx/scale+2*my/scale)/2,z=(2*my/scale-mx/scale)/2;
  const cols=Math.min(5,Math.ceil(cfg.pens/2)),rows=Math.ceil(cfg.pens/cols),pitchX=14.5,pitchZ=17.5;
  let best=0,dist=Infinity;for(let p=0;p<cfg.pens;p++){const pcx=((p%cols)-(cols-1)/2)*pitchX,pcz=(Math.floor(p/cols)-(rows-1)/2)*pitchZ;const d=(x-pcx)**2+(z-pcz)**2;if(d<dist){dist=d;best=p+1;}}
  if(dist<120)selectPen(best);};
 canvas.addEventListener('click',canvasSelector);
}
initFallback();updateLabels();renderRecorder(true);restart();
})();
