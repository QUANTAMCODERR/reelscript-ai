import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { stat, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

const execFileAsync = promisify(execFile);

const AUDIO_TIMEOUT = 60_000;
const MAX_AUDIO_SIZE = 25_000_000;

export interface ExtractedAudio {
  filePath: string;
  fileSize: number;
  format: "mp3";
  sampleRate: number;
  channels: number;
  bitrate: number;
  cleanup: () => Promise<void>;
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

// Extract audio from a server-managed media file
export async function extractAudio(
  inputFilePath: string
): Promise<ExtractedAudio> {
  // Validate input file
  const inputStats = await stat(inputFilePath);

  if (!inputStats.isFile() || inputStats.size === 0) {
    throw new Error("Input media file is empty or invalid.");
  }

  const directory = dirname(inputFilePath);

  const outputFilePath = join(
    directory,
    `speech-${randomUUID()}.mp3`
  );

  const cleanup = async () => {
    await rm(outputFilePath, {
      force: true,
    });
  };

  try {
    // Convert media to compressed audio
    await execFileAsync(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",

        // Allow local files only
        "-protocol_whitelist",
        "file,pipe",

        // Input media
        "-i",
        inputFilePath,

        // Select first audio track
        "-map",
        "0:a:0",

        // Remove video
        "-vn",

        // Mono audio
        "-ac",
        "1",

        // Sample rate
        "-ar",
        "16000",

        // MP3 codec
        "-c:a",
        "libmp3lame",

        // Audio bitrate
        "-b:a",
        "48k",

        // Remove unnecessary metadata
        "-map_metadata",
        "-1",

        // Output file
        "-n",
        outputFilePath,
      ],
      {
        timeout: AUDIO_TIMEOUT,
        windowsHide: true,
        shell: false,
        maxBuffer: 512 * 1024,
      }
    );

    // Verify extracted audio
    const audioStats = await stat(outputFilePath);

    if (!audioStats.isFile() || audioStats.size === 0) {
      throw new Error("Extracted audio is empty or invalid.");
    }

    if (audioStats.size > MAX_AUDIO_SIZE) {
      throw new Error("Audio exceeds the maximum file size.");
    }

    return {
      filePath: outputFilePath,
      fileSize: audioStats.size,
      format: "mp3",
      sampleRate: 16000,
      channels: 1,
      bitrate: 48,
      cleanup,
    };
  } catch (error) {
    await cleanup().catch(() => {
      console.error("Audio cleanup failed.");
    });

    console.error(
      "Audio extraction failed:",
      error instanceof Error ? error.message : "Unknown error"
    );

    throw new Error(
      "Unable to extract audio. The media file may be invalid or contain no audio track."
    );
  }
}