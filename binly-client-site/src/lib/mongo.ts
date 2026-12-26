import { MongoClient, type Db } from "mongodb";

type MongoState = {
  uri: string;
  client: MongoClient;
  db: Db;
  connecting: Promise<MongoClient> | null;
};

const globalForMongo = globalThis as typeof globalThis & {
  __binlyMongo?: MongoState;
};

function getDbName() {
  return process.env.DB_NAME || "Binly";
}

function createState(uri: string): MongoState {
  const client = new MongoClient(uri, {
    maxPoolSize: 5,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxIdleTimeMS: 60000,
    retryWrites: true,
  });
  return { uri, client, db: client.db(getDbName()), connecting: null };
}

function getMongoState(): MongoState {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");
  const existing = globalForMongo.__binlyMongo;
  if (existing && existing.uri === uri) return existing;
  const state = createState(uri);
  globalForMongo.__binlyMongo = state;
  return state;
}

export function getMongoClient(): MongoClient {
  return getMongoState().client;
}

export function getMongoDb(): Db {
  return getMongoState().db;
}

/**
 * Ensure the shared MongoClient is connected before an auth/database operation.
 *
 * The bundled driver keeps a client's topology closed after a failed or timed-out
 * connect, which makes every later operation on that client fail with
 * MongoTopologyClosedError. Calling connect() again builds a fresh topology
 * instead of reusing the dead one, so a transient Atlas error can recover on the
 * next request in the same serverless instance.
 */
export async function ensureMongo(): Promise<MongoClient> {
  const state = getMongoState();
  if (state.connecting) {
    try {
      return await state.connecting;
    } catch {
      // Previous attempt failed; fall through and retry with a fresh topology.
    }
  }
  const attempt = state.client.connect();
  state.connecting = attempt;
  try {
    const client = await attempt;
    if (state.connecting === attempt) state.connecting = null;
    return client;
  } catch (error) {
    if (state.connecting === attempt) state.connecting = null;
    throw error;
  }
}
