import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AccountModule } from "../account/account.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { MediaModule } from "../media/media.module.js"
import {
  BuyerAccountController,
  BuyerLocationsController,
  BuyerRegistrationController,
} from "./buyer-account.controller.js"
import { BuyerAccountService } from "./buyer-account.service.js"

@Module({
  imports: [DatabaseModule, AuthModule, AccountModule, MediaModule],
  controllers: [
    BuyerAccountController,
    BuyerRegistrationController,
    BuyerLocationsController,
  ],
  providers: [BuyerAccountService],
})
export class BuyerAccountModule {}
