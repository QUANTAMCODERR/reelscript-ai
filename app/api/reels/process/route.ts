import { NextResponse } from "next/server";

import {
  checkMediaEngine,
  downloadReelMedia,
  type RetrievedMedia,
} from "@/lib/media-service";

import {
  checkAudioEngine,
  extractAudio,
  type ExtractedAudio,
} from "@/lib/audio-service";

export async function POST(request: Request) {
  // Development-only testing endpoint
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      {
        success: false,
        error: "Media processing test is disabled in production.",
      },
      { status: 403 }
    );
  }

  const startTime = Date.now();

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid JSON request.",
      },
      { status: 400 }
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
    return NextResponse.json(
      {
        success: false,
        error: "Instagram Reel URL is required.",
      },
      { status: 400 }
    );
  }

  // Verify media processing permission
  if (
    !("permissionConfirmed" in body) ||
    body.permissionConfirmed !== true
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "Confirm that you have permission to process this media.",
      },
      { status: 400 }
    );
  }

  const reelUrl = body.url.trim();

  const isValidUrl =
    reelUrl.length <= 2048 &&
    /^https:\/\/(?:www\.)?instagram\.com\/reels?\/[A-Za-z0-9_-]+\/?(?:\?[^#\s]*)?$/i.test(
      reelUrl
    );

  if (!isValidUrl) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid Instagram Reel URL.",
      },
      { status: 400 }
    );
  }

  // Check both media engines
  try {
    await Promise.all([
      checkMediaEngine(),
      checkAudioEngine(),
    ]);
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Media processing engines are unavailable.",
      },
      { status: 503 }
    );
  }

  // Download Reel media
  let media: RetrievedMedia;

  const downloadStartTime = Date.now();

  try {
    media = await downloadReelMedia(reelUrl);
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Reel media.",
      },
      { status: 502 }
    );
  }

  const downloadTimeMs = Date.now() - downloadStartTime;

  // Extract compressed audio
  let audio: ExtractedAudio | undefined;

  const audioStartTime = Date.now();

  try {
    audio = await extractAudio(media.filePath);
  } catch (error) {
    console.error("Audio processing failed:", error);
  }

  const audioProcessingTimeMs = Date.now() - audioStartTime;

  // Clean the entire temporary directory
  try {
    await media.cleanup();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Temporary file cleanup failed.",
      },
      { status: 500 }
    );
  }

  // Handle audio extraction failure
  if (!audio) {
    return NextResponse.json(
      {
        success: false,
        error: "Unable to extract audio from Reel media.",
      },
      { status: 422 }
    );
  }

  const sizeReductionPercent = Number(
    (
      (1 - audio.fileSize / media.fileSize) *
      100
    ).toFixed(2)
  );

  // Return processing statistics
  return NextResponse.json(
    {
      success: true,
      message: "Reel media processed successfully.",
      data: {
        video: {
          format: "mp4",
          fileSizeBytes: media.fileSize,
          fileSizeMB: Number(
            (media.fileSize / (1024 * 1024)).toFixed(3)
          ),
          downloadTimeMs,
        },

        audio: {
          format: audio.format,
          fileSizeBytes: audio.fileSize,
          fileSizeMB: Number(
            (audio.fileSize / (1024 * 1024)).toFixed(3)
          ),
          sampleRate: audio.sampleRate,
          channels: audio.channels,
          bitrateKbps: audio.bitrate,
          processingTimeMs: audioProcessingTimeMs,
        },

        optimization: {
          sizeReductionPercent,
        },

        totalProcessingTimeMs: Date.now() - startTime,

        cleanedUp: true,
      },
    },
    { status: 200 }
  );
}