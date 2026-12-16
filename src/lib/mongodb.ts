import mongoose from "mongoose";

export interface DatabaseStatus {
  connected: boolean;
  mode: "mongodb" | "memory";
  reason?: string;
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  lastFailedAt: number | null;
}

declare global {
  var __pulsepassMongooseCache: MongooseCache | undefined;
}

const cache: MongooseCache = global.__pulsepassMongooseCache ?? {
  conn: null,
  promise: null,
  lastFailedAt: null,
};

global.__pulsepassMongooseCache = cache;

const RETRY_COOLDOWN_MS = 15_000;

export function getMongoUri(): string | null {
  const uri = process.env.MONGODB_URI?.trim();
  return uri && uri.length > 0 ? uri : null;
}

export async function connectToDatabase(): Promise<DatabaseStatus> {
  const uri = getMongoUri();
  if (!uri) {
    return {
      connected: false,
      mode: "memory",
      reason: "MONGODB_URI is not configured; using in-memory fallback store.",
    };
  }

  if (cache.conn && mongoose.connection.readyState === 1) {
    return { connected: true, mode: "mongodb" };
  }

  if (cache.lastFailedAt && Date.now() - cache.lastFailedAt < RETRY_COOLDOWN_MS) {
    return {
      connected: false,
      mode: "memory",
      reason: "MongoDB recently unreachable; temporarily using in-memory fallback.",
    };
  }

  try {
    if (!cache.promise) {
      cache.promise = mongoose.connect(uri, {
        bufferCommands: false,
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
      });
    }
    cache.conn = await cache.promise;
    cache.lastFailedAt = null;
    return { connected: true, mode: "mongodb" };
  } catch (error) {
    cache.promise = null;
    cache.conn = null;
    cache.lastFailedAt = Date.now();
    const message = error instanceof Error ? error.message : "Unknown connection error";
    return {
      connected: false,
      mode: "memory",
      reason: `MongoDB connection unavailable (${message}); using in-memory fallback.`,
    };
  }
}
