import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ShopCatalogModule } from "../shop-catalog/shop-catalog.module.js"
import { ShopOrdersModule } from "../shop-orders/shop-orders.module.js"
import { ChatbotIndexService } from "./chatbot-index.service.js"
import { ChatbotController } from "./chatbot.controller.js"
import { ChatbotService } from "./chatbot.service.js"
import { EmbeddingService } from "./embedding.service.js"
import { GeminiClientService } from "./gemini-client.service.js"

@Module({
  imports: [
    DatabaseModule,
    ConfigModule,
    AuthModule,
    ShopCatalogModule,
    ShopOrdersModule,
  ],
  controllers: [ChatbotController],
  providers: [
    ChatbotService,
    ChatbotIndexService,
    EmbeddingService,
    GeminiClientService,
  ],
})
export class ChatbotModule {}
