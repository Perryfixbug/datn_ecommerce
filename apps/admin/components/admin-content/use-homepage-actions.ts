"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getHomepageGetHomepageQueryKey,
  getHomepagePreviewHomepageQueryKey,
  useHomepageCreateHomepageAd,
  useHomepageCreateHomepageBanner,
  useHomepageCreateHomepageCategorySection,
  useHomepageDeleteHomepageAd,
  useHomepageDeleteHomepageBanner,
  useHomepageDeleteHomepageCategorySection,
  useHomepagePublishHomepage,
  useHomepageReorderHomepage,
  useHomepageUpdateHomepageAd,
  useHomepageUpdateHomepageBanner,
  useHomepageUpdateHomepageCategorySection,
  type HomepageCreateHomepageBannerMutationBody,
  type HomepageCreateHomepageCategorySectionMutationBody,
} from "@shared/api-client/admin"

import { apiErrorKind, readApiError } from "./api-error"
import type { HomepageConfig, HomepageItem } from "./homepage-helpers"

export type MediaPayload = HomepageCreateHomepageBannerMutationBody
export type CategorySectionPayload =
  HomepageCreateHomepageCategorySectionMutationBody

type Callbacks = {
  onSuccess?: (config: HomepageConfig) => void
  onError?: (error: unknown) => void
}

/**
 * Gom các mutation trang chủ theo loại thành phần. Mọi mutation trả về cấu
 * hình mới nên ghi thẳng vào cache rồi invalidate để đồng bộ phiên bản; lỗi
 * 409 (phiên bản cũ) tự tải lại cấu hình.
 */
export function useHomepageActions() {
  const queryClient = useQueryClient()
  const configKey = getHomepageGetHomepageQueryKey()

  const settle = async (config: HomepageConfig) => {
    queryClient.setQueryData(configKey, config)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: configKey }),
      queryClient.invalidateQueries({
        queryKey: getHomepagePreviewHomepageQueryKey(),
      }),
    ])
  }
  const onError = (error: unknown) => {
    if (apiErrorKind(readApiError(error)) === "conflict")
      void queryClient.invalidateQueries({ queryKey: configKey })
  }
  const options = { mutation: { onSuccess: settle, onError } }

  const createBanner = useHomepageCreateHomepageBanner(options)
  const updateBanner = useHomepageUpdateHomepageBanner(options)
  const deleteBanner = useHomepageDeleteHomepageBanner(options)
  const createAd = useHomepageCreateHomepageAd(options)
  const updateAd = useHomepageUpdateHomepageAd(options)
  const deleteAd = useHomepageDeleteHomepageAd(options)
  const createSection = useHomepageCreateHomepageCategorySection(options)
  const updateSection = useHomepageUpdateHomepageCategorySection(options)
  const deleteSection = useHomepageDeleteHomepageCategorySection(options)
  const reorder = useHomepageReorderHomepage(options)
  const publish = useHomepagePublishHomepage(options)

  const all = [
    createBanner,
    updateBanner,
    deleteBanner,
    createAd,
    updateAd,
    deleteAd,
    createSection,
    updateSection,
    deleteSection,
    reorder,
    publish,
  ]

  const saveMedia = (
    kind: "banner" | "ad",
    itemId: string | undefined,
    data: MediaPayload,
    callbacks: Callbacks
  ) => {
    if (kind === "banner") {
      if (itemId) updateBanner.mutate({ itemId, data }, callbacks)
      else createBanner.mutate({ data }, callbacks)
    } else if (itemId) updateAd.mutate({ itemId, data }, callbacks)
    else createAd.mutate({ data }, callbacks)
  }

  const saveSection = (
    itemId: string | undefined,
    data: CategorySectionPayload,
    callbacks: Callbacks
  ) => {
    if (itemId) updateSection.mutate({ itemId, data }, callbacks)
    else createSection.mutate({ data }, callbacks)
  }

  const removeItem = (
    item: HomepageItem,
    version: number,
    callbacks: Callbacks
  ) => {
    const variables = { itemId: item.itemId, params: { version } }
    if (item.kind === "banner") deleteBanner.mutate(variables, callbacks)
    else if (item.kind === "ad") deleteAd.mutate(variables, callbacks)
    else deleteSection.mutate(variables, callbacks)
  }

  /** Bật/tắt một thành phần bằng cách gửi lại toàn bộ dữ liệu với `enabled` mới. */
  const setEnabled = (
    item: HomepageItem,
    enabled: boolean,
    version: number,
    callbacks: Callbacks
  ) => {
    const schedule = { startsAt: item.startsAt, endsAt: item.endsAt }
    if (item.kind === "category-section") {
      saveSection(
        item.itemId,
        {
          version,
          title: item.title,
          categoryIds: item.categoryIds,
          enabled,
          ...schedule,
        },
        callbacks
      )
      return
    }
    saveMedia(
      item.kind,
      item.itemId,
      {
        version,
        title: item.title,
        imageUrl: item.imageUrl ?? "",
        targetUrl: item.targetUrl ?? "",
        enabled,
        ...schedule,
      },
      callbacks
    )
  }

  return {
    saveMedia,
    saveSection,
    removeItem,
    setEnabled,
    reorder: (itemIds: string[], version: number, callbacks: Callbacks) =>
      reorder.mutate({ data: { version, itemIds } }, callbacks),
    publish: (version: number, callbacks: Callbacks) =>
      publish.mutate({ data: { version } }, callbacks),
    isPublishing: publish.isPending,
    isReordering: reorder.isPending,
    isPending: all.some((mutation) => mutation.isPending),
  }
}

export type HomepageActions = ReturnType<typeof useHomepageActions>
