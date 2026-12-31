import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { AudioLines, CheckCircle2 } from "lucide-react";

export default function Home() {
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-background p-6">
      <div className="absolute right-6 top-6">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <AudioLines className="h-8 w-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">
            ReelScript AI
          </h1>

          <p className="text-sm text-muted-foreground">
            Your lightweight AI transcription workspace.
          </p>
        </div>

        <Button className="w-full">
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Setup Successful
        </Button>
      </div>
    </main>
  );
}