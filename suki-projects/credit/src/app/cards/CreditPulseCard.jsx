import React, { useEffect, useState } from 'react';
import { hubspot, Heading, Text, Flex, Tile, Tag, Button, LoadingSpinner, Image, Tooltip } from '@hubspot/ui-extensions';

const unwrap = r => r && (r.body || r) || {};
const HEADER_URL = 'https://raw.githubusercontent.com/alanhostage-coder/TEST/refs/heads/main/siloy-brand/siloy-credit-heatmap-header.svg';
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const shortDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1] : ''; };
const KEY_LABELS = { this_month: 'This month', last_month: 'Last month', last_90_days: 'Last 90 days', '90d': 'Last 90 days', '30d': 'Last 30 days' };
const periodLabel = x => {
  const range = x.periodStart && x.periodEnd ? shortDate(x.periodStart) + ' – ' + shortDate(x.periodEnd) : '';
  const key = x.periodKey ? (KEY_LABELS[x.periodKey] || x.periodKey.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())) : '';
  return [key, range].filter(Boolean).join(' · ') || 'No period';
};
const HEAT_TAG = { critical: 'error', hot: 'warning', warm: 'info', cool: 'success', normal: 'success' };
const heatLabel = h => h && h !== 'unknown' ? h.charAt(0).toUpperCase() + h.slice(1) : 'Unknown';
// One row per driver: peak utilisation across its periods. Never sums credits (periods and nodes overlap).
const byDriver = items => {
  const map = new Map();
  for (const x of items) {
    const k = x.name || x.id; const p = x.limit > 0 ? x.credits / x.limit : 0;
    const cur = map.get(k) || { id: 'drv-' + k, name: k, periods: 0, peak: null, peakPct: -1 };
    cur.periods++; if (p > cur.peakPct) { cur.peakPct = p; cur.peak = x; }
    map.set(k, cur);
  }
  return [...map.values()].sort((a, b) => b.peakPct - a.peakPct);
};

hubspot.extend(() => <CreditPulseCard />);

function CreditPulseCard() {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true); setError('');
    try {
      const r = unwrap(await hubspot.serverless('siloy_credit_usage_api', {parameters:{ action:'snapshot' }}));
      if (!r.success) throw new Error(r.error || 'Credit Usage source unavailable');
      setSnapshot(r);
    } catch (e) { setError(String(e.message || e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  return (
    <Flex direction="column" gap="small">
      <Image src={HEADER_URL} alt="Siloy Credit Heatmap" width={240} />
      <Tag variant="warning" overlay={<Tooltip>Figures cover the whole portal, not this record, and are not verified against HubSpot billing.</Tooltip>}>Account-wide · unverified billing</Tag>
      {loading ? <LoadingSpinner label="Reading account snapshots" showLabel={true} size="sm" /> : null}
      {error ? <Text>{error}</Text> : null}
      {snapshot ? <>
        {snapshot.illustrativeCount > 0 ? <Text>Illustrative usage model; figures are not actual billing.</Text> : null}
        <Tile compact>
          <Text>{snapshot.records} credit usage entries · {snapshot.hotspots.length} hot or critical</Text>
          <Text variant="microcopy">{snapshot.unperiodised ? snapshot.unperiodised + ' entries need period details' : 'Every entry has a reporting period'}</Text>
        </Tile>
        <Text format={{ fontWeight: 'demibold' }}>Hottest drivers</Text>
        {byDriver(snapshot.hotspots).slice(0, 4).map(d => <Flex key={d.id} direction="column" gap="flush">
          <Flex direction="row" gap="small" align="center" wrap="wrap">
            <Text>{d.name}</Text>
            <Tag variant={HEAT_TAG[d.peak.heat] || 'default'}>{d.peak.limit ? Math.round(100 * d.peak.credits / d.peak.limit) + '%' : 'no limit'}</Tag>
          </Flex>
          <Text variant="microcopy">{'Peak in ' + periodLabel(d.peak) + (d.periods > 1 ? ' · hot in ' + d.periods + ' periods' : '')}</Text>
        </Flex>)}
        <Text variant="microcopy">Full heat watch: open Siloy Credit Heatmap from the HubSpot Marketplace apps menu.</Text>
      </> : null}
      <Button variant="secondary" disabled={loading} onClick={load}>Refresh</Button>
    </Flex>
  );
}
