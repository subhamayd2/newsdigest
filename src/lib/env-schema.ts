import { z } from "zod";

/**
 * Treat empty strings in .env files as "not set" so optional IDs can fall back
 * to their defaults and required values produce a clear error.
 */
const optionalNonEmpty = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);

const httpUrl = z
  .url()
  .refine((value) => /^https?:\/\//i.test(value), { message: "must be an http(s) URL" });

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APPWRITE_ENDPOINT: httpUrl,
  NEXT_PUBLIC_APPWRITE_PROJECT_ID: z.string().trim().min(1),
  NEXT_PUBLIC_APP_URL: httpUrl,
});

export const serverEnvSchema = publicEnvSchema.extend({
  APPWRITE_API_KEY: z.string().trim().min(1),
  APPWRITE_DATABASE_ID: optionalNonEmpty,
  APPWRITE_TOPICS_COLLECTION_ID: optionalNonEmpty,
  APPWRITE_SUBTOPICS_COLLECTION_ID: optionalNonEmpty,
  APPWRITE_INTERESTS_COLLECTION_ID: optionalNonEmpty,
  APPWRITE_SOURCES_COLLECTION_ID: optionalNonEmpty,
  APPWRITE_STORIES_COLLECTION_ID: optionalNonEmpty,
  APPWRITE_PREFERENCES_COLLECTION_ID: optionalNonEmpty,
  APPWRITE_BOOKMARKS_COLLECTION_ID: optionalNonEmpty,
  CLIENT_IP_HEADER: optionalNonEmpty,
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

function describeIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const parsed = publicEnvSchema.safeParse(source);

  if (!parsed.success) {
    throw new Error(
      `Invalid public environment. Check .env.local against .env.example. ${describeIssues(parsed.error)}`,
    );
  }

  return parsed.data;
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const parsed = serverEnvSchema.safeParse(source);

  if (!parsed.success) {
    throw new Error(
      `Invalid server environment. Check .env.local against .env.example. ${describeIssues(parsed.error)}`,
    );
  }

  return parsed.data;
}
