// Dựng hoặc cập nhật tri thức chatbot C-054: embedding sản phẩm đang công khai và
// chính sách sàn bằng multilingual-e5-small chạy tại chỗ, lưu bảng KienThucChatbot.
// Chỉ embedding đoạn mới hoặc đã đổi nội dung; xóa đoạn của sản phẩm không còn bán.
// Chạy lại sau khi import hoặc sửa nhiều sản phẩm. Cần DATABASE_URL; lần đầu tải
// model khoảng 118 MB từ Hugging Face.
import { syncKnowledge } from "../src/modules/chatbot/chatbot-indexer.js"
import { chatbotScriptEnv } from "./chatbot-script-env.js"

const { db, embed } = chatbotScriptEnv()

async function main() {
  const result = await syncKnowledge(db, embed, {
    log: (line) => console.log(line),
  })
  console.log(
    `Xong: ${result.total} đoạn, embedding mới ${result.embedded}, giữ nguyên ${result.unchanged}, xóa ${result.removed}.`
  )
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
