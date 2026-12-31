import { NextResponse } from "next/server";
import {
  checkMediaEngine,
  downloadReelMedia,
  type RetrievedMedia,
} from "@/lib/media-service";

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      {
        success: false,
        error: "Media testing endpoint is disabled in production.",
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

  let engineVersion: string;

  try {
    engineVersion = await checkMediaEngine();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Media engine is unavailable.",
      },
      { status: 503 }
    );
  }

  let media: RetrievedMedia;

  try {
    media = await downloadReelMedia(reelUrl);
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Reel media. Try uploading the file directly.",
      },
      { status: 502 }
    );
  }

  try {
    const fileSize = media.fileSize;

    await media.cleanup();

    return NextResponse.json(
      {
        success: true,
        message: "Reel media retrieved successfully.",
        data: {
          engine: "yt-dlp",
          engineVersion,
          format: "mp4",
          fileSizeBytes: fileSize,
          fileSizeMB: Number(
            (fileSize / (1024 * 1024)).toFixed(2)
          ),
          processingTimeMs: Date.now() - startTime,
          cleanedUp: true,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Temporary media cleanup failed.",
      },
      { status: 500 }
    );
  }
}