import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors?: Record<string, string[] | undefined>;
  readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    status = 400,
    options?: {
      fieldErrors?: Record<string, string[] | undefined>;
      details?: Record<string, unknown>;
    },
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.fieldErrors = options?.fieldErrors;
    this.details = options?.details;
  }
}

export function jsonOk<T>(data: T, status = 200, headers?: HeadersInit) {
  return NextResponse.json(
    { data },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...headers,
      },
    },
  );
}

export function jsonError(
  code: string,
  message: string,
  status: number,
  options?: {
    fieldErrors?: Record<string, string[] | undefined>;
    details?: Record<string, unknown>;
  },
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(options?.fieldErrors ? { fieldErrors: options.fieldErrors } : {}),
        ...(options?.details ? { details: options.details } : {}),
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export function handleRouteError(err: unknown) {
  if (err instanceof AppError) {
    return jsonError(err.code, err.message, err.status, {
      fieldErrors: err.fieldErrors,
      details: err.details,
    });
  }
  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "_root";
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return jsonError("VALIDATION_ERROR", "Please check the highlighted fields and try again.", 400, {
      fieldErrors,
    });
  }
  console.error("[API Error]", err instanceof Error ? err.message : "Unknown error");
  return jsonError("INTERNAL_ERROR", "An unexpected server error occurred. Please try again.", 500);
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const allowedOrigin = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL;

  try {
    const originUrl = new URL(origin);
    if (host && originUrl.host === host) return;
    if (allowedOrigin && new URL(allowedOrigin).origin === originUrl.origin) return;
  } catch {
    throw new AppError("FORBIDDEN_ORIGIN", "Invalid request origin.", 403);
  }
  throw new AppError("FORBIDDEN_ORIGIN", "Cross-origin mutation requests are not allowed.", 403);
}
