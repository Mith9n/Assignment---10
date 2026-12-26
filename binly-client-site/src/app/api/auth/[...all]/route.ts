import { auth } from "@/lib/auth";
import { ensureMongo } from "@/lib/mongo";
import { toNextJsHandler } from "better-auth/next-js";

const handlers = toNextJsHandler(auth);

async function withMongo(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    await ensureMongo();
    return handler(request);
  };
}

export const GET = withMongo(handlers.GET);
export const POST = withMongo(handlers.POST);
