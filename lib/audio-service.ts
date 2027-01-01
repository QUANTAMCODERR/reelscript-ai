import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { stat, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

const execFileAsync = promisify(execFile);

const AUDIO_TIMEOUT = 60_000;
const MAX_AUDIO_SIZE = 25_000_000;

const SAMPLE_RATE = 16000;
const CHANNELS = 1;

type AudioFormat = "mp3" | "flac";

interface BaseExtractedAudio {
  filePath: string;
  fileSize: number;
  sampleRate: number;
  channels: number;
  cleanup: () => Promise<void>;
}

export interface ExtractedAudio extends BaseExtractedAudio {
  format: "mp3";
  bitrate: number;
}

export interface LosslessExtractedAudio extends BaseExtractedAudio {
  format: "flac";
  bitDepth: number;
}

// Check FFmpeg availability

export async function checkAudioEngine(): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      "ffmpeg",
      ["-version"],
      {
        timeout: 10_000,
        windowsHide: true,
        shell: false,
      }
    );

    return stdout.split("\n")[0].trim();
  } catch {
    throw new Error(
      "FFmpeg is unavailable. Check installation and PATH."
    );
  }
}

// Shared audio extraction engine

async function extractAudioFile(
  inputFilePath: string,
  format: AudioFormat
): Promise<BaseExtractedAudio> {
  const inputStats = await stat(inputFilePath);

  if (!inputStats.isFile() || inputStats.size === 0) {
    throw new Error("Input media file is empty or invalid.");
  }

  const directory = dirname(inputFilePath);

  const outputFilePath = join(
    directory,
    `speech-${randomUUID()}.${format}`
  );

  const cleanup = async () => {
    await rm(outputFilePath, {
      force: true,
    });
  };

  const codecOptions =
    format === "flac"
      ? [
          "-c:a",
          "flac",
          "-sample_fmt",
          "s16",
          "-compression_level",
          "5",
        ]
      : [
          "-c:a",
          "libmp3lame",
          "-b:a",
          "48k",
        ];

  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",

        // Only local media files
        "-protocol_whitelist",
        "file,pipe",

        // Input
        "-i",
        inputFilePath,

        // Select first audio stream
        "-map",
        "0:a:0",

        // Disable unnecessary streams
        "-vn",
        "-sn",
        "-dn",

        // Mono audio
        "-ac",
        String(CHANNELS),

        // Whisper-compatible sample rate
        "-ar",
        String(SAMPLE_RATE),

        // Codec configuration
        ...codecOptions,

        // Remove unnecessary metadata
        "-map_metadata",
        "-1",

        // Prevent overwriting existing files
        "-n",

        // Output
        outputFilePath,
      ],
      {
        timeout: AUDIO_TIMEOUT,
        windowsHide: true,
        shell: false,
        maxBuffer: 512 * 1024,
      }
    );

    const audioStats = await stat(outputFilePath);

    if (!audioStats.isFile() || audioStats.size === 0) {
      throw new Error(
        "Extracted audio is empty or invalid."
      );
    }

    if (audioStats.size > MAX_AUDIO_SIZE) {
      throw new Error(
        "Audio exceeds the maximum file size."
      );
    }

    return {
      filePath: outputFilePath,
      fileSize: audioStats.size,
      sampleRate: SAMPLE_RATE,
      channels: CHANNELS,
      cleanup,
    };
  } catch (error) {
    await cleanup().catch(() => {
      console.error("Audio cleanup failed.");
    });

    console.error(
      "Audio extraction failed:",
      error instanceof Error
        ? error.message
        : "Unknown error"
    );

    throw new Error(
      "Unable to extract audio. The media file may be invalid, too large, or contain no audio track."
    );
  }
}

// Existing MP3 extraction
// Preserves compatibility with existing API routes

export async function extractAudio(
  inputFilePath: string
): Promise<ExtractedAudio> {
  const audio = await extractAudioFile(
    inputFilePath,
    "mp3"
  );

  return {
    ...audio,
    format: "mp3",
    bitrate: 48,
  };
}

// New lossless FLAC extraction

export async function extractLosslessAudio(
  inputFilePath: string
): Promise<LosslessExtractedAudio> {
  const audio = await extractAudioFile(
    inputFilePath,
    "flac"
  );

  return {
    ...audio,
    format: "flac",
    bitDepth: 16,
  };
}