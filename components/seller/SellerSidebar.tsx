'use client';

/**
 * Seller dashboard navigation. Client Component so it can highlight the active
 * route; the pages themselves stay Server Components.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV = [
  { href: '/seller/dashboard', label: 'Dashboard' },
  { href: '/seller/dashboard/products', label: 'My Products' },
  { href: '/seller/dashboard/products/new', label: 'Add Product' },
  { href: '/seller/dashboard/orders', label: 'Orders' },
  { href: '/seller/dashboard/settings', label: 'Store Settings' },
  { href: '/seller/dashboard/payouts', label: 'Payouts' },
];

function isActive(pathname: string, href: string) {
  if (href === '/seller/dashboard') return pathname === href;
  // "products/new" must not also light up "products".
  if (href === '/seller/dashboard/products') {
    return pathname === href || (pathname.startsWith(`${href}/`) && !pathname.endsWith('/new'));
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SellerSidebar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Seller dashboard"
      className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
    >
      {NAV.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? 'bg-brand-600 text-white'
                : 'text-ink-soft hover:bg-brand-50 hover:text-brand-800'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
