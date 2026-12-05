# C-062 Nạp tiền vào ví

Trạng thái **ĐÃ LÀM**: `POST /api/v1/wallet/top-ups` tạo phiên VNPay sandbox (10.000đ–50.000.000đ, hết hạn 15 phút), `GET /api/v1/wallet/top-ups/vnpay-return` và IPN chung `/api/v1/payments/vnpay/ipn` (mã `NAP…`) ghi có ví. Hợp đồng trong `packages/api-spec/typespec/shop-wallet.tsp`.

Trước đây R-09 để chức năng này ngoài phạm vi dev; người dùng đã yêu cầu triển khai bản dev ngày 05/12/2026. [Quyết định review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).
