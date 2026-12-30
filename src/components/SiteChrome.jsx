'use client';

import { usePathname } from 'next/navigation';
import Header from './Header';
import Footer from './Footer';

export default function SiteChrome({ children }) {
  const pathname = usePathname();
  const hideChrome =
    pathname === '/review' ||
    pathname?.startsWith('/review/') ||
    pathname === '/homesearch' ||
    pathname?.startsWith('/homesearch/');

  if (hideChrome) {
    return <>{children}</>;
  }

  return (
    <>
      <Header />
      {children}
      <Footer />
    </>
  );
}
