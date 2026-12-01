import { MEMBERS } from './data.js';

const kinds = {accepted:'ac',contest_started:'start',contest_finished:'finish'};
export function fromSnapshot(rows, ownSlot) {
  const profiles = rows.members || [];
  const own = profiles.find(m => m.id === ownSlot);
  if (!own) throw Object.assign(Error('Account has no linked slot.'),{status:403});
  if (profiles.length !== MEMBERS.length) throw Error('Incomplete team roster.');
  const ids = new Map(profiles.map(m => [m.id, MEMBERS[m.member_order-1].id]));
  const viewer = ids.get(ownSlot);
  const notifications = rows.notifications || [];
  const sessions = (rows.sessions || []).map(s=>({
    id:s.id,member:ids.get(s.member_id),contest:Number(s.contest_id.split(':')[1]),
    start:Date.parse(s.started_at),end:Date.parse(s.ends_at),state:s.state
  }));
  return {
    viewer, teamId:own.team_id, online:true, startedAt:0, ownStart:Date.parse(own.tracking_started_at),
    handles:Object.fromEntries(profiles.map(m=>[ids.get(m.id),m.cf_handle_verified_at ? m.cf_handle : ''])),
    cfRatings:Object.fromEntries(profiles.map(m=>[ids.get(m.id),m.cf_handle_verified_at ? m.cf_rating : null])),
    solves:(rows.solves || []).map(s=>({member:ids.get(s.member_id),problem:s.problem_id,at:Date.parse(s.first_ac_at),rating:s.rating_at_solve})),
    events:(rows.events || []).map(e=>({id:e.id,member:ids.get(e.actor_member_id),type:kinds[e.kind],problem:e.problem_id||e.payload?.problem_id,problemInfo:e.payload?.problem,
      contest:e.contest_id ? Number(e.contest_id.split(':')[1]) : null,at:Date.parse(e.occurred_at)})),
    recipients:notifications.map(n=>n.event_id),
    reads:{[viewer]:notifications.filter(n=>n.read_at).map(n=>n.event_id)},
    bookmarks:{[viewer]:rows.bookmarks || []}, sessions:sessions.filter(s=>s.state==='active'),history:sessions.filter(s=>s.state==='completed')
  };
}
export async function setBookmark(client, state, slot, problem, enabled) {
  if (enabled) {
    await client.rest('bookmarks?on_conflict=member_id,problem_id', {
      method:'POST',headers:{Prefer:'resolution=ignore-duplicates'},body:JSON.stringify({team_id:state.teamId,member_id:slot,problem_id:problem})
    });
  } else {
    await client.rest('bookmarks?member_id=eq.'+slot+'&problem_id=eq.'+encodeURIComponent(problem), {method:'DELETE'});
  }
}
