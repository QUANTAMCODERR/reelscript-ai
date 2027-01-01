import {
  createAudioChunks,
  type AudioChunk,
} from "@/lib/audio-chunk-service";

import {
  transcribeAudio,
  type WhisperModel,
  type TranscriptionLanguage,
  type TranscriptSegment,
  type TranscriptWord,
} from "@/lib/transcription-service";

const MAX_CONCURRENT_REQUESTS = 2;

// Transcription options

interface ChunkTranscriptionOptions {
  language?: TranscriptionLanguage;

  model?: WhisperModel;
}

// Word timestamp diagnostics

interface WordTimestampDiagnostics {
  transcriptWordCount: number;

  rawTimestampWordCount: number;

  alignedTimestampWordCount: number;

  boundaryClampedWords: number;

  rawTextMatches: boolean;

  alignedTextMatches: boolean;
}

// Individual chunk result

export interface ChunkTranscript {
  chunkId: number;

  startTime: number;

  endTime: number;

  duration: number;

  text: string;

  language: string | null;

  segments: TranscriptSegment[];

  words: TranscriptWord[];

  wordDiagnostics: WordTimestampDiagnostics;

  processingTimeMs: number;
}

// Complete chunk transcription result

export interface ChunkTranscriptionResult {
  chunks: ChunkTranscript[];

  totalDuration: number;

  totalChunks: number;

  model: WhisperModel;

  chunkDuration: number;

  overlap: number;

  chunkingTimeMs: number;

  transcriptionTimeMs: number;

  totalProcessingTimeMs: number;
}

// Round timestamps

function roundTime(value: number): number {
  return Number(value.toFixed(6));
}

// Normalize Unicode transcript text

function normalizeText(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");
}

// Count recognized words

function countWords(text: string): number {
  return text.trim()
    ? text.trim().split(/\s+/).length
    : 0;
}

// Clamp timestamp within a valid interval

function clamp(
  value: number,
  minimum: number,
  maximum: number
): number {
  return Math.max(
    minimum,
    Math.min(value, maximum)
  );
}

// Align segment timestamps

function alignSegmentTimestamps(
  segments: TranscriptSegment[],
  chunk: AudioChunk
): TranscriptSegment[] {
  return segments
    .map((segment) => {
      const start = clamp(
        chunk.startTime + segment.start,
        chunk.startTime,
        chunk.endTime
      );

      const end = clamp(
        chunk.startTime + segment.end,
        start,
        chunk.endTime
      );

      return {
        id: segment.id,

        start: roundTime(start),

        end: roundTime(end),

        text: segment.text.trim(),
      };
    })
    .filter(
      (segment) =>
        segment.end > segment.start &&
        segment.text.length > 0
    );
}

// Align word timestamps without dropping
// recognized words at chunk boundaries

function alignWordTimestamps(
  words: TranscriptWord[],
  chunk: AudioChunk
) {
  let boundaryClampedWords = 0;

  const alignedWords: TranscriptWord[] = [];

  for (const word of words) {
    // Validate word data

    if (
      !word.word.trim() ||
      !Number.isFinite(word.start) ||
      !Number.isFinite(word.end) ||
      word.end < word.start
    ) {
      continue;
    }

    // Convert local timestamps to global timestamps

    const rawStart =
      chunk.startTime + word.start;

    const rawEnd =
      chunk.startTime + word.end;

    // Detect timestamps outside chunk boundaries

    if (
      rawStart < chunk.startTime ||
      rawStart > chunk.endTime ||
      rawEnd > chunk.endTime
    ) {
      boundaryClampedWords++;
    }

    // Preserve recognized word while
    // keeping timestamps within the chunk

    const start = clamp(
      rawStart,
      chunk.startTime,
      chunk.endTime
    );

    const end = clamp(
      rawEnd,
      start,
      chunk.endTime
    );

    alignedWords.push({
      word: word.word.trim(),

      start: roundTime(start),

      end: roundTime(end),
    });
  }

  // Preserve the original word order

  return {
    words: alignedWords,

    boundaryClampedWords,
  };
}

// Transcribe individual audio chunk

async function transcribeChunk(
  chunk: AudioChunk,
  options: ChunkTranscriptionOptions
): Promise<ChunkTranscript> {
  // Request segment and word timestamps

  const result = await transcribeAudio(
    chunk.filePath,
    {
      ...options,

      includeWordTimestamps: true,
    }
  );

  // Align segment timestamps

  const segments = alignSegmentTimestamps(
    result.segments,
    chunk
  );

  // Preserve original words

  const rawWords = result.words ?? [];

  // Align word timestamps safely

  const aligned = alignWordTimestamps(
    rawWords,
    chunk
  );

  // Compare transcript versions

  const normalizedTranscript =
    normalizeText(result.text);

  const normalizedRawWords = normalizeText(
    rawWords
      .map((word) => word.word)
      .join(" ")
  );

  const normalizedAlignedWords = normalizeText(
    aligned.words
      .map((word) => word.word)
      .join(" ")
  );

  // Generate word diagnostics

  const wordDiagnostics: WordTimestampDiagnostics = {
    transcriptWordCount:
      countWords(result.text),

    rawTimestampWordCount:
      rawWords.length,

    alignedTimestampWordCount:
      aligned.words.length,

    boundaryClampedWords:
      aligned.boundaryClampedWords,

    rawTextMatches:
      normalizedTranscript === normalizedRawWords,

    alignedTextMatches:
      normalizedTranscript === normalizedAlignedWords,
  };

  return {
    chunkId: chunk.id,

    startTime: chunk.startTime,

    endTime: chunk.endTime,

    duration: chunk.duration,

    text: result.text,

    language: result.language,

    segments,

    words: aligned.words,

    wordDiagnostics,

    processingTimeMs:
      result.processingTimeMs,
  };
}

// Main chunk-based transcription service

export async function transcribeAudioChunks(
  audioFilePath: string,
  options: ChunkTranscriptionOptions = {}
): Promise<ChunkTranscriptionResult> {
  const startTime = Date.now();

  const {
    language = "auto",

    model = "whisper-large-v3",
  } = options;

  // Validate model

  if (
    model !== "whisper-large-v3" &&
    model !== "whisper-large-v3-turbo"
  ) {
    throw new Error(
      "Unsupported transcription model."
    );
  }

  // Validate language

  if (
    !["auto", "en", "hi", "mr"].includes(language)
  ) {
    throw new Error(
      "Unsupported transcription language."
    );
  }

  // STEP 1: Generate overlapping chunks

  const chunkResult = await createAudioChunks(
    audioFilePath
  );

  const transcripts: ChunkTranscript[] = [];

  const transcriptionStartTime = Date.now();

  try {
    // STEP 2: Parallel transcription batches

    for (
      let index = 0;
      index < chunkResult.chunks.length;
      index += MAX_CONCURRENT_REQUESTS
    ) {
      const batch =
        chunkResult.chunks.slice(
          index,
          index + MAX_CONCURRENT_REQUESTS
        );

      const results = await Promise.allSettled(
        batch.map((chunk) =>
          transcribeChunk(
            chunk,
            {
              language,
              model,
            }
          )
        )
      );

      // Validate chunk responses

      for (
        let resultIndex = 0;
        resultIndex < results.length;
        resultIndex++
      ) {
        const result = results[resultIndex];

        if (result.status === "rejected") {
          const failedChunk =
            batch[resultIndex];

          const message =
            result.reason instanceof Error
              ? result.reason.message
              : "Unknown transcription error.";

          throw new Error(
            `Chunk ${failedChunk.id + 1} failed: ${message}`
          );
        }

        transcripts.push(
          result.value
        );
      }
    }

    // STEP 3: Preserve chronological order

    transcripts.sort(
      (first, second) =>
        first.chunkId - second.chunkId
    );

    // Validate complete transcription

    if (
      transcripts.length !==
      chunkResult.totalChunks
    ) {
      throw new Error(
        "One or more audio chunks were not transcribed."
      );
    }

    // STEP 4: Development diagnostics

    if (
      process.env.NODE_ENV === "development"
    ) {
      console.log(
        "\n===== WORD TIMESTAMP DIAGNOSTICS ====="
      );

      console.table(
        transcripts.map((chunk) => ({
          chunk: chunk.chunkId + 1,

          start: chunk.startTime,

          end: chunk.endTime,

          textWords:
            chunk.wordDiagnostics.transcriptWordCount,

          rawWords:
            chunk.wordDiagnostics.rawTimestampWordCount,

          alignedWords:
            chunk.wordDiagnostics.alignedTimestampWordCount,

          clamped:
            chunk.wordDiagnostics.boundaryClampedWords,

          rawMatch:
            chunk.wordDiagnostics.rawTextMatches,

          alignedMatch:
            chunk.wordDiagnostics.alignedTextMatches,
        }))
      );
    }

    // STEP 5: Return transcription results

    return {
      chunks: transcripts,

      totalDuration:
        chunkResult.totalDuration,

      totalChunks:
        chunkResult.totalChunks,

      model,

      chunkDuration:
        chunkResult.chunkDuration,

      overlap:
        chunkResult.overlap,

      chunkingTimeMs:
        chunkResult.processingTimeMs,

      transcriptionTimeMs:
        Date.now() - transcriptionStartTime,

      totalProcessingTimeMs:
        Date.now() - startTime,
    };
  } finally {
    // STEP 6: Remove temporary audio chunks

    await chunkResult.cleanup();
  }
}