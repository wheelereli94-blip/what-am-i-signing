// Optional "Lease in Maine?" checklist: things to check in a Maine residential lease against Maine law.
// Every item was read on the Maine Legislature's own statute pages (legislature.maine.gov) in
// December 2026, and each one links to its section. It is a fixed list in the app, not AI output.
// Laws change: anyone updating this list should re-read each linked section first.
// Not included because the statute page could not be read to confirm it: rent increase notice
// (14 M.R.S. §6015; the Maine Attorney General's tenant page describes 45 days, or 75 days for
// increases over 10%, for tenants at will).

export const MAINE_CHECKED = 'December 2026';
export const MAINE_NOTE = 'Laws change, so check the linked source before you rely on it. This is a checklist, not legal advice. Some rules have exceptions (for example, the security deposit rules do not cover a building with 5 or fewer units where the landlord lives in one of them).';

const SEC = (n) => `https://legislature.maine.gov/statutes/14/title14sec${n}.html`;

export const MAINE_LEASE_CHECKLIST = [
  {
    id: 'deposit-cap',
    check: 'The security deposit is no more than 2 months\' rent.',
    cite: '14 M.R.S. §6032',
    url: SEC('6032'),
  },
  {
    id: 'deposit-return',
    check: 'The deposit comes back within the time the lease says, which can be no more than 30 days after you move out (21 days if there is no written lease, a tenancy at will).',
    cite: '14 M.R.S. §6033(2)',
    url: SEC('6033'),
  },
  {
    id: 'deposit-itemized',
    check: 'Anything kept from the deposit needs a written, itemized list of reasons, and nothing can be kept for normal wear and tear. A landlord who misses the deadline loses the right to keep any of it.',
    cite: '14 M.R.S. §6033(1)-(3)',
    url: SEC('6033'),
  },
  {
    id: 'deposit-double',
    check: 'If a deposit is kept wrongfully, the tenant can get double the amount wrongfully kept plus reasonable attorney\'s fees and court costs, after giving 7 days\' written notice of intent to sue.',
    cite: '14 M.R.S. §6034',
    url: SEC('6034'),
  },
  {
    id: 'deposit-account',
    check: 'The deposit is held in a separate bank account, not mixed with the landlord\'s money, and you can ask for the bank\'s name and the account number.',
    cite: '14 M.R.S. §6038(1)',
    url: SEC('6038'),
  },
  {
    id: 'deposit-no-waiver',
    check: 'No clause makes you give up these security deposit protections. Such a clause is void.',
    cite: '14 M.R.S. §6036',
    url: SEC('6036'),
  },
  {
    id: 'late-fee',
    check: 'Any late fee is no more than 4% of one month\'s rent, only after rent is 15 days late, and only if you were told in writing when you signed.',
    cite: '14 M.R.S. §6028',
    url: SEC('6028'),
  },
  {
    id: 'entry',
    check: 'The landlord gives reasonable notice before coming in (24 hours is presumed reasonable) and comes at reasonable times, except in an emergency. This right cannot be waived in the lease.',
    cite: '14 M.R.S. §6025',
    url: SEC('6025'),
  },
  {
    id: 'application-fee',
    check: 'You were not charged an application fee. A landlord may charge only the actual cost of one background, credit or other screening check, must tell you first that you get a full copy of it, and may charge only once in 12 months.',
    cite: '14 M.R.S. §6030-H',
    url: SEC('6030-H'),
  },
  {
    id: 'tenancy-at-will-notice',
    check: 'If there is no lease term (a tenancy at will), ending it takes at least 30 days\' written notice, or 7 days\' if rent is at least 7 days late (paying in full before the 7 days end cancels that notice).',
    cite: '14 M.R.S. §6002',
    url: SEC('6002'),
  },
];

/** True when the checklist applies: a lease document with the toggle on. */
export function showMaineChecklist({ docType, maine } = {}) {
  return docType === 'lease' && maine === true;
}

/** Plain-text copy of the checklist, for the Copy button. */
export function maineChecklistText() {
  const lines = [`MAINE LEASE CHECKLIST (checked against Maine law, ${MAINE_CHECKED})`];
  for (const item of MAINE_LEASE_CHECKLIST) lines.push(`[ ] ${item.check} (${item.cite}: ${item.url})`);
  lines.push(MAINE_NOTE);
  return lines.join('\n');
}
