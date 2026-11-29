import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ShopNotificationsModule } from "../shop-notifications/shop-notifications.module.js"
import { ShopOrdersModule } from "../shop-orders/shop-orders.module.js"
import { AdminReturnDisputesController } from "./admin-return-disputes.controller.js"
import { AdminReturnDisputesService } from "./admin-return-disputes.service.js"
import { DisputePermissionsGuard } from "./dispute-permissions.guard.js"

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    ShopOrdersModule,
    ShopNotificationsModule,
  ],
  controllers: [AdminReturnDisputesController],
  providers: [AdminReturnDisputesService, DisputePermissionsGuard],
})
export class AdminReturnDisputesModule {}
