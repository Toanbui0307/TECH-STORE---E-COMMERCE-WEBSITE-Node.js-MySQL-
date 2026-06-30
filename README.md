TECH STORE - E-COMMERCE WEBSITE (Node.js & MySQL)

TECH STORE là một dự án website bán hàng công nghệ được xây dựng trên nền tảng Node.js. Website sở hữu giao diện Dark Mode hiện đại, quy trình mua hàng khép kín và hệ thống quản trị chuyên nghiệp.

---

Tính năng nổi bật

 Khách hàng (User)
- Giao diện hiện đại: Thiết kế Dark Mode, tương thích mọi thiết bị (Responsive).
- Giỏ hàng: Thêm, sửa, xóa sản phẩm, tự động tính tổng tiền.
- Đặt hàng (Checkout): Quy trình xác nhận thông tin giao hàng nhanh chóng.
- Tài khoản: Đăng ký, đăng nhập bảo mật với mã hóa mật khẩu.
- Bình luận: Đánh giá sản phẩm trực tiếp.

 Quản trị viên (Admin)
- Dashboard: Thống kê tổng quan số lượng sản phẩm.
- Quản lý Sản phẩm (CRUD): Thêm sản phẩm mới kèm upload ảnh, sửa thông tin và xóa.
- Quản lý Đơn hàng: Theo dõi danh sách đặt hàng và cập nhật trạng thái đơn hàng.

---

Bảo mật (Security Features)
- Mã hóa: Sử dụng bcrypt.js để băm mật khẩu người dùng.
- HTTP Headers: Tích hợp Helmet để bảo vệ ứng dụng khỏi các cuộc tấn công phổ biến.
- Chống Brute Force: Sử dụng express-rate-limit giới hạn số lần đăng nhập sai.
- SQL Injection Prevention: Áp dụng Prepared Statements (tham số ?) trong mọi truy vấn database.
- Session Management: Quản lý phiên làm việc người dùng an toàn qua Cookie.

---

Công nghệ sử dụng
- Backend: Node.js, Express.js
- Database: MySQL
- Template Engine: EJS
- Frontend: HTML5, CSS3, JavaScript (ES6), Bootstrap 5
- Thư viện chính: mysql2, multer, dotenv, express-session, bcryptjs.

---

# HƯỚNG DẪN CÀI ĐẶT VÀ CHẠY DỰ ÁN TECH STORE

## 1. Yêu cầu môi trường
- Node.js phiên bản 16.x trở lên.
- MySQL Server 8.0.
- Trình duyệt: Chrome, Edge hoặc Firefox.

## 2. Cách cài đặt
1. Giải nén thư mục `Source_Code`.
2. Mở terminal tại thư mục dự án và chạy lệnh: `npm install`
3. Import file `Database/tech_store.sql` vào MySQL.
4. Cấu hình thông tin kết nối Database trong file `.env` hoặc `config/db.js`.
5. Khởi chạy dự án bằng lệnh: `npm start` hoặc `node app.js`

## 3. Tài khoản đăng nhập mặc định
- **Admin:** toandddtank@gmail.com / 123456
- **Customer:** abc@gmail.com / 123456

## 4. Cấu trúc thư mục
- `/public`: Chứa hình ảnh sản phẩm, CSS, JS.
- `/views`: Các tệp giao diện EJS.
- `/routes`: Định nghĩa các đường dẫn (Login, Product, Order).
- `/controllers`: Xử lý logic nghiệp vụ.
- `/models`: Quản lý truy vấn Database.

Ứng dụng sẽ chạy tại: http://localhost:3000

---

Thông tin tác giả
- Sinh viên: Bùi Đình Toàn
- Chuyên ngành: Công nghệ thông tin
- Dự án: Đồ án phát triển Website Thương mại điện tử.