import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ShopOrdersModule } from "../shop-orders/shop-orders.module.js"
import { CheckoutQuoteService } from "./checkout-quote.service.js"
import { OrderPlacementService } from "./order-placement.service.js"
import {
  CheckoutController,
  CheckoutOrdersController,
  VnpayIpnController,
} from "./shop-checkout.controller.js"
import { VnpayConfigService } from "./vnpay-config.service.js"
import { VnpayPaymentService } from "./vnpay-payment.service.js"
import { ShippingModule } from "../shipping/shipping.module.js"
import { ShopWalletModule } from "../shop-wallet/shop-wallet.module.js"

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    ConfigModule,
    ShopOrdersModule,
    ShippingModule,
    ShopWalletModule,
  ],
  controllers: [
    CheckoutController,
    CheckoutOrdersController,
    VnpayIpnController,
  ],
  providers: [
    CheckoutQuoteService,
    OrderPlacementService,
    VnpayConfigService,
    VnpayPaymentService,
  ],
})
export class ShopCheckoutModule {}
