import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed,readiness,submitDocument,reviewDocument,assignShift,latestDoc,refreshDemoDates,onboarding,shiftStatus} from '../dist/model.js';

test('clinician upload, company approval, hospital signature and review unlock scheduling',()=>{
 const s=seed();
 const shift=s.shifts.find(s=>!s.provider);
 assert.throws(()=>assignShift(s,shift.id,'alex','company'),/Complete credential/);
 for(const type of ['Board certification','Resume / CV']){
  const d=submitDocument(s,{provider:'alex',type,name:'sample.pdf',sample:true});
  assert.equal(d.status,'pending');
  reviewDocument(s,d.id,'company','approved');
 }
 assert.deepEqual(readiness(s,'alex').missing,['Hospital acknowledgment']);
 const acknowledgment=submitDocument(s,{provider:'alex',type:'Telemedicine privileges acknowledgment',owner:'hospital',name:'signed.pdf',sample:true,signed:'Dr. Alex Morgan'});
 reviewDocument(s,acknowledgment.id,'hospital','approved');
 assert.equal(readiness(s,'alex').status,'Ready to schedule');
 assignShift(s,shift.id,'alex','company');
 assert.equal(s.shifts.find(x=>x.id===shift.id).provider,'alex');
 assert.equal(JSON.parse(JSON.stringify(s)).shifts.find(x=>x.id===shift.id).provider,'alex');
 assert.ok(s.events.some(e=>e.text.includes('assigned to')));
});
test('review permissions keep company and hospital queues separate',()=>{
 const s=seed(),doc=submitDocument(s,{provider:'alex',type:'Resume / CV',name:'sample.pdf'});
 assert.throws(()=>reviewDocument(s,doc.id,'hospital','approved'),/another review queue/);
 assert.equal(doc.status,'pending');
 reviewDocument(s,doc.id,'company','approved');
 assert.throws(()=>reviewDocument(s,doc.id,'company','approved'),/already been reviewed/);
 assert.throws(()=>assignShift(s,s.shifts[0].id,'sofia','hospital'),/Company operations/);
});
test('requesting changes requires a note and resubmission starts a fresh review',()=>{
 const s=seed(),doc=submitDocument(s,{provider:'alex',type:'Board certification',name:'sample.pdf'});
 assert.throws(()=>reviewDocument(s,doc.id,'company','rejected'),/Add a note/);
 reviewDocument(s,doc.id,'company','rejected','Please upload a clearer copy.');
 assert.equal(latestDoc(s,'alex','Board certification').note,'Please upload a clearer copy.');
 const next=submitDocument(s,{provider:'alex',type:'Board certification',name:'replacement.pdf'});
 assert.equal(latestDoc(s,'alex','Board certification').id,next.id);
 assert.equal(next.status,'pending');
});
test('reset creates an independent fictional workspace with current dates',()=>{
 const a=seed(),b=seed();a.people[0].phone='changed';
 assert.notEqual(a.people[0].phone,b.people[0].phone);
 assert.ok(b.people.every(p=>p.email.endsWith('@example.com')));
 assert.equal(b.shifts.length,56);
 assert.equal(b.shifts.filter(s=>!s.provider).length,8);
 assert.equal(b.documents.filter(d=>d.provider==='alex'&&d.owner==='company').length,3);
});

test('a replacement removes the older upload from the active review queue',()=>{
 const s=seed();
 const first=submitDocument(s,{provider:'alex',type:'Board certification',name:'old.pdf'});
 const latest=submitDocument(s,{provider:'alex',type:'Board certification',name:'new.pdf'});
 assert.equal(first.status,'superseded');
 assert.deepEqual(s.documents.filter(d=>d.provider==='alex'&&d.status==='pending').map(d=>d.id),[latest.id]);
 assert.throws(()=>reviewDocument(s,first.id,'company','approved'),/already been reviewed/);
 reviewDocument(s,latest.id,'company','approved');
 assert.equal(latest.reviewed,true);
});
test('saved demo dates advance without losing uploads or assignments, including legacy state',()=>{
 const s=seed();delete s.anchorDate;
 const before=structuredClone(s),anchor=before.shifts[0].date;
 const nextDate=new Date(anchor+'T12:00:00Z');nextDate.setUTCDate(nextDate.getUTCDate()+40);
 const next=nextDate.toISOString().slice(0,10);
 const upload=submitDocument(s,{provider:'alex',type:'Resume / CV',name:'saved.pdf',fileId:'persisted-file'});
 s.shifts[0].provider='alex';
 refreshDemoDates(s,next);
 assert.equal(s.shifts[0].date,next);
 assert.equal(s.shifts[0].id,before.shifts[0].id);
 assert.equal(s.shifts[0].provider,'alex');
 assert.equal(latestDoc(s,'alex','Resume / CV').fileId,'persisted-file');
 assert.equal(latestDoc(s,'alex','Resume / CV').created,upload.created);
 assert.equal(Date.parse(s.people[0].license)-Date.parse(before.people[0].license),40*86400000);
 const refreshed=structuredClone(s);refreshDemoDates(s,next);assert.deepEqual(s,refreshed);
});

test('both hospitals have two weeks of credible, non-overlapping coverage',()=>{
 const s=seed();
 for(const hospital of [0,1]){
  const shifts=s.shifts.filter(x=>x.hospital===hospital);
  assert.equal(shifts.length,28);
  assert.equal(new Set(shifts.map(x=>x.date)).size,14);
  assert.ok(shifts.some(x=>!x.provider));
  for(const shift of shifts.filter(x=>x.provider)){
   assert.equal(s.people.find(p=>p.id===shift.provider).hospital,hospital);
   assert.deepEqual(readiness(s,shift.provider).missing,[]);
  }
 }
 const occupied=new Set();
 for(const shift of s.shifts.filter(x=>x.provider)){
  const key=[shift.date,shift.period,shift.provider].join('/');
  assert.ok(!occupied.has(key),'a physician cannot cover simultaneous shifts');occupied.add(key);
 }
 assert.equal(s.people.length,10);
});
test('an in-progress physician has proposals, not confirmed shifts, until cleared and assigned',()=>{
 const s=seed(),progress=onboarding(s,'alex');
 assert.equal(readiness(s,'alex').status,'In progress');
 assert.equal(progress.approved,3);assert.equal(progress.total,6);
 assert.deepEqual(progress.toUpload,['Board certification','Resume / CV']);
 assert.equal(progress.needsSignature,true);
 const proposals=s.shifts.filter(x=>x.proposedProvider==='alex');
 assert.equal(proposals.length,3);
 assert.ok(proposals.every(x=>x.provider===null&&shiftStatus(s,x)==='Pending clearance'));
 assert.throws(()=>assignShift(s,proposals[0].id,'alex','company'),/Complete credential/);
 for(const type of ['Board certification','Resume / CV']){
  const d=submitDocument(s,{provider:'alex',type,name:'sample.pdf'});reviewDocument(s,d.id,'company','approved');
 }
 const ack=submitDocument(s,{provider:'alex',type:'Telemedicine privileges acknowledgment',owner:'hospital',name:'signed.pdf'});
 reviewDocument(s,ack.id,'hospital','approved');
 assert.equal(onboarding(s,'alex').approved,6);
 assert.equal(shiftStatus(s,proposals[0]),'Awaiting assignment');
 assignShift(s,proposals[0].id,'alex','company');
 assert.equal(shiftStatus(s,proposals[0]),'Confirmed');
 assert.equal(proposals[0].proposedProvider,null);
 assert.equal(shiftStatus(s,proposals[1]),'Awaiting assignment');
});
