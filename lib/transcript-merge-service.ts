import type {
  ChunkTranscript,
  ChunkTranscriptionResult,
} from "@/lib/chunk-transcription-service";

import type {
  TranscriptionResult,
  TranscriptSegment,
  TranscriptWord,
} from "@/lib/transcription-service";

const MAX_OVERLAP_WORDS = 12;
const MIN_OVERLAP_WORDS = 3;

const GAP_THRESHOLD_SECONDS = 2;

const MIN_TOKEN_MATCH_RATIO = 0.9;

// Timestamp gap

export interface TranscriptGap {
  start: number;
  end: number;
  duration: number;
}

// Quality metrics

export interface TranscriptQuality {
  totalChunks: number;

  duplicateWordsRemoved: number;

  timestampCoveragePercent: number;

  missingDuration: number;

  gaps: TranscriptGap[];

  warnings: string[];

  mergeStrategy:
    | "word-timestamps"
    | "text-fallback"
    | "hybrid";

  wordBasedChunks: number;

  fallbackChunks: number;
}

// Final result

export interface MergedTranscriptionResult
  extends TranscriptionResult {
  quality: TranscriptQuality;

  chunkingTimeMs: number;

  transcriptionTimeMs: number;
}

interface TaggedWord extends TranscriptWord {
  chunkId: number;

  chunkStart: number;

  chunkEnd: number;

  owned: boolean;
}

interface PreparedChunk {
  chunk: ChunkTranscript;

  words: TranscriptWord[] | null;
}

interface MergedBlock {
  text: string;

  segments: TranscriptSegment[];

  duplicateWordsRemoved: number;
}

// Utilities

function round(value: number): number {
  return Number(value.toFixed(6));
}

function normalize(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");
}

function tokenize(text: string): string[] {
  return text.trim()
    ? text.trim().split(/\s+/)
    : [];
}

function chunkText(
  chunk: ChunkTranscript
): string {
  return (
    chunk.text.trim() ||
    chunk.segments
      .map((segment) => segment.text)
      .join(" ")
  );
}

function center(word: TranscriptWord): number {
  return (word.start + word.end) / 2;
}

// Validate each chunk independently

function prepareChunk(
  chunk: ChunkTranscript,
  warnings: string[]
): PreparedChunk {
  const text = chunkText(chunk);

  const tokens = tokenize(text);

  const timestampWords = chunk.words ?? [];

  if (!timestampWords.length) {
    return {
      chunk,
      words: null,
    };
  }

  const timestampText = timestampWords
    .map((word) => word.word)
    .join(" ");

  // Exact normalized match

  if (
    normalize(text) === normalize(timestampText)
  ) {
    return {
      chunk,

      words:
        tokens.length === timestampWords.length
          ? timestampWords.map((word, index) => ({
              ...word,
              word: tokens[index],
            }))
          : timestampWords,
    };
  }

  // Minor text mismatch with matching word count

  if (
    tokens.length === timestampWords.length &&
    tokens.length > 0
  ) {
    const matchedTokens = tokens.filter(
      (token, index) =>
        normalize(token) ===
        normalize(timestampWords[index].word)
    ).length;

    const matchRatio =
      matchedTokens / tokens.length;

    if (matchRatio >= MIN_TOKEN_MATCH_RATIO) {
      warnings.push(
        `Chunk ${chunk.chunkId + 1}: original words preserved with approximate timestamp alignment.`
      );

      return {
        chunk,

        words: timestampWords.map(
          (word, index) => ({
            ...word,

            word: tokens[index],
          })
        ),
      };
    }
  }

  // Use fallback only for problematic chunk

  warnings.push(
    `Chunk ${chunk.chunkId + 1}: text-based fallback used.`
  );

  return {
    chunk,

    words: null,
  };
}

// Detect same spoken audio interval

function sameAudio(
  first: TaggedWord,
  second: TaggedWord
): boolean {
  if (
    first.chunkId === second.chunkId ||
    Math.abs(
      first.chunkId - second.chunkId
    ) !== 1
  ) {
    return false;
  }

  const sharedStart = Math.max(
    first.chunkStart,
    second.chunkStart
  );

  const sharedEnd = Math.min(
    first.chunkEnd,
    second.chunkEnd
  );

  if (
    sharedEnd <= sharedStart ||
    first.end < sharedStart ||
    second.end < sharedStart ||
    first.start > sharedEnd ||
    second.start > sharedEnd
  ) {
    return false;
  }

  const distance = Math.abs(
    center(first) - center(second)
  );

  const overlap = Math.max(
    0,
    Math.min(first.end, second.end) -
      Math.max(first.start, second.start)
  );

  const duration = Math.max(
    first.end - first.start,
    second.end - second.start,
    0.01
  );

  const sameText =
    normalize(first.word).length > 0 &&
    normalize(first.word) ===
      normalize(second.word) &&
    distance <= 0.25 &&
    overlap > 0;

  const sameInterval =
    overlap / duration >= 0.65 &&
    distance <= 0.18;

  return sameText || sameInterval;
}

// Score words by distance from chunk edges

function positionScore(
  word: TaggedWord
): number {
  return Math.min(
    center(word) - word.chunkStart,
    word.chunkEnd - center(word)
  );
}

// Join recognized words

function joinWords(
  words: TranscriptWord[]
): string {
  return words
    .map((word) => word.word)
    .join(" ")
    .replace(/\s+([.,!?;:।॥])/g, "$1")
    .trim();
}

// Build readable timestamp segments

function buildSegments(
  words: TranscriptWord[]
): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];

  let buffer: TranscriptWord[] = [];

  const flush = () => {
    if (!buffer.length) {
      return;
    }

    segments.push({
      id: segments.length,

      start: buffer[0].start,

      end: Math.max(
        ...buffer.map((word) => word.end)
      ),

      text: joinWords(buffer),
    });

    buffer = [];
  };

  for (const word of words) {
    const previous =
      buffer[buffer.length - 1];

    if (
      previous &&
      (
        word.start - previous.end > 0.7 ||
        word.end - buffer[0].start > 5 ||
        buffer.length >= 15 ||
        /[.!?।॥]$/.test(previous.word)
      )
    ) {
      flush();
    }

    buffer.push(word);
  }

  flush();

  return segments;
}

// Merge consecutive chunks with valid timestamps

function mergeWordGroup(
  group: PreparedChunk[]
) {
  const allWords: TaggedWord[] = [];

  for (let index = 0; index < group.length; index++) {
    const current = group[index];

    const chunk = current.chunk;

    const previous =
      group[index - 1]?.chunk;

    const next =
      group[index + 1]?.chunk;

    const ownedStart = previous
      ? Math.max(
          chunk.startTime,
          (previous.endTime + chunk.startTime) / 2
        )
      : chunk.startTime;

    const ownedEnd = next
      ? Math.min(
          chunk.endTime,
          (chunk.endTime + next.startTime) / 2
        )
      : chunk.endTime;

    for (const word of current.words ?? []) {
      const midpoint = center(word);

      allWords.push({
        ...word,

        chunkId: chunk.chunkId,

        chunkStart: chunk.startTime,

        chunkEnd: chunk.endTime,

        owned:
          midpoint >= ownedStart &&
          (
            next
              ? midpoint < ownedEnd
              : midpoint <= ownedEnd
          ),
      });
    }
  }

  // Select words in their ownership regions

  const selected = allWords.filter(
    (word) => word.owned
  );

  // Preserve unmatched words outside ownership regions

  for (const word of allWords) {
    if (word.owned) {
      continue;
    }

    const duplicate = selected.some(
      (existing) =>
        sameAudio(existing, word)
    );

    if (!duplicate) {
      selected.push(word);
    }
  }

  selected.sort(
    (first, second) =>
      first.start - second.start ||
      first.chunkId - second.chunkId
  );

  const merged: TaggedWord[] = [];

  // Final adjacent-word deduplication

  for (const word of selected) {
    let duplicateIndex = -1;

    for (
      let index = merged.length - 1;
      index >= 0;
      index--
    ) {
      const previous = merged[index];

      if (
        word.start - previous.end > 1
      ) {
        break;
      }

      if (sameAudio(previous, word)) {
        duplicateIndex = index;

        break;
      }
    }

    if (duplicateIndex < 0) {
      merged.push(word);

      continue;
    }

    if (
      positionScore(word) >
      positionScore(merged[duplicateIndex])
    ) {
      merged[duplicateIndex] = word;
    }
  }

  const words: TranscriptWord[] = merged
    .sort(
      (first, second) =>
        first.start - second.start
    )
    .map((word) => ({
      word: word.word,

      start: round(word.start),

      end: round(word.end),
    }));

  return {
    words,

    text: joinWords(words),

    segments: buildSegments(words),

    duplicateWordsRemoved: Math.max(
      0,
      allWords.length - words.length
    ),
  };
}

// Exact overlap fallback

function findTextOverlap(
  previous: string[],
  current: string[]
): number {
  const maximum = Math.min(
    MAX_OVERLAP_WORDS,
    previous.length,
    current.length
  );

  for (
    let count = maximum;
    count >= MIN_OVERLAP_WORDS;
    count--
  ) {
    const first = previous
      .slice(-count)
      .map(normalize);

    const second = current
      .slice(0, count)
      .map(normalize);

    if (
      first.filter(Boolean).length >=
        MIN_OVERLAP_WORDS &&
      first.every(
        (word, index) =>
          word === second[index]
      )
    ) {
      return count;
    }
  }

  return 0;
}

// Remove confirmed duplicate segment prefixes

function trimSegments(
  segments: TranscriptSegment[],
  count: number
): TranscriptSegment[] {
  let remaining = count;

  const result: TranscriptSegment[] = [];

  for (const segment of segments) {
    const words = tokenize(segment.text);

    const remove = Math.min(
      remaining,
      words.length
    );

    remaining -= remove;

    const text = words
      .slice(remove)
      .join(" ");

    if (text) {
      result.push({
        ...segment,

        text,
      });
    }
  }

  return result;
}

// Merge transcript blocks

function appendBlock(
  mergedWords: string[],
  mergedSegments: TranscriptSegment[],
  block: MergedBlock,
  warnings: string[]
): number {
  const incoming = tokenize(block.text);

  const previousSegment =
    mergedSegments[mergedSegments.length - 1];

  const firstSegment =
    block.segments[0];

  const overlapping =
    previousSegment !== undefined &&
    firstSegment !== undefined &&
    firstSegment.start <= previousSegment.end;

  const duplicateCount = overlapping
    ? findTextOverlap(
        mergedWords,
        incoming
      )
    : 0;

  mergedWords.push(
    ...incoming.slice(duplicateCount)
  );

  const segmentWords = tokenize(
    block.segments
      .map((segment) => segment.text)
      .join(" ")
  );

  const canTrim =
    segmentWords.length >= duplicateCount &&
    incoming
      .slice(0, duplicateCount)
      .every(
        (word, index) =>
          normalize(word) ===
          normalize(segmentWords[index])
      );

  if (duplicateCount > 0 && !canTrim) {
    warnings.push(
      "Some original segments were preserved because their text did not match the merged prefix."
    );
  }

  mergedSegments.push(
    ...(
      canTrim
        ? trimSegments(
            block.segments,
            duplicateCount
          )
        : block.segments
    )
  );

  return (
    block.duplicateWordsRemoved +
    duplicateCount
  );
}

// Timestamp coverage analysis

function analyzeCoverage(
  segments: TranscriptSegment[],
  duration: number
) {
  const gaps: TranscriptGap[] = [];

  let cursor = 0;

  let coveredDuration = 0;

  const sorted = [...segments].sort(
    (first, second) =>
      first.start - second.start
  );

  for (const segment of sorted) {
    const start = Math.max(
      0,
      Math.min(segment.start, duration)
    );

    const end = Math.max(
      start,
      Math.min(segment.end, duration)
    );

    if (start > cursor) {
      const gap = start - cursor;

      if (gap >= GAP_THRESHOLD_SECONDS) {
        gaps.push({
          start: round(cursor),

          end: round(start),

          duration: round(gap),
        });
      }

      cursor = start;
    }

    if (end > cursor) {
      coveredDuration += end - cursor;

      cursor = end;
    }
  }

  if (
    duration - cursor >=
    GAP_THRESHOLD_SECONDS
  ) {
    gaps.push({
      start: round(cursor),

      end: round(duration),

      duration: round(duration - cursor),
    });
  }

  return {
    gaps,

    missingDuration: round(
      Math.max(
        0,
        duration - coveredDuration
      )
    ),

    timestampCoveragePercent:
      duration > 0
        ? Number(
            Math.min(
              100,
              coveredDuration / duration * 100
            ).toFixed(2)
          )
        : 0,
  };
}

// Detect primary language

function detectLanguage(
  chunks: ChunkTranscript[]
): string | null {
  const languages =
    new Map<string, number>();

  for (const chunk of chunks) {
    if (!chunk.language) {
      continue;
    }

    languages.set(
      chunk.language,
      (languages.get(chunk.language) ?? 0) + 1
    );
  }

  return [...languages.entries()]
    .sort(
      (first, second) =>
        second[1] - first[1]
    )[0]?.[0] ?? null;
}

// MAIN HYBRID MERGING ENGINE

export function mergeChunkTranscripts(
  input: ChunkTranscriptionResult
): MergedTranscriptionResult {
  const startTime = Date.now();

  if (
    !input.chunks.length ||
    input.totalDuration <= 0 ||
    input.chunks.length !== input.totalChunks
  ) {
    throw new Error(
      "Invalid or incomplete transcription chunks."
    );
  }

  const chunks = [...input.chunks].sort(
    (first, second) =>
      first.chunkId - second.chunkId
  );

  const warnings: string[] = [];

  // Prepare each chunk independently

  const prepared = chunks.map(
    (chunk) =>
      prepareChunk(chunk, warnings)
  );

  const wordBasedChunks = prepared.filter(
    (item) => item.words !== null
  ).length;

  const fallbackChunks =
    prepared.length - wordBasedChunks;

  const mergedWords: string[] = [];

  const mergedSegments: TranscriptSegment[] = [];

  const finalTimedWords: TranscriptWord[] = [];

  let duplicateWordsRemoved = 0;

  let index = 0;

  // Process valid groups and fallback chunks

  while (index < prepared.length) {
    const current = prepared[index];

    // Timestamp-based merging

    if (current.words !== null) {
      const group: PreparedChunk[] = [];

      while (
        index < prepared.length &&
        prepared[index].words !== null
      ) {
        group.push(
          prepared[index]
        );

        index++;
      }

      const result = mergeWordGroup(
        group
      );

      duplicateWordsRemoved += appendBlock(
        mergedWords,
        mergedSegments,
        result,
        warnings
      );

      finalTimedWords.push(
        ...result.words
      );
    }

    // Individual fallback chunk

    else {
      duplicateWordsRemoved += appendBlock(
        mergedWords,

        mergedSegments,

        {
          text: chunkText(
            current.chunk
          ),

          segments:
            current.chunk.segments,

          duplicateWordsRemoved: 0,
        },

        warnings
      );

      index++;
    }
  }

  const mergeStrategy =
    fallbackChunks === 0
      ? "word-timestamps"
      : wordBasedChunks === 0
        ? "text-fallback"
        : "hybrid";

  const finalSegments = mergedSegments
    .sort(
      (first, second) =>
        first.start - second.start
    )
    .map((segment, id) => ({
      ...segment,

      id,
    }));

  const coverage = analyzeCoverage(
    finalSegments,
    input.totalDuration
  );

  if (fallbackChunks > 0) {
    warnings.push(
      `Hybrid analysis: ${wordBasedChunks} word-based chunks and ${fallbackChunks} fallback chunks.`
    );
  }

  if (coverage.gaps.length > 0) {
    warnings.push(
      `${coverage.gaps.length} timestamp gap(s) detected. These may contain silence or missed speech.`
    );
  }

  // Development diagnostics

  if (
    process.env.NODE_ENV === "development"
  ) {
    console.log(
      "===== HYBRID MERGING RESULT ====="
    );

    console.log({
      mergeStrategy,

      totalChunks:
        input.totalChunks,

      wordBasedChunks,

      fallbackChunks,

      duplicateWordsRemoved,

      wordCount:
        mergedWords.length,
    });
  }

  // Final result

  return {
    text: mergedWords
      .join(" ")
      .replace(/\s+([.,!?;:।॥])/g, "$1")
      .trim(),

    language:
      detectLanguage(chunks),

    duration:
      input.totalDuration,

    model:
      input.model,

    segments:
      finalSegments,

    // Only expose complete word timestamps

    words:
      fallbackChunks === 0
        ? finalTimedWords
        : undefined,

    processingTimeMs:
      input.totalProcessingTimeMs +
      (Date.now() - startTime),

    chunkingTimeMs:
      input.chunkingTimeMs,

    transcriptionTimeMs:
      input.transcriptionTimeMs,

    quality: {
      totalChunks:
        input.totalChunks,

      duplicateWordsRemoved,

      timestampCoveragePercent:
        coverage.timestampCoveragePercent,

      missingDuration:
        coverage.missingDuration,

      gaps:
        coverage.gaps,

      warnings,

      mergeStrategy,

      wordBasedChunks,

      fallbackChunks,
    },
  };
}