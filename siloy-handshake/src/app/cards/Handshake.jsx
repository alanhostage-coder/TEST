import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  hubspot, Heading, Text, Input, TextArea, Select, Button, Link, Divider,
  LoadingSpinner, Flex, Tile, Tag, Tooltip, Image, Statistics, StatisticsItem
} from '@hubspot/ui-extensions';
import {
  ukToISODate, ukWallClockToISO, ukDateLabel, ukDayKey, addDaysUK, nextMondayUK, moveCallISO
} from './handshake-dates';

const HEADER_URL = 'https://raw.githubusercontent.com/alanhostage-coder/TEST/refs/heads/main/siloy-handshake/src/app/cards/assets/siloy-handshake-header.svg';
const PREFIX = 'Handshake | ';
const TIMES = [];
for (let h = 8; h <= 18; h++) for (const m of ['00', '30']) {
  const t = String(h).padStart(2, '0') + ':' + m; TIMES.push({ label: t, value: t });
}
const FILTERS = [
  { key: 'open', label: 'Open' }, { key: 'due', label: 'Due or overdue' },
  { key: 'completed', label: 'Completed' }, { key: 'all', label: 'All' }
];

let currentUserId;
hubspot.extend(({ context, actions }) => (
  <Handshake context={context} addAlert={actions.addAlert} />
));

async function call(parameters) {
  const result = await hubspot.serverless('siloy_handshake_service', {
    parameters: { ...parameters, userId: currentUserId }
  });
  const data = (result && (result.body || result.response?.body || result.response)) || result || {};
  if (!data.ok) throw new Error(data.error || 'Handshake request failed');
  return data;
}

function plain(html, limit = 400) {
  const s = String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<\/p>/gi, ' · ').replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').replace(/(\s·\s)+$/, '').trim();
  return s.length > limit ? s.slice(0, limit).trimEnd() + '…' : s;
}
function introducedBy(html) {
  const m = /Introduced by:<\/strong>\s*([^<(]+)/.exec(String(html || ''));
  return m ? plain(m[1]) : '';
}
function agreed(html) {
  const m = /What was agreed:<\/strong>\s*([\s\S]*?)<\/p>/.exec(String(html || ''));
  return m ? plain(m[1], 220) : '';
}
function status(task, todayKey) {
  if (task.properties.hs_task_status === 'COMPLETED') return 'completed';
  const key = ukDayKey(Date.parse(task.properties.hs_timestamp));
  return key < todayKey ? 'overdue' : key === todayKey ? 'today' : 'upcoming';
}
const STATUS_TAG = {
  overdue: { variant: 'warning', label: 'Overdue', tip: 'The call date has passed and the task is still open.' },
  today: { variant: 'info', label: 'Today', tip: 'This call is due today (UK time).' },
  upcoming: { variant: 'default', label: 'Upcoming', tip: 'Scheduled for a future date.' },
  completed: { variant: 'success', label: 'Completed', tip: 'Marked complete in HubSpot.' }
};

function ContactPicker({ label, hint, value, onPick, recordContact, disabled }) {
  // recordContact is null when the record's contact is already used in the other step.
  const [q, setQ] = useState('');
  const [options, setOptions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const search = async () => {
    if (q.trim().length < 2) { setError('Type at least two letters of a name or email.'); return; }
    setBusy(true); setError('');
    try {
      const r = await call({ action: 'contacts', query: q });
      if (r.contacts.length === 1) { onPick(r.contacts[0]); setOptions([]); setQ(''); return; }
      setOptions(r.contacts);
      if (!r.contacts.length) setError('No contacts match "' + q.trim() + '".');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  if (value) {
    return <Tile compact><Flex direction="column" gap="extra-small">
      <Text format={{ fontWeight: 'demibold' }}>{label}</Text>
      <Flex direction="row" gap="small" align="center" wrap="wrap">
        <Tag variant="success">{value.label}</Tag>
        <Button size="extra-small" variant="secondary" disabled={disabled} onClick={() => { onPick(null); setOptions([]); }}>Change</Button>
      </Flex>
    </Flex></Tile>;
  }
  return <Tile compact><Flex direction="column" gap="extra-small">
    <Text format={{ fontWeight: 'demibold' }}>{label}</Text>
    <Text variant="microcopy">{hint}</Text>
    {recordContact ? (
      <Button size="small" variant="secondary" disabled={disabled} onClick={() => onPick(recordContact)}>
        Use this contact: {recordContact.label}
      </Button>
    ) : null}
    <Flex direction="row" gap="small" align="end">
      <Input name={label + '-search'} label="" placeholder="Search name or email" value={q} onInput={setQ} onChange={setQ} disabled={disabled} />
      <Button size="small" onClick={search} disabled={busy || disabled}>{busy ? 'Searching…' : 'Find'}</Button>
    </Flex>
    {error ? <Text variant="microcopy">{error}</Text> : null}
    {options.length ? (
      <Select name={label + '-pick'} label="" placeholder={'Choose from ' + options.length + ' result' + (options.length === 1 ? '' : 's')}
        options={options.map(c => ({ label: c.label, value: c.id }))}
        onChange={v => { const c = options.find(o => o.id === v); if (c) onPick(c); }} />
    ) : null}
  </Flex></Tile>;
}

function Handshake({ context, addAlert }) {
  currentUserId = context?.user?.id;
  const portalId = String(context?.portal?.id || '');
  const isContact = String(context?.crm?.objectTypeId || '') === '0-1';
  const recordId = String(context?.crm?.objectId || '');
  const [recordContact, setRecordContact] = useState(null);
  const [referrer, setReferrer] = useState(null);
  const [target, setTarget] = useState(null);
  const [notes, setNotes] = useState('');
  const [ukDate, setUkDate] = useState(() => addDaysUK(Date.now(), 1));
  const [time, setTime] = useState('10:00');
  const [composerOpen, setComposerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const [issue, setIssue] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [after, setAfter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('open');
  const [expanded, setExpanded] = useState(false);
  const [completing, setCompleting] = useState('');

  const todayKey = ukDayKey(Date.now());
  const isoDate = ukToISODate(ukDate);
  const due = isoDate ? ukWallClockToISO(isoDate, time) : null;
  const sameContact = referrer && target && referrer.id === target.id;
  const ready = referrer && target && !sameContact && notes.trim() && due;

  const load = useCallback(async (cursor = null) => {
    setLoading(true);
    try {
      const r = await call({ action: 'list', after: cursor });
      setTasks(old => cursor ? [...old, ...r.tasks] : r.tasks);
      setAfter(r.after); setLoadError('');
    } catch (e) { setLoadError(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!isContact || !/^\d+$/.test(recordId)) return;
    call({ action: 'contact', contactId: recordId }).then(r => setRecordContact(r.contact)).catch(() => {});
  }, [isContact, recordId]);

  const counts = { open: 0, due: 0, completed: 0, all: tasks.length, overdue: 0, today: 0 };
  for (const t of tasks) {
    const s = status(t, todayKey);
    if (s === 'completed') counts.completed++; else counts.open++;
    if (s === 'overdue') counts.overdue++;
    if (s === 'today') counts.today++;
  }
  counts.due = counts.overdue + counts.today;
  const involves = t => isContact && String(t.properties.hs_task_body || '').includes('(' + recordId + ')');
  counts.with = tasks.filter(involves).length;
  const filters = isContact ? [{ key: 'with', label: 'With this contact' }, ...FILTERS] : FILTERS;
  const visible = tasks.filter(t => {
    if (filter === 'with') return involves(t);
    const s = status(t, todayKey);
    if (filter === 'open') return s !== 'completed';
    if (filter === 'due') return s === 'overdue' || s === 'today';
    if (filter === 'completed') return s === 'completed';
    return true;
  });
  const taskUrl = id => 'https://app-eu1.hubspot.com/tasks/' + portalId + '/view/all/task/' + id;

  const reset = () => { setReferrer(null); setTarget(null); setNotes(''); setUkDate(addDaysUK(Date.now(), 1)); setTime('10:00'); setIssue(''); };

  const save = async () => {
    if (inFlight.current) return;
    let problem = '';
    if (!referrer || !target) problem = 'Choose both contacts.';
    else if (sameContact) problem = 'The two contacts must be different people.';
    else if (!notes.trim()) problem = 'Add a line on what was agreed.';
    else if (!isoDate) problem = 'Enter the call date as dd/mm/yyyy.';
    if (problem) { setIssue(problem); return; }
    inFlight.current = true; setSaving(true); setIssue('');
    try {
      const r = await call({ action: 'create', referrer: referrer.id, target: target.id, notes, due });
      const targetName = target.label.split(' · ')[0], referrerName = referrer.label.split(' · ')[0];
      const optimistic = { id: String(r.task.id), properties: {
        hs_task_subject: PREFIX + 'Call ' + targetName, hs_task_status: 'NOT_STARTED',
        hs_timestamp: new Date(due).toISOString(),
        hs_task_body: '<p><strong>Introduced by:</strong> ' + referrerName + ' (' + referrer.id + ')</p><p><strong>Introducing you to:</strong> ' + targetName + ' (' + target.id + ')</p><p><strong>What was agreed:</strong> ' + notes.trim().replace(/[<>&]/g, '') + '</p>',
        ...(r.task.properties || {}) } };
      setTasks(old => [optimistic, ...old.filter(t => String(t.id) !== optimistic.id)]
        .sort((a, b) => Date.parse(a.properties.hs_timestamp) - Date.parse(b.properties.hs_timestamp)));
      setFilter('open');
      setReceipt({ id: r.task.id, target: target.label.split(' · ')[0], referrer: referrer.label.split(' · ')[0], when: ukDateLabel(Date.parse(due)) });
      reset(); setComposerOpen(false);
      addAlert({ type: 'success', title: 'Introduction saved', message: 'A call task is on your list and linked to both contacts.' });
    } catch (e) {
      setIssue(e.message + ' Check your task list before trying again, so you don’t create a duplicate.');
      addAlert({ type: 'danger', title: 'Introduction not saved', message: e.message });
    } finally { inFlight.current = false; setSaving(false); }
  };

  const complete = async t => {
    if (completing) return;
    setCompleting(t.id);
    try {
      await call({ action: 'complete', taskId: t.id });
      setTasks(old => old.map(x => x.id === t.id ? { ...x, properties: { ...x.properties, hs_task_status: 'COMPLETED' } } : x));
      setReceipt(r => r && String(r.id) === String(t.id) ? { ...r, done: true } : r);
      addAlert({ type: 'success', title: 'Call marked complete', message: t.properties.hs_task_subject.replace(PREFIX, '') });
    } catch (e) {
      addAlert({ type: 'danger', title: 'Could not complete the call', message: e.message });
    } finally { setCompleting(''); }
  };

  const reschedule = async (t, ukNewDate, label) => {
    if (completing) return;
    const newDue = moveCallISO(Date.parse(t.properties.hs_timestamp), ukNewDate);
    if (!newDue) return;
    setCompleting(t.id);
    try {
      await call({ action: 'reschedule', taskId: t.id, due: newDue });
      const iso = new Date(newDue).toISOString();
      setTasks(old => old.map(x => x.id === t.id ? { ...x, properties: { ...x.properties, hs_timestamp: iso } } : x)
        .sort((a, b) => Date.parse(a.properties.hs_timestamp) - Date.parse(b.properties.hs_timestamp)));
      setReceipt(r => r && String(r.id) === String(t.id) ? { ...r, when: ukDateLabel(Date.parse(iso)) } : r);
      addAlert({ type: 'success', title: 'Call moved', message: 'Now ' + ukDateLabel(Date.parse(iso)) + ' (UK). ' + label });
    } catch (e) {
      addAlert({ type: 'danger', title: 'Could not move the call', message: e.message });
    } finally { setCompleting(''); }
  };

  return <>
    <Tile>
      <Image src={HEADER_URL} alt="Siloy Handshake" width={440} />
      <Flex direction="row" gap="small" wrap="wrap">
        <Tag variant="info" overlay={<Tooltip placement="bottom">Each introduction creates one HubSpot Call task, owned by you and linked to both contacts.</Tooltip>}>Creates a Call task</Tag>
        <Tag variant="default" overlay={<Tooltip placement="bottom">The diary shows your Handshake calls across all records, not just this one.</Tooltip>}>Your diary</Tag>
        <Tag variant="default" overlay={<Tooltip placement="bottom">Dates and times are UK time (GMT/BST).</Tooltip>}>UK time</Tag>
      </Flex>
      <Text variant="microcopy">Log who introduced you to whom, agree a call, and keep the follow-up in your HubSpot tasks.</Text>
    </Tile>

    <Statistics>
      <StatisticsItem label="Open calls" number={String(counts.open)} />
      <StatisticsItem label="Due today" number={String(counts.today)} />
      <StatisticsItem label="Overdue" number={String(counts.overdue)} />
      <StatisticsItem label="Completed" number={String(counts.completed)} />
    </Statistics>

    <Flex direction="row" gap="small" wrap="wrap">
      <Button variant={composerOpen ? 'secondary' : 'primary'} onClick={() => { setComposerOpen(v => !v); setReceipt(null); }}>
        {composerOpen ? 'Hide form' : 'Log an introduction'}
      </Button>
      <Button variant="secondary" onClick={() => { setFilter('due'); setExpanded(true); }}>Calls due ({counts.due})</Button>
    </Flex>

    {receipt ? <Tile>
      <Tag variant="success">{receipt.done ? 'Call completed' : 'Introduction saved'}</Tag>
      <Heading>Call {receipt.target}</Heading>
      <Text>Introduced by {receipt.referrer}. Call booked for {receipt.when} (UK).</Text>
      <Flex direction="row" gap="small" wrap="wrap">
        <Link href={taskUrl(receipt.id)}>Open the task</Link>
        <Button size="small" variant="secondary" onClick={() => { setReceipt(null); setComposerOpen(true); }}>Log another</Button>
      </Flex>
    </Tile> : null}

    {composerOpen ? <Tile>
      <Heading>Log an introduction</Heading>
      <Text variant="microcopy">Who made the introduction, who you’re calling, when, and what was agreed.</Text>
      <ContactPicker label="1 · Introduced by" hint="The person who made the introduction."
        value={referrer} onPick={setReferrer} recordContact={recordContact && target?.id !== recordContact.id ? recordContact : null} disabled={saving} />
      <ContactPicker label="2 · Introducing you to" hint="The person you’ll call."
        value={target} onPick={setTarget} recordContact={recordContact && referrer?.id !== recordContact.id ? recordContact : null} disabled={saving} />
      {sameContact ? <Text variant="microcopy">Pick two different people.</Text> : null}
      <Tile compact>
      <Text format={{ fontWeight: 'demibold' }}>3 · When will you call?</Text>
      <Flex direction="row" gap="small" wrap="wrap">
        <Button size="extra-small" variant="secondary" onClick={() => setUkDate(addDaysUK(Date.now(), 1))}>Tomorrow</Button>
        <Button size="extra-small" variant="secondary" onClick={() => setUkDate(addDaysUK(Date.now(), 2))}>In 2 days</Button>
        <Button size="extra-small" variant="secondary" onClick={() => setUkDate(nextMondayUK(Date.now()))}>Next Monday</Button>
      </Flex>
      <Flex direction="row" gap="small" wrap="wrap">
        <Input name="callDate" label="Date (dd/mm/yyyy)" value={ukDate} onInput={setUkDate} onChange={setUkDate} disabled={saving} />
        <Select name="callTime" label="Time (UK)" options={TIMES} value={time} onChange={setTime} disabled={saving} />
      </Flex>
      {ukDate && !isoDate ? <Text variant="microcopy">Use dd/mm/yyyy, for example 14/12/2026.</Text> : null}
      </Tile>
      <TextArea name="agreed" label="4 · What was agreed?" rows={3} value={notes} onInput={setNotes} onChange={setNotes} disabled={saving}
        placeholder="e.g. Sam suggested we talk about their HubSpot AI review before January." />
      {ready ? <Tile compact>
        <Text format={{ fontWeight: 'demibold' }}>Ready to save</Text>
        <Text>Call {target.label.split(' · ')[0]} on {ukDateLabel(Date.parse(due))} (UK), introduced by {referrer.label.split(' · ')[0]}.</Text>
      </Tile> : null}
      {issue ? <Text>{issue}</Text> : null}
      <Flex direction="row" gap="small" wrap="wrap">
        <Button variant="primary" onClick={save} disabled={saving || !ready}>{saving ? 'Saving…' : 'Save introduction'}</Button>
        <Button variant="secondary" onClick={reset} disabled={saving}>Clear</Button>
      </Flex>
    </Tile> : null}

    <Divider />
    <Tile>
      <Flex direction="row" justify="between" align="center" wrap="wrap" gap="small">
        <Heading>Call diary</Heading>
        <Button size="small" variant="secondary" onClick={() => load()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</Button>
      </Flex>
      <Flex direction="row" gap="small" wrap="wrap">
        {filters.map(f => <Button key={f.key} size="small" variant={filter === f.key ? 'primary' : 'secondary'}
          onClick={() => { setFilter(f.key); setExpanded(false); }}>{f.label} ({counts[f.key]})</Button>)}
      </Flex>
      {loading && !tasks.length ? <LoadingSpinner label="Loading your calls" /> : null}
      {loadError ? <Text>{loadError}</Text> : null}
      {!loading && !loadError && visible.length === 0 ? <Text>
        {filter === 'open' ? 'No open introductions. Log one above when someone connects you.' : 'Nothing here yet.'}
      </Text> : null}
      {visible.slice(0, expanded ? visible.length : 5).map(t => {
        const s = status(t, todayKey); const tag = STATUS_TAG[s];
        const by = introducedBy(t.properties.hs_task_body); const what = agreed(t.properties.hs_task_body);
        return <React.Fragment key={t.id}>
          <Divider />
          <Flex direction="row" justify="between" align="center" wrap="wrap" gap="small">
            <Heading>{t.properties.hs_task_subject.replace(PREFIX, '')}</Heading>
            <Tag variant={tag.variant} overlay={<Tooltip>{tag.tip}</Tooltip>}>{tag.label}</Tag>
          </Flex>
          <Text variant="microcopy">{ukDateLabel(Date.parse(t.properties.hs_timestamp))} (UK){by ? ' · Introduced by ' + by : ''}</Text>
          {what ? <Text>{what}</Text> : null}
          <Flex direction="row" gap="small" align="center" wrap="wrap">
            {s !== 'completed' ? <Button size="small" variant="primary" disabled={!!completing}
              onClick={() => complete(t)}>{completing === t.id ? 'Updating…' : 'Mark call complete'}</Button> : null}
            {s !== 'completed' ? <Button size="small" variant="secondary" disabled={!!completing}
              overlay={<Tooltip>Same time, the next day after today or the current call date, whichever is later.</Tooltip>}
              onClick={() => { const base = Math.max(Date.now(), Date.parse(t.properties.hs_timestamp)); reschedule(t, addDaysUK(base, 1), ''); }}>+1 day</Button> : null}
            {s !== 'completed' ? <Button size="small" variant="secondary" disabled={!!completing}
              onClick={() => reschedule(t, nextMondayUK(Math.max(Date.now(), Date.parse(t.properties.hs_timestamp))), '')}>Next Monday</Button> : null}
            <Link href={taskUrl(t.id)}>Open task</Link>
          </Flex>
        </React.Fragment>;
      })}
      {visible.length > 5 ? <Button size="small" variant="secondary" onClick={() => setExpanded(v => !v)}>
        {expanded ? 'Show first five' : 'Show all ' + visible.length}</Button> : null}
      {after ? <Button size="small" variant="secondary" disabled={loading} onClick={() => load(after)}>Load older calls</Button> : null}
    </Tile>
    <Text variant="microcopy">Siloy Handshake by Siloy UKI · Calls are standard HubSpot tasks, so they also appear in your task queue and on both contacts’ timelines.</Text>
  </>;
}
