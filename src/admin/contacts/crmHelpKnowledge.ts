/**
 * Insider Mortgage CRM — Level 3 Help Co-Pilot Knowledge Base & Gemini Assistant.
 *
 * Security & Privacy Guarantees:
 * - STRICTLY ZERO PII: Never sends any borrower names, SSNs, addresses, emails,
 *   phones, or loan records to Gemini — only the user's how-to question, their
 *   role (Owner vs. Staff), and the current screen/tab name.
 * - ROLE-AWARE: Owner-only guides and actions (SSN Vault, Point Import, Bulk
 *   Cleanup, Delete Contact, Edit/Delete Notes) are filtered out for Staff.
 * - SAFE ACTIONS ONLY: Level 3 shortcut actions only navigate tabs, apply
 *   filters, or open modals — never mutate or delete client data automatically.
 */

export type HelpScreenContext =
  | 'directory'
  | 'leads'
  | 'cleanup'
  | 'people'
  | 'properties'
  | 'loans'
  | 'connections'
  | 'notes'
  | 'vendor';

export type HelpActionId =
  | 'filter_wip'
  | 'filter_active'
  | 'filter_clients'
  | 'filter_partners'
  | 'filter_rate_watch'
  | 'filter_age_55'
  | 'filter_arm_heloc'
  | 'filter_ins_renewal'
  | 'filter_follow_ups'
  | 'filter_needs_review'
  | 'filter_archived'
  | 'toggle_unfunded_only'
  | 'open_leads_tab'
  | 'open_cleanup_tab'
  | 'open_point_import'
  | 'open_ssn_vault'
  | 'export_all_emails'
  | 'export_csv'
  | 'new_client'
  | 'new_vendor'
  | 'goto_tab_people'
  | 'goto_tab_properties'
  | 'goto_tab_loans'
  | 'goto_tab_connections'
  | 'goto_tab_notes'
  | 'switch_client_screen'
  | 'switch_vendor_screen'
  | 'go_back_directory';

export interface HelpActionDef {
  id: HelpActionId;
  label: string;
  ownerOnly?: boolean;
  requiresContactOpen?: boolean;
  minRate?: number;
}

export interface CrmHelpGuide {
  id: string;
  title: string;
  category: string;
  ownerOnly?: boolean;
  contexts: HelpScreenContext[];
  keywords: string[];
  summary: string;
  steps: string[];
  actions: HelpActionId[];
}

export const HELP_ACTION_CATALOG: Record<HelpActionId, HelpActionDef> = {
  filter_wip: { id: 'filter_wip', label: 'Show WIP (Work in Progress)' },
  filter_active: { id: 'filter_active', label: 'Show All Active Contacts' },
  filter_clients: { id: 'filter_clients', label: 'Show All Clients' },
  filter_partners: { id: 'filter_partners', label: 'Show Agents & Vendors' },
  filter_rate_watch: { id: 'filter_rate_watch', label: 'Open Rate Watch Filter' },
  filter_age_55: { id: 'filter_age_55', label: 'Show Age 55+ Households' },
  filter_arm_heloc: { id: 'filter_arm_heloc', label: 'Show ARM / HELOC Clients' },
  filter_ins_renewal: { id: 'filter_ins_renewal', label: 'Show Insurance Renewals (≤ 60d)' },
  filter_follow_ups: { id: 'filter_follow_ups', label: 'Show Follow-Ups Due' },
  filter_needs_review: { id: 'filter_needs_review', label: 'Show Needs Review' },
  filter_archived: { id: 'filter_archived', label: 'Show Archived Contacts' },
  toggle_unfunded_only: { id: 'toggle_unfunded_only', label: 'Show Unfunded-Only Records' },
  open_leads_tab: { id: 'open_leads_tab', label: 'Open Website Leads Inbox' },
  open_cleanup_tab: { id: 'open_cleanup_tab', label: 'Open Bulk Cleanup by LO', ownerOnly: true },
  open_point_import: { id: 'open_point_import', label: 'Open Point (.xlsx) Import', ownerOnly: true },
  open_ssn_vault: { id: 'open_ssn_vault', label: 'Open SSN Vault Unlock' },
  export_all_emails: { id: 'export_all_emails', label: 'Export All Emails CSV (3 cols)', ownerOnly: true },
  export_csv: { id: 'export_csv', label: 'Export Current Directory View to CSV (No SSN)', ownerOnly: true },
  new_client: { id: 'new_client', label: '+ New Client Record' },
  new_vendor: { id: 'new_vendor', label: '+ New Vendor / Partner' },
  goto_tab_people: { id: 'goto_tab_people', label: 'Open People Tab', requiresContactOpen: true },
  goto_tab_properties: { id: 'goto_tab_properties', label: 'Open Properties Tab', requiresContactOpen: true },
  goto_tab_loans: { id: 'goto_tab_loans', label: 'Open Loan History Tab', requiresContactOpen: true },
  goto_tab_connections: { id: 'goto_tab_connections', label: 'Open Connections & Referrals Tab', requiresContactOpen: true },
  goto_tab_notes: { id: 'goto_tab_notes', label: 'Open Notes & Activity Tab', requiresContactOpen: true },
  switch_client_screen: { id: 'switch_client_screen', label: 'Switch to Client Screen', requiresContactOpen: true },
  switch_vendor_screen: { id: 'switch_vendor_screen', label: 'Switch to Vendor / Partner Screen', requiresContactOpen: true },
  go_back_directory: { id: 'go_back_directory', label: 'Return to Directory', requiresContactOpen: true },
};

export const CRM_HELP_GUIDES: CrmHelpGuide[] = [
  {
    id: 'owner-vs-staff',
    title: 'Owner vs. Staff Permissions & Security',
    category: 'Security & Access',
    contexts: ['directory', 'people', 'vendor', 'cleanup'],
    keywords: ['owner', 'staff', 'permission', 'access', 'role', 'security', 'ssn', '2fa', 'google', 'delete'],
    summary: 'Exact breakdown of what Owners (Rakesh & David) can do vs. what Staff can do in the CRM.',
    steps: [
      'Both Owners and authorized Staff must sign in with Google (backed by Google 2-Step Verification).',
      'Authorized Staff with "Contact Database" permission (granted by an Owner under Admin → Team & Access) can search/edit contacts, properties, loans, connections, families, Website Leads, add notes/attachments, AND unlock/reveal/update SSNs if provided the local AES-256-GCM key file + master passphrase (all SSN reveals are audit-logged).',
      'Owner-Only capabilities: Generate a new SSN Vault key file, Import Point (.xlsx) backups, Bulk Cleanup / Mass Archive by Loan Officer, permanently Delete contacts, Edit existing notes, configure the Team Gemini AI Key, and view Security Audit Logs.',
      'Without the local key file + passphrase, SSNs stay encrypted ciphertext — giving Owners full control over which staff workstations can unlock SSNs.',
    ],
    actions: ['open_ssn_vault', 'open_cleanup_tab'],
  },
  {
    id: 'outside-lender-loans',
    title: 'Track a Client’s Loan Held With Another Lender (Outside Lender)',
    category: 'Loans & Refinances',
    contexts: ['loans', 'properties', 'directory'],
    keywords: ['outside lender', 'another lender', 'other lender', 'held elsewhere', 'competitor', 'pi payment', 'p&i', 'rate watch', 'refinance elsewhere'],
    summary: 'Record a property’s current rate, loan amount, and P&I payment held at another lender so it feeds Rate Watch without inflating Insider Mortgage funded counts.',
    steps: [
      'First make sure the property exists under "Properties & Holdings" (if Insider Mortgage never financed it, click "+ Add Property" and set Ownership Status to "Owned (Never Financed by Us)").',
      'Open "Loan & Refi History" and click "+ Add Loan".',
      'Set Status to "Outside Lender (Held Elsewhere)", pick the Property, and enter the Lender (e.g. Chase, Rocket), Loan Amount, Rate (x.xxx%), P&I Payment ($), and Close Date.',
      'Leave "Active Current Loan" checked so this loan feeds the Directory’s "Rate Watch" and "ARM / HELOC" filters for future refinance outreach.',
      'Outside Lender rows appear with a teal "Outside · Active" pill and count separately from your Insider Mortgage funded loan total. Click "Save Changes *" to save.',
    ],
    actions: ['goto_tab_loans', 'goto_tab_properties', 'filter_rate_watch'],
  },
  {
    id: 'mark-unfunded-funded',
    title: 'Mark an Unfunded Loan as Funded & Edit Loan Details',
    category: 'Loans & Refinances',
    contexts: ['loans'],
    keywords: ['unfunded', 'funded', 'fund date', 'edit loan', 'active', 'paid off', 'rate', 'calyx', 'point'],
    summary: 'Fix historical Calyx Point loans that were missing a Fund Date or update any loan detail.',
    steps: [
      'Open the client record and click the "Loan & Refi History" tab.',
      'Check "Show Unfunded / Cancelled" at the top of the loan table so unfunded rows appear.',
      'Click the green "Mark Funded" button on the row (or "Edit" on any funded row).',
      'Enter the Fund Date, confirm Loan Amount, Rate (x.xxx%), Lender, and Active Current Loan, then click "Apply Loan Changes".',
      'Click "Save Changes *" at the top of the contact record to persist to Firestore.',
    ],
    actions: ['goto_tab_loans'],
  },
  {
    id: 'loan-notes',
    title: 'Add Notes & Attachments Directly to a Specific Loan',
    category: 'Loans & Refinances',
    contexts: ['loans', 'notes'],
    keywords: ['loan note', 'transaction note', 'buydown', 'lender credit', 'closing disclosure', 'attachment'],
    summary: 'Notes added inside a loan automatically appear in the main Notes & Activity Log with a clickable loan badge.',
    steps: [
      'In "Loan & Refi History", click "Edit" on the loan row.',
      'Scroll to the compact "Loan Notes" strip below Active Current Loan & Impounds.',
      'Pick a date (back-datable), type your note, optionally attach a PDF/file, and click "+ Add Loan Note".',
      'In "Notes & Activity Log", that note shows a clickable blue loan pill — click it anytime to jump straight back to that exact loan.',
    ],
    actions: ['goto_tab_loans', 'goto_tab_notes'],
  },
  {
    id: 'duplicate-property-address',
    title: 'Fix a Property Listed Twice (e.g. Missing Unit Number)',
    category: 'Properties',
    contexts: ['properties', 'loans'],
    keywords: ['duplicate', 'property', 'address', 'unit', 'listed twice', 'wrong address', 'merge property'],
    summary: 'Reassign loans from a typo/incomplete address to the primary property card, then remove the duplicate.',
    steps: [
      'In "Loan & Refi History", click "Edit" on the loan with the incomplete address.',
      'Change the "Property" dropdown to the complete property address (e.g., with unit #) and click "Apply Loan Changes".',
      'If an older refinance on that property still says "Active", click its green "Active" pill to flip it to "Paid Off".',
      'Switch to "Properties & Holdings", click "Remove Property" on the duplicate card, then click "Save Changes *".',
    ],
    actions: ['goto_tab_loans', 'goto_tab_properties'],
  },
  {
    id: 'multi-property-sold',
    title: 'Filter Multi-Property Investors & Track Sold / Unfinanced Homes',
    category: 'Properties',
    contexts: ['properties', 'loans'],
    keywords: ['investor', 'multiple properties', 'sold', 'never financed', 'filter property', '6 properties'],
    summary: 'Filter a multi-property investor to one property at a time and keep Sold properties neatly at the bottom.',
    steps: [
      'When a client has 2+ properties, use the "Property:" dropdown in "Loan & Refi History" or "Properties & Holdings" to view activity for a single address.',
      'Click "View Activity →" at the bottom of any property card to jump straight to that property’s loan history.',
      'Set Ownership Status to "Sold (Historical)" to move sold properties automatically to the bottom under "Sold Properties (History)".',
      'Use "+ Add Property" with "Owned (Never Financed by Us)" to track investment properties financed elsewhere.',
    ],
    actions: ['goto_tab_properties', 'goto_tab_loans'],
  },
  {
    id: 'family-web',
    title: 'Family Group (Family Web) & Non-Client Family Members',
    category: 'Families & Referrals',
    contexts: ['connections', 'directory'],
    keywords: ['family', 'family group', 'family web', 'kids', 'son', 'daughter', 'parents', 'non-client', 'promote', 'birthdate'],
    summary: 'Link multi-generational client households together and track non-client kids/relatives without cluttering your directory.',
    steps: [
      'Open a client record → "Connections & Referrals" → enter a shared "Family Group" name (e.g. "LB Bishop Family") and optional Role ("Parents").',
      'Stay right on that screen and use the "+ Add client to [Family]" bar to add grown kids or relatives who already financed with you — no need to open each record one by one.',
      'Click "View Full [Family] Web" (from the header pill, Connections tab, or Directory badge) to see every client household AND all of their non-client family members on one screen.',
      'Use "+ Add Non-Client Member" to record kids/relatives (with Birthdate & Notes); click "Promote to Client →" later to turn them into their own client record automatically linked to the family.',
    ],
    actions: ['goto_tab_connections'],
  },
  {
    id: 'connections-referrals',
    title: 'Connections, Referrals (Referred By vs. Referred Client) & Advisors',
    category: 'Families & Referrals',
    contexts: ['connections', 'vendor'],
    keywords: ['referral', 'referred by', 'referred client', 'connect', 'cpa', 'realtor', 'create contact', 'advisor'],
    summary: 'Link clients to referrers, CPAs, Realtors, or attorneys — and create missing contacts inline.',
    steps: [
      'Go to "Connections & Referrals" and search for the contact in the "+ Connect" bar.',
      'Direction tip: On the PARENT/REFERRER’s record, pick "Referred Client" (so their rollup counts the referred loans). On the NEW CLIENT’s record, pick "Referred By". Both sides sync automatically!',
      'If the person isn’t in the database yet (0 matches), click the amber "+ Create [Name]" button to create and link them in one step.',
    ],
    actions: ['goto_tab_connections'],
  },
  {
    id: 'insurance-vendor-toggle',
    title: 'Link Insurance Agents & Switch Between Client and Vendor Screens',
    category: 'Vendors & Properties',
    contexts: ['properties', 'vendor', 'people', 'directory'],
    keywords: ['insurance', 'insurance agent', 'vendor', 'partner', 'realtor', 'toggle', 'client screen', 'vendor screen'],
    summary: 'Link an Insurance Agent contact directly inside Homeowners Insurance and flip dual-role contacts between Client & Vendor views.',
    steps: [
      'In a property’s "Homeowners Insurance" box, click "Link Existing Agent" or "+ New Insurance Agent" (if legacy text like a name is already there, click "Create Contact for …").',
      'This links the agent to the property AND automatically adds a reciprocal connection on the agent’s Vendor Screen.',
      'At the top of any contact record, use the [Client Screen | Vendor / Partner Screen] toggle to view their Vendor Profile or their personal Borrower info on the same unified record.',
    ],
    actions: ['goto_tab_properties', 'switch_vendor_screen', 'switch_client_screen', 'new_vendor'],
  },
  {
    id: 'hoa-vesting-solar',
    title: 'Track Title Vesting / Trust, HOA (No HOA vs. Unknown) & Solar',
    category: 'Properties',
    contexts: ['people', 'properties'],
    keywords: ['trust', 'vesting', 'hoa', 'no hoa', 'solar', 'ucc', 'fair plan', 'impound'],
    summary: 'Record full legal vesting (even without a trust), distinguish Unknown vs. No HOA, and track Solar liens.',
    steps: [
      'Under "People & Household", use the "Vesting" card to enter full title vesting (e.g. Community Property w/ Right of Survivorship). Check "Trust" only if held in a trust to reveal Trust Date & Trustees.',
      'In each property’s HOA box: Blank + unchecked = "Unknown"; typing any HOA detail = "Has HOA"; checking "No HOA" = "Confirmed No HOA".',
      'Use the Solar box for Owned/Financed/Leased status, monthly payment, payoff balance, and UCC-1 fixture filing alerts.',
    ],
    actions: ['goto_tab_people', 'goto_tab_properties'],
  },
  {
    id: 'notes-backdate-attachments',
    title: 'Back-Dated Notes, Private PDF Attachments & External Links',
    category: 'Notes & Files',
    contexts: ['notes', 'vendor'],
    keywords: ['note', 'backdate', 'date', 'attachment', 'pdf', 'file', 'upload', 'dropbox', 'google drive', 'storage'],
    summary: 'Log dated activity notes with private Firebase Storage files (up to 25 MB) or Dropbox/Drive links.',
    steps: [
      'Open "Notes & Activity" (or scroll to Vendor Notes on the Vendor Screen).',
      'Set "Note Date" to today or any past date — notes automatically sort chronologically newest-first.',
      'Click "📎 Attach File(s)" to upload PDFs, images, docs, or emails privately into Google-2FA-locked Firebase Storage (max 25 MB/file), or paste an optional Dropbox/Drive link.',
      'Owners can click "Edit" on any saved note to adjust its date, text, or attachments later.',
    ],
    actions: ['goto_tab_notes'],
  },
  {
    id: 'export-csv-list',
    title: 'Export Names, Emails & Contact Lists to CSV (Owner Utilities)',
    category: 'Owner Tools',
    ownerOnly: true,
    contexts: ['directory'],
    keywords: ['csv', 'export', 'excel', 'spreadsheet', 'mailing list', 'email list', 'export names', 'download list', 'holiday card', 'icontact', 'owner utilities'],
    summary: 'Export either everyone’s email list (3 columns) or your current filtered directory view (16 columns) from Owner Utilities — SSNs are strictly excluded.',
    steps: [
      'Open "Owner Utilities ▾" in the top-right toolbar of the Contact Directory.',
      'Choose "1. Export All Emails (CSV)" to download every valid email in the entire database in 3 columns (Email Address, First Name using Nickname, Last Name — shared couple emails merged as "John and Mary").',
      'Or apply any Directory filters first (e.g., Clients, Age 55+, Rate Watch, Loan Officer) and choose "2. Export Directory CSV" to export CSV for your current filtered view with 16 CRM columns (SSNs are never included).',
    ],
    actions: ['export_all_emails', 'export_csv', 'filter_clients'],
  },
  {
    id: 'smart-filters',
    title: 'Smart Advisory Filters (Rate Watch, Age 55+, ARM/HELOC, Renewals)',
    category: 'Directory & Search',
    contexts: ['directory'],
    keywords: ['rate watch', '55+', 'reverse', 'heloc', 'arm', 'insurance renewal', 'follow up', 'filter', 'search', 'csv'],
    summary: 'Instantly segment your entire database for refinance calls, Reverse HELOC 55+ outreach, or renewal check-ins.',
    steps: [
      'The Contact Directory defaults to "WIP" (Work in Progress) sorted by most recently updated — toggle the amber "WIP" tag on any contact record to pin or unpin them from your active workbench. Typing in the Search box automatically searches all active contacts.',
      'Use the other Smart Filter pills: "Rate Watch ≥ 6.250%" (adjustable), "Age 55+", "ARM / HELOC", "Insurance Renewing ≤ 60d", and "Follow-Ups Due".',
      'The search box matches names, nicknames, former/maiden names, Family Group names, non-client family members, emails, phones, addresses, companies, hobbies, and tags.',
      'Click "Export CSV (No SSN)" to export whatever filtered view you are currently looking at (SSNs are strictly excluded).',
    ],
    actions: ['filter_wip', 'filter_rate_watch', 'filter_age_55', 'filter_arm_heloc', 'filter_ins_renewal', 'filter_follow_ups'],
  },
  {
    id: 'lo-dropdown-zero-rows',
    title: 'Why a Loan Officer Shows "(4)" in Dropdown but 0 Rows Appear',
    category: 'Directory & Search',
    contexts: ['directory'],
    keywords: ['zero', '0', 'empty', 'loan officer', 'agent', 'unfunded', 'all active', 'alex jain', 'missing'],
    summary: 'Unfunded-only households are hidden by default under "All Active".',
    steps: [
      'The Loan Officer dropdown counts ALL records for that agent (including Unfunded-Only records with no Fund Date).',
      'Under "All Active", Unfunded-Only households are hidden by default so your main list stays focused on funded clients.',
      'To see them, check "Show Unfunded-Only" next to the dropdown (or click the "Clients" pill).',
    ],
    actions: ['toggle_unfunded_only', 'filter_clients'],
  },
  {
    id: 'merge-split-households',
    title: 'Merge Duplicate Households or Split a Member Out',
    category: 'Cleanup',
    contexts: ['directory', 'people'],
    keywords: ['merge', 'duplicate', 'split', 'divorce', 'co-signer', 'combine', 'two records'],
    summary: 'Combine duplicate client records or split a co-signer/grown child/divorced spouse into their own record.',
    steps: [
      'To Merge: Open the primary record and click "Merge Household" (or check 2 boxes in the Directory and click "Merge 2 Selected"). All members, properties, loans, and notes combine cleanly.',
      'To Split: Open a multi-member household and click "Split Member", choose the person and any properties moving with them, and click "Split into New Household".',
    ],
    actions: ['filter_needs_review'],
  },
  {
    id: 'website-leads',
    title: 'Manage Website Leads & Convert to Contacts',
    category: 'Leads',
    contexts: ['directory', 'leads'],
    keywords: ['lead', 'website lead', 'convert', 'prospect', 'inquiry', 'form'],
    summary: 'Track incoming insidermortgage.com inquiries and turn qualified leads into CRM contacts in 1 click.',
    steps: [
      'Click the "Website Leads" tab at the top of the Contact Database.',
      'Update each lead’s status (New, Contacted, Qualified, Converted, Closed).',
      'Click "Convert to Contact" to create a Prospect household pre-filled with their name, email, phone, and inquiry details.',
    ],
    actions: ['open_leads_tab'],
  },
  {
    id: 'ssn-vault-owner',
    title: 'Unlock & Reveal SSNs (AES-256-GCM Vault)',
    category: 'Security & SSN Vault',
    contexts: ['directory', 'people'],
    keywords: ['ssn', 'social security', 'vault', 'key file', 'passphrase', 'decrypt', 'reveal', 'encrypt', 'lock'],
    summary: 'Unlock once per session (15-min auto-lock) using your local key file + passphrase to reveal all borrowers’ SSNs on a household.',
    steps: [
      'On any borrower card, click "Reveal" next to SSN (or click "🔒 Unlock SSN Vault" on the Directory).',
      'Select your local `insider-ssn-vault-*.key.json` file and enter the master passphrase once (Owners control which authorized staff machines hold the key file).',
      'All borrowers’ SSNs on the open household reveal automatically, with quick Copy, Hide, and Edit buttons. The vault auto-locks after 15 minutes of inactivity, and every SSN reveal is recorded in the Owner audit log.',
      'Keep the `.key.json` file strictly local and backed up in your password manager — raw SSNs and keys never touch Firebase. Only Owners can generate a brand-new key file.',
    ],
    actions: ['open_ssn_vault', 'goto_tab_people'],
  },
  {
    id: 'point-import-bulk-cleanup',
    title: 'Import Point (.xlsx) Backups & Bulk Archive Older Loan Officers',
    category: 'Owner Tools',
    ownerOnly: true,
    contexts: ['directory', 'cleanup'],
    keywords: ['import', 'point', 'calyx', 'excel', 'xlsx', 'archive', 'bulk cleanup', 'older loan officer', 'arive'],
    summary: 'Owner-only tools to import historical Point backups and mass-archive inactive loan officers.',
    steps: [
      'Click "Import Point (.xlsx)" on the Directory, unlock your SSN Vault first, and upload the unformatted `Point - 2026 Entire Database backup.xlsx` (not the formatted copy).',
      'To archive older loan officers in bulk, open the "Bulk Cleanup & Mass Archive by LO" tab and click "Archive All" next to any historical agent (you can always Restore them later under "Archived").',
      'Note: Arive MISMO 3.4 funded-loan import is planned for Phase 2; for now, add newly funded loans manually under Loan & Refi History.',
    ],
    actions: ['open_point_import', 'open_cleanup_tab', 'filter_archived'],
  },
];

export function getGuidesForUser(isOwner: boolean): CrmHelpGuide[] {
  return CRM_HELP_GUIDES.filter((g) => isOwner || !g.ownerOnly);
}

export function getStarterQuestions(
  context: HelpScreenContext,
  isOwner: boolean
): string[] {
  switch (context) {
    case 'loans':
      return [
        'How do I mark an unfunded loan as funded?',
        'How do I add a note tied to one specific loan?',
        'How do I fix a property listed twice because of a missing unit number?',
      ];
    case 'properties':
      return [
        'How do I link or create an Insurance Agent contact?',
        'How does the No HOA checkbox work?',
        'How do I mark a property as Sold or Never Financed?',
      ];
    case 'connections':
      return [
        'How do I add a client’s kids into their Family Group?',
        'Should I pick "Referred By" or "Referred Client"?',
        'How do I track non-client kids and promote them later?',
      ];
    case 'notes':
      return [
        'How do I back-date a note or attach a PDF?',
        'Where are PDF note attachments saved, and are they private?',
        'How do I link a note to a specific loan?',
      ];
    case 'vendor':
      return [
        'What happens if a vendor becomes a mortgage client later?',
        'How do I see all clients linked to this vendor?',
        'What is the difference between Owner and Staff access?',
      ];
    case 'people':
      return [
        'How do I reveal both borrowers’ SSNs with one unlock?',
        'How do I enter non-trust Title Vesting?',
        'How do I enter multiple emails or phone numbers?',
      ];
    default:
      return [
        'How do I find 55+ clients or Rate Watch ≥ 6.5%?',
        'Why does a Loan Officer show a number in the dropdown but 0 rows?',
        isOwner
          ? 'What can Owners do that Staff cannot?'
          : 'What can Staff access in the Contact Database?',
      ];
  }
}

/**
 * Instant offline/fallback search against the built-in CRM guides (0 latency, $0 cost).
 */
export function searchLocalGuides(
  query: string,
  isOwner: boolean,
  hasOpenContact: boolean
): { answer: string; actions: HelpActionDef[] } {
  const q = query.toLowerCase();
  const words = q
    .replace(/[^a-z0-9+ ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const guides = getGuidesForUser(isOwner);

  const scored = guides
    .map((g) => {
      let score = 0;
      const hay = `${g.title} ${g.summary} ${g.keywords.join(' ')} ${g.steps.join(' ')}`.toLowerCase();
      for (const kw of g.keywords) {
        if (q.includes(kw)) score += kw.includes(' ') ? 10 : 7;
      }
      const stopWords = new Set(['can', 'the', 'and', 'for', 'with', 'how', 'what', 'this', 'that', 'from', 'into', 'have', 'are', 'you', 'our']);
      for (const w of words) {
        if (stopWords.has(w)) continue;
        if (g.title.toLowerCase().includes(w)) score += 4;
        else if (hay.includes(w)) score += 1;
      }
      return { g, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  // Special guard when Staff asks about Owner-only features
  if (
    !isOwner &&
    /\b(point import|xlsx|bulk cleanup|mass archive|delete contact|audit log|generate.*key)\b/i.test(q)
  ) {
    return {
      answer:
        'That feature is restricted to Owners (Rakesh & David). Authorized Staff can unlock/reveal SSNs (using the local key file + passphrase provided by an Owner), but Point Import, Bulk Cleanup / Mass Archive, permanent Delete, generating a new SSN key file, and Audit Logs are Owner-only.',
      actions: [],
    };
  }

  if (scored.length === 0) {
    return {
      answer:
        'I didn’t find an exact built-in guide for that phrase. Try the Quick Guides tab above, or ask about loans, properties, Family Groups, Insurance Agents, notes/attachments, or filters.',
      actions: hasOpenContact
        ? [HELP_ACTION_CATALOG.goto_tab_loans, HELP_ACTION_CATALOG.goto_tab_connections]
        : [HELP_ACTION_CATALOG.filter_rate_watch, HELP_ACTION_CATALOG.filter_age_55],
    };
  }

  const top = scored[0].g;
  const answer = `${top.title}\n\n${top.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`;
  const actions = top.actions
    .map((id) => HELP_ACTION_CATALOG[id])
    .filter(
      (a) =>
        Boolean(a) &&
        (isOwner || !a.ownerOnly) &&
        (!a.requiresContactOpen || hasOpenContact)
    );

  return { answer, actions };
}

export interface HelpChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

const HELP_MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
];

async function discoverActiveFlashModel(apiKey: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const usable = (data.models || [])
      .filter(
        (m) =>
          m.name &&
          m.supportedGenerationMethods?.includes('generateContent') &&
          /flash/i.test(m.name) &&
          !/2\.0|1\.5|1\.0|tts|image|audio|thinking/i.test(m.name)
      )
      .map((m) => m.name!.replace(/^models\//, ''));
    return usable[0] || null;
  } catch {
    return null;
  }
}

/**
 * Ask Gemini (Level 3 Co-Pilot) for a concise, role-aware CRM help answer plus
 * executable safe shortcut action IDs. Strictly ZERO client PII is ever sent.
 */
export async function askCrmHelpWithAI({
  apiKey,
  question,
  history,
  isOwner,
  screenContext,
  hasOpenContact,
}: {
  apiKey: string;
  question: string;
  history: HelpChatTurn[];
  isOwner: boolean;
  screenContext: HelpScreenContext;
  hasOpenContact: boolean;
}): Promise<{ answer: string; actions: HelpActionDef[]; usedAI: boolean }> {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    const local = searchLocalGuides(question, isOwner, hasOpenContact);
    return { ...local, usedAI: false };
  }

  const allowedGuides = getGuidesForUser(isOwner);
  const allowedActions = Object.values(HELP_ACTION_CATALOG).filter(
    (a) => (isOwner || !a.ownerOnly) && (!a.requiresContactOpen || hasOpenContact)
  );

  const manualText = allowedGuides
    .map(
      (g) =>
        `### ${g.title} (${g.category})\nSummary: ${g.summary}\nSteps:\n${g.steps
          .map((s, i) => `${i + 1}. ${s}`)
          .join('\n')}`
    )
    .join('\n\n');

  const actionListText = allowedActions
    .map((a) => `- "${a.id}": ${a.label}`)
    .join('\n');

  const systemPrompt = [
    'You are the built-in CRM Help Co-Pilot for Insider Mortgage (/admin/contacts/).',
    `Current signed-in user role: ${isOwner ? 'OWNER (Rakesh Jain or David Sider — full access)' : 'STAFF (authorized contacts access including SSN vault unlock/reveal/edit when provided the local key file; NO generating new key files, NO Point import, NO Bulk Cleanup, NO permanent delete, NO editing existing notes, NO audit log viewing)'}.`,
    `Current screen/tab: ${screenContext} (contact record open: ${hasOpenContact ? 'yes' : 'no'}).`,
    '',
    'RULES:',
    '1. Answer ONLY using the CRM Manual below. Be concise, friendly, and give crisp numbered steps naming the exact buttons/tabs on screen.',
    '2. If the user is STAFF and asks about Point imports, Bulk Cleanup, permanent deletion, generating a new SSN key file, or audit logs, clearly explain that those are Owner-only (Rakesh & David) and never suggest owner-only action IDs. Authorized Staff CAN unlock and reveal SSNs using the local key file + passphrase provided by an Owner.',
    '3. Never ask the user to paste client SSNs or sensitive PII into this chat.',
    '4. Return a single JSON object ONLY (no markdown prose outside JSON) with keys: "answer" (string, plain text / numbered steps), "actionIds" (array of 0 to 3 matching action IDs from Allowed Action IDs), and optional "minRate" (number, ONLY if user asked for a specific Rate Watch threshold like 6.5).',
    '',
    'ALLOWED ACTION IDs:',
    actionListText,
    '',
    'OFFICIAL INSIDER MORTGAGE CRM MANUAL:',
    manualText,
  ].join('\n');

  const recentTurns = history
    .slice(-6)
    .map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.text}`)
    .join('\n');

  const userPrompt = recentTurns
    ? `Recent conversation:\n${recentTurns}\n\nNew question: ${question}`
    : question;

  const callModel = async (model: string) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          response_mime_type: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const msg = errJson?.error?.message || `HTTP ${res.status}`;
      const err = new Error(`Gemini ${model} (${res.status}): ${msg}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    let rawText = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    if (rawText.startsWith('```')) {
      rawText = rawText.replace(/^```[a-z]*\n?/i, '').replace(/```$/i, '').trim();
    }
    const parsed = JSON.parse(rawText) as {
      answer?: string;
      actionIds?: string[];
      minRate?: number;
    };

    const validActionIds = new Set(allowedActions.map((a) => a.id));
    const actions: HelpActionDef[] = (parsed.actionIds || [])
      .filter((id): id is HelpActionId => validActionIds.has(id as HelpActionId))
      .slice(0, 3)
      .map((id) => {
        const base = HELP_ACTION_CATALOG[id];
        if (id === 'filter_rate_watch' && typeof parsed.minRate === 'number' && parsed.minRate > 0) {
          return {
            ...base,
            label: `Open Rate Watch (≥ ${parsed.minRate.toFixed(3)}%)`,
            minRate: parsed.minRate,
          };
        }
        return base;
      });

    return {
      answer: (parsed.answer || '').trim() || 'Here is how to do that in the CRM.',
      actions,
      usedAI: true,
    };
  };

  let primaryErr: Error | null = null;
  let sawOnly404 = true;
  for (const model of HELP_MODEL_CANDIDATES) {
    try {
      return await callModel(model);
    } catch (err) {
      const e = (err instanceof Error ? err : new Error(String(err))) as Error & { status?: number };
      if (e.status !== 404) {
        sawOnly404 = false;
        if (!primaryErr) primaryErr = e;
        // Don't retry other models on auth/key errors (400/401/403)
        if (e.status === 400 || e.status === 401 || e.status === 403) break;
      } else if (!primaryErr) {
        primaryErr = e;
      }
    }
  }

  // If every static model returned 404, auto-discover the newest active Flash model
  if (sawOnly404) {
    const discovered = await discoverActiveFlashModel(cleanKey);
    if (discovered && !HELP_MODEL_CANDIDATES.includes(discovered)) {
      try {
        return await callModel(discovered);
      } catch (err) {
        primaryErr = err instanceof Error ? err : new Error(String(err));
      }
    }
  }

  // Graceful fallback to instant local search if Gemini is unreachable
  const fallback = searchLocalGuides(question, isOwner, hasOpenContact);
  return {
    answer: `${fallback.answer}\n\n(Offline Quick Guide — ${primaryErr?.message || 'AI unavailable'})`,
    actions: fallback.actions,
    usedAI: false,
  };
}
