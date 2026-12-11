'use client';

/**
 * Buyer account navigation. Client Component so the active route is highlighted;
 * the pages themselves stay Server Components.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const NAV: { href: string; label: string; icon: ReactNode; exact?: boolean }[] = [
  {
    href: '/account',
    label: 'Overview',
    exact: true,
    icon: (
      <path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" />
    ),
  },
  {
    href: '/orders',
    label: 'My Orders',
    icon: (
      <path d="M6 2h12l2 4v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6Zm0 5h12M9 12h6M9 16h6" />
    ),
  },
  {
    href: '/account/addresses',
    label: 'Addresses',
    icon: (
      <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
    ),
  },
  {
    href: '/account/blog',
    label: 'My Blog',
    icon: (
      <path d="M4 4h16v16H4Zm4 4h8M8 12h8M8 16h5" />
    ),
  },
  {
    href: '/account/profile',
    label: 'Profile',
    icon: (
      <path d="M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
    ),
  },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BuyerSidebar({ openOrders = 0 }: { openOrders?: number }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="My account"
      className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
    >
      {NAV.map((item) => {
        const active = isActive(pathname, item.href, item.exact);
        const showBadge = item.href === '/orders' && openOrders > 0;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? 'bg-brand-600 text-white'
                : 'text-ink-soft hover:bg-brand-50 hover:text-brand-800'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4 shrink-0"
              aria-hidden
            >
              {item.icon}
            </svg>
            {item.label}
            {showBadge && (
              <span
                className={`ml-auto grid h-5 min-w-[1.25rem] place-items-center rounded-full px-1 text-[10px] font-bold leading-none ${
                  active ? 'bg-white text-brand-700' : 'bg-gold-500 text-white'
                }`}
                aria-label={`${openOrders} order${openOrders === 1 ? '' : 's'} in progress`}
              >
                {openOrders > 99 ? '99+' : openOrders}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
