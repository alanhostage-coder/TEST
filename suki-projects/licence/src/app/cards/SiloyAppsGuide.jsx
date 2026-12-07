import React, {useState} from 'react';
import {hubspot, Heading, Text, Flex, Button, Divider, Tag, Tile, Image, Tooltip} from '@hubspot/ui-extensions';
import appsBanner from './assets/siloy-apps-header.svg';

const RECORD = {'0-1': 'contact', '0-2': 'company', '0-3': 'deal'};
// where: which record types show this app's cards on the Siloy Apps tab or sidebar.
const guides = {
  Notes: {
    where: ['company', 'contact', 'deal'],
    purpose: 'Keep internal context, decisions, risks and follow-ups with the CRM record.',
    steps: ['Choose Write a note, or New internal note in the sidebar.', 'Add your notes, decisions or next steps. Set a follow-up date when needed.', 'Save, then use the history and follow-up filters to find it again.'],
    tip: 'Internal-only labels do not replace HubSpot permissions. Check access before adding sensitive information.'
  },
  Time: {
    where: ['company', 'contact', 'deal'],
    purpose: 'Record work against a record and review time in the weekly timesheet.',
    steps: ['In Quick Log, describe the work and choose the duration.', 'Open More details for additional options, then save the entry.', 'Use Weekly timesheet to review days and totals or add time.'],
    tip: 'Check the selected record, date and billable details before saving.'
  },
  Handshake: {
    where: ['company', 'contact', 'deal'],
    purpose: 'Log who introduced you to whom and book the follow-up call as a HubSpot task.',
    steps: ['Select Log an introduction. On a contact, Use this contact fills either side.', 'Pick when you will call and note what was agreed. Check the summary, then save.', 'Use the call diary to mark calls complete or move them by a day or to next Monday.'],
    tip: 'Each introduction creates one Call task, owned by you and linked to both contacts, so it also appears in your task queue.'
  },
  Licence: {
    where: ['company'],
    purpose: 'See the entitlements and rights associated with a company.',
    steps: ['Find Licence on a company Siloy Apps tab, or Quick View in the sidebar.', 'Review linked rights, dates and notice deadlines; search by reference or resource.', 'Open an entitlement record for full details.'],
    tip: 'The current cards are read-only. Check the source agreement and authorised process before changing rights.'
  },
  Credit: {
    where: ['company', 'deal'],
    purpose: 'Explore account-wide credit usage snapshots and potential hotspots.',
    steps: ['Open Account Pulse in the right sidebar to see the hottest drivers and their periods.', 'Open the Credit Heatmap app page for the full heat watch, including the By driver view.', 'Refresh to retrieve the latest available CRM snapshot.'],
    tip: 'Figures are account-wide, not attributed to the record on screen. The current model is illustrative and is not verified billing.'
  },
  'Revenue Intelligence': {
    where: ['deal'],
    purpose: 'Explainable deal attention: what needs action now, and why.',
    steps: ['On a deal, open the Siloy Action card in the right sidebar to see its attention score and reasons.', 'Follow the recommended next action, and save the assessment to the deal when it is useful.', 'Open the Revenue Intelligence app page for Live Triage across open deals.'],
    tip: 'Scores rank attention needed. They are not a win probability, and nothing is written until you save.'
  },
  'More apps': {
    where: ['company', 'contact', 'deal'],
    purpose: 'Other Siloy tools available in this portal.',
    steps: ['Use Quest Missions on the record to view associated missions and their context.', 'Open app pages from the HubSpot Marketplace apps menu.', 'Access depends on the installed app, record layout and your HubSpot permissions.'],
    tip: 'Available actions and data vary by app and record.'
  }
};

hubspot.extend(({context}) => <Guide recordType={RECORD[String(context?.crm?.objectTypeId || '')] || 'record'} />);

function Guide({recordType}) {
  const names = Object.keys(guides);
  const firstHere = names.find(n => guides[n].where.includes(recordType)) || 'Notes';
  const [active, setActive] = useState(firstHere);
  const guide = guides[active];
  const here = guide.where.includes(recordType);
  return <Flex direction="column" gap="small">
    <Tile>
      <Image src={appsBanner} alt="Siloy Apps" width={440}/>
      <Flex direction="row" align="center" gap="small" wrap="wrap">
        <Heading>Quick guide</Heading>
        <Tag variant="info">Start here</Tag>
      </Flex>
      <Text>Pick an app for a short how-to. Apps marked “on this {recordType}” have cards on this page.</Text>
    </Tile>
    <Flex direction="row" wrap="wrap" gap="small">
      {names.map(name => <Button key={name} size="small" variant={active === name ? 'primary' : 'secondary'} onClick={() => setActive(name)}>{name}</Button>)}
    </Flex>
    <Tile compact>
      <Flex direction="row" align="center" gap="small" wrap="wrap">
        <Heading>{active}</Heading>
        {here
          ? <Tag variant="success">On this {recordType}</Tag>
          : <Tag variant="default" overlay={<Tooltip>{'Available on: ' + guide.where.join(', ') + ' records.'}</Tooltip>}>Not on this {recordType}</Tag>}
      </Flex>
      <Text>{guide.purpose}</Text>
      {guide.steps.map((step, i) => <Text key={step}>{i + 1}. {step}</Text>)}
      <Divider/>
      <Text variant="microcopy">{guide.tip}</Text>
    </Tile>
  </Flex>;
}
