"use client";

import { useState } from "react";
import {
  Video,
  Link2,
  ClipboardPaste,
  X,
  CircleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ReelInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function ReelInput({ value, onChange }: ReelInputProps) {
  const [error, setError] = useState("");

  const isValidReelUrl = (url: string) => {
    return /^https:\/\/(?:www\.)?instagram\.com\/reels?\/[A-Za-z0-9_-]+\/?(?:\?[^#\s]*)?$/i.test(
      url.trim()
    );
  };

  const handleChange = (url: string) => {
    onChange(url);

    if (!url.trim() || isValidReelUrl(url)) {
      setError("");
    } else {
      setError("Please enter a valid Instagram Reel URL.");
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      handleChange(text.trim());
    } catch {
      setError("Clipboard access denied. Paste the URL manually.");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Video className="size-5" />

        <label
          htmlFor="reel-url"
          className="text-sm font-medium"
        >
          Instagram Reel URL
        </label>
      </div>

      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Link2 className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />

          <Input
            id="reel-url"
            type="url"
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            placeholder="https://www.instagram.com/reel/..."
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "reel-error" : undefined}
            className="h-12 pl-11 pr-10"
          />

          {value && (
            <button
              type="button"
              aria-label="Clear URL"
              onClick={() => handleChange("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handlePaste}
          className="h-12 cursor-pointer gap-2 bg-black text-white hover:bg-zinc-800 hover:text-white dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          <ClipboardPaste className="size-4" />
          <span className="hidden sm:inline">Paste</span>
        </Button>
      </div>

      {error && (
        <div
          id="reel-error"
          role="alert"
          className="flex items-center gap-2 text-sm text-red-500"
        >
          <CircleAlert className="size-4 shrink-0" />
          {error}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Enter an Instagram Reel link that you have permission to process.
      </p>
    </div>
  );
}