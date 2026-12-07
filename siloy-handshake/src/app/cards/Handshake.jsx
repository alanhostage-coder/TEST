import React,{useState,useEffect} from 'react';
import {hubspot,Text,Heading,Button,Input,TextArea,Select,Flex,Divider,Alert} from '@hubspot/ui-extensions';
hubspot.extend(({context})=> <Handshake userId={context?.user?.id}/>);
let currentUserId;
const call=async parameters=>{
 const result=await hubspot.serverless('siloy_handshake_service',{parameters:{...parameters,userId:currentUserId}});
 const data=(result&&(result.body||result.response?.body||result.response))||result||{};
 if(!data.ok)throw Error(data.error||'Handshake request failed');return data;
};
function ContactPicker({label,value,setValue}){
 const [q,setQ]=useState(''),[options,setOptions]=useState([]),[error,setError]=useState('');
 return <Flex direction="column" gap="small"><Input name={label} label={label+' — search name or email'} value={q} onChange={setQ}/><Button onClick={async()=>{try{setError('');const r=await call({action:'contacts',query:q});setOptions(r.contacts.map(c=>({label:c.label,value:c.id})));}catch(e){setError(e.message);}}}>Find contacts</Button>{error&&<Text>{error}</Text>}{options.length>0&&<Select name={label+'-selected'} label={label} options={options} value={value} onChange={setValue}/>}</Flex>;
}
function Handshake({userId}){
 currentUserId=userId;
 const [referrer,setReferrer]=useState(''),[target,setTarget]=useState(''),[notes,setNotes]=useState(''),[due,setDue]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[tasks,setTasks]=useState([]),[after,setAfter]=useState(null),[view,setView]=useState('open');
 const load=async(cursor=null)=>{const r=await call({action:'list',after:cursor});setTasks(old=>cursor?[...old,...r.tasks]:r.tasks);setAfter(r.after);};
 const run=async fn=>{setBusy(true);setError('');setMessage('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}};
 useEffect(()=>{run(()=>load());},[]);
 const rows=tasks.filter(t=>view==='all'||(view==='open'?t.properties.hs_task_status!=='COMPLETED':t.properties.hs_task_status==='COMPLETED'));
 return <Flex direction="column" gap="medium"><Heading>Siloy Handshake</Heading><Text>Introduction book · Call diary</Text>{error&&<Alert title="Request not completed" variant="danger">{error}</Alert>}{message&&<Alert title="Handshake" variant="success">{message}</Alert>}<ContactPicker label="Introduced by" value={referrer} setValue={setReferrer}/><ContactPicker label="Introducing you to" value={target} setValue={setTarget}/><TextArea name="notes" label="What was agreed?" value={notes} onChange={setNotes}/><Input name="due" label="Call date and time (ISO with timezone)" placeholder="2026-12-14T10:00:00+00:00" value={due} onChange={setDue}/><Button variant="primary" disabled={busy||!referrer||!target||referrer===target||!notes.trim()||!due} onClick={()=>run(async()=>{await call({action:'create',referrer,target,notes,due});setNotes('');setDue('');setMessage('Introduction saved and call task created.');await load();})}>Save introduction</Button><Divider/><Heading>Call diary</Heading><Select name="view" label="Show" value={view} onChange={setView} options={[{label:'Open',value:'open'},{label:'Completed',value:'completed'},{label:'All',value:'all'}]}/><Button disabled={busy} onClick={()=>run(()=>load())}>Refresh</Button>{rows.length===0&&<Text>No matching introductions on this page.</Text>}{rows.map(t=><Flex key={t.id} direction="column" gap="small"><Text>{t.properties.hs_task_subject}</Text><Text>{new Date(t.properties.hs_timestamp).toISOString().replace('T',' ').slice(0,16)} UTC · {t.properties.hs_task_status}</Text>{t.properties.hs_task_status!=='COMPLETED'&&<Button disabled={busy} onClick={()=>run(async()=>{await call({action:'complete',taskId:t.id});setMessage('Call marked complete.');await load();})}>Mark call complete</Button>}<Divider/></Flex>)}{after&&<Button disabled={busy} onClick={()=>run(()=>load(after))}>Load more</Button>}</Flex>;
}
