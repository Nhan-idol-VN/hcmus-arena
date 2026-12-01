import test from 'node:test';
import assert from 'node:assert/strict';
import { selectSubmissions } from '../scripts/sync.mjs';

test('sync includes all tracked problems for the verified CF party',()=>{
  const member={cf_handle:'tester',tracking_started_at:'2020-01-01T00:00:00Z'};
  const row={id:1,creationTimeSeconds:1600000000,author:{members:[{handle:'Tester'}],participantType:'PRACTICE'},
    problem:{contestId:2149,index:'G'},verdict:'OK'};
  const result=selectSubmissions([row,{...row,creationTimeSeconds:1},{...row,problem:{contestId:999,index:'X'}},
    {...row,author:{members:[{handle:'another'}]}}],member);
  assert.equal(result.length,2);
  assert.equal(result[1].problem,'cf:999:X');
  assert.equal(result[0].rating,null);
  assert.equal(result[0].participant_type,'PRACTICE');
});
