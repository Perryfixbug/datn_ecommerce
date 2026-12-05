import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { SellerOrdersModule } from "../seller-orders/seller-orders.module.js"
import { MediaModule } from "../media/media.module.js"
import { ShopNotificationsModule } from "../shop-notifications/shop-notifications.module.js"
import { AdminStoreInfoChangesService } from "./admin-store-info-changes.service.js"
import { AdminStoresController } from "./admin-stores.controller.js"
import { AdminStoresService } from "./admin-stores.service.js"
import { StorePermissionsGuard } from "./store-permissions.guard.js"

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    SellerOrdersModule,
    MediaModule,
    ShopNotificationsModule,
  ],
  controllers: [AdminStoresController],
  providers: [
    AdminStoresService,
    AdminStoreInfoChangesService,
    StorePermissionsGuard,
  ],
})
export class AdminStoresModule {}
