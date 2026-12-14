// Offline check: builds trackers from made-up cards shaped like Aptly data and renders them.
// Run: node test/sample.mjs  (writes test/out-*.html)
import { writeFileSync } from 'node:fs';
import { Board } from '../src/board.js';
import { buildProperty } from '../src/model.js';
import { renderTracker } from '../src/render.js';

const f = (label, key, type = 'text') => ({ label, key, type });
const obSchema = [
  f('Stage', 'stage', 'stage'), f('Property Address', 'addr'), f('Unit Label', 'unit'), f('Owner Contact Name', 'owner'),
  f('Number of Units', 'units'), f('Occupancy MF', 'occmf'), f('Occupancy SFR/Condo/Townhome', 'occsfr'), f('Vacant Units', 'vac'),
  f('Condition Vacant Units', 'cond'), f('Section8', 's8'), f('Reserves_Contributed', 'res'), f('COI_Provided', 'coi'),
  f('Date COI Provided', 'coid'), f('Walkthrough Date', 'walk'), f('Occupied Onboarding Completed', 'done'),
  f('PMA Signature Date', 'pma'), f('Management Start Date', 'start'), f('Tracker Token', 'tt'), f('Tracker Link', 'tl'),
];
const turnSchema = [f('Stage', 'stage', 'stage'), f('Unit', 'unit'), f('Listed Date', 'listed'), f('Already Rented?', 'rented'), f('New Tenants Move In Date', 'mi')];
const moveSchema = [f('Stage', 'stage', 'stage'), f('Move In Date', 'mi')];

const scenarios = {
  mixed: {
    ob: { _id: 'c1', stage: 'Pending COI', addr: '2924 W 38th Pl, Chicago, IL 60632, USA', unit: 'No Unit Label', owner: 'Jeffrey Cho', units: '2', occmf: 'Both occupied and vacant units', vac: 'Unit 2', cond: 'Misc Repairs', s8: 'No', res: 'Yes', coi: 'NO', walk: '09/21/2026', pma: '09/03/2026', start: '09/08/2026', assignee: 'Mikel Iceta - OR' },
    turns: [{ _id: 't1', name: '2924 W. 38th Pl. - Unit 2', stage: 'Pending Funds', createdAt: '2026-11-03T21:57:00Z' }],
    moves: [],
  },
  occupied: {
    ob: { _id: 'c2', stage: 'Tenant Onboarding', addr: '601 E 32nd St, Chicago, IL 60616, USA', unit: '#603', owner: 'Lamar Gibson', occsfr: 'Tenant Occupied', s8: 'No', res: 'Yes', coi: 'Yes', coid: '10/09/2026', walk: '11/06/2026', pma: '09/29/2026', start: '10/02/2026', assignee: 'Carlos Martinez' },
    turns: [], moves: [],
  },
  leasing: {
    ob: { _id: 'c3', stage: 'Owner Check-ins', addr: '1415 W Lunt Ave, Chicago, IL 60626, USA', unit: '212', owner: 'Caglar Onal', occsfr: 'Vacant', vac: '212', cond: 'Misc Repairs', res: 'Yes', coi: 'Yes', coid: '08/24/2026', done: '09/01/2026', pma: '07/31/2026', start: '08/03/2026', assignee: 'Jill Mitchell' },
    turns: [{ _id: 't3', name: '1415 W Lunt Ave - Unit 212', stage: 'Done', listed: '12/05/2026', createdAt: '2026-08-10T15:00:00Z' }],
    moves: [],
  },
};

const leasing = [{ section: 'Active Listings', address: '1415 W Lunt Ave', unit: '212', photosOrdered: 'In Drive', listingPosted: '12/5', showings: '14', daysOnMarket: '9', submittedToUnderwriting: '', result: '', resultDate: '', moveInComplete: '' }];
const hist = { t1: { 'Pending Approval': '2026-11-20T15:00:00Z', 'Pending Funds': '2026-12-06T15:00:00Z' }, t3: { 'Cleaning': '2026-11-01T15:00:00Z', 'Done': '2026-11-28T15:00:00Z' } };
for (const [name, s] of Object.entries(scenarios)) {
  const ob = new Board(obSchema, [s.ob], []);
  const turn = new Board(turnSchema, s.turns);
  const move = new Board(moveSchema, s.moves);
  const m = buildProperty({ ob, card: s.ob, turn, move, leasing, histFor: (id) => hist[id] || {}, now: new Date('2026-12-14T18:00:00Z') });
  writeFileSync(new URL(`./out-${name}.html`, import.meta.url), renderTracker(m, { phone: '312-313-8553', updatedAt: '2026-12-14T18:00:00Z', portalUrl: 'https://www.appfolio.com/login-owner' }).replace('/logo.png', '../public/logo.png'));
  console.log(name, '|', m.headline, '|', m.steps.map((x) => `${x.key}:${x.status}`).join(' '), '|', m.units.map((u) => `${u.name} ${u.badge}: ${u.steps.map((x) => x.status[0]).join('')}`).join('; '), '| asks', m.asks.length, '| phases', m.phases.map((p) => p.name + ':' + p.state).join(','), '| OR', m.contact && m.contact.name);
}
