import { NextResponse } from "next/server";

import {
  correctTranscript,
} from "@/lib/transcript-correction-service";

const MAX_TRANSCRIPT_LENGTH = 6000;

const MAX_REQUEST_SIZE = 64 * 1024;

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
      "Transcript correction is currently available in development mode only.",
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

  if (contentLength > MAX_REQUEST_SIZE) {
    return errorResponse(
      "Request size exceeds the maximum limit.",
      413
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
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return errorResponse(
      "Invalid request body.",
      400
    );
  }

  const payload = body as Record<
    string,
    unknown
  >;

  const transcript =
    payload.transcript;

  const language =
    payload.language ?? "auto";

  // Validate transcript

  if (
    typeof transcript !== "string" ||
    !transcript.trim()
  ) {
    return errorResponse(
      "Transcript is required.",
      400
    );
  }

  if (
    transcript.length >
    MAX_TRANSCRIPT_LENGTH
  ) {
    return errorResponse(
      "Transcript must not exceed 6000 characters.",
      413
    );
  }

  // Validate language

  if (
    typeof language !== "string" ||
    !language.trim() ||
    language.length > 50
  ) {
    return errorResponse(
      "Invalid transcription language.",
      400
    );
  }

  try {
    // Generate corrected transcript

    const result = await correctTranscript(
      transcript,
      {
        language,
      }
    );

    // Calculate original word count

    const originalWordCount =
      result.originalText
        .trim()
        .split(/\s+/)
        .length;

    // Calculate corrected word count

    const correctedWordCount =
      result.correctedText
        .trim()
        .split(/\s+/)
        .length;

    // Return original and corrected versions

    return NextResponse.json(
      {
        success: true,

        message:
          result.warnings.length > 0
            ? "Correction validation failed. Original transcript preserved."
            : result.changed
              ? "Transcript corrected successfully."
              : "No transcript changes were required.",

        data: {
          originalTranscript:
            result.originalText,

          correctedTranscript:
            result.correctedText,

          changed:
            result.changed,

          language,

          model:
            result.model,

          statistics: {
            originalWordCount,

            correctedWordCount,

            originalCharacterCount:
              result.originalText.length,

            correctedCharacterCount:
              result.correctedText.length,
          },

          quality: {
            validationPassed:
              result.warnings.length === 0,

            warnings:
              result.warnings,
          },

          performance: {
            correctionTimeMs:
              result.processingTimeMs,

            totalProcessingTimeMs:
              Date.now() - startTime,
          },
        },
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown correction error.";

    console.error(
      "Transcript correction error:",
      message
    );

    if (message.includes("rate limit")) {
      return errorResponse(
        "Groq rate limit exceeded. Try again later.",
        429
      );
    }

    if (message.includes("timed out")) {
      return errorResponse(
        "Transcript correction timed out.",
        504
      );
    }

    if (message.includes("API key")) {
      return errorResponse(
        "Groq API configuration error.",
        503
      );
    }

    return errorResponse(
      "Unable to correct transcript.",
      502
    );
  }
}