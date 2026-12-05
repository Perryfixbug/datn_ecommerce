#!/bin/sh
# Ghép địa chỉ hook xác thực kèm secret rồi chạy MediaMTX. MEDIA_SECRET và MEDIA_AUTH_URL
# lấy từ biến môi trường của container (xem apps/api/mediamtx/README.md).
set -eu
: "${MEDIA_SECRET:?Thiếu MEDIA_SECRET}"
: "${MEDIA_AUTH_URL:?Thiếu MEDIA_AUTH_URL}"
export MTX_AUTHHTTPADDRESS="${MEDIA_AUTH_URL}?secret=${MEDIA_SECRET}"
exec /mediamtx /mediamtx.yml
