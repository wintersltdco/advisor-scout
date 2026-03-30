"use client";

import { usePathname } from "next/navigation";

const links = [
  { href: "/search", label: "Search" },
  { href: "/leads", label: "Saved Leads" },
];

export function NavLinks() {
  const pathname = usePathname();

  return (
    <>
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <a
            key={link.href}
            href={link.href}
            className={`transition-colors ${
              active
                ? "text-foreground font-medium"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {link.label}
          </a>
        );
      })}
    </>
  );
}
