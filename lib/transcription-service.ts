import { readFile, stat } from "node:fs/promises";
import { extname } from "node:path";

import {
  fetchGroqWithRateLimit,
  getRetryAfterMs,
  GroqRateLimitError,
} from "@/lib/groq-rate-limit";

const GROQ_API_URL =
  "https://api.groq.com/openai/v1/audio/transcriptions";

const MAX_AUDIO_SIZE = 25_000_000;

const TRANSCRIPTION_TIMEOUT = 120_000;

// Supported audio formats

const AUDIO_MIME_TYPES = {
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
} as const;

type AudioExtension =
  keyof typeof AUDIO_MIME_TYPES;

// Supported Whisper models

export type WhisperModel =
  | "whisper-large-v3"
  | "whisper-large-v3-turbo";

// Supported languages

export type TranscriptionLanguage =
  | "auto"
  | "en"
  | "hi"
  | "mr";

// Segment-level timestamps

export interface TranscriptSegment {
  id: number;
  start: number;
  end: number;
  text: string;
}

// Word-level timestamps

export interface TranscriptWord {
  word: string;
  start: number;
  end: number;
}

// Transcription result

export interface TranscriptionResult {
  text: string;

  language: string | null;

  duration: number | null;

  model: WhisperModel;

  segments: TranscriptSegment[];

  words?: TranscriptWord[];

  processingTimeMs: number;
}

// Transcription options

export interface TranscriptionOptions {
  language?: TranscriptionLanguage;

  model?: WhisperModel;

  includeWordTimestamps?: boolean;
}

// Groq API response

interface GroqResponse {
  text?: unknown;

  language?: unknown;

  duration?: unknown;

  segments?: unknown;

  words?: unknown;
}

// Detect audio file format

function getAudioFormat(
  audioFilePath: string
) {
  const extension = extname(
    audioFilePath
  ).toLowerCase();

  if (
    !Object.prototype.hasOwnProperty.call(
      AUDIO_MIME_TYPES,
      extension
    )
  ) {
    throw new Error(
      "Unsupported audio format."
    );
  }

  const supportedExtension =
    extension as AudioExtension;

  return {
    extension:
      supportedExtension,

    mimeType:
      AUDIO_MIME_TYPES[supportedExtension],

    filename:
      `speech${supportedExtension}`,
  };
}

// Normalize segment timestamps

function normalizeSegments(
  rawSegments: unknown
): TranscriptSegment[] {
  if (!Array.isArray(rawSegments)) {
    return [];
  }

  const segments: TranscriptSegment[] = [];

  for (const segment of rawSegments) {
    if (
      segment &&
      typeof segment.start === "number" &&
      Number.isFinite(segment.start) &&
      typeof segment.end === "number" &&
      Number.isFinite(segment.end) &&
      segment.start >= 0 &&
      segment.end >= segment.start &&
      typeof segment.text === "string" &&
      segment.text.trim().length > 0
    ) {
      segments.push({
        id: segments.length,

        start:
          segment.start,

        end:
          segment.end,

        text:
          segment.text.trim(),
      });
    }
  }

  return segments;
}

// Normalize word timestamps

function normalizeWords(
  rawWords: unknown
): TranscriptWord[] {
  if (!Array.isArray(rawWords)) {
    return [];
  }

  const words: TranscriptWord[] = [];

  for (const item of rawWords) {
    if (
      item &&
      typeof item.word === "string" &&
      item.word.trim().length > 0 &&
      typeof item.start === "number" &&
      Number.isFinite(item.start) &&
      typeof item.end === "number" &&
      Number.isFinite(item.end) &&
      item.start >= 0 &&
      item.end >= item.start
    ) {
      words.push({
        word:
          item.word.trim(),

        start:
          item.start,

        end:
          item.end,
      });
    }
  }

  // Preserve provider word order

  return words;
}

// Main transcription service

export async function transcribeAudio(
  audioFilePath: string,
  options: TranscriptionOptions = {}
): Promise<TranscriptionResult> {
  const startTime = Date.now();

  // Validate Groq API configuration

  const apiKey =
    process.env.GROQ_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      "Groq API key is not configured."
    );
  }

  const {
    language = "auto",

    model = "whisper-large-v3-turbo",

    includeWordTimestamps = false,
  } = options;

  // Validate Whisper model

  if (
    model !== "whisper-large-v3" &&
    model !== "whisper-large-v3-turbo"
  ) {
    throw new Error(
      "Unsupported transcription model."
    );
  }

  // Validate transcription language

  if (
    !["auto", "en", "hi", "mr"].includes(language)
  ) {
    throw new Error(
      "Unsupported transcription language."
    );
  }

  // Detect audio format

  const audioFormat =
    getAudioFormat(audioFilePath);

  // Validate audio file

  const fileStats = await stat(
    audioFilePath
  );

  if (
    !fileStats.isFile() ||
    fileStats.size === 0
  ) {
    throw new Error(
      "Audio file is empty or invalid."
    );
  }

  if (
    fileStats.size > MAX_AUDIO_SIZE
  ) {
    throw new Error(
      "Audio file exceeds the 25 MB limit."
    );
  }

  // Read audio file

  const audioBuffer =
    await readFile(audioFilePath);

  const audioBlob = new Blob(
    [new Uint8Array(audioBuffer)],

    {
      type: audioFormat.mimeType,
    }
  );

  // Build multipart request

  const createFormData = () => {
    const formData = new FormData();

    formData.append(
      "file",
      audioBlob,
      audioFormat.filename
    );

    formData.append(
      "model",
      model
    );

    formData.append(
      "response_format",
      "verbose_json"
    );

    formData.append(
      "temperature",
      "0"
    );

    // Segment-level timestamps

    formData.append(
      "timestamp_granularities[]",
      "segment"
    );

    // Optional word-level timestamps

    if (includeWordTimestamps) {
      formData.append(
        "timestamp_granularities[]",
        "word"
      );
    }

    // Automatic language detection

    if (language !== "auto") {
      formData.append(
        "language",
        language
      );
    }

    return formData;
  };

  let response: Response;

  // Send request through centralized rate limiter

  try {
    response = await fetchGroqWithRateLimit(
      () =>
        fetch(
          GROQ_API_URL,
          {
            method: "POST",

            headers: {
              Authorization:
                `Bearer ${apiKey}`,
            },

            // Fresh multipart body for every retry

            body: createFormData(),

            signal: AbortSignal.timeout(
              TRANSCRIPTION_TIMEOUT
            ),

            cache: "no-store",
          }
        )
    );
  } catch (error) {
    // Preserve rate limit error information

    if (
      error instanceof GroqRateLimitError
    ) {
      throw error;
    }

    // Handle transcription timeout

    if (
      error instanceof Error &&
      (
        error.name === "TimeoutError" ||
        error.name === "AbortError"
      )
    ) {
      throw new Error(
        "Transcription request timed out."
      );
    }

    throw new Error(
      "Unable to connect to Groq API."
    );
  }

  // Handle Groq API errors

  if (!response.ok) {
    switch (response.status) {
      case 400:
        throw new Error(
          "Groq rejected the audio file or request parameters."
        );

      case 401:
        throw new Error(
          "Invalid Groq API key."
        );

      case 403:
        throw new Error(
          "Groq API access is forbidden."
        );

      case 413:
        throw new Error(
          "Audio file is too large."
        );

      case 429:
        throw new GroqRateLimitError(
          getRetryAfterMs(
            response.headers
          )
        );

      default:
        throw new Error(
          `Groq transcription failed with HTTP ${response.status}.`
        );
    }
  }

  // Parse response

  let data: GroqResponse;

  try {
    data =
      (await response.json()) as GroqResponse;
  } catch {
    throw new Error(
      "Unable to parse Groq transcription response."
    );
  }

  // Validate transcription data

  if (
    !data ||
    typeof data.text !== "string"
  ) {
    throw new Error(
      "Invalid transcription response."
    );
  }

  // Normalize segments and words

  const segments =
    normalizeSegments(
      data.segments
    );

  const words =
    normalizeWords(
      data.words
    );

  // Return structured transcription

  return {
    text:
      data.text.trim(),

    language:
      typeof data.language === "string"
        ? data.language
        : null,

    duration:
      typeof data.duration === "number" &&
      Number.isFinite(data.duration) &&
      data.duration >= 0
        ? data.duration
        : null,

    model,

    segments,

    words,

    processingTimeMs:
      Date.now() - startTime,
  };
}