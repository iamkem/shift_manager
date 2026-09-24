# Góp ý & liên hệ — hướng dẫn bật tính năng

## Bật trên Supabase

Triển khai migration `supabase/migrations/20260924153000_support_requests.sql` lên đúng môi trường Supabase trước khi đưa giao diện lên production. Migration tạo bảng `public.support_requests` và RPC `public.submit_support_request`.

Biểu mẫu trên `/support` hiển thị cho mọi người, nhưng cần đăng nhập để gửi. Server lấy `user_id` và email từ phiên đăng nhập, kiểm tra nội dung, và giới hạn 3 lần gửi/tài khoản trong một giờ. Các vai trò client không có quyền đọc/sửa bảng này.

## Xem lời nhắn

Trong Supabase Dashboard → SQL Editor (quyền quản trị dự án), chạy:

```sql
select created_at, kind, subject, message, reply_email
from public.support_requests
order by created_at desc
limit 100;
```

`feedback` là góp ý; `contact` là yêu cầu liên hệ. Tránh xuất công khai nội dung hoặc email người gửi. Bảng chưa tích hợp màn hình quản lý yêu cầu hoặc thông báo qua email tự động; cần mở SQL Editor để xem lời nhắn mới.

## Kiểm tra thủ công sau migration

1. Khách chưa đăng nhập mở `/support` từ chân trang chủ: thấy lời mời đăng nhập và không có nút gửi công khai.
2. Đăng nhập Worker/Business, mở Tài khoản → Góp ý & liên hệ, chọn loại nội dung, gửi thử. Kiểm tra chỉ có một hàng mới trong bảng, email là email tài khoản thật.
3. Kiểm tra các lỗi tiêu đề quá ngắn, nội dung ít hơn 10 ký tự, 3 lần gửi/giờ và thông báo thử lại.
4. Truy cập lại `/support` qua nút Quay lại, tải lại trang, và kiểm tra trên điện thoại.

**Chưa xác nhận gửi/lưu thành công trên database thật nếu migration chưa được áp dụng.**
