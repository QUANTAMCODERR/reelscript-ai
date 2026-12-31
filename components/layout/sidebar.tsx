"use client";

import { useState } from "react";
import {
  AudioLines,
  History,
  Settings,
  Plus,
  Menu,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export type SidebarView = "transcript" | "history" | "settings";

interface SidebarProps {
  activeView: SidebarView;
  onViewChange: (view: SidebarView) => void;
}

const menuItems = [
  {
    id: "transcript",
    label: "New Transcript",
    icon: Plus,
  },
  {
    id: "history",
    label: "History",
    icon: History,
  },
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
  },
] as const;

export function SidebarContent({
  activeView,
  onViewChange,
}: SidebarProps) {
  return (
    <div className="flex h-full flex-col p-4">
      <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Workspace
      </p>

      <nav className="space-y-1">
        {menuItems.map((item) => (
          <Button
            key={item.id}
            variant="ghost"
            aria-current={activeView === item.id ? "page" : undefined}
            onClick={() => onViewChange(item.id)}
            className={`h-11 w-full cursor-pointer justify-start gap-3 ${
              activeView === item.id
                ? "bg-black text-white hover:bg-zinc-800 hover:text-white dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <item.icon className="size-4" />
            {item.label}
          </Button>
        ))}
      </nav>

      <div className="mt-auto border-t pt-4">
        <div className="flex items-center gap-3 px-3">
          <AudioLines className="size-5 text-muted-foreground" />

          <div>
            <p className="text-sm font-medium">ReelScript AI</p>
            <p className="text-xs text-muted-foreground">
              Personal Workspace
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 border-r bg-background md:block">
      <SidebarContent {...props} />
    </aside>
  );
}

export function MobileSidebar(props: SidebarProps) {
  const [open, setOpen] = useState(false);

  const handleViewChange = (view: SidebarView) => {
    props.onViewChange(view);
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="cursor-pointer md:hidden"
          aria-label="Open navigation"
        >
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>

      <SheetContent
        side="left"
        className="w-64 p-0"
        aria-describedby={undefined}
      >
        <SheetHeader className="border-b p-4">
          <SheetTitle>ReelScript AI</SheetTitle>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <SidebarContent
            activeView={props.activeView}
            onViewChange={handleViewChange}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}