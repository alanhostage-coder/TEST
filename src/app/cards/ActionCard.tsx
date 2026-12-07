import React, { useEffect, useState } from 'react';
import { hubspot, Button, Divider, Flex, Heading, Image, Tag, Text, Tile, Tooltip } from '@hubspot/ui-extensions';
const HEADER_URL='https://raw.githubusercontent.com/alanhostage-coder/TEST/refs/heads/main/siloy-brand/siloy-revenue-intelligence-header.svg';
const LEVEL_TAG:Record<string,'warning'|'info'|'success'|'default'>={high:'warning',medium:'info',low:'success'};
type Factor={id:string;points:number;detail:string;recommendation:string};
type Assessment={dealId:string;dealName:string;score:number;level:string;flags:Factor[];recommendation:string;dataQuality:string[];status:string};
hubspot.extend<'crm.record.sidebar'>(({context})=><ActionCard dealId={String(context.crm.objectId||'')}/>);
function ActionCard({dealId}:{dealId:string}){
  const [assessment,setAssessment]=useState<Assessment|null>(null);
  const [loading,setLoading]=useState(false),[saving,setSaving]=useState(false);
  const [message,setMessage]=useState(''),[error,setError]=useState('');
  async function refresh(preserveMessage=false){
    if(!dealId)return;setLoading(true);setError('');if(!preserveMessage)setMessage('');
    try{setAssessment(await hubspot.serverless('sri_score_deal',{parameters:{dealId}}) as Assessment);}
    catch(e){setError('Could not assess deal: '+String(e));}
    finally{setLoading(false);}
  }
  useEffect(()=>{void refresh();},[dealId]);
  async function save(){
    setSaving(true);setError('');setMessage('');
    try {
      const res=await hubspot.serverless('sri_save_assessment',{parameters:{dealId}}) as Assessment&{saved:boolean;reviewStatus:string;reason?:string};
      if(res.saved){setAssessment(res);setMessage('Saved to six SRI Deal properties. Review: '+res.reviewStatus);}
      else setMessage(res.reason||'No changes saved.');
    } catch(e){setError('Save failed: '+String(e));} finally{setSaving(false);}
  }
  return <Flex direction="column" gap="sm">
    <Image src={HEADER_URL} alt="Siloy Revenue Intelligence" width={300}/>
    <Flex direction="row" gap="xs" wrap="wrap">
      <Tag variant="default" overlay={<Tooltip>Ranks how much attention this deal needs. It is not a win probability.</Tooltip>}>Deal attention</Tag>
      <Tag variant="default" overlay={<Tooltip>Nothing is written until you press Save. No tasks or emails are created.</Tooltip>}>Read-only until saved</Tag>
    </Flex>
    {loading&&<Text>Assessing deal…</Text>}
    {error&&<Text>{error}</Text>}
    {assessment&&!loading&&<>
      <Tile compact>
        <Flex direction="row" gap="xs" align="center" wrap="wrap">
          <Heading>{assessment.status==='excluded'?'Closed deal':assessment.score+'/100'}</Heading>
          {assessment.status!=='excluded'&&<Tag variant={LEVEL_TAG[assessment.level]||'default'}>{assessment.level.charAt(0).toUpperCase()+assessment.level.slice(1)+' attention'}</Tag>}
        </Flex>
        <Text variant="microcopy">{assessment.dealName}</Text>
      </Tile>
      {assessment.flags.length>0&&<Text format={{fontWeight:'demibold'}}>Why it needs attention</Text>}
      {assessment.flags.slice(0,5).map(f=><Text key={f.id}>{'+'+f.points+' · '+f.detail}</Text>)}
      <Divider/>
      <Heading>Recommended next action</Heading>
      <Text>{assessment.recommendation}</Text>
      {!!assessment.dataQuality.length&&<Text>{'Data caveats: '+assessment.dataQuality.join(' ')}</Text>}
      <Text variant="microcopy">Saving only updates the six Siloy assessment properties on this deal.</Text>
      <Button variant="primary" disabled={saving||assessment.status==='excluded'} onClick={()=>void save()}>{saving?'Saving…':'Save assessment to deal'}</Button>
    </>}
    {message&&<Text>{message}</Text>}
    <Button variant="secondary" disabled={loading||saving} onClick={()=>void refresh()}>Refresh assessment</Button>
  </Flex>;
}
