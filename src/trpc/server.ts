import "server-only";
import { cache } from "react";
import { createCaller } from "@/server/trpc/router";
import { createContext } from "@/server/trpc/trpc";

/** tRPC caller for Server Components: same procedures, no HTTP hop. */
export const api = cache(async () => createCaller(await createContext()));
