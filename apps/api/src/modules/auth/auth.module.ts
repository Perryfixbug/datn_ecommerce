import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AccessTokenGuard } from "./access-token.guard.js"
import { AuthController } from "./auth.controller.js"
import { AuthService } from "./auth.service.js"
import { JwtService } from "./jwt.service.js"
import { PasswordService } from "./password.service.js"

@Module({
  imports: [DatabaseModule, ConfigModule],
  controllers: [AuthController],
  providers: [AuthService, JwtService, PasswordService, AccessTokenGuard],
  exports: [AuthService, JwtService, AccessTokenGuard, PasswordService],
})
export class AuthModule {}
