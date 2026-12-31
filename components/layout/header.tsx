import type { ReactNode } from "react";
import { AudioLines } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/shared/theme-toggle";

interface HeaderProps {
  mobileNavigation?: ReactNode;
}

export function Header({ mobileNavigation }: HeaderProps) {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          {mobileNavigation}

          <Link href="/" className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-black text-white dark:bg-white dark:text-black">
              <AudioLines className="size-6" />
            </div>

            <span className="text-xl font-bold tracking-tight">
              ReelScript
              <span className="text-muted-foreground"> AI</span>
            </span>
          </Link>
        </div>

        <ThemeToggle />
      </div>
    </header>
  );
}