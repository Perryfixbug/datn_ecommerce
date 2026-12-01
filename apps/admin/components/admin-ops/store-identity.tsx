"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@shared/ui/components/dialog"

import { safeEvidenceUrl } from "../admin-monitor/monitor-utils"
import type { StoreDetail } from "./ops-helpers"
import { pillOutline } from "./ops-ui"

type Verification = StoreDetail["verification"]
type Side = "front" | "back"

function IdImageThumb({
  side,
  url,
  onOpen,
}: {
  side: Side
  url: string | undefined
  onOpen: () => void
}) {
  const t = useTranslations("adminOps.storeReview.identity")
  const label = t(side)
  return (
    <figure className="grid gap-1.5">
      <figcaption className="text-xs text-[#6b6863]">{label}</figcaption>
      {url ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={t("enlarge", { side: label.toLowerCase() })}
          className="block overflow-hidden rounded-md border border-[#ddd5cb] bg-white focus-visible:ring-2 focus-visible:ring-[#247456] focus-visible:outline-none"
        >
          {/* Ảnh CCCD là URL lưu trữ tùy ý của người bán nên dùng thẻ img thuần. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={label}
            className="aspect-[1.58] w-full object-cover"
          />
        </button>
      ) : (
        <span className="grid aspect-[1.58] w-full place-items-center rounded-md border border-dashed border-[#d8ccbe] bg-white/60 px-2 text-center text-xs text-[#8a857e]">
          {t("unavailable")}
        </span>
      )}
    </figure>
  )
}

/**
 * Số CCCD đã che và ảnh hai mặt để nhân viên đối chiếu khi duyệt. API chỉ trả
 * ảnh cho người có quyền duyệt; URL null hoặc không phải http(s) coi như
 * không có ảnh.
 */
export function StoreIdentity({
  verification,
}: {
  verification: Verification
}) {
  const t = useTranslations("adminOps.storeReview.identity")
  const [openSide, setOpenSide] = useState<Side | null>(null)
  const urls: Record<Side, string | undefined> = {
    front: verification.idFrontUrl
      ? safeEvidenceUrl(verification.idFrontUrl)
      : undefined,
    back: verification.idBackUrl
      ? safeEvidenceUrl(verification.idBackUrl)
      : undefined,
  }
  const openUrl = openSide ? urls[openSide] : undefined

  return (
    <div className="grid gap-4">
      <dl className="flex justify-between gap-6 text-sm">
        <dt className="text-[#6b6863]">{t("number")}</dt>
        <dd className="font-semibold text-[#252821] tabular-nums">
          {verification.idNumberMasked ?? "—"}
        </dd>
      </dl>

      <div className="grid grid-cols-2 gap-3">
        {(["front", "back"] as const).map((side) => (
          <IdImageThumb
            key={side}
            side={side}
            url={urls[side]}
            onOpen={() => setOpenSide(side)}
          />
        ))}
      </div>
      {!urls.front && !urls.back && (
        <p role="note" className="text-xs text-[#6b6863]">
          {t("imagesHidden")}
        </p>
      )}

      <Dialog
        open={Boolean(openSide && openUrl)}
        onOpenChange={(open) => {
          if (!open) setOpenSide(null)
        }}
      >
        <DialogContent className="bg-[#f9f6f2] text-[#252821] sm:max-w-3xl">
          <DialogTitle className="text-lg font-semibold">
            {openSide ? t(openSide) : ""}
          </DialogTitle>
          <DialogDescription className="text-[#6b6863]">
            {t("dialogDescription")}
          </DialogDescription>
          {openUrl && openSide && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={openUrl}
              alt={t(openSide)}
              className="max-h-[70vh] w-full rounded-md object-contain"
            />
          )}
          <DialogFooter className="gap-2 border-[#ddd5cb] bg-[#f3efe9]">
            {openUrl && (
              <a
                href={openUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={pillOutline}
              >
                {t("openNewTab")}
              </a>
            )}
            <button
              type="button"
              className={pillOutline}
              onClick={() => setOpenSide(null)}
            >
              {t("close")}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
