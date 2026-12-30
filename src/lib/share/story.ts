export type ShareDataInput = {
  title: string;
  text: string;
  url: string;
};

export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

export type ShareHooks = {
  share?: (data: ShareDataInput) => Promise<void>;
  writeClipboard?: (text: string) => Promise<void>;
};

export function buildStoryPath(storyId: string): string {
  return `/story/${encodeURIComponent(storyId)}`;
}

export function buildStoryUrl(storyId: string, origin: string): string {
  return new URL(buildStoryPath(storyId), origin).toString();
}

export async function shareStoryLink(
  input: ShareDataInput,
  hooks: ShareHooks = {},
): Promise<ShareOutcome> {
  if (hooks.share) {
    try {
      await hooks.share(input);
      return "shared";
    } catch (error) {
      if (
        (error instanceof DOMException || error instanceof Error) &&
        error.name === "AbortError"
      ) {
        return "cancelled";
      }
    }
  }

  if (hooks.writeClipboard) {
    try {
      await hooks.writeClipboard(input.url);
      return "copied";
    } catch {
      return "failed";
    }
  }

  return "failed";
}

export async function shareStoryInBrowser(input: ShareDataInput): Promise<ShareOutcome> {
  if (typeof navigator === "undefined") {
    return "failed";
  }

  const hooks: ShareHooks = {};

  if (typeof navigator.share === "function") {
    hooks.share = (data) => navigator.share(data);
  }

  if (typeof navigator.clipboard?.writeText === "function") {
    hooks.writeClipboard = (text) => navigator.clipboard.writeText(text);
  }

  return shareStoryLink(input, hooks);
}
