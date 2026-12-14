// Turns Aptly cards into the owner-facing tracker model. Only whitelisted, owner-safe
// facts leave this file: never card notes, codes, contacts or financial fields.
import { addressKey, unitKey, cardId, cardTitle, isYes, isNo, toText } from './board.js';

export const OR_CONTACTS = [
  { name: 'Jill', email: 'jill@landmarkrgc.com', phone: '773-692-7389', match: /jill/i },
  { name: 'Carlos', email: 'carlos@landmarkrgc.com', phone: '773-634-5124', match: /carlos/i },
  { name: 'Mike', email: 'mike@landmarkrgc.com', phone: '872-250-6406', match: /\bmike\b|mikel/i },
];

const OB_ORDER = [
  'initial contact', 'owner onboarding', 'backlog stage', 'property onboarding',
  'property onbooarding commercial unit s', 'property onboarding commercial unit s',
  'pending reserves', 'walkthrough', 'post walkthrough', 'pending coi',
  'tenant onboarding', 'section 8', 'onboarding final steps', 'owner check ins', 'completed',
];
const n = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const obIndex = (stage) => OB_ORDER.indexOf(n(stage));

const fmt = (d) => (d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' }) : '');

export function obStageIncluded(stage) {
  const s = n(stage);
  return s && !/cancel/.test(s) && s !== 'initial contact';
}

// Turnovers stage -> owner-facing state
export function turnState(stage) {
  const s = n(stage);
  if (['pending sow', 'pending quotes'].includes(s)) return { step: 'scope', text: 'We are preparing the scope of work and pricing.' };
  if (s === 'pending approval') return { step: 'scope', ask: 'Approve the scope of work for {unit} so we can get started. Reply to the estimate email from your owner relations manager.', action: 'email', subject: 'Scope approval for {unit}', text: 'The scope of work and estimate are with you for approval.' };
  if (s === 'pending funds') return { step: 'work', ask: 'Fund the approved work for {unit} through your owner portal so we can schedule it.', action: 'portal', text: 'Scope approved. Work is scheduled as soon as funds arrive.' };
  if (s === 'hold') return { step: 'work', paused: true, text: 'Work is paused for now. Your owner relations manager will reach out.' };
  if (s === 'owner turn') return { step: 'work', text: 'Your contractor is completing the work.' };
  if (['in progress in house', 'in progress 3rd party', 'cleaning', 'trash out', 'walkthrough'].includes(s)) return { step: 'work', text: 'Repairs, paint and cleaning are underway.' };
  if (['accounting review', 'done'].includes(s)) return { step: 'leasing', text: 'Rent ready.' };
  if (['prep', 'upcoming move outs', 'plp', 'move out day'].includes(s)) return { step: 'scope', text: 'Preparing for the turnover.' };
  return { step: 'scope', text: '' };
}

export function buildProperty({ ob, card, turn, move, leasing, histFor, now = new Date() }) {
  const stage = ob.stage(card);
  const si = obIndex(stage);
  const at = (name) => si >= 0 && si >= obIndex(name);
  const past = (name) => si >= 0 && si > obIndex(name);

  // Identity (owner-safe)
  const contact = ob.raw(card, 'Owner Contact Info');
  const contactName = toText(contact && typeof contact === 'object' ? (contact.firstName ? `${contact.firstName} ${contact.lastName || ''}` : (contact.name || contact.fullName || contact.displayName)) : contact);
  const ownerName = ob.text(card, 'Owner Contact Name') || contactName || ob.text(card, 'Legal Owner Name') || toText(card.ownerName);
  const looksLikeCompany = /\b(llc|inc|corp|trust|group|properties|holdings|partners|lp|ltd)\b|\d/i.test(ownerName);
  const ownerFirst = looksLikeCompany ? '' : (ownerName.replace(/^owner:\s*/i, '').split(/[\s,]+/)[0] || '').replace(/[^A-Za-z'-]/g, '');
  const propAddr = ob.text(card, 'Property Address') || cardTitle(card);
  let street = propAddr.split(',')[0].trim();
  const unitLabel = ob.text(card, 'Unit Label');
  if (unitLabel && !/no unit label/i.test(unitLabel) && !street.includes(unitLabel)) street += `, ${unitLabel}`;
  const units = parseInt(ob.text(card, 'Number of Units'), 10);

  // Occupancy
  const occText = [ob.text(card, 'Occupancy MF'), ob.text(card, 'Occupancy SFR/Condo/Townhome')].filter((t) => t && !/^n\/?a$/i.test(t)).join(' ');
  const vacantUnitsText = ob.text(card, 'Vacant Units');
  let occupied = /tenant occupied|both/i.test(occText);
  let vacant = /vacant|both/i.test(occText);
  if (!occText && vacantUnitsText && !/^(none|n\/?a|no|0)\b/i.test(vacantUnitsText)) vacant = true;
  const rentReady = /rent ready/i.test(ob.text(card, 'Condition Vacant Units'));
  const section8 = isYes(ob.get(card, 'Section8'));

  // Onboarding milestones. Each is judged on its own facts, not only on the stage.
  const late = at('onboarding final steps');
  const reservesVal = ob.get(card, 'Reserves_Contributed');
  const coiVal = ob.get(card, 'COI_Provided');
  const walkDate = ob.date(card, 'Walkthrough Date');
  const completedDate = ob.date(card, 'Occupied Onboarding Completed');
  const pmaDate = ob.date(card, 'PMA Signature Date');
  const coiDate = ob.date(card, 'Date COI Provided');

  const portalTask = ob.task(card, /activate owner portal/i);
  const reservesTask = ob.task(card, /only complete when reserves/i);
  const tenantsTask = ob.task(card, /move in tenants into af/i);

  const steps = [];
  steps.push({ key: 'agreement', label: 'Management agreement signed', done: true, doneText: pmaDate ? `Signed ${fmt(pmaDate)}` : 'Signed' });
  steps.push({
    key: 'portal', label: 'Owner portal live',
    done: portalTask === true || at('pending reserves') || late,
    doneText: 'Statements and payouts will show here',
    upcomingText: 'Where you will see statements and payouts',
    detail: 'We are setting up your property and owner portal. Watch for your invite email.',
    headline: 'Setting up your account',
  });
  steps.push({
    key: 'reserves', label: 'Property reserve received', ownerAction: true,
    // The Pending Reserves stage means they haven't arrived, even if a task was ticked early.
    done: isYes(reservesVal) || (n(stage) !== 'pending reserves' && !isNo(reservesVal) && (reservesTask === true || (!toText(reservesVal) && late))),
    doneText: 'Received, thank you',
    upcomingText: 'Kept on hand for small repairs',
    detail: 'Please fund your property reserve through your owner portal. It lets us handle small repairs without waiting.',
    ask: 'Fund your property reserve through your owner portal so we can handle small repairs without delay.',
    action: 'portal',
    headline: 'Waiting on your property reserve',
  });
  steps.push({
    key: 'coi', label: 'Insurance certificate received', ownerAction: true,
    done: isYes(coiVal) || !!coiDate || (n(stage) !== 'pending coi' && !toText(coiVal) && late),
    doneText: coiDate ? `Received ${fmt(coiDate)}` : 'Landmark is listed on your policy',
    upcomingText: 'Landmark added to your policy',
    detail: 'Ask your insurance agent for a certificate that lists Landmark as additionally insured, then send it to us.',
    ask: 'Ask your insurance agent for a certificate listing Landmark as additionally insured, then email it to us.',
    action: 'email', subject: 'Insurance certificate for {address}',
    headline: 'Waiting on your insurance certificate',
  });
  steps.push({
    key: 'walkthrough', label: 'Property walkthrough',
    done: (walkDate && walkDate <= now) || past('post walkthrough') || late,
    doneText: walkDate && walkDate <= now ? `Completed ${fmt(walkDate)}` : 'Completed',
    upcomingText: walkDate && walkDate > now ? `Scheduled ${fmt(walkDate)}` : 'Our team visits to document the property',
    detail: walkDate && walkDate > now ? `Our field team visits on ${fmt(walkDate)} to document the property${vacant ? ' and vacant units' : ''}.` : `Our field team is scheduling a visit to document the property${vacant ? ' and vacant units' : ''}.`,
    headline: 'Walking your property',
  });
  if (occupied) steps.push({
    key: 'tenants', label: 'Tenants transferred',
    done: tenantsTask === true || past('tenant onboarding') || late,
    doneText: 'Your tenants now pay through Landmark',
    upcomingText: 'Leases, rent and tenant contacts',
    detail: 'We are moving your leases and rent into our system and introducing ourselves to your tenants.',
    headline: 'Transferring your tenants',
  });
  if (section8) steps.push({
    key: 'section8', label: 'Housing authority notified',
    done: past('section 8') || late,
    doneText: 'Management change submitted',
    upcomingText: 'Section 8 change of management',
    detail: 'We have asked the housing authority to send payments to Landmark. This can take a few weeks.',
    headline: 'Updating the housing authority',
  });
  steps.push({
    key: 'complete', label: 'Fully onboarded',
    done: !!completedDate || at('owner check ins'),
    doneText: completedDate ? `Completed ${fmt(completedDate)}` : 'Welcome to Landmark',
    upcomingText: 'Everything is set up',
    detail: 'We are wrapping up the final setup items.',
    headline: 'Finishing up',
  });
  let currentSet = false;
  for (const s of steps) {
    if (s.done) s.status = 'done';
    else if (!currentSet) { s.status = 'current'; currentSet = true; }
    else s.status = 'upcoming';
  }
  const onboardingDone = steps.every((s) => s.done);
  const asks = steps.filter((s) => s.ownerAction && !s.done).map((s) => ({ text: s.ask, action: s.action || null, subject: (s.subject || '').replace('{address}', street) }));

  // Units: vacant units follow the Turnovers board, then leasing / Move-Ins.
  const key = addressKey(propAddr);
  const mgmtStart = ob.date(card, 'Management Start Date') || pmaDate;
  const unitTracks = [];
  if (vacant && key) {
    const turns = turn ? turn.cards.filter((c) => addressKey(cardTitle(c) || turn.text(c, 'Unit')) === key && !/cancel/i.test(turn.stage(c))) : [];
    const recent = turns.filter((c) => {
      const created = new Date(c.createdAt || c.created || 0);
      return !mgmtStart || isNaN(created) || created >= new Date(mgmtStart.getTime() - 21 * 864e5);
    });
    const since = mgmtStart ? new Date(mgmtStart.getTime() - 21 * 864e5) : null;
    const single = !(units > 1);
    for (const tc of recent) unitTracks.push(buildUnit({ tc, turn, move, leasing, key, histFor, now, rentReady, since, single }));
    if (!unitTracks.length) {
      unitTracks.push(buildUnit({ tc: null, turn, move, leasing, key, histFor, now, rentReady, since, single, label: vacantUnitsText, walkDone: steps.find((s) => s.key === 'walkthrough').done }));
    }
  }
  for (const u of unitTracks) if (u.ask) asks.push({ text: u.ask, action: u.askAction || null, subject: (u.askSubject || '').replace('{address}', street) });

  const unitsDone = unitTracks.every((u) => u.movedIn);
  const allDone = onboardingDone && unitsDone;

  // Phase bar and headline
  const phases = ['Onboarding'];
  if (unitTracks.some((u) => u.hasTurn)) phases.push('Turn');
  if (unitTracks.length) phases.push('Leasing');
  let active = 'Onboarding';
  const liveUnit = unitTracks.find((u) => !u.movedIn && u.started);
  if (liveUnit && (onboardingDone || steps.find((s) => s.key === 'walkthrough').done)) active = liveUnit.phase;
  if (allDone) active = 'Done';

  const cur = steps.find((s) => s.status === 'current');
  let headline = cur ? cur.headline : 'Fully onboarded';
  if (active !== 'Onboarding' && liveUnit) headline = liveUnit.headline;
  if (asks.length) headline = asks.length === 1 ? 'We need one thing from you' : `We need ${asks.length} things from you`;
  if (allDone) headline = 'All set';

  // Owner relations contact (from the card's assignee if present)
  const assignee = toText(card.assignee) || toText(card.user) || toText(card.assignedTo) || toText(card.userName) || '';
  const or = OR_CONTACTS.find((c) => c.match.test(assignee)) || null;

  return {
    v: 1,
    cardId: cardId(card),
    stage,
    ownerFirst,
    address: street,
    unitsCount: Number.isFinite(units) ? units : null,
    occupied, vacant, section8,
    steps: steps.map(({ key, label, status, doneText, upcomingText, detail, ownerAction, action, subject }) => ({ key, label, status, doneText, upcomingText, detail, ownerAction: !!ownerAction, action: action || null, subject: (subject || '').replace('{address}', street) })),
    asks,
    units: unitTracks.map(({ hist, ...u }) => u),
    phases: phases.map((p, i) => {
      if (allDone) return { name: p, state: 'done' };
      if (p === 'Onboarding') return { name: p, state: onboardingDone ? 'done' : 'active' };
      const ai = phases.indexOf(active);
      return { name: p, state: ai < 0 ? 'todo' : i < ai ? 'done' : i === ai ? 'active' : 'todo' };
    }),
    headline,
    onboardingDone, allDone,
    contact: or ? { name: or.name, email: or.email } : null,
  };
}

function unitNameFrom(title, single) {
  const after = (title.split(' - ').slice(1).join(' - ') || '').trim();
  const uk = unitKey(title);
  if (after && !addressKey(after) && after.length <= 12) return /^unit\b/i.test(after) ? after : `Unit ${after}`;
  if (uk) return `Unit ${uk.toUpperCase()}`;
  if (after && addressKey(after)) {
    const m = after.match(/(?:unit|apt|#)\s*([A-Za-z0-9]+)\s*$/i);
    if (m) return `Unit ${m[1]}`;
  }
  return single ? 'Your unit' : 'Vacant unit';
}

// Leasing Pipeline dates come as "10/16" or "12/8/2026"; pick the year that keeps them near today.
export function pipeDate(v, now) {
  const t = String(v || '').trim();
  const m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (!m) return null;
  let y = m[3] ? +m[3] : now.getUTCFullYear();
  if (y < 100) y += 2000;
  let d = new Date(Date.UTC(y, +m[1] - 1, +m[2], 12));
  if (!m[3] && d - now > 60 * 864e5) d = new Date(Date.UTC(y - 1, +m[1] - 1, +m[2], 12));
  else if (!m[3] && now - d > 300 * 864e5) d = new Date(Date.UTC(y + 1, +m[1] - 1, +m[2], 12));
  return isNaN(d) ? null : d;
}

const unitNorm = (u) => String(u || '').toLowerCase().replace(/\b(unit|apt|apartment|suite|ste)\b/g, '').replace(/[^a-z0-9]/g, '');

function findPipelineRow(leasing, key, unitLabel, single) {
  if (!Array.isArray(leasing)) return null;
  const rows = leasing.filter((r) => addressKey(r.address) === key);
  if (!rows.length) return null;
  const want = unitNorm(unitLabel);
  const exact = rows.find((r) => want && unitNorm(r.unit) === want);
  if (exact) return exact;
  if (rows.length === 1 && (single || !want || !unitNorm(rows[0].unit))) return rows[0];
  return null;
}

function buildUnit({ tc, turn, move, leasing, key, histFor, now, rentReady, since, single, label, walkDone }) {
  const pretty = tc ? unitNameFrom(cardTitle(tc), single)
    : (label && !/^(all|yes|none|n\/?a|\d+)$/i.test(label.trim()) ? (/^unit\b/i.test(label) ? label : `Unit ${label}`) : (single ? 'Your unit' : 'Vacant units'));
  const hist = tc ? mergeEarliest(histFor(cardId(tc)), turn.history(tc)) : {};
  const stage = tc ? turn.stage(tc) : '';
  const st = tc ? turnState(stage) : null;

  const alreadyRented = tc ? isYes(turn.get(tc, 'Already Rented?')) : false;
  const moveInDateT = tc ? turn.date(tc, 'New Tenants Move In Date') : null;

  // Leasing Pipeline row for this unit (photos, listing, showings, underwriting).
  const lp = findPipelineRow(leasing, key, pretty.replace(/^unit\s*/i, '').replace(/^your unit$|^vacant units?$/i, ''), single);
  const photosText = lp ? String(lp.photosOrdered || '').trim() : '';
  const photosOrdered = !!photosText && !/^(no|n\/?a|-|tbd)$/i.test(photosText);
  const listedDate = lp ? pipeDate(lp.listingPosted, now) : null;
  const uwDate = lp ? pipeDate(lp.submittedToUnderwriting, now) : null;
  const result = lp ? String(lp.result || '').trim() : '';
  const lpApproved = /approv/i.test(result);
  const lpDenied = /deni|declin/i.test(result);
  const lpMovedIn = lp ? !!pipeDate(lp.moveInComplete, now) && pipeDate(lp.moveInComplete, now) <= now : false;
  const showings = lp && /^\d+$/.test(String(lp.showings || '').trim()) ? +lp.showings : null;
  const dom = lp && /^\d+$/.test(String(lp.daysOnMarket || '').trim()) ? +lp.daysOnMarket : (listedDate ? Math.max(0, Math.round((now - listedDate) / 864e5)) : null);

  // Move-Ins board: lease signed and move-in.
  let mv = null;
  if (move) {
    const uk = unitKey(cardTitle(tc || {})) || unitKey(pretty);
    const after = tc ? new Date(tc.createdAt || 0) : since;
    const cands = move.cards.filter((c) => {
      if (addressKey(cardTitle(c) || move.text(c, 'Unit Address')) !== key) return false;
      if (/cancel/i.test(move.stage(c)) || isYes(move.get(c, 'Are We Canceling the Move-in?'))) return false;
      const created = new Date(c.createdAt || 0);
      return !after || isNaN(after) || isNaN(created) || created >= after;
    });
    const sameUnit = cands.filter((c) => !uk || unitKey(cardTitle(c) || move.text(c, 'Unit Address')) === uk);
    mv = (sameUnit.length ? sameUnit : (single ? cands : [])).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0] || null;
  }
  const leaseSigned = mv ? (isYes(move.get(mv, 'Has the lease agreement been signed?')) || /tenant moved in/i.test(move.stage(mv))) : false;
  const moveInDate = (mv && (move.date(mv, 'Move-in Date') || move.date(mv, 'Move in date'))) || moveInDateT;
  const movedIn = lpMovedIn || !!(mv && /tenant moved in/i.test(move.stage(mv))) || !!(moveInDate && moveInDate <= now && (leaseSigned || alreadyRented));
  const approved = lpApproved || !!mv || alreadyRented || leaseSigned || movedIn;
  const inReview = !approved && !!uwDate && !lpDenied;
  const listed = !!listedDate || approved || inReview;
  const prepped = listed || photosOrdered;

  const steps = [];
  if (tc && !rentReady) {
    const scopeDone = st.step !== 'scope';
    const approvedAt = firstAfter(hist, ['pending funds', 'in progress in house', 'in progress 3rd party', 'cleaning', 'trash out', 'owner turn', 'walkthrough', 'accounting review', 'done']);
    const readyAt = firstAfter(hist, ['accounting review', 'done']);
    steps.push({ phase: 'Turn', label: 'Scope approved', done: scopeDone, sub: scopeDone ? (approvedAt ? `Approved ${fmt(approvedAt)}` : 'Approved') : st.text || 'We price the work needed to rent it' });
    steps.push({ phase: 'Turn', label: 'Make-ready work', done: st.step === 'leasing', sub: st.step === 'leasing' ? (readyAt ? `Rent ready ${fmt(readyAt)}` : 'Rent ready') : st.step === 'work' ? st.text : 'Repairs, paint and cleaning, with photos' });
  }
  steps.push({ phase: 'Leasing', label: 'Listing prep', done: prepped, sub: prepped ? 'Photos ordered' : 'Professional photos and listing details' });
  steps.push({ phase: 'Leasing', label: 'Listed for rent', done: listed, sub: listedDate ? `Listed ${fmt(listedDate)}` : listed ? 'Listed' : 'Live on Zillow, Apartments.com and our site' });
  steps.push({ phase: 'Leasing', label: 'Application in review', done: approved, sub: approved ? 'Applicant screened' : inReview ? `Submitted ${fmt(uwDate)}` : lpDenied ? 'Last applicant didn’t qualify; still showing' : 'Screening applicants' });
  steps.push({ phase: 'Leasing', label: 'Tenant approved', done: approved, sub: approved ? (lpApproved && lp.resultDate && pipeDate(lp.resultDate, now) ? `Approved ${fmt(pipeDate(lp.resultDate, now))}` : 'Approved') : 'Income, credit and rental history checked' });
  steps.push({ phase: 'Leasing', label: 'Lease signed', done: leaseSigned || movedIn, sub: leaseSigned || movedIn ? (moveInDate ? `Move-in ${fmt(moveInDate)}` : 'Signed') : 'Move-in date set at signing' });
  steps.push({ phase: 'Leasing', label: 'Tenant moved in', done: movedIn, sub: movedIn ? 'Rent begins on your owner statement' : 'Keys handed over, rent begins' });

  let currentSet = false;
  for (const s of steps) {
    if (s.done) s.status = 'done';
    else if (!currentSet) { s.status = 'current'; currentSet = true; }
    else s.status = 'upcoming';
  }
  // "Application in review" only shows as current while an application is actually in underwriting.
  const cur = steps.find((s) => s.status === 'current');
  if (cur && cur.label === 'Application in review' && !inReview) {
    cur.status = 'upcoming';
    const listedStep = steps.find((s) => s.label === 'Listed for rent');
    listedStep.status = 'current';
    listedStep.sub = listedDate ? `Listed ${fmt(listedDate)} · showing` : 'On the market and showing';
  }
  const curStep = steps.find((s) => s.status === 'current');
  const started = !!tc || rentReady || !!walkDone || !!lp;
  let headline = 'Starts after the walkthrough';
  let badge = 'Vacant';
  if (started && curStep) {
    badge = curStep.phase;
    headline = curStep.phase === 'Turn' ? (st && st.paused ? 'Turn paused' : st && st.ask ? 'Waiting on you' : 'Getting the unit rent ready') :
      curStep.label === 'Listing prep' ? 'Preparing the listing' :
      curStep.label === 'Listed for rent' ? (listed ? 'On the market and showing' : 'Listing going live soon') :
      curStep.label === 'Application in review' ? 'Reviewing an application' :
      curStep.label === 'Lease signed' ? 'Approved, lease out for signature' : 'Move-in scheduled';
  }
  if (movedIn) { headline = 'Occupied'; badge = 'Occupied'; }
  const ask = st && st.ask && !movedIn ? st.ask.replace('{unit}', pretty) : null;
  const askAction = ask ? st.action || null : null;
  const askSubject = ask && st.subject ? st.subject.replace('{unit}', pretty) : '';
  if (ask) badge = 'Needs you';

  const stats = listed && !approved && !movedIn ? [
    dom != null ? { value: String(dom), label: dom === 1 ? 'Day listed' : 'Days listed' } : null,
    showings != null ? { value: String(showings), label: showings === 1 ? 'Showing' : 'Showings' } : null,
  ].filter(Boolean) : [];

  return {
    name: pretty, steps, headline, badge, ask, askAction, askSubject, started, movedIn, stats, hasTurn: steps.some((s) => s.phase === 'Turn'),
    phase: curStep ? curStep.phase : 'Leasing', hist,
  };
}

function firstAfter(hist, stages) {
  let best = null;
  for (const [stage, iso] of Object.entries(hist || {})) {
    if (stages.includes(n(stage))) {
      const d = new Date(iso);
      if (!isNaN(d) && (!best || d < best)) best = d;
    }
  }
  return best;
}

function mergeEarliest(a, b) {
  const out = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) if (!out[k] || new Date(v) < new Date(out[k])) out[k] = v;
  return out;
}
