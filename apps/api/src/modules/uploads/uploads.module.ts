import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { HomepageModule } from "../homepage/homepage.module.js"
import { MediaModule } from "../media/media.module.js"
import {
  AdminUploadsController,
  CloudinaryNotificationsController,
  ShopUploadsController,
} from "./uploads.controller.js"
import { UploadsService } from "./uploads.service.js"

/** Ký tải trực tiếp lên Cloudinary theo mục đích, vai trò và ngữ cảnh nghiệp vụ. */
@Module({
  imports: [DatabaseModule, AuthModule, MediaModule, HomepageModule],
  controllers: [
    ShopUploadsController,
    AdminUploadsController,
    CloudinaryNotificationsController,
  ],
  providers: [UploadsService],
})
export class UploadsModule {}
