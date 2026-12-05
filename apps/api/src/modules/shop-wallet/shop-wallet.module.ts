import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AccountModule } from "../account/account.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { VnpayConfigService } from "../shop-checkout/vnpay-config.service.js"
import { ShopNotificationsModule } from "../shop-notifications/shop-notifications.module.js"
import { ShopWalletController } from "./shop-wallet.controller.js"
import { ShopWalletService } from "./shop-wallet.service.js"
import { WalletFundsService } from "./wallet-funds.service.js"
import { WalletPinRecoveryService } from "./wallet-pin-recovery.service.js"
import { WalletTopUpService } from "./wallet-top-up.service.js"

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    AccountModule,
    ConfigModule,
    ShopNotificationsModule,
  ],
  controllers: [ShopWalletController],
  providers: [
    ShopWalletService,
    WalletFundsService,
    WalletPinRecoveryService,
    WalletTopUpService,
    VnpayConfigService,
  ],
  // Ví người bán dùng chung PIN/rút tiền; IPN VNPay chuyển phiên nạp ví sang đây.
  exports: [WalletFundsService, WalletPinRecoveryService, WalletTopUpService],
})
export class ShopWalletModule {}
