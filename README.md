# OfficeEdu VN — Học Lý thuyết A–Z & Thực hành Microsoft Word, Excel, PowerPoint THCS

Nền tảng học tập và tự động chấm điểm 2 lớp môn Tin học THCS (Lớp 6, 7, 8, 9), bám sát **Phân phối chương trình ICDL Digital Student (K6, K7, K8)** và định hướng ôn thi **IC3, MOS, ICDL**.

## Tính năng nổi bật
- **Học Lý thuyết A–Z & Phân phối từng Tiết PPCT ICDL**:
  - **Lớp 6**: Cơ bản về CNTT&TT (Computer Essentials • 35 tiết) & Cơ bản về Mạng trực tuyến (Online Essentials • 35 tiết).
  - **Lớp 7**: Xử lý Văn bản (Documents / Word • 35 tiết) & Sử dụng Trình chiếu (Presentations / PowerPoint • 35 tiết).
  - **Lớp 8**: Sử dụng Bảng tính (Spreadsheets / Excel • 70 tiết, bao gồm dự án *Trip Planner*).
  - **Lớp 9**: Dự án tổng hợp, chia cột báo, VLOOKUP, biểu đồ & trò chơi tương tác ôn thi IC3/MOS.
- **2 Chế độ Thực hành Linh hoạt**:
  1. **Web Studio trên trình duyệt** (bố cục Đề ở phần trên – Thực hành full chiều ngang ở dưới): Word Studio, Excel Studio (A–Z50, bộ tính công thức thực, Chart.js), PowerPoint Studio (16:9, Theme, Transition, Animation, Hyperlink F5), hỗ trợ xuất/nhập `.docx`, `.xlsx`, `.pptx`.
  2. **Thi kiểu ICDL / MOS / Skillsbox trên Microsoft Office thật (Windows)**: Tự động nhận diện `WINWORD.EXE`, `EXCEL.EXE`, `POWERPNT.EXE`, mở đề thi và ghim **Thanh Đề thi Always-on-Top** ở phía trên trong khi căn chỉnh cửa sổ Office thật ở phía dưới.
- **Hệ thống Tự động chấm bài 2 lớp (Thang điểm 10)**:
  - **Lớp 1 (30%)**: Cấu trúc, phông chữ/lề NĐ 30/2020, công thức & địa chỉ tuyệt đối `$`, Layout/Theme/Transition/Animation.
  - **Lớp 2 (70%)**: Kết quả chính xác, kiểm thử đổi dữ liệu ẩn Excel chống gõ cứng số, kiểm tra tràn khung & liên kết Hyperlink.
- **Kho Học liệu 8 Thư mục đồng bộ Google Drive (`materials/`)** + **Tài khoản Học sinh & Giáo viên** (xuất CSV UTF-8 BOM chuẩn Excel).

## Chạy cục bộ trên Windows
Nháy đúp vào `start.bat` hoặc chạy:
```powershell
npm install
npm install --prefix server
npm install --prefix client
node server/src/seed.js
npm run build --prefix client
node server/src/index.js
```
Truy cập: `http://localhost:3001`

### Tài khoản mẫu
- **Giáo viên:** `giaovien` / `123456`
- **Học sinh:** `hocsinh` / `123456` (cùng `hocsinh6`, `hocsinh8`, `hocsinh9`)

## Kiểm thử
```powershell
node server/tests/runTests.js
```
