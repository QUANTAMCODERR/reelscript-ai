import { NextResponse } from "next/server";
import {
  mkdtemp,
  writeFile,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  extractLosslessAudio,
  checkAudioEngine,
} from "@/lib/audio-service";

import {
  transcribeAudioChunks,
} from "@/lib/chunk-transcription-service";

import {
  mergeChunkTranscripts,
  type MergedTranscriptionResult,
} from "@/lib/transcript-merge-service";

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

// Standard error response

function errorResponse(
  error: string,
  status: number
) {
  return NextResponse.json(
    {
      success: false,
      error,
    },
    { status }
  );
}

export async function POST(request: Request) {
  const startTime = Date.now();

  // Local development only

  if (process.env.NODE_ENV !== "development") {
    return errorResponse(
      "File transcription is currently available in development mode only.",
      403
    );
  }

  // Validate Groq configuration

  if (!process.env.GROQ_API_KEY?.trim()) {
    return errorResponse(
      "Groq API key is not configured.",
      503
    );
  }

  // Validate request size

  const contentLength = Number(
    request.headers.get("content-length") || 0
  );

  if (contentLength > MAX_FILE_SIZE + 1024 * 1024) {
    return errorResponse(
      "Upload exceeds the maximum request size.",
      413
    );
  }

  // Parse multipart request

  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return errorResponse(
      "Invalid multipart request.",
      400
    );
  }

  // Extract request parameters

  const file = formData.get("file");

  const language =
    formData.get("language") ?? "auto";

  const model =
    formData.get("model") ??
    "whisper-large-v3-turbo";

  const permissionConfirmed =
    formData.get("permissionConfirmed");

  // Validate uploaded file

  if (!(file instanceof File)) {
    return errorResponse(
      "Please upload a video or audio file.",
      400
    );
  }

  // Validate permission

  if (permissionConfirmed !== "true") {
    return errorResponse(
      "Confirm that you have permission to transcribe this media.",
      400
    );
  }

  // Validate file size

  if (file.size === 0) {
    return errorResponse(
      "Uploaded file is empty.",
      400
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    return errorResponse(
      "File size must not exceed 25 MB.",
      413
    );
  }

  // Validate file extension

  const extension = file.name
    .split(".")
    .pop()
    ?.toLowerCase();

  if (
    !extension ||
    !SUPPORTED_EXTENSIONS.includes(extension)
  ) {
    return errorResponse(
      "Unsupported media file format.",
      400
    );
  }

  // Validate language

  if (
    language !== "auto" &&
    language !== "en" &&
    language !== "hi" &&
    language !== "mr"
  ) {
    return errorResponse(
      "Unsupported transcription language.",
      400
    );
  }

  // Validate model

  if (
    model !== "whisper-large-v3" &&
    model !== "whisper-large-v3-turbo"
  ) {
    return errorResponse(
      "Unsupported transcription model.",
      400
    );
  }

  // Check audio processing engine

  try {
    await checkAudioEngine();
  } catch {
    return errorResponse(
      "FFmpeg is unavailable.",
      503
    );
  }

  // Create temporary directory

  let directory: string;

  try {
    directory = await mkdtemp(
      join(tmpdir(), "reelscript-upload-")
    );
  } catch {
    return errorResponse(
      "Unable to prepare temporary storage.",
      500
    );
  }

  const inputFilePath = join(
    directory,
    `media.${extension}`
  );

  let result: MergedTranscriptionResult | null =
    null;

  let audioSizeBytes = 0;

  let audioProcessingTimeMs = 0;

  let filePreparationTimeMs = 0;

  let chunkDuration = 0;

  let chunkOverlap = 0;

  let errorMessage = "";

  let errorStatus = 500;

  let cleanupFailed = false;

  let stage:
    | "preparing"
    | "audio"
    | "transcription"
    | "merging" = "preparing";

  try {
    // STEP 1: Save uploaded file

    const preparationStartTime = Date.now();

    const fileBuffer = Buffer.from(
      await file.arrayBuffer()
    );

    await writeFile(
      inputFilePath,
      fileBuffer
    );

    filePreparationTimeMs =
      Date.now() - preparationStartTime;

    // STEP 2: Extract lossless FLAC audio

    stage = "audio";

    const audioStartTime = Date.now();

    const audio = await extractLosslessAudio(
      inputFilePath
    );

    audioProcessingTimeMs =
      Date.now() - audioStartTime;

    audioSizeBytes = audio.fileSize;

    // STEP 3: Chunk-based transcription

    stage = "transcription";

    const chunkResult =
      await transcribeAudioChunks(
        audio.filePath,
        {
          language,
          model,
        }
      );

    chunkDuration =
      chunkResult.chunkDuration;

    chunkOverlap =
      chunkResult.overlap;

    // STEP 4: Merge all transcription chunks

    stage = "merging";

    result = mergeChunkTranscripts(
      chunkResult
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown processing error.";

    console.error(
      "Upload transcription error:",
      message
    );

    // File preparation errors

    if (stage === "preparing") {
      errorStatus = 500;

      errorMessage =
        "Unable to prepare uploaded file.";
    }

    // Audio extraction errors

    else if (stage === "audio") {
      errorStatus = 422;

      errorMessage =
        "Unable to extract lossless audio.";
    }

    // Duration validation

    else if (
      message.includes("15-minute limit")
    ) {
      errorStatus = 422;

      errorMessage =
        "Media duration must not exceed 15 minutes.";
    }

    // Rate limit errors

    else if (
      message.includes("rate limit")
    ) {
      errorStatus = 429;

      errorMessage =
        "Groq rate limit exceeded. Try again later.";
    }

    // Timeout errors

    else if (
      message.includes("timed out")
    ) {
      errorStatus = 504;

      errorMessage =
        "Transcription request timed out.";
    }

    // Groq configuration errors

    else if (
      message.includes("API key")
    ) {
      errorStatus = 503;

      errorMessage =
        "Groq API configuration error.";
    }

    // Transcript merging errors

    else if (stage === "merging") {
      errorStatus = 500;

      errorMessage =
        "Unable to merge transcription results.";
    }

    // Remaining processing errors

    else {
      errorStatus = 502;

      errorMessage =
        "Unable to generate chunk-based transcript.";
    }
  } finally {
    // STEP 5: Remove temporary files

    try {
      await rm(directory, {
        recursive: true,
        force: true,
      });
    } catch {
      cleanupFailed = true;

      console.error(
        "Temporary upload cleanup failed."
      );
    }
  }

  // Validate cleanup

  if (cleanupFailed) {
    return errorResponse(
      "Temporary media cleanup failed.",
      500
    );
  }

  // Validate generated transcript

  if (!result) {
    return errorResponse(
      errorMessage || "Transcription failed.",
      errorStatus
    );
  }

  // STEP 6: Return complete response

  return NextResponse.json(
    {
      success: true,

      message:
        "File transcribed successfully using chunk-based processing.",

      data: {
        transcript: result.text,

        language: result.language,

        duration: result.duration,

        model: result.model,

        segments: result.segments,

        wordCount: result.text.trim()
          ? result.text.trim().split(/\s+/).length
          : 0,

        characterCount: result.text.length,

        // Audio configuration

        audio: {
          format: "flac",

          sampleRate: 16000,

          channels: 1,

          bitDepth: 16,

          lossless: true,

          fileSizeBytes: audioSizeBytes,
        },

        // Chunking information

        chunking: {
          enabled: true,

          totalChunks:
            result.quality.totalChunks,

          chunkDurationSeconds:
            chunkDuration,

          overlapSeconds:
            chunkOverlap,
        },

        // Transcript quality analysis

        quality: {
          timestampCoveragePercent:
            result.quality.timestampCoveragePercent,

          duplicateWordsRemoved:
            result.quality.duplicateWordsRemoved,

          missingDuration:
            result.quality.missingDuration,

          gaps:
            result.quality.gaps,

          warnings:
            result.quality.warnings,
        },

        // Performance information

        performance: {
          originalFileSizeBytes:
            file.size,

          audioSizeBytes,

          filePreparationTimeMs,

          audioProcessingTimeMs,

          chunkingTimeMs:
            result.chunkingTimeMs,

          transcriptionTimeMs:
            result.transcriptionTimeMs,

          totalProcessingTimeMs:
            Date.now() - startTime,
        },

        cleanedUp: true,
      },
    },
    { status: 200 }
  );
}