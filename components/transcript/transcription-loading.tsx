import { AudioLines } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

export type ProcessingStage =
  | "preparing"
  | "retrieving"
  | "transcribing"
  | "finalizing";

interface TranscriptionLoadingProps {
  stage: ProcessingStage;
}

const stageContent: Record<
  ProcessingStage,
  {
    title: string;
    description: string;
  }
> = {
  preparing: {
    title: "Preparing media",
    description: "Validating and preparing your media file.",
  },
  retrieving: {
    title: "Retrieving reel",
    description: "Retrieving media from the Instagram Reel URL.",
  },
  transcribing: {
    title: "Transcribing audio",
    description: "The AI model is converting speech into text.",
  },
  finalizing: {
    title: "Finalizing transcript",
    description: "Preparing your transcript.",
  },
};

export function TranscriptionLoading({
  stage,
}: TranscriptionLoadingProps) {
  const currentStage = stageContent[stage];

  return (
    <Card className="gap-0 rounded-2xl border border-zinc-300 bg-white py-0 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">

      <CardContent className="space-y-5 p-4 sm:p-6">

        {/* Header */}
        <div className="flex items-center gap-2">
          <AudioLines className="size-5" />

          <h2 className="text-base font-semibold">
            Processing Transcript
          </h2>
        </div>

        <Separator />

        {/* Current processing stage */}
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-8 text-center dark:border-zinc-700 dark:bg-zinc-950"
        >

          <div className="flex size-16 items-center justify-center rounded-2xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
            <AudioLines className="size-8 animate-pulse motion-reduce:animate-none" />
          </div>

          <div className="space-y-2">
            <h3 className="text-lg font-semibold">
              {currentStage.title}
            </h3>

            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {currentStage.description}
            </p>
          </div>

          {/* Indeterminate loading animation */}
          <div
            aria-hidden="true"
            className="flex items-center gap-1.5"
          >
            {[0, 1, 2].map((item) => (
              <span
                key={item}
                style={{
                  animationDelay: `${item * 150}ms`,
                }}
                className="size-2 animate-bounce rounded-full bg-black motion-reduce:animate-none dark:bg-white"
              />
            ))}
          </div>

        </div>

        {/* Transcript skeleton */}
        <div aria-hidden="true" className="space-y-3">
          <Skeleton className="h-4 w-full motion-reduce:animate-none" />
          <Skeleton className="h-4 w-11/12 motion-reduce:animate-none" />
          <Skeleton className="h-4 w-full motion-reduce:animate-none" />
          <Skeleton className="h-4 w-3/4 motion-reduce:animate-none" />
          <Skeleton className="h-4 w-5/6 motion-reduce:animate-none" />
        </div>

        <Separator />

        <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
          Processing time depends on media duration and selected AI model.
        </p>

      </CardContent>
    </Card>
  );
}