interface ErrorDetail {
  field?: string
  code: string
  message: string
}

interface ErrorBody {
  code: string
  message: string
  details?: ErrorDetail[]
  correlationId?: string
}

export interface ErrorResponse {
  error: ErrorBody
}
