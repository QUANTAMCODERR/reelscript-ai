// Conservative free-tier rate limit configuration

const MAX_REQUESTS_PER_MINUTE = 9;

const RATE_WINDOW_MS = 61_000;

const MAX_QUEUE_WAIT_MS = 65_000;

const DEFAULT_RETRY_DELAY_MS = 60_000;

const MAX_RETRIES = 1;

// Global rate limit state

interface RateLimitState {
  requestTimestamps: number[];

  blockedUntil: number;

  queue: Promise<void>;
}

// Preserve state during development hot reload

const globalState = globalThis as typeof globalThis & {
  __reelscriptGroqRateLimit?: RateLimitState;
};

const state: RateLimitState =
  globalState.__reelscriptGroqRateLimit ??
  {
    requestTimestamps: [],

    blockedUntil: 0,

    queue: Promise.resolve(),
  };

globalState.__reelscriptGroqRateLimit =
  state;

// Custom rate limit error

export class GroqRateLimitError extends Error {
  retryAfterSeconds: number;

  constructor(retryAfterMs: number) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil(retryAfterMs / 1000)
    );

    super(
      `Groq rate limit exceeded. Retry after approximately ${retryAfterSeconds} seconds.`
    );

    this.name = "GroqRateLimitError";

    this.retryAfterSeconds =
      retryAfterSeconds;
  }
}

// Non-blocking delay

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(
      resolve,
      milliseconds
    );
  });
}

// Read Groq Retry-After response header

export function getRetryAfterMs(
  headers: Headers
): number {
  const retryAfter =
    headers.get("retry-after");

  if (!retryAfter) {
    return DEFAULT_RETRY_DELAY_MS;
  }

  // Numeric Retry-After value

  const seconds = Number(retryAfter);

  if (
    Number.isFinite(seconds) &&
    seconds >= 0
  ) {
    return Math.max(
      1000,
      seconds * 1000
    );
  }

  // HTTP date Retry-After value

  const retryDate = Date.parse(
    retryAfter
  );

  if (Number.isFinite(retryDate)) {
    return Math.max(
      1000,
      retryDate - Date.now()
    );
  }

  return DEFAULT_RETRY_DELAY_MS;
}

// Remove expired request timestamps

function pruneExpiredRequests(
  now: number
): void {
  state.requestTimestamps =
    state.requestTimestamps.filter(
      (timestamp) =>
        now - timestamp < RATE_WINDOW_MS
    );
}

// Calculate next available request time

function getNextAvailableTime(
  now: number
): number {
  pruneExpiredRequests(now);

  let availableAt = Math.max(
    now,
    state.blockedUntil
  );

  // Rolling request limit

  if (
    state.requestTimestamps.length >=
    MAX_REQUESTS_PER_MINUTE
  ) {
    const oldestRequest =
      state.requestTimestamps[0];

    availableAt = Math.max(
      availableAt,

      oldestRequest + RATE_WINDOW_MS
    );
  }

  return availableAt;
}

// Reserve an available API request slot

export async function reserveGroqRequest(
  deadline = Date.now() + MAX_QUEUE_WAIT_MS
): Promise<void> {
  // Serialize slot reservation

  const reservation = state.queue.then(
    async () => {
      while (true) {
        const now = Date.now();

        const availableAt =
          getNextAvailableTime(now);

        const waitTime = Math.max(
          0,
          availableAt - now
        );

        if (
          now >= deadline ||
          availableAt > deadline
        ) {
          throw new GroqRateLimitError(
            Math.max(1000, waitTime)
          );
        }

        // Available request slot

        if (waitTime === 0) {
          state.requestTimestamps.push(
            now
          );

          return;
        }

        // Wait for quota availability

        await sleep(waitTime);
      }
    }
  );

  // Keep queue usable after rejected reservations

  state.queue = reservation.then(
    () => undefined,

    () => undefined
  );

  await reservation;
}

// Register a provider rate limit response

export function registerGroqRateLimit(
  headers: Headers
): number {
  const retryDelay =
    getRetryAfterMs(headers);

  state.blockedUntil = Math.max(
    state.blockedUntil,

    Date.now() + retryDelay
  );

  // Safe development diagnostics

  if (
    process.env.NODE_ENV === "development"
  ) {
    console.warn(
      "Groq rate limit detected.",
      {
        retryAfterSeconds:
          Math.ceil(retryDelay / 1000),

        remainingRequests:
          headers.get(
            "x-ratelimit-remaining-requests"
          ),

        requestReset:
          headers.get(
            "x-ratelimit-reset-requests"
          ),
      }
    );
  }

  return retryDelay;
}

// Execute Groq request with controlled retry

export async function fetchGroqWithRateLimit(
  executeRequest: () => Promise<Response>
): Promise<Response> {
  const deadline =
    Date.now() + MAX_QUEUE_WAIT_MS;

  let attempts = 0;

  while (true) {
    // Reserve API request slot

    await reserveGroqRequest(
      deadline
    );

    // Execute API request

    const response =
      await executeRequest();

    // Return successful or non-rate-limit response

    if (response.status !== 429) {
      return response;
    }

    // Read provider retry delay

    const retryDelay =
      registerGroqRateLimit(
        response.headers
      );

    // Stop if retry limit reached

    if (
      attempts >= MAX_RETRIES ||
      Date.now() + retryDelay > deadline
    ) {
      return response;
    }

    // Release response body before retry

    await response.body
      ?.cancel()
      .catch(() => undefined);

    attempts++;

    // The next reservation waits until
    // the provider cooldown expires.
  }
}

// Current local rate limit status

export function getGroqRateLimitStatus() {
  const now = Date.now();

  pruneExpiredRequests(now);

  return {
    maxRequestsPerMinute:
      MAX_REQUESTS_PER_MINUTE,

    recentRequests:
      state.requestTimestamps.length,

    remainingLocalRequests:
      Math.max(
        0,
        MAX_REQUESTS_PER_MINUTE -
          state.requestTimestamps.length
      ),

    cooldownSeconds:
      Math.max(
        0,
        Math.ceil(
          (state.blockedUntil - now) / 1000
        )
      ),
  };
}