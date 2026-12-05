# Máy chủ media MediaMTX cho livestream

Livestream (S-055–S-058, C-067–C-069) dùng [MediaMTX](https://github.com/bluenviron/mediamtx) chạy cùng máy với API. Video đi giữa người bán, MediaMTX và người xem; API NestJS chỉ cấp stream key, xác thực qua hook và đọc trạng thái qua API của MediaMTX.

## Luồng dữ liệu

```text
OBS ──RTMP :1935──┐                                   ┌─ live<id>_hd (720p, chép video, Opus) ─┐
                  ├─► live<id> ──ffmpeg (transcode.sh)┤                                        ├─WHEP :8889─► người xem
Camera ─WHIP :8889┘                                   └─ live<id>_sd (480p x264 baseline, Opus)┘
```

- `mediamtx.yml`: cấu hình (RTMP, WebRTC, API nội bộ, hook xác thực).
- `transcode.sh`: chạy khi luồng `live<id>` sẵn sàng, tạo `_hd` và `_sd`.
- `entrypoint.sh`: ghép địa chỉ hook kèm `MEDIA_SECRET` rồi chạy MediaMTX.
- Hook `POST /api/v1/media/auth?secret=…` (module `livestreams`):
  - phát lên `live<id>` cần đúng stream key của phiên chưa kết thúc;
  - đọc `_hd`/`_sd` chỉ khi phiên `DangPhat` và gian hàng công khai;
  - tiến trình ffmpeg đăng nhập bằng user `transcoder` và `MEDIA_SECRET`.

## Biến môi trường

API (`apps/api/.env`, xem `.env.example`). Thiếu một biến thì các API livestream trả `503 LIVESTREAM_UNAVAILABLE`.

| Biến               | Ví dụ local             | Ý nghĩa                                                 |
| ------------------ | ----------------------- | ------------------------------------------------------- |
| `MEDIA_API_URL`    | `http://127.0.0.1:9997` | API điều khiển MediaMTX, chỉ mở trong mạng nội bộ       |
| `MEDIA_RTMP_URL`   | `rtmp://localhost:1935` | Địa chỉ RTMP đưa cho OBS                                |
| `MEDIA_WEBRTC_URL` | `http://localhost:8889` | Gốc URL WHIP/WHEP cho trình duyệt                       |
| `MEDIA_SECRET`     | chuỗi ngẫu nhiên dài    | Dùng chung giữa API và container MediaMTX; không commit |

Container MediaMTX cần `MEDIA_SECRET`, `MEDIA_AUTH_URL` (địa chỉ hook API nhìn từ container) và nên đặt `MTX_WEBRTCADDITIONALHOSTS` (IP công khai của máy) để trình duyệt kết nối ICE.

Storefront và seller đọc `LIVE_MEDIA_ORIGIN` lúc build để thêm vào CSP `connect-src` (mặc định `http://localhost:8889`).

## Chạy local

```sh
docker run -d --name anha-mediamtx \
  -e MEDIA_SECRET=<giống apps/api/.env> \
  -e MEDIA_AUTH_URL=http://host.docker.internal:4000/api/v1/media/auth \
  -e MTX_WEBRTCADDITIONALHOSTS=127.0.0.1 \
  -p 1935:1935 -p 8889:8889 -p 8189:8189/udp -p 127.0.0.1:9997:9997 \
  -v "$PWD/apps/api/mediamtx/mediamtx.yml:/mediamtx.yml:ro" \
  -v "$PWD/apps/api/mediamtx/transcode.sh:/transcode.sh:ro" \
  -v "$PWD/apps/api/mediamtx/entrypoint.sh:/entrypoint.sh:ro" \
  --entrypoint /bin/sh bluenviron/mediamtx:1.22.1-ffmpeg /entrypoint.sh
```

## Triển khai (do chủ dự án thực hiện)

Gợi ý service cho `docker-compose.yml`:

```yaml
mediamtx:
  image: bluenviron/mediamtx:1.22.1-ffmpeg
  restart: unless-stopped
  entrypoint: ["/bin/sh", "/entrypoint.sh"]
  env_file:
    - path: ./apps/api/.env
      required: true
      format: raw
  environment:
    MEDIA_AUTH_URL: http://api:4000/api/v1/media/auth
    MTX_WEBRTCADDITIONALHOSTS: <IP công khai>
  volumes:
    - ./apps/api/mediamtx/mediamtx.yml:/mediamtx.yml:ro
    - ./apps/api/mediamtx/transcode.sh:/transcode.sh:ro
    - ./apps/api/mediamtx/entrypoint.sh:/entrypoint.sh:ro
  ports:
    - "1935:1935"
    - "8189:8189/udp"
    - "127.0.0.1:8889:8889"
    - "127.0.0.1:9997:9997"
```

Service `api` thêm `MEDIA_API_URL: http://mediamtx:9997`.

Trên EC2:

1. Security Group mở TCP 1935 (RTMP cho OBS) và UDP 8189 (WebRTC media).
2. Gắn Elastic IP để IP công khai không đổi, dùng làm `MTX_WEBRTCADDITIONALHOSTS`.
3. Định tuyến một tên miền HTTPS (ví dụ `live.<domain>`) tới `mediamtx:8889` qua Cloudflare tunnel; trình duyệt chỉ cho camera/WebRTC trên HTTPS.
4. API: `MEDIA_RTMP_URL=rtmp://<IP hoặc tên miền trỏ thẳng IP>:1935`, `MEDIA_WEBRTC_URL=https://live.<domain>`.
5. Build storefront và seller với `LIVE_MEDIA_ORIGIN=https://live.<domain>`.

Chuyển mã 480p tốn CPU (khoảng một nhân cho mỗi phiên đang phát); theo dõi tải máy khi nhiều gian hàng live cùng lúc.

## Lưu ý cho OBS

- Encoder x264, profile `baseline`, tắt B-frame (`bframes=0`): WebRTC không phát được B-frame.
- 1280×720, 30 fps, CBR 3.500 kbps, keyframe 2 giây; âm thanh AAC hoặc Opus (máy chủ chuyển sang Opus).
- Luồng cao hơn 720p bị ngắt.
