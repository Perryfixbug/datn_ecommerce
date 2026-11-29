import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from "@nestjs/common"
import { AccessTokenGuard } from "../auth/access-token.guard.js"

/** NoAuth | BearerAuth: không gửi Authorization thì cho qua; gửi token sai thì trả 401. */
@Injectable()
export class OptionalAccessTokenGuard implements CanActivate {
  constructor(private readonly guard: AccessTokenGuard) {}

  canActivate(context: ExecutionContext) {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined> }>()
    if (request.headers.authorization === undefined) return true
    return this.guard.canActivate(context)
  }
}
