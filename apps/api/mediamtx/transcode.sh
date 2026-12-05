#!/bin/sh
# Chuyển mã luồng gốc của người bán thành hai luồng cho người xem WebRTC:
# - <path>_hd: giữ nguyên video 720p (H264 baseline từ OBS/camera), âm thanh sang Opus.
# - <path>_sd: video 854×480 H264 baseline ~1 Mbps, âm thanh Opus.
# MediaMTX truyền MTX_PATH, RTSP_PORT; MEDIA_SECRET là mật khẩu của tài khoản nội bộ
# "transcoder" mà hook xác thực của API chấp nhận.
set -eu

auth="transcoder:${MEDIA_SECRET}"
base="rtsp://${auth}@127.0.0.1:${RTSP_PORT}"

exec ffmpeg -hide_banner -loglevel warning \
  -rtsp_transport tcp -i "${base}/${MTX_PATH}" \
  -map 0:v:0 -map 0:a:0? \
  -c:v copy \
  -c:a libopus -b:a 96k -ar 48000 -ac 2 \
  -f rtsp -rtsp_transport tcp "${base}/${MTX_PATH}_hd" \
  -map 0:v:0 -map 0:a:0? \
  -vf "scale=-2:480" -c:v libx264 -profile:v baseline -preset veryfast \
  -tune zerolatency -pix_fmt yuv420p -b:v 1000k -maxrate 1200k -bufsize 2000k \
  -g 60 -keyint_min 60 \
  -c:a libopus -b:a 64k -ar 48000 -ac 2 \
  -f rtsp -rtsp_transport tcp "${base}/${MTX_PATH}_sd"
