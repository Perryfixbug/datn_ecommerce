# C-063 Rút tiền khỏi ví

Trạng thái **ĐÃ LÀM** (giả lập): `POST /api/v1/wallet/withdrawals` xác thực mã PIN, trừ số dư và ghi giao dịch `Rut` thành công ngay, không chuyển tiền thật. Tài khoản nhận nhập mỗi lần rút. Hợp đồng trong `packages/api-spec/typespec/shop-wallet.tsp`.

Trước đây R-09 chốt người mua không rút về ngân hàng; người dùng đã yêu cầu triển khai rút tiền giả lập ngày 05/12/2026. [Quyết định review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).
