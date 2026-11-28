import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { CasePermissionsGuard } from "../admin-cases/case-permissions.guard.js"
import { AuthModule } from "../auth/auth.module.js"
import { AdminCaseHistoryController } from "./admin-case-history.controller.js"
import { AdminCaseHistoryService } from "./admin-case-history.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [AdminCaseHistoryController],
  providers: [AdminCaseHistoryService, CasePermissionsGuard],
})
export class AdminCaseHistoryModule {}
