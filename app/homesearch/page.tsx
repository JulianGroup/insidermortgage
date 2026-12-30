import type { Metadata } from 'next';
import HomeSearchApp from '../../src/components/homesearch/HomeSearchApp';

export const metadata: Metadata = {
  title: 'HomeSearch Property Comparison Portal | Insider Mortgage',
  description:
    'Mobile-first homebuyer and buyer-agent property comparison workspace: compare monthly PITIA, cash to close, monthly commute times, and property notes side by side.',
  robots: { index: false, follow: false },
};

export default function HomeSearchPage() {
  return <HomeSearchApp />;
}
