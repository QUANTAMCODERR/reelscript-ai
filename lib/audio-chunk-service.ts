// import { execFile } from "node:child_process";
// import { promisify } from "node:util";
// import {
//   stat,
//   mkdtemp,
//   rm,
// } from "node:fs/promises";
// import { dirname, join } from "node:path";

// const execFileAsync = promisify(execFile);

// const CHUNK_DURATION = 25;
// const CHUNK_OVERLAP = 2;

// const SAMPLE_RATE = 16000;
// const CHANNELS = 1;

// const MAX_AUDIO_DURATION = 15 * 60;

// const FFMPEG_TIMEOUT = 60_000;

// // Individual audio chunk

// export interface AudioChunk {
//   id: number;
//   filePath: string;
//   startTime: number;
//   endTime: number;
//   duration: number;
//   fileSize: number;
// }

// // Chunking result

// export interface AudioChunkResult {
//   chunks: AudioChunk[];
//   totalDuration: number;
//   chunkDuration: number;
//   overlap: number;
//   totalChunks: number;
//   processingTimeMs: number;
//   cleanup: () => Promise<void>;
// }

// // Get audio duration using FFprobe

// export async function getAudioDuration(
//   audioFilePath: string
// ): Promise<number> {
//   try {
//     const { stdout } = await execFileAsync(
//       "ffprobe",
//       [
//         "-v",
//         "error",

//         "-protocol_whitelist",
//         "file,pipe",

//         "-show_entries",
//         "format=duration",

//         "-of",
//         "default=noprint_wrappers=1:nokey=1",

//         audioFilePath,
//       ],
//       {
//         timeout: 15_000,
//         windowsHide: true,
//         shell: false,
//         maxBuffer: 128 * 1024,
//       }
//     );

//     const duration = Number(stdout.trim());

//     if (
//       !Number.isFinite(duration) ||
//       duration <= 0
//     ) {
//       throw new Error("Invalid audio duration.");
//     }

//     return duration;
//   } catch {
//     throw new Error(
//       "Unable to determine audio duration."
//     );
//   }
// }

// // Round timestamps

// function roundTime(value: number): number {
//   return Number(value.toFixed(6));
// }

// // Create overlapping audio chunks

// export async function createAudioChunks(
//   audioFilePath: string
// ): Promise<AudioChunkResult> {
//   const startTime = Date.now();

//   // Validate audio file

//   const inputStats = await stat(audioFilePath);

//   if (
//     !inputStats.isFile() ||
//     inputStats.size === 0
//   ) {
//     throw new Error(
//       "Input audio file is empty or invalid."
//     );
//   }

//   // Get full audio duration

//   const totalDuration =
//     await getAudioDuration(audioFilePath);

//   if (totalDuration > MAX_AUDIO_DURATION) {
//     throw new Error(
//       "Audio duration exceeds the 15-minute limit."
//     );
//   }

//   // Create isolated temporary chunk directory

//   const directory = await mkdtemp(
//     join(
//       dirname(audioFilePath),
//       "chunks-"
//     )
//   );

//   const cleanup = async () => {
//     await rm(directory, {
//       recursive: true,
//       force: true,
//     });
//   };

//   const chunks: AudioChunk[] = [];

//   const step =
//     CHUNK_DURATION - CHUNK_OVERLAP;

//   try {
//     // Split audio with overlapping boundaries

//     for (
//       let offset = 0;
//       offset < totalDuration;
//       offset += step
//     ) {
//       const chunkStart = roundTime(offset);

//       const chunkEnd = roundTime(
//         Math.min(
//           offset + CHUNK_DURATION,
//           totalDuration
//         )
//       );

//       const chunkLength = roundTime(
//         chunkEnd - chunkStart
//       );

//       if (chunkLength <= 0) {
//         break;
//       }

//       const chunkId = chunks.length;

//       const outputFilePath = join(
//         directory,
//         `chunk-${String(chunkId).padStart(3, "0")}.flac`
//       );

//       // Extract lossless audio chunk

//       await execFileAsync(
//         "ffmpeg",
//         [
//           "-hide_banner",
//           "-loglevel",
//           "error",
//           "-nostdin",

//           "-protocol_whitelist",
//           "file,pipe",

//           // Start timestamp

//           "-ss",
//           String(chunkStart),

//           // Input audio

//           "-i",
//           audioFilePath,

//           // Chunk duration

//           "-t",
//           String(chunkLength),

//           // Select audio track

//           "-map",
//           "0:a:0",

//           // Disable video

//           "-vn",
//           "-sn",
//           "-dn",

//           // Audio configuration

//           "-ac",
//           String(CHANNELS),

//           "-ar",
//           String(SAMPLE_RATE),

//           // Lossless FLAC codec

//           "-c:a",
//           "flac",

//           "-sample_fmt",
//           "s16",

//           "-compression_level",
//           "5",

//           // Remove metadata

//           "-map_metadata",
//           "-1",

//           "-n",

//           outputFilePath,
//         ],
//         {
//           timeout: FFMPEG_TIMEOUT,
//           windowsHide: true,
//           shell: false,
//           maxBuffer: 512 * 1024,
//         }
//       );

//       // Validate generated chunk

//       const chunkStats = await stat(
//         outputFilePath
//       );

//       if (
//         !chunkStats.isFile() ||
//         chunkStats.size === 0
//       ) {
//         throw new Error(
//           `Audio chunk ${chunkId} is invalid.`
//         );
//       }

//       // Save chunk metadata

//       chunks.push({
//         id: chunkId,

//         filePath: outputFilePath,

//         startTime: chunkStart,

//         endTime: chunkEnd,

//         duration: chunkLength,

//         fileSize: chunkStats.size,
//       });

//       // Stop when final chunk reaches audio end

//       if (chunkEnd >= roundTime(totalDuration)) {
//         break;
//       }
//     }

//     if (chunks.length === 0) {
//       throw new Error(
//         "No audio chunks were generated."
//       );
//     }

//     return {
//       chunks,

//       totalDuration,

//       chunkDuration: CHUNK_DURATION,

//       overlap: CHUNK_OVERLAP,

//       totalChunks: chunks.length,

//       processingTimeMs:
//         Date.now() - startTime,

//       cleanup,
//     };
//   } catch (error) {
//     await cleanup().catch(() => {
//       console.error(
//         "Audio chunk cleanup failed."
//       );
//     });

//     console.error(
//       "Audio chunking failed:",
//       error instanceof Error
//         ? error.message
//         : "Unknown error"
//     );

//     throw new Error(
//       "Unable to split audio into chunks."
//     );
//   }
// }










import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  stat,
  mkdtemp,
  rm,
} from "node:fs/promises";
import { dirname, join } from "node:path";

const execFileAsync = promisify(execFile);

// Accuracy-focused chunk configuration

const DEFAULT_CHUNK_DURATION = 12;
const DEFAULT_CHUNK_OVERLAP = 2;

const SAMPLE_RATE = 16000;
const CHANNELS = 1;

const MAX_AUDIO_DURATION = 15 * 60;

const FFMPEG_TIMEOUT = 60_000;

// Configurable chunking options

export interface AudioChunkOptions {
  chunkDuration?: number;
  overlap?: number;
}

// Individual audio chunk

export interface AudioChunk {
  id: number;
  filePath: string;
  startTime: number;
  endTime: number;
  duration: number;
  fileSize: number;
}

// Audio chunking response

export interface AudioChunkResult {
  chunks: AudioChunk[];
  totalDuration: number;
  chunkDuration: number;
  overlap: number;
  totalChunks: number;
  processingTimeMs: number;
  cleanup: () => Promise<void>;
}

// Get audio duration

export async function getAudioDuration(
  audioFilePath: string
): Promise<number> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",

        "-protocol_whitelist",
        "file,pipe",

        "-show_entries",
        "format=duration",

        "-of",
        "default=noprint_wrappers=1:nokey=1",

        audioFilePath,
      ],
      {
        timeout: 15_000,
        windowsHide: true,
        shell: false,
        maxBuffer: 128 * 1024,
      }
    );

    const duration = Number(
      stdout.trim()
    );

    if (
      !Number.isFinite(duration) ||
      duration <= 0
    ) {
      throw new Error(
        "Invalid audio duration."
      );
    }

    return duration;
  } catch {
    throw new Error(
      "Unable to determine audio duration."
    );
  }
}

// Round timestamps

function roundTime(value: number): number {
  return Number(value.toFixed(6));
}

// Main audio chunking service

export async function createAudioChunks(
  audioFilePath: string,
  options: AudioChunkOptions = {}
): Promise<AudioChunkResult> {
  const startTime = Date.now();

  // Resolve chunk configuration

  const {
    chunkDuration = DEFAULT_CHUNK_DURATION,
    overlap = DEFAULT_CHUNK_OVERLAP,
  } = options;

  // Validate chunk duration

  if (
    !Number.isFinite(chunkDuration) ||
    chunkDuration < 5 ||
    chunkDuration > 30
  ) {
    throw new Error(
      "Chunk duration must be between 5 and 30 seconds."
    );
  }

  // Validate overlap

  if (
    !Number.isFinite(overlap) ||
    overlap < 0 ||
    overlap >= chunkDuration / 2
  ) {
    throw new Error(
      "Invalid audio chunk overlap."
    );
  }

  // Validate input file

  const inputStats = await stat(
    audioFilePath
  );

  if (
    !inputStats.isFile() ||
    inputStats.size === 0
  ) {
    throw new Error(
      "Input audio file is empty or invalid."
    );
  }

  // Get original audio duration

  const totalDuration =
    await getAudioDuration(audioFilePath);

  if (
    totalDuration > MAX_AUDIO_DURATION
  ) {
    throw new Error(
      "Audio duration exceeds the 15-minute limit."
    );
  }

  // Create isolated chunk directory

  const directory = await mkdtemp(
    join(
      dirname(audioFilePath),
      "chunks-"
    )
  );

  const cleanup = async () => {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  };

  const chunks: AudioChunk[] = [];

  const step =
    chunkDuration - overlap;

  try {
    // Create overlapping audio chunks

    for (
      let offset = 0;
      offset < totalDuration;
      offset += step
    ) {
      const chunkStart = roundTime(
        offset
      );

      const chunkEnd = roundTime(
        Math.min(
          offset + chunkDuration,
          totalDuration
        )
      );

      const chunkLength = roundTime(
        chunkEnd - chunkStart
      );

      if (chunkLength <= 0) {
        break;
      }

      const chunkId = chunks.length;

      const outputFilePath = join(
        directory,
        `chunk-${String(chunkId).padStart(3, "0")}.flac`
      );

      // Extract FLAC audio chunk

      await execFileAsync(
        "ffmpeg",
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-nostdin",

          "-protocol_whitelist",
          "file,pipe",

          // Start timestamp

          "-ss",
          String(chunkStart),

          // Input audio

          "-i",
          audioFilePath,

          // Chunk length

          "-t",
          String(chunkLength),

          // Audio stream

          "-map",
          "0:a:0",

          // Disable additional streams

          "-vn",
          "-sn",
          "-dn",

          // Audio configuration

          "-ac",
          String(CHANNELS),

          "-ar",
          String(SAMPLE_RATE),

          // Lossless audio

          "-c:a",
          "flac",

          "-sample_fmt",
          "s16",

          "-compression_level",
          "5",

          // Remove metadata

          "-map_metadata",
          "-1",

          // Prevent overwrite

          "-n",

          outputFilePath,
        ],
        {
          timeout: FFMPEG_TIMEOUT,
          windowsHide: true,
          shell: false,
          maxBuffer: 512 * 1024,
        }
      );

      // Validate generated audio chunk

      const chunkStats = await stat(
        outputFilePath
      );

      if (
        !chunkStats.isFile() ||
        chunkStats.size === 0
      ) {
        throw new Error(
          `Audio chunk ${chunkId} is invalid.`
        );
      }

      // Save chunk information

      chunks.push({
        id: chunkId,

        filePath: outputFilePath,

        startTime: chunkStart,

        endTime: chunkEnd,

        duration: chunkLength,

        fileSize: chunkStats.size,
      });

      // Stop once audio end is reached

      if (
        chunkEnd >= roundTime(totalDuration)
      ) {
        break;
      }
    }

    if (chunks.length === 0) {
      throw new Error(
        "No audio chunks were generated."
      );
    }

    return {
      chunks,

      totalDuration,

      chunkDuration,

      overlap,

      totalChunks: chunks.length,

      processingTimeMs:
        Date.now() - startTime,

      cleanup,
    };
  } catch (error) {
    await cleanup().catch(() => {
      console.error(
        "Audio chunk cleanup failed."
      );
    });

    console.error(
      "Audio chunking failed:",
      error instanceof Error
        ? error.message
        : "Unknown error"
    );

    throw new Error(
      "Unable to split audio into chunks."
    );
  }
}