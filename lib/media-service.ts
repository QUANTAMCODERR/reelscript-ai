import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const execFileAsync = promisify(execFile);

const MAX_MEDIA_SIZE = 25 * 1024 * 1024;
const DOWNLOAD_TIMEOUT = 90_000;

export interface RetrievedMedia {
  filePath: string;
  directory: string;
  fileSize: number;
  cleanup: () => Promise<void>;
}

// Validate and normalize Instagram Reel URL
function normalizeReelUrl(input: string): string {
  const match = input.trim().match(
    /^https:\/\/(?:www\.)?instagram\.com\/reels?\/([A-Za-z0-9_-]+)\/?(?:\?[^#\s]*)?$/i
  );

  if (!match) {
    throw new Error("Invalid Instagram Reel URL.");
  }

  return `https://www.instagram.com/reel/${match[1]}/`;
}

// Check yt-dlp availability
export async function checkMediaEngine(): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      "yt-dlp",
      ["--version"],
      {
        timeout: 10_000,
        windowsHide: true,
        shell: false,
      }
    );

    return stdout.trim();
  } catch {
    throw new Error(
      "yt-dlp is unavailable. Check installation and PATH."
    );
  }
}

// Retrieve authorized Instagram Reel media
export async function downloadReelMedia(
  reelUrl: string
): Promise<RetrievedMedia> {
  const cleanUrl = normalizeReelUrl(reelUrl);

  // Create a unique temporary directory
  const directory = await mkdtemp(
    join(tmpdir(), "reelscript-")
  );

  const filePath = join(directory, "media.mp4");

  const cleanup = async () => {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  };

  try {
    await execFileAsync(
      "yt-dlp",
      [
        "--ignore-config",
        "--no-plugin-dirs",
        "--no-playlist",
        "--no-progress",
        "--socket-timeout",
        "20",
        "--retries",
        "1",
        "--max-filesize",
        String(MAX_MEDIA_SIZE),
        "--format",
        "b[ext=mp4]",
        "--output",
        filePath,
        "--",
        cleanUrl,
      ],
      {
        timeout: DOWNLOAD_TIMEOUT,
        windowsHide: true,
        shell: false,
        maxBuffer: 512 * 1024,
      }
    );

    // Verify downloaded file
    const fileStats = await stat(filePath);

    if (!fileStats.isFile() || fileStats.size === 0) {
      throw new Error("Retrieved media file is empty or invalid.");
    }

    if (fileStats.size > MAX_MEDIA_SIZE) {
      throw new Error("Media file exceeds the 25 MB limit.");
    }

    return {
      filePath,
      directory,
      fileSize: fileStats.size,
      cleanup,
    };
  } catch (error) {
    // Remove temporary files on failure
    await cleanup().catch(() => {
      console.error("Temporary media cleanup failed.");
    });

    console.error(
      "Media retrieval failed:",
      error instanceof Error ? error.message : "Unknown error"
    );

    throw new Error(
      "Unable to retrieve Reel media. The Reel may be unavailable or restricted. Try uploading an authorized media file instead."
    );
  }
}