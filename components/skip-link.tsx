"use client";

interface SkipLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
}

export function SkipLink({ href, children, className = "focus:fixed" }: SkipLinkProps) {
  return (
    <a
      href={href}
      onClick={(event) => {
        const target = document.querySelector<HTMLElement>(href);
        if (!target) return;
        event.preventDefault();
        target.focus();
      }}
      className={`sr-only focus:not-sr-only focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-medium focus:text-gray-900 focus:shadow ${className}`}
    >
      {children}
    </a>
  );
}
