import BigPicture from '../../src/views/BigPicture';
import { buildPageMetadata } from '../../src/lib/seoMetadata';

export const metadata = buildPageMetadata({
  title: 'Big Picture | Financial "WHEALTH" | Insider Mortgage',
  description:
    "A mortgage is more than a loan—it's a financial tool and a strategy. Explore Insider Mortgage's Big Picture Financial Whealth framework across six interconnected areas of your balance sheet.",
});

export default function BigPicturePage() {
  return <BigPicture />;
}
