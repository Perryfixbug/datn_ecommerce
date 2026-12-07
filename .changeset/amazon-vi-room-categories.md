---
"api": minor
---

Import Amazon dùng tên tiếng Việt rút gọn và danh mục sàn hai cấp "phòng > loại sản phẩm" theo từng ASIN, giới hạn tối đa 50 đánh giá mỗi sản phẩm để đánh giá trải đều, và xóa danh mục cũ không còn sản phẩm. Seed dùng cùng cây danh mục; thêm script `move:seed-categories` cho DB đã có dữ liệu.

Đổi inch/ft/pound/ounce trong tên và mô tả sang cm/m/kg/g; lấy kích thước, khối lượng từ bảng thông số Amazon làm Thông số sản phẩm và kiện giao hàng của biến thể.
