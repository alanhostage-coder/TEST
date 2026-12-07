const PREFIX = 'Handshake | ';
const fields = ['hs_task_subject','hs_task_body','hs_task_status','hs_timestamp','hubspot_owner_id'];
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id = v => {if (!/^\d+$/.test(String(v))) throw Error('Invalid record ID');return String(v);};
const name = p => [p.firstname,p.lastname].filter(Boolean).join(' ') || p.email || 'Unnamed contact';
function taskPayload({referrer,target,notes,due,owner}) {
  if(id(referrer.id)===id(target.id)) throw Error('Choose two different contacts');
  if(!String(notes||'').trim() || String(notes).length>3000) throw Error('Context must be 1–3000 characters');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(String(due)) || !Number.isFinite(Date.parse(due))) throw Error('Provide an ISO date with timezone');
  return {properties:{hs_task_subject:PREFIX+'Call '+name(target.properties),hs_task_body:`<p><strong>Introduced by:</strong> ${esc(name(referrer.properties))} (${id(referrer.id)})</p><p><strong>Introducing you to:</strong> ${esc(name(target.properties))} (${id(target.id)})</p><p><strong>What was agreed:</strong> ${esc(notes).replace(/\n/g,'<br>')}</p>`,hs_timestamp:new Date(due).toISOString(),hs_task_status:'NOT_STARTED',hs_task_type:'CALL',hs_task_priority:'MEDIUM',hubspot_owner_id:id(owner)},associations:[referrer,target].map(c=>({to:{id:id(c.id)},types:[{associationCategory:'HUBSPOT_DEFINED',associationTypeId:204}]}))};
}
function makeApi(token,fetcher=fetch){return async (path,method='GET',body)=>{const r=await fetcher('https://api.hubapi.com'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error('HubSpot request failed ('+r.status+'). Check access and refresh before retrying.');return r.json();};}
async function execute(p,owner,api){
  if(p.action==='contacts'){
    const q=String(p.query||'').trim(); if(q.length<2||q.length>100)return {contacts:[]};
    const r=await api('/crm/v3/objects/contacts/search','POST',{query:q,limit:15,properties:['firstname','lastname','email','company']});
    return {contacts:r.results.map(c=>({id:c.id,label:name(c.properties)+(c.properties.company?' · '+c.properties.company:'')+(c.properties.email?' · '+c.properties.email:'')}))};
  }
  if(p.action==='contact'){
    const c=await api('/crm/v3/objects/contacts/'+id(p.contactId)+'?properties=firstname,lastname,email,company');
    return {contact:{id:String(c.id),label:name(c.properties)+(c.properties.company?' · '+c.properties.company:'')}};
  }
  if(p.action==='create'){
    const [referrer,target]=await Promise.all([p.referrer,p.target].map(x=>api('/crm/v3/objects/contacts/'+id(x)+'?properties=firstname,lastname,email,company')));
    return {task:await api('/crm/v3/objects/tasks','POST',taskPayload({referrer,target,notes:p.notes,due:p.due,owner}))};
  }
  if(p.action==='list'){
    const r=await api('/crm/v3/objects/tasks/search','POST',{filterGroups:[{filters:[{propertyName:'hubspot_owner_id',operator:'EQ',value:id(owner)},{propertyName:'hs_task_subject',operator:'CONTAINS_TOKEN',value:'Handshake'}]}],properties:fields,sorts:[{propertyName:'hs_timestamp',direction:'ASCENDING'}],limit:100,...(p.after?{after:String(p.after)}:{})});
    return {tasks:r.results.filter(t=>t.properties.hs_task_subject?.startsWith(PREFIX)),after:r.paging?.next?.after||null};
  }
  if(p.action==='complete'){
    const path='/crm/v3/objects/tasks/'+id(p.taskId);const t=await api(path+'?properties='+fields.join(','));
    if(String(t.properties.hubspot_owner_id)!==String(owner)||!t.properties.hs_task_subject?.startsWith(PREFIX))throw Error('Not your Handshake task');
    return {task:await api(path,'PATCH',{properties:{hs_task_status:'COMPLETED'}})};
  }
  if(p.action==='reschedule'){
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(String(p.due))||!Number.isFinite(Date.parse(p.due)))throw Error('Provide an ISO date with timezone');
    const path='/crm/v3/objects/tasks/'+id(p.taskId);const t=await api(path+'?properties='+fields.join(','));
    if(String(t.properties.hubspot_owner_id)!==String(owner)||!t.properties.hs_task_subject?.startsWith(PREFIX))throw Error('Not your Handshake task');
    if(t.properties.hs_task_status==='COMPLETED')throw Error('This call is already complete');
    return {task:await api(path,'PATCH',{properties:{hs_timestamp:new Date(p.due).toISOString()}})};
  }
  throw Error('Unsupported action');
}
exports.main=async (context={})=>{
  // Internal app function, same token model as Siloy Notes. Not a public endpoint.
  const token=process.env.PRIVATE_APP_ACCESS_TOKEN;
  if(!token)return {statusCode:503,body:{ok:false,error:'App access token is missing. Install this app.'}};
  const params=context.parameters||{};
  // Prefer the platform-supplied user; fall back to the card's signed-in user (MVP, sandbox only).
  const userId=context.user?.id??context.userId??params.userId;
  try{
    if(!userId)throw Error('Signed-in user unavailable');
    const api=makeApi(token);
    const owner=await api('/crm/v3/owners/'+id(userId)+'?idProperty=userId');
    if(owner.archived)throw Error('Inactive owner');
    return {statusCode:200,body:{ok:true,...await execute(params,owner.id,api)}};
  }catch(e){return {statusCode:400,body:{ok:false,error:String(e.message||e).slice(0,260)}};}
};
exports.taskPayload=taskPayload;exports.execute=execute;
