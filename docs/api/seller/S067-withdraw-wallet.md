# S-067 Rút tiền

Trạng thái **ĐÃ LÀM** (giả lập): `POST /api/v1/seller/wallet/withdrawals` rút số dư khả dụng (không gồm tiền tạm giữ), xác thực mã PIN, ghi giao dịch `Rut` thành công ngay, không chuyển tiền thật. Hợp đồng trong `packages/api-spec/typespec/seller-wallet.tsp`.

Trước đây R-09 để chức năng này ngoài phạm vi dev; người dùng đã yêu cầu triển khai bản dev ngày 05/12/2026. [Quyết định review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).
