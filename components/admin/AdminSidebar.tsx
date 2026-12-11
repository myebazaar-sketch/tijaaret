'use client';

/** Admin navigation. Client Component only to highlight the active route. */

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/sellers', label: 'Seller Approvals' },
  { href: '/admin/products', label: 'Product Approvals' },
  { href: '/admin/reviews', label: 'Review Approvals' },
  { href: '/admin/blog', label: 'Blog Approvals' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/categories', label: 'Categories' },
  { href: '/admin/banners', label: 'Banners' },
  { href: '/admin/payouts', label: 'Payouts' },
];

function isActive(pathname: string, href: string) {
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin"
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
                : 'text-stone-300 hover:bg-stone-800 hover:text-white'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
