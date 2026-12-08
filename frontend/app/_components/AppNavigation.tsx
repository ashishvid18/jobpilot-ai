"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigationItems = [
  { href: "/", label: "Chat" },
  { href: "/jobs", label: "Find Jobs" },
  { href: "/saved-jobs", label: "Saved Jobs" },
  { href: "/applications", label: "Application Tracker" },
  { href: "/resumes", label: "Resumes" },
];

export default function AppNavigation() {
  const pathname = usePathname();

  if (pathname === "/auth") return null;

  return (
    <nav
      aria-label="Main navigation"
      className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 px-4 py-3 backdrop-blur md:px-6"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-sm font-bold text-blue-400">
          JobPilot AI
        </Link>
        <div className="flex flex-wrap gap-2">
          {navigationItems.map(({ href, label }) => {
            const isActive =
              href === "/"
                ? pathname === "/"
                : pathname === href || pathname.startsWith(`${href}/`);

            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
                  isActive
                    ? "bg-blue-500/15 text-blue-300"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
