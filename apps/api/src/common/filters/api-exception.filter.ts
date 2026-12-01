import {
  ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import type { ErrorResponse } from "../response/response.js"

type RequestHeaders = Record<string, string | string[] | undefined>

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name)

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<{
      status: (code: number) => { json: (body: ErrorResponse) => void }
    }>()
    const request = host
      .switchToHttp()
      .getRequest<{ headers: RequestHeaders }>()
    const correlationId = this.getCorrelationId(request)
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined

    if (!(exception instanceof HttpException)) {
      this.logger.error(
        {
          err: exception,
          correlationId,
        },
        exception instanceof Error ? exception.stack : undefined
      )
    }

    const body = this.toErrorResponse(exceptionResponse, request, correlationId)
    response.status(status).json(body)
  }

  private getCorrelationId(request: { headers: RequestHeaders }): string {
    const value = request.headers["x-correlation-id"]
    return typeof value === "string" && value ? value : randomUUID()
  }

  private toErrorResponse(
    exceptionResponse: string | object | undefined,
    request: { headers: RequestHeaders },
    correlationId: string
  ): ErrorResponse {
    if (typeof exceptionResponse === "object" && exceptionResponse !== null) {
      const value = exceptionResponse as Record<string, unknown>
      if ("error" in value && typeof value.error === "object") {
        return value as unknown as ErrorResponse
      }
      if (typeof value.code === "string" && typeof value.message === "string") {
        return {
          error: {
            code: value.code,
            message: value.message,
            details: Array.isArray(value.fieldErrors)
              ? value.fieldErrors.map((detail) => ({
                  code: "INVALID_FIELD",
                  message: String(detail),
                }))
              : undefined,
            correlationId,
          },
        }
      }
    }
    return {
      error: {
        code: "INTERNAL_ERROR",
        message:
          typeof exceptionResponse === "string"
            ? exceptionResponse
            : "Đã xảy ra lỗi máy chủ",
        correlationId,
      },
    }
  }
}
