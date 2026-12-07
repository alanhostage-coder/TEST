import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('./src/app/cards/handshake-dates.js', import.meta.url), 'utf8');
const d = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
assert.equal(d.ukToISODate('14/12/2026'), '2026-12-14');
assert.equal(d.ukToISODate('31/02/2026'), null);
assert.equal(d.ukToISODate('2026-12-14'), null);
assert.equal(d.ukWallClockToISO('2026-12-14', '10:00'), '2026-12-14T10:00:00+00:00');
assert.equal(d.ukWallClockToISO('2026-07-01', '10:00'), '2026-07-01T10:00:00+01:00');
assert.equal(d.ukWallClockToISO('2026-03-29', '09:00'), '2026-03-29T09:00:00+01:00'); // BST starts 29 Mar 2026
assert.equal(d.ukWallClockToISO('2026-10-25', '09:00'), '2026-10-25T09:00:00+00:00'); // BST ends 25 Oct 2026
assert.equal(d.ukDateLabel(Date.parse('2026-07-01T09:00:00Z')), 'Wed 1 Jul 2026, 10:00');
assert.equal(d.ukDateLabel(Date.parse('2026-12-14T10:00:00Z')), 'Mon 14 Dec 2026, 10:00');
assert.equal(d.addDaysUK(Date.parse('2026-12-07T09:45:00Z'), 1), '08/12/2026');
assert.equal(d.nextMondayUK(Date.parse('2026-12-07T09:45:00Z')), '14/12/2026');
assert.equal(d.ukDayKey(Date.parse('2026-06-30T23:30:00Z')), '2026-07-01');
console.log('PASS: UK dates, GMT/BST switchover, dd/mm parsing, quick picks');
assert.equal(d.ukHHMM(Date.parse('2026-07-01T09:30:00Z')), '10:30');
assert.equal(d.moveCallISO(Date.parse('2026-12-08T10:00:00Z'), '14/12/2026'), '2026-12-14T10:00:00+00:00');
assert.equal(d.moveCallISO(Date.parse('2026-10-23T09:00:00Z'), '26/10/2026'), '2026-10-26T10:00:00+00:00'); // 10:00 BST stays 10:00 GMT
console.log('PASS: reschedule keeps UK time across BST change');
