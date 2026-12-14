/**
 * Landmark owner tracker: sends owner-safe Leasing Pipeline columns to the tracker every 15 minutes.
 * Sends only: section, address, unit, photos ordered, listing posted, showings, days on market,
 * underwriting submitted/result/date, move-in complete. Never applicant names, notes, rent or credit.
 *
 * Setup (once, by the sheet owner):
 *   1. Extensions > Apps Script, paste this file, save.
 *   2. Project Settings (gear) > Script Properties > add TRACKER_KEY = the tracker's admin password.
 *   3. Run setUp() once and approve the permissions prompt.
 */
const TRACKER_URL = 'https://landmark-owner-tracker.holy-silence-f8d8.workers.dev/ingest/leasing';
const TAB = 'Vacant Properties';
const SECTIONS = ['Pending Apps', 'Active Listings', 'COMING SOON', 'HOLDS', 'COMMERCIAL'];
const COLUMNS = {
  address: 'Address', unit: 'Unit', photosOrdered: 'Photos Ordered', listingPosted: 'Listing Posted',
  showings: 'MLS Showings Since Posted', daysOnMarket: 'Days on Market', submittedToUnderwriting: 'Submitted to Underwriting',
  result: 'Result', resultDate: 'Date of Result', moveInComplete: 'Move-in complete',
};

function setUp() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'pushLeasingPipeline').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('pushLeasingPipeline').timeBased().everyMinutes(15).create();
  pushLeasingPipeline();
}

function pushLeasingPipeline() {
  const key = PropertiesService.getScriptProperties().getProperty('TRACKER_KEY');
  if (!key) throw new Error('Add the TRACKER_KEY script property first.');
  const values = SpreadsheetApp.getActive().getSheetByName(TAB).getDataRange().getDisplayValues();
  const header = values[0].map((h) => String(h).trim().toLowerCase());
  const col = {};
  for (const [k, name] of Object.entries(COLUMNS)) col[k] = header.indexOf(name.toLowerCase());
  if (col.address < 0) throw new Error('Address column not found');
  const rows = [];
  let section = '';
  for (const r of values.slice(1)) {
    const first = String(r[0] || '').trim();
    if (SECTIONS.includes(first)) { section = first; continue; }
    if (!/^\d/.test(first)) continue;
    const row = { section };
    for (const [k, i] of Object.entries(col)) row[k] = i >= 0 ? String(r[i] || '').trim() : '';
    rows.push(row);
  }
  const res = UrlFetchApp.fetch(TRACKER_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-ingest-key': key }, payload: JSON.stringify({ rows }),
  });
  if (res.getResponseCode() !== 200) throw new Error('Tracker returned ' + res.getResponseCode() + ': ' + res.getContentText());
}
