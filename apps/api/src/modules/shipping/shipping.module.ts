import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import {
  GHN_FETCH,
  GhnClientService,
  type GhnFetch,
} from "./ghn-client.service.js"
import { GhnConfigService } from "./ghn-config.service.js"
import { GhnLocationsService } from "./ghn-locations.service.js"
import { ShippingFeeService } from "./shipping-fee.service.js"

/** Tích hợp GHN: tính phí giao khi checkout (địa chỉ mới 2 cấp). */
@Module({
  imports: [ConfigModule],
  providers: [
    GhnConfigService,
    GhnClientService,
    GhnLocationsService,
    ShippingFeeService,
    {
      provide: GHN_FETCH,
      useValue: ((url, init) => fetch(url, init)) satisfies GhnFetch,
    },
  ],
  exports: [ShippingFeeService],
})
export class ShippingModule {}
