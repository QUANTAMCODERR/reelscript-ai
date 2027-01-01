import { NextResponse } from "next/server";

import {
  downloadReelMedia,
  checkMediaEngine,
  type RetrievedMedia,
} from "@/lib/media-service";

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
      "Reel transcription is currently available in development mode only.",
      403
    );
  }

  // Validate Groq API configuration

  if (!process.env.GROQ_API_KEY?.trim()) {
    return errorResponse(
      "Groq API key is not configured.",
      503
    );
  }

  // Parse JSON request

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return errorResponse(
      "Invalid JSON request.",
      400
    );
  }

  // Validate request body

  if (
    typeof body !== "object" ||
    body === null ||
    !("url" in body) ||
    typeof body.url !== "string" ||
    !body.url.trim()
  ) {
    return errorResponse(
      "Instagram Reel URL is required.",
      400
    );
  }

  // Validate permission confirmation

  if (
    !("permissionConfirmed" in body) ||
    body.permissionConfirmed !== true
  ) {
    return errorResponse(
      "Confirm that you have permission to transcribe this media.",
      400
    );
  }

  const reelUrl =
    body.url.trim();

  const language =
    "language" in body
      ? body.language
      : "auto";

  const model =
    "model" in body
      ? body.model
      : "whisper-large-v3-turbo";

  // Validate Instagram Reel URL

  const urlMatch =
    /^https:\/\/(?:www\.)?instagram\.com\/reels?\/([A-Za-z0-9_-]+)\/?(?:\?[^#\s]*)?$/i.exec(
      reelUrl
    );

  if (
    reelUrl.length > 2048 ||
    !urlMatch
  ) {
    return errorResponse(
      "Invalid Instagram Reel URL.",
      400
    );
  }

  // Normalize URL and remove tracking parameters

  const normalizedUrl =
    `https://www.instagram.com/reel/${urlMatch[1]}/`;

  // Validate transcription language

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

  // Validate Whisper model

  if (
    model !== "whisper-large-v3" &&
    model !== "whisper-large-v3-turbo"
  ) {
    return errorResponse(
      "Unsupported transcription model.",
      400
    );
  }

  // Verify media processing engines

  try {
    await Promise.all([
      checkMediaEngine(),

      checkAudioEngine(),
    ]);
  } catch {
    return errorResponse(
      "Media processing engines are unavailable.",
      503
    );
  }

  // STEP 1: Download authorized Reel media

  let media: RetrievedMedia;

  const downloadStartTime =
    Date.now();

  try {
    media = await downloadReelMedia(
      normalizedUrl
    );
  } catch {
    return errorResponse(
      "Unable to retrieve Instagram Reel media.",
      502
    );
  }

  const downloadTimeMs =
    Date.now() - downloadStartTime;

  let result: MergedTranscriptionResult | null =
    null;

  let audioSizeBytes = 0;

  let audioProcessingTimeMs = 0;

  let chunkDuration = 0;

  let chunkOverlap = 0;

  let errorMessage = "";

  let errorStatus = 502;

  let cleanupFailed = false;

  let stage:
    | "audio"
    | "transcription"
    | "merging" = "audio";

  try {
    // STEP 2: Extract lossless FLAC audio

    const audioStartTime =
      Date.now();

    const audio =
      await extractLosslessAudio(
        media.filePath
      );

    audioProcessingTimeMs =
      Date.now() - audioStartTime;

    audioSizeBytes =
      audio.fileSize;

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

    // STEP 4: Hybrid transcript merging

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
      "Reel transcription pipeline error:",
      message
    );

    // Handle audio extraction errors

    if (stage === "audio") {
      errorStatus = 422;

      errorMessage =
        "Unable to extract lossless audio from Reel.";
    }

    // Handle duration limit

    else if (
      message.includes("15-minute limit")
    ) {
      errorStatus = 422;

      errorMessage =
        "Reel duration must not exceed 15 minutes.";
    }

    // Handle Groq rate limit

    else if (
      message.includes("rate limit")
    ) {
      errorStatus = 429;

      errorMessage =
        "Groq rate limit exceeded. Try again later.";
    }

    // Handle timeout

    else if (
      message.includes("timed out")
    ) {
      errorStatus = 504;

      errorMessage =
        "Transcription request timed out.";
    }

    // Handle API configuration errors

    else if (
      message.includes("API key")
    ) {
      errorStatus = 503;

      errorMessage =
        "Groq API configuration error.";
    }

    // Handle merging errors

    else if (stage === "merging") {
      errorStatus = 500;

      errorMessage =
        "Unable to merge transcription results.";
    }

    // Handle remaining errors

    else {
      errorStatus = 502;

      errorMessage =
        "Unable to generate Reel transcript.";
    }
  } finally {
    // STEP 5: Cleanup temporary media

    try {
      await media.cleanup();
    } catch {
      cleanupFailed = true;

      console.error(
        "Temporary media cleanup failed."
      );
    }
  }

  // Verify successful cleanup

  if (cleanupFailed) {
    return errorResponse(
      "Temporary media cleanup failed.",
      500
    );
  }

  // Verify transcription result

  if (!result) {
    return errorResponse(
      errorMessage || "Transcription failed.",
      errorStatus
    );
  }

  // STEP 6: Return structured transcript

  return NextResponse.json(
    {
      success: true,

      message:
        "Reel transcribed successfully using optimized processing.",

      data: {
        transcript:
          result.text,

        language:
          result.language,

        duration:
          result.duration,

        model:
          result.model,

        segments:
          result.segments,

        wordCount:
          result.text.trim()
            ? result.text.trim().split(/\s+/).length
            : 0,

        characterCount:
          result.text.length,

        // Audio metadata

        audio: {
          format: "flac",

          sampleRate: 16000,

          channels: 1,

          bitDepth: 16,

          lossless: true,

          fileSizeBytes:
            audioSizeBytes,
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

        // Quality information

        quality: {
          mergeStrategy:
            result.quality.mergeStrategy,

          wordBasedChunks:
            result.quality.wordBasedChunks,

          fallbackChunks:
            result.quality.fallbackChunks,

          duplicateWordsRemoved:
            result.quality.duplicateWordsRemoved,

          timestampCoveragePercent:
            result.quality.timestampCoveragePercent,

          missingDuration:
            result.quality.missingDuration,

          gaps:
            result.quality.gaps,

          warnings:
            result.quality.warnings,
        },

        // Performance information

        performance: {
          videoSizeBytes:
            media.fileSize,

          audioSizeBytes,

          downloadTimeMs,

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