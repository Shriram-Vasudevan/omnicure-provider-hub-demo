export const TYPES = ['State medical license', 'DEA registration', 'Board certification', 'Resume / CV', 'HIPAA training'];
export const HOSPITALS = ['Metro General Hospital', 'Riverside Community Hospital'];
export const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate()+offset); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
export function seed() {
 const roster=[
  ['alex','Dr. Alex Morgan','Pulmonary & critical care',0],
  ['sofia','Dr. Sofia Reyes','Critical care medicine',0],
  ['james','Dr. James Okoro','Pulmonary & critical care',0],
  ['nadia','Dr. Nadia Khan','Critical care medicine',0],
  ['ethan','Dr. Ethan Cole','Pulmonary & critical care',0],
  ['priya','Dr. Priya Nair','Critical care medicine',1],
  ['maya','Dr. Maya Chen','Pulmonary & critical care',1],
  ['daniel','Dr. Daniel Brooks','Critical care medicine',1],
  ['leena','Dr. Leena Shah','Pulmonary & critical care',1],
  ['oliver','Dr. Oliver Grant','Critical care medicine',1]
 ];
 const people=roster.map(([id,name,specialty,hospital],i)=>({id,name,specialty,hospital,email:`${id}@example.com`,phone:`(415) 555-01${String(10+i).padStart(2,'0')}`,license:id==='james'?day(24):day(240+i*13),profileComplete:true,staffId:`PHY-${1001+i}`,started:day(-12-i),targetStart:day(id==='alex'?4:9)}));
 const documents=[];
 for(const p of people)for(const type of TYPES){
  if(p.id==='alex'&&['Board certification','Resume / CV'].includes(type))continue;
  if(p.id==='priya'&&type==='Resume / CV')continue;
  const pending=p.id==='priya'&&['Board certification','HIPAA training'].includes(type);
  documents.push({id:`${p.id}-${TYPES.indexOf(type)}`,provider:p.id,type,owner:'company',status:pending?'pending':'approved',name:`${p.id}-${type.toLowerCase().replace(/[^a-z]+/g,'-')}.pdf`,sample:true,created:day(pending?-1:-7),expiry:type==='State medical license'?p.license:day(420),note:''});
 }
 for(const p of people.filter(p=>p.id!=='alex'))documents.push({id:`consent-${p.id}`,provider:p.id,type:'Telemedicine privileges acknowledgment',owner:'hospital',status:p.id==='priya'?'pending':'approved',name:`${p.id}-hospital-acknowledgment.pdf`,sample:true,created:day(p.id==='priya'?-1:-6),signed:p.name,note:''});
 const shifts=[];
 const rotations=[{Day:['sofia','james'],Night:['nadia','ethan']},{Day:['maya','daniel'],Night:['leena','oliver']}];
 const openings=[new Set(['2-Night','4-Day','8-Day','10-Night','12-Day']),new Set(['4-Night','9-Day','12-Night'])];
 for(let hospital=0;hospital<2;hospital++)for(let offset=0;offset<14;offset++)for(const period of ['Day','Night']){
  const open=openings[hospital].has(`${offset}-${period}`);
  const proposed=hospital===0&&period==='Day'&&[4,8,12].includes(offset);
  shifts.push({id:`h${hospital}-${day(offset)}-${period}`,date:day(offset),period,hospital,start:period==='Day'?'07:00':'19:00',end:period==='Day'?'19:00':'07:00',unit:'Remote ICU',provider:open?null:rotations[hospital][period][Math.floor(offset/3)%2],proposedProvider:proposed?'alex':null});
 }
 const event=(id,actor,text,offset)=>({id,actor,text,at:new Date(`${day(offset)}T09:30:00`).toISOString()});
 return {version:2,anchorDate:day(),people,documents,shifts,events:[
  event('seed-1','Company','Dr. Priya Nair submitted board certification and HIPAA training for review.',-1),
  event('seed-2','Company','Proposed three Metro General day shifts for Dr. Alex Morgan, pending clearance.',-1),
  event('seed-3','Hospital','Riverside approved Dr. Oliver Grant’s hospital acknowledgment.',-2),
  event('seed-4','Company','Published the next two weeks of Remote ICU coverage for both hospitals.',-2),
  event('seed-5','Company','Approved Dr. Alex Morgan’s medical license, DEA registration, and HIPAA training.',-3)
 ]};
}
export function onboarding(state,id){
 const credentials=requirements(state,id),acknowledgment=latestDoc(state,id,'Telemedicine privileges acknowledgment');
 const all=[...credentials.map(r=>r.doc),acknowledgment];
 return {approved:all.filter(d=>d?.status==='approved').length,total:6,toUpload:credentials.filter(r=>!r.doc||r.doc.status==='rejected').map(r=>r.type),inReview:all.filter(d=>d?.status==='pending').length,needsSignature:!acknowledgment||acknowledgment.status==='rejected',acknowledgment};
}
export function shiftStatus(state,shift){
 if(shift.provider)return 'Confirmed';
 if(shift.proposedProvider)return readiness(state,shift.proposedProvider).missing.length?'Pending clearance':'Awaiting assignment';
 return 'Open';
}
// Keep this fictional scenario relative to the presentation day while preserving
// uploads, review decisions, shift identities, and assignments across visits.
export function refreshDemoDates(state,today=day()){
 const anchor=state.anchorDate||state.shifts.map(s=>s.date).sort()[0]||today;
 const delta=Math.round((Date.parse(today+'T12:00:00Z')-Date.parse(anchor+'T12:00:00Z'))/86400000);
 if(delta&&Number.isFinite(delta)){
  const shiftDate=value=>{if(!value)return value;const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10);};
  state.shifts.forEach(s=>{s.date=shiftDate(s.date);});
  state.people.forEach(p=>{p.license=shiftDate(p.license);if(p.targetStart)p.targetStart=shiftDate(p.targetStart);});
  state.documents.forEach(d=>{if(d.expiry)d.expiry=shiftDate(d.expiry);});
 }
 state.anchorDate=today;
 return state;
}
export function latestDoc(state,provider,type) {return [...state.documents].reverse().find(d=>d.provider===provider&&d.type===type);}
export function requirements(state,id){return TYPES.map(type=>({type,doc:latestDoc(state,id,type)}));}
export function readiness(state,id){
 const p=state.people.find(p=>p.id===id); if(!p)return {status:'Needs attention',missing:['Clinician not found']};
 const missing=requirements(state,id).filter(r=>r.doc?.status!=='approved').map(r=>r.type);
 if(!p.profileComplete)missing.unshift('Profile');
 if(!latestDoc(state,id,'Telemedicine privileges acknowledgment') || latestDoc(state,id,'Telemedicine privileges acknowledgment').status!=='approved')missing.push('Hospital acknowledgment');
 if(p.license<day())missing.push('Expired medical license');
 return {status:missing.length?'In progress':p.license<day(30)?'Expiring soon':'Ready to schedule',missing};
}
export function log(state,actor,text){state.events.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),actor,text});state.events=state.events.slice(0,100);}
export function submitDocument(state,{provider,type,name,owner='company',sample=false,fileId=null,signed=''}) {
 if(!state.people.some(p=>p.id===provider))throw new Error('Unknown clinician.');
 if(owner==='company'&&!TYPES.includes(type))throw new Error('Choose a credential type.');
 state.documents.filter(d=>d.provider===provider&&d.type===type&&d.owner===owner&&d.status==='pending').forEach(d=>{d.status='superseded';});
 const doc={id:crypto.randomUUID(),provider,type,name,owner,sample,fileId,signed,status:'pending',created:day(),note:''};
 state.documents.push(doc);log(state,'Physician',`${state.people.find(p=>p.id===provider).name} submitted ${type.toLowerCase()}.`);return doc;
}
export function reviewDocument(state,id,role,decision,note=''){
 const doc=state.documents.find(d=>d.id===id);if(!doc||doc.owner!==role)throw new Error('This submission belongs to another review queue.');
 if(doc.status!=='pending')throw new Error('This submission has already been reviewed.');
 if(!['approved','rejected'].includes(decision))throw new Error('Invalid review decision.');
 if(decision==='rejected'&&!note.trim())throw new Error('Add a note so the clinician knows what to update.');
 doc.status=decision;doc.note=note.trim();doc.reviewed=true;log(state,role==='company'?'Company':'Hospital',`${decision==='approved'?'Approved':'Requested changes to'} ${doc.type.toLowerCase()} for ${state.people.find(p=>p.id===doc.provider).name}.`);
}
export function assignShift(state,id,provider,role){
 if(role!=='company')throw new Error('Company operations manages shift assignments.');
 const shift=state.shifts.find(s=>s.id===id),p=state.people.find(p=>p.id===provider);
 if(!shift||!p||p.hospital!==shift.hospital)throw new Error('Choose a clinician assigned to this hospital.');
 if(readiness(state,provider).missing.length)throw new Error('Complete credential and hospital reviews before scheduling.');
 shift.provider=provider;shift.proposedProvider=null;log(state,'Company',`${p.name} assigned to the ${shift.period.toLowerCase()} shift on ${shift.date}.`);
}
