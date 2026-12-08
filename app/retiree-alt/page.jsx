import RetireeAlt from '../../src/views/RetireeAlt';
import { buildPageMetadata } from '../../src/lib/seoMetadata';

export const metadata = buildPageMetadata({
  title: 'Mortgages & Home Equity Strategies for Retirees | Insider Mortgage',
  description:
    'Protect your lifestyle, preserve your wealth, and maintain financial independence with mortgage and home equity strategies built for retirees.',
});

export default function RetireeAltPage() {
  return <RetireeAlt />;
}
