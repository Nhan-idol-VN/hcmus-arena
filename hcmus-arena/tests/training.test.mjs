import test from 'node:test';
import assert from 'node:assert/strict';
import {collectActivity} from '../api/check-ac.mjs';
test('activity sync imports tracked submissions outside the random catalog and excludes earlier or foreign submissions',async()=>{
 const claim={handle:'Tester',tracking_started_at:'2026-11-29T00:00:00Z'};
 const sample={id:1,creationTimeSeconds:Date.parse(claim.tracking_started_at)/1000+10,
  problem:{contestId:1,index:'A',name:'Outside catalog',rating:1000},author:{members:[{handle:'tester'}],participantType:'VIRTUAL'},verdict:'OK'};
 const rows=[sample,{...sample,id:2,verdict:'WRONG_ANSWER'},{...sample,id:3,creationTimeSeconds:1},{...sample,id:4,author:{members:[{handle:'other'}]}}];
 const batch=await collectActivity(claim,async()=>Response.json({status:'OK',result:rows}));
 assert.deepEqual(batch.map(r=>r.id),[1,2]);assert.equal(batch[0].contest_id,1);assert.equal(batch[0].participant_type,'VIRTUAL');
 await assert.rejects(collectActivity(claim,async()=>new Response(null,{status:503})));
});
