import { UnderwriteInputs, UnitInput } from '../../../lib/financial-engine';

export type CuratorRole = 'team' | 'partner-agent' | 'property-manager' | 'other';

export interface FeaturedAgent {
  name: string;
  brokerage?: string;
  shortBrokerage?: string;
  curatorRole?: CuratorRole;
  curatorRoleLabel?: string;
  photoUrl?: string;
  phone: string;
  email: string;
}

export type CuratedDealStatus = 'active' | 'archived';

export interface FeaturedDeal {
  id: string;
  buttonLabel: string;
  areaLabel?: string;
  agent: FeaturedAgent;
  dealHighlight?: string;
  listingUrl?: string;
  status?: CuratedDealStatus;
  sortOrder?: number;
  updatedAt?: string;
  updatedBy?: string;
  inputs: Partial<UnderwriteInputs> & {
    propertyAddress: string;
    unitCount: 1 | 2 | 3 | 4;
    units: UnitInput[];
    purchasePrice: number;
  };
}

export const CURATOR_PRESETS: Record<string, FeaturedAgent> = {
  'david-and-rakesh': {
    name: 'David & Rakesh',
    brokerage: 'Insider Mortgage · NMLS #254108 / #240594',
    shortBrokerage: 'Team Insider',
    curatorRole: 'team',
    phone: '(858) 848-5653',
    email: 'dsrj@insidermtg.com',
  },
  david: {
    name: 'David Sider',
    brokerage: 'Insider Mortgage · NMLS #254108',
    shortBrokerage: 'Team Insider',
    curatorRole: 'team',
    phone: '(858) 967-5777',
    email: 'dsider@insidermtg.com',
  },
  rakesh: {
    name: 'Rakesh Jain',
    brokerage: 'Insider Mortgage · NMLS #240594 / CA DRE #01336748',
    shortBrokerage: 'Team Insider',
    curatorRole: 'team',
    phone: '(858) 848-5653',
    email: 'Rjain@insidermtg.com',
  },
};

export function resolveShortBrokerage(agent: FeaturedAgent): string {
  const rawShort = agent.shortBrokerage?.trim() || '';
  const lowerName = (agent.name || '').toLowerCase();
  const isTeamMember =
    agent.curatorRole === 'team' ||
    lowerName.includes('david') ||
    lowerName.includes('rakesh');

  if (
    isTeamMember &&
    (!rawShort || rawShort.toLowerCase() === 'insider mortgage')
  ) {
    return 'Team Insider';
  }
  if (rawShort) return rawShort;
  return agent.brokerage ? agent.brokerage.split('·')[0].trim() : '';
}

const DAVID_AND_RAKESH_AGENT: FeaturedAgent = CURATOR_PRESETS['david-and-rakesh'];

export function getCuratorRoleBadge(agent: FeaturedAgent): string | null {
  if (agent.curatorRole === 'team') return null;
  if (agent.curatorRole === 'partner-agent') return 'Real Estate Agent';
  if (agent.curatorRole === 'property-manager') return 'Property Manager';
  if (agent.curatorRole === 'other') {
    return agent.curatorRoleLabel?.trim() || 'Partner';
  }
  // Legacy fallback: infer partner agent if brokerage doesn't mention Insider Mortgage
  if (agent.brokerage && !agent.brokerage.toLowerCase().includes('insider mortgage')) {
    return 'Real Estate Agent';
  }
  return null;
}

/**
 * Curated Investor Deals displayed in the top bar of /tools/rental-analyzer.
 *
 * To add or replace a curated deal:
 * 1. Build the scenario in the analyzer and copy the Share Link (?s=...).
 * 2. Update the entry below with `id`, `buttonLabel`, `agent`, optional
 *    `dealHighlight` and `listingUrl`, and `inputs`.
 */
export const FEATURED_DEALS: FeaturedDeal[] = [
  {
    id: 'campanile-sdsu',
    buttonLabel: '4911 Campanile Dr (SDSU) · David & Rakesh',
    areaLabel: 'San Diego, CA 92115 (SDSU)',
    agent: DAVID_AND_RAKESH_AGENT,
    dealHighlight:
      'SDSU student rental duplex (3br/2ba + 1br/1ba) generating $6,250/mo gross rent with strong college-area tenant demand.',
    listingUrl:
      'https://www.zillow.com/homedetails/4911-Campanile-Dr-San-Diego-CA-92115/16995114_zpid/',
    inputs: {
      propertyAddress: '4911 Campanile Dr San Diego CA 92115 (SDSU)',
      unitCount: 2,
      units: [
        { id: 'unit-1', label: '3br / 2ba', monthlyRent: 4500 },
        { id: 'unit-2', label: '1br / 1ba', monthlyRent: 1750 },
      ],
      purchasePrice: 1250000,
      listingUrl:
        'https://www.zillow.com/homedetails/4911-Campanile-Dr-San-Diego-CA-92115/16995114_zpid/',
      downPaymentPct: 0.5,
      closingCosts: 5000,
      makeReadyCost: 0,
      monthlyMaintenance: 0,
      insuranceGrowthRate: 0.03,
    },
  },
  {
    id: 'greenfield-sober-living',
    buttonLabel: '1649 Greenfield Dr (Sober Living) · David & Rakesh',
    areaLabel: 'El Cajon, CA (Sober Living)',
    agent: DAVID_AND_RAKESH_AGENT,
    dealHighlight:
      'High-cash-flow El Cajon value-add sober living conversion (3br/2ba + 1br addition) with $150K rehab budget and $7,500/mo projected rent.',
    inputs: {
      propertyAddress: '1649 Greenfield Dr El Cajon (Sober Living)',
      unitCount: 1,
      units: [{ id: 'unit-1', label: '3br / 2 ba + 1br add', monthlyRent: 7500 }],
      purchasePrice: 550000,
      interestRate: 0.08125,
      makeReadyCost: 150000,
      makeReadyMonths: 3,
      propMgmtRate: 0,
      monthlyMaintenance: 500,
    },
  },
  {
    id: 'texas-portfolio-6',
    buttonLabel: 'Texas Portfolio 6 · David & Rakesh',
    areaLabel: 'Texas Multi-Property Portfolio',
    agent: DAVID_AND_RAKESH_AGENT,
    dealHighlight:
      'High-yield Texas residential rental portfolio generating $10,400/mo gross rent with 8% property management and Texas property tax rates modeled.',
    inputs: {
      propertyAddress: 'Texas Portfolio 6',
      unitCount: 4,
      units: [
        { id: 'unit-1', label: 'Kenedy 4/2 & 1/1 and Wanda 3/1', monthlyRent: 3200 },
        {
          id: 'unit-2',
          label: 'W Nettie 3/2 & 1/1 & 1/1 and Santa Anitia 4/2',
          monthlyRent: 4250,
        },
        { id: 'unit-3', label: 'E Warren 3/2', monthlyRent: 1600 },
        { id: 'unit-4', label: 'E Alice', monthlyRent: 1350 },
      ],
      purchasePrice: 900000,
      interestRate: 0.07,
      closingCosts: 2000,
      makeReadyCost: 5000,
      propMgmtRate: 0.08,
      propertyTaxRate: 0.0301,
      insuranceRate: 0.002,
      monthlyMaintenance: 100,
      propertyTaxGrowthRate: 0.005,
      insuranceGrowthRate: 0.02,
      annualAppreciation: 0.02,
    },
  },
];
