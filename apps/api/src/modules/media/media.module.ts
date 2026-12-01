import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { CloudinaryConfigService } from "./cloudinary-config.service.js"
import {
  CLOUDINARY_FETCH,
  type CloudinaryFetch,
  MediaService,
} from "./media.service.js"

/**
 * Cấu hình Cloudinary và chuyển ảnh tạm khi lưu; module nghiệp vụ import module
 * này (không import UploadsModule) để tránh vòng phụ thuộc.
 */
@Module({
  imports: [ConfigModule],
  providers: [
    CloudinaryConfigService,
    MediaService,
    {
      provide: CLOUDINARY_FETCH,
      useValue: ((url, init) => fetch(url, init)) satisfies CloudinaryFetch,
    },
  ],
  exports: [CloudinaryConfigService, MediaService],
})
export class MediaModule {}
