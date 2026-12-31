"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type TranscriptionLanguage =
  | "auto"
  | "en"
  | "hi"
  | "mr";

export type TranscriptionModel =
  | "whisper-large-v3-turbo"
  | "whisper-large-v3";

interface TranscriptionOptionsProps {
  language: TranscriptionLanguage;
  model: TranscriptionModel;
  onLanguageChange: (language: TranscriptionLanguage) => void;
  onModelChange: (model: TranscriptionModel) => void;
}

export function TranscriptionOptions({
  language,
  model,
  onLanguageChange,
  onModelChange,
}: TranscriptionOptionsProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold">
        Transcription Options
      </h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

        {/* Language Selector */}
        <div className="space-y-2">
          <label
            htmlFor="transcription-language"
            className="text-sm font-medium"
          >
            Language
          </label>

          <Select
            value={language}
            onValueChange={(value) =>
              onLanguageChange(value as TranscriptionLanguage)
            }
          >
            <SelectTrigger
              id="transcription-language"
              className="h-12 w-full cursor-pointer rounded-lg border-zinc-300 bg-white text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            >
              <SelectValue placeholder="Select language" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="auto">
                Auto Detect
              </SelectItem>

              <SelectItem value="en">
                English
              </SelectItem>

              <SelectItem value="hi">
                Hindi
              </SelectItem>

              <SelectItem value="mr">
                Marathi
              </SelectItem>
            </SelectContent>
          </Select>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Select the spoken language for transcription.
          </p>
        </div>

        {/* Model Selector */}
        <div className="space-y-2">
          <label
            htmlFor="transcription-model"
            className="text-sm font-medium"
          >
            AI Model
          </label>

          <Select
            value={model}
            onValueChange={(value) =>
              onModelChange(value as TranscriptionModel)
            }
          >
            <SelectTrigger
              id="transcription-model"
              className="h-12 w-full cursor-pointer rounded-lg border-zinc-300 bg-white text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            >
              <SelectValue placeholder="Select AI model" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="whisper-large-v3-turbo">
                Whisper V3 Turbo
              </SelectItem>

              <SelectItem value="whisper-large-v3">
                Whisper V3
              </SelectItem>
            </SelectContent>
          </Select>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {model === "whisper-large-v3-turbo"
              ? "Optimized for faster transcription."
              : "Optimized for improved transcription accuracy."}
          </p>
        </div>

      </div>
    </div>
  );
}