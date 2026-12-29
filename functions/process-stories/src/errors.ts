export class StoryError extends Error {
  readonly code: string;
  readonly permanent: boolean;

  constructor(code: string, options: { permanent: boolean; message?: string }) {
    super(options.message ?? code);
    this.name = "StoryError";
    this.code = code;
    this.permanent = options.permanent;
  }
}

export class LlmError extends Error {
  readonly kind: "config" | "transient";
  readonly code: string;
  readonly status?: number;

  constructor(
    message: string,
    options: { kind: "config" | "transient"; code: string; status?: number },
  ) {
    super(message);
    this.name = "LlmError";
    this.kind = options.kind;
    this.code = options.code;
    this.status = options.status;
  }
}
