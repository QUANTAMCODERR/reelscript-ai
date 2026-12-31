"use client";

import { useRef, useState } from "react";
import {
  UploadCloud,
  FileVideo,
  X,
  CircleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";

interface FileUploadProps {
  file: File | null;
  onChange: (file: File | null) => void;
}

const MAX_FILE_SIZE = 25 * 1024 * 1024;

const SUPPORTED_EXTENSIONS = [
  "mp4",
  "mp3",
  "wav",
  "webm",
  "m4a",
  "mpeg",
  "mpga",
  "flac",
  "ogg",
];

export function FileUpload({ file, onChange }: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");

  const handleFile = (selectedFile: File) => {
    setError("");

    const extension = selectedFile.name
      .split(".")
      .pop()
      ?.toLowerCase();

    if (!extension || !SUPPORTED_EXTENSIONS.includes(extension)) {
      setError("Unsupported file format. Select a valid video or audio file.");
      return;
    }

    if (selectedFile.size === 0) {
      setError("The selected file is empty.");
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError("File size must not exceed 25 MB.");
      return;
    }

    onChange(selectedFile);
  };

  const handleRemove = () => {
    onChange(null);
    setError("");

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-3">
      <label
        htmlFor="media-upload"
        className="text-sm font-medium"
      >
        Upload Video or Audio
      </label>

      <input
        ref={inputRef}
        id="media-upload"
        type="file"
        accept=".mp4,.mp3,.wav,.webm,.m4a,.mpeg,.mpga,.flac,.ogg"
        className="hidden"
        onChange={(e) => {
          const selectedFile = e.target.files?.[0];

          if (selectedFile) {
            handleFile(selectedFile);
          }

          e.target.value = "";
        }}
      />

      {!file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);

            const droppedFile = e.dataTransfer.files[0];

            if (droppedFile) {
              handleFile(droppedFile);
            }
          }}
          className={`flex flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            isDragging
              ? "border-foreground bg-muted"
              : "border-border hover:border-muted-foreground"
          }`}
        >
          <div className="flex size-14 items-center justify-center rounded-xl bg-muted">
            <UploadCloud className="size-7 text-muted-foreground" />
          </div>

          <div className="space-y-1">
            <p className="font-medium">
              Drag and drop your file here
            </p>

            <p className="text-sm text-muted-foreground">
              MP4, MP3, WAV and other supported formats
            </p>
          </div>

          <Button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="cursor-pointer bg-black text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
          >
            Browse Files
          </Button>

          <p className="text-xs text-muted-foreground">
            Maximum file size: 25 MB
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border p-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted">
            <FileVideo className="size-6" />
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {file.name}
            </p>

            <p className="text-xs text-muted-foreground">
              {formatFileSize(file.size)}
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleRemove}
            aria-label="Remove file"
            className="cursor-pointer text-muted-foreground hover:text-red-500"
          >
            <X className="size-5" />
          </Button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 text-sm text-red-500"
        >
          <CircleAlert className="size-4 shrink-0" />
          {error}
        </div>
      )}
    </div>
  );
}