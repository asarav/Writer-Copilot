export class IpcError extends Error {
  readonly code: string;
  readonly details?: string;

  constructor(code: string, message: string, details?: string) {
    super(message);
    this.name = "IpcError";
    this.code = code;
    this.details = details;
  }
}

export function toIpcError(error: unknown): IpcError {
  if (error instanceof IpcError) return error;
  if (typeof error === "object" && error !== null) {
    const candidate = error as { code?: unknown; message?: unknown; details?: unknown };
    if (typeof candidate.message === "string") {
      return new IpcError(
        typeof candidate.code === "string" ? candidate.code : "unknown_error",
        candidate.message,
        typeof candidate.details === "string" ? candidate.details : undefined,
      );
    }
  }
  if (error instanceof Error) {
    return new IpcError("unknown_error", error.message);
  }
  return new IpcError("unknown_error", "Something went wrong. Please try again.");
}

export function errorMessage(error: unknown): string {
  return toIpcError(error).message;
}
