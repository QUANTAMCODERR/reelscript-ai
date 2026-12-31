"use client";

import { useState } from "react";
import {
  FileText,
  Copy,
  Download,
  Trash2,
  Check,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

interface TranscriptEditorProps {
  transcript: string;
  onChange: (transcript: string) => void;
}

export function TranscriptEditor({
  transcript,
  onChange,
}: TranscriptEditorProps) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const hasTranscript = transcript.trim().length > 0;

  const wordCount = hasTranscript
    ? transcript.trim().split(/\s+/).length
    : 0;

  const characterCount = transcript.length;

  const handleCopy = async () => {
    if (!hasTranscript) return;

    try {
      await navigator.clipboard.writeText(transcript);
      setCopied(true);
      setError("");

      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setError("Unable to copy transcript.");
    }
  };

  const handleDownload = () => {
    if (!hasTranscript) return;

    const blob = new Blob([transcript], {
      type: "text/plain;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = `reelscript-${Date.now()}.txt`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleClear = () => {
    onChange("");
    setCopied(false);
    setError("");
  };

  return (
    <Card className="gap-0 rounded-2xl border border-zinc-300 bg-white py-0 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">

      <CardContent className="space-y-4 p-4 sm:p-6">

        {/* Editor header */}
        <div className="flex flex-wrap items-center justify-between gap-3">

          <div className="flex items-center gap-2">
            <FileText className="size-5" />

            <h2 className="text-base font-semibold">
              Transcript
            </h2>
          </div>

          {/* Editor actions */}
          <div className="flex items-center gap-2">

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasTranscript}
              onClick={handleCopy}
              className="cursor-pointer"
              aria-label="Copy transcript"
            >
              {copied ? (
                <Check className="size-4 text-green-500" />
              ) : (
                <Copy className="size-4" />
              )}

              <span className="hidden sm:inline">
                {copied ? "Copied" : "Copy"}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasTranscript}
              onClick={handleDownload}
              className="cursor-pointer"
              aria-label="Download transcript"
            >
              <Download className="size-4" />

              <span className="hidden sm:inline">
                Download
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasTranscript}
              onClick={handleClear}
              aria-label="Clear transcript"
              className="cursor-pointer text-red-500 hover:text-red-600"
            >
              <Trash2 className="size-4" />
            </Button>

          </div>
        </div>

        <Separator />

        {/* Transcript workspace */}
        {!hasTranscript && transcript.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center dark:border-zinc-700 dark:bg-zinc-950">

            <div className="flex size-14 items-center justify-center rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
              <FileText className="size-7 text-zinc-500" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-semibold">
                No transcript yet
              </p>

              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Your generated transcript will appear here.
              </p>
            </div>

          </div>
        ) : (
          <Textarea
            value={transcript}
            onChange={(e) => {
              onChange(e.target.value);
              setCopied(false);
              setError("");
            }}
            aria-label="Edit transcript"
            placeholder="Your transcript..."
            className="min-h-72 resize-y rounded-xl border-zinc-300 bg-zinc-50 p-4 text-sm leading-7 dark:border-zinc-700 dark:bg-zinc-950"
          />
        )}

        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}

        <Separator />

        {/* Transcript statistics */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">

          <div className="flex items-center gap-4">
            <span>{wordCount} words</span>
            <span>{characterCount} characters</span>
          </div>

          {hasTranscript && (
            <span>Editable transcript</span>
          )}

        </div>

      </CardContent>
    </Card>
  );
}