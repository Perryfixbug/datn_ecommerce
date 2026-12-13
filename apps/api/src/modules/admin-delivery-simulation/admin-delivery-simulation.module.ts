import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ShopOrdersModule } from "../shop-orders/shop-orders.module.js"
import { AdminDeliverySimulationController } from "./admin-delivery-simulation.controller.js"
import { AdminDeliverySimulationService } from "./admin-delivery-simulation.service.js"
import { DeliverySimulationPermissionsGuard } from "./delivery-simulation-permissions.guard.js"

@Module({
  imports: [ConfigModule, DatabaseModule, AuthModule, ShopOrdersModule],
  controllers: [AdminDeliverySimulationController],
  providers: [
    AdminDeliverySimulationService,
    DeliverySimulationPermissionsGuard,
  ],
})
export class AdminDeliverySimulationModule {}
