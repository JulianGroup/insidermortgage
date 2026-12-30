// Admin Portal module registry.
// To add a new dashboard option: add one entry here and create app/admin/<route>/page.jsx.
// `permission` is the key granted to staff in their staff/{email} profile. Owners have every permission.
// status: 'live' (clickable) | 'soon' (shown as "Coming soon").

export const ADMIN_MODULES = [
  {
    id: 'homebuyer-portal',
    title: 'HomeSearch & Pre-Approvals',
    description: 'Set up pre-approved buyers, two side-by-side loan programs, DTI & reserve limits, verify properties, and issue Team Insider Pre-Approval PDFs.',
    icon: '🏡',
    route: '/admin/homebuyer-portal',
    permission: 'homebuyer-portal',
    status: 'live',
  },
  {
    id: 'blog',
    title: 'Blog Studio',
    description: 'Write, edit, and submit Resource Library articles. Owners approve and publish.',
    icon: '✍️',
    route: '/admin/blog',
    permission: 'blog',
    status: 'live',
  },
  {
    id: 'rental-analyzer',
    title: '1–4 Unit Rental & ADU Analyzer',
    description: 'Unrestricted 10-year pro-forma, Newton-Raphson IRR, Refinance, and ADU underwriting engine.',
    icon: '🏘️',
    route: '/admin/tools/rental-analyzer',
    permission: 'rental-analyzer',
    status: 'live',
  },
  {
    id: 'curated-deals',
    title: 'Curated Rental Deals',
    description: 'Import saved scenarios from your computer, assign Real Estate Agent or Property Manager curators, and edit, archive, or delete Featured Investor Picks.',
    icon: '⭐',
    route: '/admin/curated-deals',
    permission: 'curated-deals',
    status: 'live',
  },
  {
    id: 'client-interviews',
    title: 'Client Experience Interviews',
    description: 'Generate personalized post-closing interview links and review transcripts, AI summaries, sentiment, and approved testimonials.',
    icon: '💬',
    route: '/admin/client-interviews',
    permission: 'client-interviews',
    status: 'live',
  },
  {
    id: 'contacts',
    title: 'Insider CRM',
    description: 'Client address book, refinance history, real estate holdings (trust, solar, insurance, HOA), agents/vendors, referral tree, and website leads.',
    icon: '👥',
    route: '/admin/contacts',
    permission: 'contacts',
    status: 'live',
  },
  {
    id: 'mbs-desk',
    title: 'MBS Rate Watch Desk',
    description: 'Set morning UMBS opening anchors, lock desk overrides, trigger server sync, and inspect 20-day calibration error.',
    icon: '📈',
    route: '/admin/mbs-desk',
    permission: 'mbs-desk',
    status: 'live',
    ownerOnly: true,
  },
  {
    id: 'team',
    title: 'Team & Access',
    description: 'Add staff, choose which modules each person can use.',
    icon: '🔐',
    route: '/admin/team',
    permission: 'team',
    status: 'live',
    ownerOnly: true,
  },
];

// Permissions that can be granted to staff (owner-only modules are excluded).
export const GRANTABLE_PERMISSIONS = ADMIN_MODULES.filter((m) => !m.ownerOnly).map((m) => ({
  key: m.permission,
  label: m.title,
}));

export function canAccessModule(profile, mod) {
  if (!profile) return false;
  if (profile.role === 'owner') return true;
  if (mod.ownerOnly) return false;
  return Array.isArray(profile.permissions) && profile.permissions.includes(mod.permission);
}
