# MASTER PROMPT — HotelHub Hotel Reservation & Performance Dashboard

> Cách dùng: mở một AI coding agent (Cursor, Claude Code, Codex, Windsurf...), đính kèm `reference/hotelhub-dashboard-reference.png` và file `GUIDE.md`, sau đó dán toàn bộ prompt này. Nếu agent không đọc được ảnh, cung cấp URL tham khảo: https://dribbble.com/shots/26728657-Inaphub-Hotel-Performance-Dashboard

## Vai trò và mục tiêu

Bạn là Senior Full-stack Engineer + Senior Product UI Designer. Hãy **tự triển khai, chạy thử và kiểm tra** một dự án thực tế tên **HotelHub — Website quản lý đặt phòng khách sạn**. Lấy **cảm hứng thị giác** từ ảnh tham chiếu Inaphub: layout dashboard, sidebar, KPI cards, biểu đồ, màu tím/lavender, card bo tròn và khoảng trắng. **Không sao chép logo/branding, tài nguyên có bản quyền hoặc mã nguồn của tác giả**; tạo nhận diện HotelHub riêng.

**Ưu tiên số 1:** giao diện desktop phải rất gần bố cục và cảm giác thiết kế của ảnh, trông như sản phẩm SaaS chuyên nghiệp, KHÔNG được là dashboard template thô. **Ưu tiên số 2:** luồng quản lý phòng và đặt phòng phải hoạt động thật, không chỉ mockup. **Ưu tiên số 3:** sử dụng thực chất Python + NumPy + Pandas + Matplotlib đúng yêu cầu môn học.

## Stack bắt buộc

- Frontend: React + Vite + TypeScript; Tailwind CSS; React Router; lucide-react; Recharts cho biểu đồ tương tác; TanStack Query cho API state; React Hook Form + Zod cho form/validation (nếu phù hợp).
- Backend: Python + FastAPI + Pydantic + SQLAlchemy + Alembic.
- CSDL: SQLite mặc định để chạy demo nhanh; cho phép đổi sang MySQL bằng `DATABASE_URL`, không viết truy vấn phụ thuộc vendor.
- Data & statistics: Pandas và NumPy phải được dùng trong code phân tích dữ liệu backend, không import cho có.
- Matplotlib: xuất ít nhất 2 biểu đồ thực từ dữ liệu backend (PNG và/hoặc trong báo cáo PDF) ở trang Analytics/Reports. Dashboard có thể dùng Recharts để giữ chất lượng tương tác.
- Test: pytest ở backend; Vitest/React Testing Library cho vài component hoặc Playwright cho luồng chính (ưu tiên test thực thi được).
- Có sample seed data để demo ngay, không bắt người dùng có tài khoản cloud hay API trả phí.

## Thiết kế giao diện — bám sát ảnh

- Canvas ngoài: gradient lavender dịu. App shell: nền trắng, góc bo 22–26px, shadow mềm, sidebar trắng xám rộng 230–250px.
- Typography: `Inter` (fallback sans-serif). Primary `#4F46E5`/`#545AF9`; primary dark `#3D43FF`; background `#F7F7FC`; lavender `#EDEBFF`; border `#E9E9F3`; text `#171827`; muted `#85889B`; success `#10B981`; warning `#F59E0B`.
- Sidebar: HotelHub logo do dự án tự thiết kế; các menu Overview, Analytics, Rooms, Reservations, Guests, Revenue, Housekeeping, dưới Settings là Profile / General. Menu active tím gradient + icon trắng. User tile ở cuối sidebar.
- Header: `Welcome back, Admin! 👋`, search bar, control icon, notification icon, profile icon; cụm filter Today / This Week / This Month; nút Refresh và CTA `+ New Reservation`.
- Overview KPI row 4 thẻ: Occupancy, Available Rooms, Daily Reservations, Check-ins. Mỗi thẻ có icon colored block, số nổi bật, so sánh kỳ trước, mini progress/gauge. Không hardcode số KPI trong render.
- Mid row 2 card charts: Occupancy Trend (line/area purple) và Revenue by Room Type (vertical bars). Tooltip, axes, gradient, responsive.
- Bottom row 3 card: Performance Review (table gồm Occupancy Rate, ADR, RevPAR, Average Stay, Total Reservations), Guest Trends & Insights, Upcoming Bookings (3 hàng có trạng thái và giờ).
- Subtle hover / focused states, skeleton loading, empty states, toast thông báo, modal xác nhận xóa hoặc hủy. Icon thống nhất lucide-react; không dùng emoji thay icons trong app.
- Desktop first ở 1440px, hoạt động tốt ở 1280px, 1024px; ở mobile sidebar chuyển drawer và card xếp một cột, không tràn ngang.
- Định dạng VNĐ mặc định `vi-VN` (`Intl.NumberFormat`); ngôn ngữ có thể dùng English cho nhãn dashboard để gần ảnh, nhưng dữ liệu là thực tế khách sạn Việt Nam.

## Trang và chức năng tối thiểu

1. `/dashboard`: dashboard KPI, charts, filters Today/Week/Month, upcoming bookings. Tất cả đọc API thực.
2. `/rooms`: bảng phòng, tìm kiếm/lọc theo loại/trạng thái, thêm/sửa/ẩn phòng; phòng đang bảo trì không được đặt.
3. `/reservations`: bảng đặt phòng, lọc ngày/trạng thái, tạo đặt phòng, xem chi tiết, xác nhận, check-in, check-out, hủy. Tạo booking phải kiểm tra trùng lịch trên backend.
4. `/guests`: CRUD khách hàng cơ bản, tìm kiếm theo họ tên/điện thoại/email, xem booking history.
5. `/analytics`: phân tích bằng Pandas/NumPy, hiển thị Matplotlib chart(s) backend, giải thích các chỉ số occupancy/ADR/RevPAR, export CSV.
6. `/revenue`: danh sách giao dịch đã thanh toán và biểu đồ doanh thu; đơn vị VNĐ, không trộn booking value và received payments.
7. `/housekeeping`: trạng thái phòng (clean, dirty, cleaning, maintenance), cập nhật thao tác dọn phòng đơn giản.
8. `/settings/profile`: hồ sơ admin/demo; không cần tích hợp bên thứ ba.

## Quy tắc nghiệp vụ bắt buộc

- `check_out` phải lớn hơn `check_in`; kỳ lưu trú xem như `[check_in, check_out)`. Hai booking chạm ngày check-out/check-in hợp lệ.
- Một phòng không thể có hai booking giao nhau ở trạng thái `confirmed` hoặc `checked_in`; booking `cancelled`/`checked_out` được xử lý nhất quán theo khoảng ngày. Pending chỉ giữ phòng nếu có quy tắc rõ, tài liệu hóa.
- Backend thực thi validation và trả về HTTP 409 khi phòng không khả dụng. Không phụ thuộc vào validation phía frontend.
- Trạng thái booking chỉ chuyển hợp lệ (`pending → confirmed → checked_in → checked_out`, và hủy trong những trạng thái được cho phép); endpoint phải kiểm soát chuyển trạng thái.
- Tiền tệ lưu dạng integer VND, không dùng float để tính tiền.
- Chỉ số KPI phải định nghĩa thống nhất, tính từ reservation/room/payment. Không giả lập phần trăm growth ở UI.
- Seed data tương đối theo ngày hiện tại để khi demo dashboard Today / Week / Month luôn có nội dung.
- Thời gian hoạt động mặc định `Asia/Ho_Chi_Minh`; phân biệt `created_at`, `check_in`, `check_out`, `paid_at`.

## Phương pháp thực hiện — PHẢI triển khai theo từng phase

**Phase 0 — Inventory:** Đọc GUIDE.md, xem ảnh tham chiếu, liệt kê file dự kiến, các giả định; sau đó bắt tay tạo project (không dừng chỉ ở kế hoạch).

**Phase 1 — UI pixel-minded:** Build app shell và `/dashboard` với dữ liệu mock typed trong một module riêng. Hoàn thiện responsive, spacing, typography, KPI, charts, table. Chụp screenshot bằng browser nếu công cụ cho phép, đối chiếu với ảnh và tự sửa 1–2 vòng. Không bỏ bước UI.

**Phase 2 — Backend & data:** Tạo FastAPI, SQLAlchemy models, Alembic migrations, seed script, API CRUD và thuật toán kiểm tra booking overlap. Có Swagger docs và test backend.

**Phase 3 — Integration:** Kết nối từng card/chart/filter tới API, bỏ hardcode mock khỏi runtime bình thường. Hoàn thành rooms/reservations/guests với loading/error/success.

**Phase 4 — Analytics:** Tính KPI bằng Pandas/NumPy, dựng Matplotlib chart từ truy vấn CSDL, hỗ trợ download CSV. Bổ sung revenue + housekeeping.

**Phase 5 — Polish & QA:** Test nghiệp vụ quan trọng, kiểm tra responsive, keyboard accessibility, xử lý empty/error states, viết README cách chạy và tài khoản demo nếu có.

Ở cuối mỗi phase, báo cáo **file đã tạo, route hoạt động, lệnh test đã chạy, lỗi còn lại**. Nếu thiếu thư viện hoặc API có thay đổi, đọc error thực tế và sửa cho tới khi chạy; không tuyên bố thành công nếu chưa thực thi.

## Yêu cầu đầu ra

- Project có thể chạy với `README.md`, `.env.example`, migration hoặc init DB, seed data.
- Code rõ ràng, TypeScript types và Pydantic schemas, tách `components`, `pages`, `services`, `api`, `models`, `analytics`.
- Không để button/sidebar/filter gây hiểu nhầm là hoạt động nhưng thực tế không làm gì. Nếu chưa triển khai một tính năng, ẩn CTA hoặc đánh dấu rõ là demo; nhưng phải hoàn thành các chức năng MVP nêu trên.
- Không gọi API trả phí; không dùng dữ liệu nhạy cảm thật.
- Chấp nhận thay đổi chi tiết triển khai nếu cần, nhưng phải giải thích và bảo toàn mục tiêu giao diện/đồ án.

**Bắt đầu ngay bằng Phase 0 và tiến hành Phase 1; không chỉ trả lời bằng checklist.**
