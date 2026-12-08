import { createHash } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { EMBEDDING_DIMENSIONS, normalize } from "./chatbot-knowledge.js"

// Embedding chạy ngay trong tiến trình Node bằng multilingual-e5-small (ONNX lượng
// tử hóa q8, 384 chiều): không gọi API ngoài, không giới hạn lượt, không gửi dữ liệu
// sản phẩm ra ngoài. Dùng onnxruntime-web (WebAssembly) vì image API chạy Alpine
// (musl) mà onnxruntime-node chỉ có bản dựng cho glibc.

const REPO = "Xenova/multilingual-e5-small"
/** Cố định commit để model không đổi ngầm; đổi commit thì phải index lại. */
const REVISION = "761b726dd34fb83930e26aab4e9ac3899aa1fa78"
const FILES = {
  model: {
    path: "onnx/model_quantized.onnx",
    sha256: "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193",
  },
  tokenizer: {
    path: "tokenizer.json",
    sha256: "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
  },
  tokenizerConfig: {
    path: "tokenizer_config.json",
    sha256: "a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b",
  },
} as const
/** Giới hạn ngữ cảnh của model (XLM-R). */
const MAX_TOKENS = 512
/** Lô nhỏ để giữ bộ nhớ thấp: lô 32 đoạn dài đã chiếm khoảng 1 GB. */
const BATCH = 8

type Session = {
  inputNames: readonly string[]
  outputNames: readonly string[]
  run(
    feeds: Record<string, unknown>
  ): Promise<Record<string, { data: unknown; dims: readonly number[] }>>
}
type Loaded = {
  session: Session
  tensor: (data: BigInt64Array, dims: number[]) => unknown
  encode: (text: string) => number[]
}

/**
 * Mean pooling theo attention mask rồi chuẩn hóa độ dài 1. `data` là đầu ra
 * [số câu × độ dài × số chiều]; `lengths` là số token thật của từng câu.
 */
export function meanPool(
  data: ArrayLike<number>,
  width: number,
  dimensions: number,
  lengths: number[]
) {
  return lengths.map((length, row) => {
    const sum = new Array<number>(dimensions).fill(0)
    for (let token = 0; token < length; token++) {
      const offset = (row * width + token) * dimensions
      for (let k = 0; k < dimensions; k++) sum[k]! += data[offset + k]!
    }
    return normalize(sum)
  })
}

async function cachedFile(dir: string, file: { path: string; sha256: string }) {
  const target = join(dir, file.path.replaceAll("/", "_"))
  const check = (bytes: Buffer) =>
    createHash("sha256").update(bytes).digest("hex") === file.sha256
  const cached = await readFile(target).catch(() => null)
  if (cached && check(cached)) return cached
  const response = await fetch(
    `https://huggingface.co/${REPO}/resolve/${REVISION}/${file.path}`
  )
  if (!response.ok)
    throw new Error(`Tải ${file.path} lỗi HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (!check(bytes)) throw new Error(`Mã băm ${file.path} không khớp`)
  await mkdir(dir, { recursive: true })
  const temporary = `${target}.${process.pid}.tmp`
  await writeFile(temporary, bytes)
  await rename(temporary, target)
  return bytes
}

async function load(): Promise<Loaded> {
  const dir = join(tmpdir(), "anha-embedding", REVISION)
  const [model, tokenizerJson, tokenizerConfig] = await Promise.all([
    cachedFile(dir, FILES.model),
    cachedFile(dir, FILES.tokenizer),
    cachedFile(dir, FILES.tokenizerConfig),
  ])
  const [ort, { Tokenizer }] = await Promise.all([
    import("onnxruntime-web"),
    import("@huggingface/tokenizers"),
  ])
  ort.env.wasm.numThreads = 1
  const session = (await ort.InferenceSession.create(
    model
  )) as unknown as Session
  const tokenizer = new Tokenizer(
    JSON.parse(tokenizerJson.toString("utf8")),
    JSON.parse(tokenizerConfig.toString("utf8"))
  )
  return {
    session,
    tensor: (data, dims) => new ort.Tensor("int64", data, dims),
    encode: (text) => tokenizer.encode(text).ids.slice(0, MAX_TOKENS),
  }
}

/**
 * Bộ embedding cục bộ. Lần đầu tải model (khoảng 118 MB, kiểm tra SHA-256) vào
 * thư mục cache rồi nạp; các lần gọi chạy tuần tự vì phiên ONNX dùng chung.
 */
export class LocalEmbedder {
  private loading: Promise<Loaded> | null = null
  private queue: Promise<unknown> = Promise.resolve()

  private ready() {
    this.loading ??= load().catch((error: unknown) => {
      this.loading = null
      throw error
    })
    return this.loading
  }

  /** Tải và nạp model trước để câu hỏi đầu tiên không phải chờ. */
  async warmUp() {
    await this.ready()
  }

  embed(texts: string[]): Promise<number[][]> {
    const run = this.queue.then(async () => {
      const loaded = await this.ready()
      const vectors: number[][] = []
      for (let start = 0; start < texts.length; start += BATCH)
        vectors.push(
          ...(await this.batch(loaded, texts.slice(start, start + BATCH)))
        )
      return vectors
    })
    this.queue = run.catch(() => undefined)
    return run
  }

  private async batch({ session, tensor, encode }: Loaded, texts: string[]) {
    const encoded = texts.map(encode)
    const width = Math.max(1, ...encoded.map((ids) => ids.length))
    const ids = new BigInt64Array(texts.length * width)
    const mask = new BigInt64Array(texts.length * width)
    encoded.forEach((row, i) =>
      row.forEach((id, j) => {
        ids[i * width + j] = BigInt(id)
        mask[i * width + j] = 1n
      })
    )
    const dims = [texts.length, width]
    const feeds: Record<string, unknown> = {
      input_ids: tensor(ids, dims),
      attention_mask: tensor(mask, dims),
    }
    if (session.inputNames.includes("token_type_ids"))
      feeds.token_type_ids = tensor(new BigInt64Array(ids.length), dims)
    const output = (await session.run(feeds))[session.outputNames[0]!]!
    const dimensions = output.dims[2]!
    if (dimensions !== EMBEDDING_DIMENSIONS)
      throw new Error(`Model trả ${dimensions} chiều`)
    return meanPool(
      output.data as Float32Array,
      width,
      dimensions,
      encoded.map((row) => row.length)
    )
  }
}
