# ShiftHuế — Product Copy Guidelines

Date: 2026-09-12

## Mục tiêu

Toàn bộ câu chữ trong ShiftHuế phải được viết như một sản phẩm tiếng Việt ngay từ đầu, không dịch cấu trúc tiếng Anh sang tiếng Việt rồi chỉnh nhẹ. Ưu tiên câu ngắn, trực tiếp, dễ hiểu với Worker và nơi làm việc tại Việt Nam.

## Nguyên tắc chung

- Viết theo cách người Việt thường nói trong ứng dụng, không theo cấu trúc câu tiếng Anh.
- Nếu một câu không giúp người dùng hiểu trạng thái hoặc biết phải làm gì tiếp theo, cân nhắc bỏ câu đó.
- Ưu tiên động từ quen thuộc: `Đăng nhập`, `Đăng ký`, `Tạo ca`, `Đặt ca`, `Xác minh`, `Thử lại`, `Quay lại`.
- Không dùng thuật ngữ kỹ thuật hoặc tên hạ tầng trong UI như `Supabase`, `RPC`, `AAL2`, `submission`, `verification case`, `state`, `backend`.
- Hạn chế microcopy kiểu quảng cáo hoặc câu trang trí như `Bắt đầu với...`, `Nâng tầm...`, `Một bước để tăng độ tin cậy...` nếu không có thông tin thiết thực.
- Giữ thuật ngữ nhất quán trên toàn app. Ví dụ phần dành cho bên tuyển người dùng `Nơi làm việc`, không đổi qua lại giữa `Doanh nghiệp`, `Business`, `Workplace` nếu không có lý do nghiệp vụ.
- Tránh từ tiếng Anh khi đã có cách nói tiếng Việt rõ ràng cho người dùng phổ thông. Từ chuyên môn chỉ giữ lại ở khu vực Admin khi thật sự cần.

## Form và placeholder

- Label mô tả đúng thông tin cần nhập: `Tên của bạn`, `Email`, `Mật khẩu`, `Số điện thoại`.
- Placeholder hướng dẫn thao tác hoặc định dạng, không dùng nickname, tên thật hay dữ liệu cá nhân của người phát triển làm ví dụ.
- Ưu tiên placeholder trung tính như `Nhập tên của bạn`, `0905 123 456`.
- Không dùng placeholder để thay cho label.

## Tiêu đề và mô tả

- Tiêu đề nói thẳng hành động hoặc trạng thái: `Đăng nhập`, `Đăng ký tài khoản`, `Xác minh số điện thoại`.
- Mô tả chỉ nên có một nhiệm vụ: giải thích ngắn người dùng cần làm gì hoặc vì sao bước này cần thiết.
- Tránh lặp lại nguyên tiêu đề bằng một câu dài hơn.

Ví dụ:

- Nên: `Đăng nhập` → `Nhập email và mật khẩu để tiếp tục.`
- Không nên: `Mừng bạn quay lại` → `Đăng nhập ShiftHuế` → `Đăng nhập để đặt ca, xem lịch làm hoặc quản lý nơi làm việc của bạn.`

## Loading, empty và error

Giữ cùng một cấu trúc trên toàn app:

1. Nói trạng thái bằng tiếng Việt tự nhiên.
2. Nếu cần, thêm một câu ngắn giải thích.
3. Chỉ hiện CTA khi người dùng có thể làm gì đó để tiếp tục.

Ví dụ:

- `Chưa tải được danh sách ca.` + `Vui lòng thử lại sau một chút.` + `Thử lại`.
- Không hiển thị nguyên nhân kỹ thuật như kết nối database, API hoặc tên nhà cung cấp dịch vụ.

## Error message

- Nói điều người dùng cần biết, không mô tả lỗi hệ thống.
- Dùng từ quen thuộc: `không đúng`, `đã được đăng ký`, `chưa đủ mạnh`, `đã hết hạn`.
- Không đổ lỗi cho người dùng và không dùng câu mơ hồ kiểu `Có lỗi xảy ra` nếu có thể nói rõ hơn.

## Audit checklist cho Phase E

Mỗi màn E1–E4 cần kiểm đồng thời:

- câu có giống tiếng Việt viết trực tiếp hay vẫn có cảm giác dịch máy;
- có thuật ngữ kỹ thuật lọt ra UI hay không;
- tiêu đề/CTA có nói đúng hành động hay không;
- cùng một khái niệm có bị gọi bằng nhiều tên khác nhau hay không;
- placeholder có trung tính và không dùng dữ liệu cá nhân hay không;
- loading/empty/error có ngắn và có hành động rõ ràng hay không;
- có câu giải thích nào có thể bỏ mà người dùng vẫn hiểu đầy đủ hay không.
