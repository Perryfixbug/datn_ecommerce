import { createHash } from "node:crypto"
import { gzipSync } from "node:zlib"
import { ConfigService } from "@nestjs/config"
import {
  RecommendationCandidatesService,
  type ObjectReader,
} from "../src/modules/shop-catalog/recommendation-candidates.service.js"

const BUCKET = "anha-recs"

function candidatesFile(runId: string, extra: object = {}) {
  return gzipSync(
    JSON.stringify({
      schema_version: 1,
      run_id: runId,
      score_range: [0, 1],
      users: {
        "7": [
          ["2", 0.9],
          ["bad", 0.5],
          ["3", 1.5],
        ],
      },
      products: {
        "1": [
          ["2", 1],
          ["3", 0.25],
        ],
      },
      ...extra,
    })
  )
}

function storage(runId: string, file = candidatesFile(runId), sha?: string) {
  const objects = new Map<string, Buffer>()
  const key = `recommendation/runs/${runId}/training/candidates.json.gz`
  objects.set(key, file)
  objects.set(
    "recommendation/latest.json",
    Buffer.from(
      JSON.stringify({
        schema_version: 1,
        run_id: runId,
        candidates_key: key,
        size: file.length,
        sha256: sha ?? createHash("sha256").update(file).digest("hex"),
      })
    )
  )
  const reads: string[] = []
  const reader: ObjectReader = async (bucket, objectKey) => {
    expect(bucket).toBe(BUCKET)
    reads.push(objectKey)
    const value = objects.get(objectKey)
    if (!value) throw new Error("NoSuchKey")
    return value
  }
  return { objects, reads, reader }
}

const config = (uri?: string) =>
  new ConfigService(uri ? { RECOMMENDATION_S3_URI: uri } : {})

describe("RecommendationCandidatesService", () => {
  it("thiếu cấu hình thì không đọc S3 và trả null", async () => {
    const { reads, reader } = storage("run-1")
    const service = new RecommendationCandidatesService(config(), reader)
    await service.refresh()
    expect(service.get()).toBeNull()
    expect(reads).toEqual([])
  })

  it("nạp theo latest.json, bỏ ID/điểm sai và chỉ tải lại khi run đổi", async () => {
    const store = storage("run-1")
    const service = new RecommendationCandidatesService(
      config(`s3://${BUCKET}/recommendation/`),
      store.reader
    )
    await service.refresh()
    const loaded = service.get()!
    expect(loaded.runId).toBe("run-1")
    expect(loaded.users.get(7n)).toEqual(new Map([[2n, 0.9]]))
    expect(loaded.products.get(1n)).toEqual(
      new Map([
        [2n, 1],
        [3n, 0.25],
      ])
    )
    // File của run cũ chưa có danh sách phổ biến: coi như rỗng.
    expect(loaded.popular.size).toBe(0)
    await service.refresh()
    // Lần hai chỉ đọc latest.json vì run không đổi.
    expect(store.reads.filter((key) => key.endsWith(".gz"))).toHaveLength(1)
  })

  it("nạp danh sách phổ biến, bỏ ID/điểm sai", async () => {
    const store = storage(
      "run-2",
      candidatesFile("run-2", {
        popular: [
          ["5", 1],
          ["x", 0.4],
          ["6", -0.1],
          ["7", 0.3],
        ],
      })
    )
    const service = new RecommendationCandidatesService(
      config(`s3://${BUCKET}/recommendation/`),
      store.reader
    )
    await service.refresh()
    expect(service.get()?.popular).toEqual(
      new Map([
        [5n, 1],
        [7n, 0.3],
      ])
    )
  })

  it("checksum sai hoặc S3 lỗi thì giữ bản đã nạp", async () => {
    const good = storage("run-1")
    let reader: ObjectReader = good.reader
    const service = new RecommendationCandidatesService(
      config(`s3://${BUCKET}/recommendation`),
      (bucket, key) => reader(bucket, key)
    )
    await service.refresh()
    reader = storage("run-2", candidatesFile("run-2"), "0".repeat(64)).reader
    await service.refresh()
    expect(service.get()?.runId).toBe("run-1")
    reader = async () => {
      throw new Error("AccessDenied")
    }
    await service.refresh()
    expect(service.get()?.runId).toBe("run-1")
  })

  it("file sai định dạng thì không nạp", async () => {
    const file = candidatesFile("run-1", { score_range: [0, 100] })
    const service = new RecommendationCandidatesService(
      config(`s3://${BUCKET}/recommendation`),
      storage("run-1", file).reader
    )
    await service.refresh()
    expect(service.get()).toBeNull()
  })

  it("get() không chờ S3, chỉ kích hoạt làm mới nền khi quá hạn", async () => {
    const store = storage("run-1")
    const service = new RecommendationCandidatesService(
      config(`s3://${BUCKET}/recommendation`),
      store.reader
    )
    expect(service.get(0)).toBeNull()
    await service.refresh(0)
    expect(service.get(1)?.runId).toBe("run-1")
    const reads = store.reads.length
    service.get(2)
    expect(store.reads.length).toBe(reads)
  })
})
