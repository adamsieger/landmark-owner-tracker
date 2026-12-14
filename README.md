# Landmark owner onboarding tracker

A private status page for each new owner: onboarding milestones from the Aptly Onboarding board, then turn and leasing progress for any vacant units (Turnovers and Move-Ins boards). Runs on Cloudflare Workers and refreshes from Aptly every 15 minutes.

## Pages

- `/t/<token>`: the owner's tracker. The token is long and random; there is no login.
- `/admin?key=<ADMIN_KEY>`: list of every live tracker with its link, plus **Sync now**.
- `/admin/debug`: field and stage structure of each board (no card values), for checking the mapping.

## What owners can see

Only whitelisted facts: first name, street address, milestone status and dates, unit progress, and their owner relations contact. Card notes, codes, contacts, fees and financial fields never leave Aptly.

## Setup

1. Cloudflare: create a KV namespace named `owner-tracker` and put its ID in `wrangler.toml`.
2. Cloudflare > Workers & Pages > Create > Import a repository, and choose this repo. Every push to `main` deploys.
3. Worker > Settings > Variables and Secrets: add secrets `APTLY_KEY` (an Aptly key just for this tracker) and `ADMIN_KEY` (a long random password).
4. Open `/admin?key=...` once, then press **Sync now**.

## Where each milestone comes from

| Milestone | Source |
|---|---|
| Agreement signed | Onboarding: PMA Signature Date |
| Owner portal live | Onboarding task "Activate Owner Portal", or stage past Owner Onboarding |
| Property reserve received | Onboarding: Reserves_Contributed (owner action) |
| Insurance certificate received | Onboarding: COI_Provided / Date COI Provided (owner action) |
| Property walkthrough | Onboarding: Walkthrough Date |
| Tenants transferred (occupied) | Onboarding task "Move in tenants into AF", or stage past Tenant Onboarding |
| Housing authority notified (Section 8) | Onboarding stage past Section 8 |
| Fully onboarded | Onboarding: Occupied Onboarding Completed, or Owner Check-ins / Completed |
| Turn: scope approved, make-ready | Turnovers stage (Pending Approval and Pending Funds are owner actions) |
| Listing prep, listed, showings, days on market, underwriting, approval | Leasing Pipeline sheet (pushed by apps-script/LeasingPipelineSync.gs) |
| Tenant approved, lease signed, moved in | Move-Ins card at the same address; move-in date |

Test locally without Aptly: `npm test` renders sample scenarios to `test/out-*.html`.
