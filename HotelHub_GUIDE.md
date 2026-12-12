# GUIDE — HotelHub: Website quản lý đặt phòng khách sạn

> Tài liệu dành cho AI coding agent và sinh viên thực hiện đồ án môn Python. Mục tiêu: sản phẩm có GUI đẹp, CRUD thật, biểu đồ và phân tích dữ liệu, dễ chạy demo cục bộ.

## 1. Bối cảnh và yêu cầu đồ án

**Đề tài:** Xây dựng website quản lý đặt phòng khách sạn và phân tích hiệu quả kinh doanh.

**Yêu cầu môn học trong danh sách đề tài được cung cấp:**
- Xây dựng ứng dụng Mobile / Website / Desktop: chọn **Website**.
- Dùng **Python, NumPy, Pandas, Matplotlib**: tất cả phải xuất hiện trong luồng xử lý hữu ích.
- Có **GUI và vẽ đồ thị**: React đảm nhiệm GUI; Recharts cho đồ thị tương tác trên dashboard, Matplotlib sinh biểu đồ báo cáo thực từ backend.
- Khuyến khích **MySQL và truyền thông mạng**: giao tiếp REST frontend–backend đã đáp ứng phần mạng; chuyển sang MySQL khi muốn nâng cấp.

**Nguồn cảm hứng:** [Inaphub — Hotel Performance Dashboard trên Dribbble](https://dribbble.com/shots/26728657-Inaphub-Hotel-Performance-Dashboard). Tác giả thiết kế: Gilang Febrian cho Orenji Studio. Sử dụng như visual reference, **không sao chép nguyên xi** thương hiệu/hình ảnh nguồn. Có ảnh UI mockup đi kèm tại `reference/hotelhub-dashboard-reference.png`.

**Phạm vi MVP (để kịp làm đồ án):** Dashboard, Rooms, Reservations, Guests, Analytics, seed data, ít nhất 2 biểu đồ Matplotlib và export CSV. **Giai đoạn mở rộng:** Revenue, Housekeeping, settings nâng cao, login/role permission, xuất PDF.

## 2. Công nghệ khuyến nghị

| Tầng | Công nghệ | Vai trò |
|---|---|---|
| Frontend | React + Vite + TypeScript | UI component, routing, type safety |
| CSS | Tailwind CSS + CSS variables | Layout, style theo reference |
| UI icons | lucide-react | Icon đồng nhất |
| Chart UI | Recharts | Line, area, bar chart tương tác |
| Forms & data | React Hook Form, Zod, TanStack Query | Form validation, cache, API calls |
| Backend | Python + FastAPI + Pydantic | REST API, nghiệp vụ |
| ORM/migration | SQLAlchemy + Alembic | CSDL và migration |
| Database | SQLite mặc định; MySQL tùy chọn | Lưu phòng, booking, khách, thanh toán |
| Data analysis | Pandas + NumPy | Group by, rolling average, KPI, phân tích xu hướng |
| Charts học phần | Matplotlib (non-interactive Agg backend) | Server-generated PNG/report chart |
| QA | pytest; Vitest/Playwright nếu đủ thời gian | Kiểm tra chức năng |

**Tại sao không chọn Streamlit cho UI chính?** Streamlit làm dashboard nhanh, nhưng khó khớp hoàn toàn sidebar, header, 4 metric cards và control tinh chỉnh của ảnh tham chiếu. React + Tailwind linh hoạt hơn. Python vẫn là backend chính và được sử dụng rõ ràng.

## 3. Visual design specification

### 3.1 Design tokens

```css
:root {
  --brand: #545AF9;
  --brand-strong: #3D43FF;
  --brand-soft: #EEEDFF;
  --page-bg: #F4F2FF;
  --surface: #FFFFFF;
  --surface-soft: #F8F8FC;
  --text: #171827;
  --muted: #85889B;
  --border: #E9E9F3;
  --green: #10B981;
  --orange: #F59E0B;
  --red: #EF4444;
  --radius-shell: 24px;
  --radius-card: 14px;
  --shadow-card: 0 3px 16px rgba(39, 42, 90, 0.05);
  --shadow-shell: 0 20px 55px rgba(68, 60, 159, 0.13);
}
```

Font: Inter, `system-ui, sans-serif`. Sử dụng nhất quán 8px spacing scale: 4 / 8 / 12 / 16 / 24 / 32.

### 3.2 Bố cục desktop

```text
Lavender gradient page background
└── Rounded white app shell (max-width ~1440px)
    ├── Sidebar (width 240px)
    │   ├── HotelHub logo
    │   ├── Dashboard navigation
    │   ├── Settings navigation
    │   └── User profile tile (bottom)
    └── Main content (flex: 1)
        ├── Header: greeting | search | control icons
        ├── Toolbar: period tabs | refresh | New Reservation
        ├── KPI grid: Occupancy | Available | Daily Reservations | Check-ins
        ├── Chart grid: Occupancy Trend (55%) | Revenue by Room Type (45%)
        └── Bottom grid: Performance Review | Guest Insights | Upcoming Bookings
```

**Kích thước tham chiếu cho viewport 1440px:** sidebar 240px; main padding 24px; gap card 16px; chart height 300px; KPI min-height 145px; card border 1px rất nhạt; border-radius 12–16px; header 72–80px. Bố cục responsive dùng CSS Grid: KPI 4 → 2 → 1; charts 2 → 1; bottom 3 → 1.

### 3.3 Thành phần giao diện

| Component | UI yêu cầu | Hành vi |
|---|---|---|
| `AppShell` | shell bo tròn + sidebar + header | responsive drawer |
| `Sidebar` | logo, navigation, user tile | active state theo route |
| `Topbar` | greeting, search, action icons | global search có kết quả hoặc route phù hợp |
| `PeriodTabs` | Today / This Week / This Month | đổi query range |
| `MetricCard` | icon square, value, delta, progress arc | dùng KPI API, trạng thái loading |
| `OccupancyChart` | line + area gradient tím | tooltip theo ngày |
| `RevenueByRoomTypeChart` | bar chart 4 loại phòng | tiền VNĐ, tooltip |
| `PerformanceReview` | table metric + cột so sánh | dữ liệu API |
| `GuestInsights` | average stay, repeat guests, insights | số thật, không tự gọi là AI nếu chỉ là rules |
| `UpcomingBookings` | avatar/room thumbnails, check-in dates, status | click vào booking detail |
| `ReservationForm` | guest, room, check-in/out, total | availability check + validation |
| `DataTable` | search/filter/sort/pagination | reusable |

### 3.4 Các trạng thái UI phải có

- **Loading:** skeleton KPI, chart, rows, modal submit disable.
- **Empty:** giải thích chưa có booking / không có phòng phù hợp, CTA rõ ràng.
- **Error:** banner/toast và retry; hiển thị lỗi overlap `409 Conflict` đúng ngữ cảnh.
- **Success:** toast khi tạo booking, check-in, checkout, hủy.
- **Accessibility:** tab order, focus ring, aria-label cho icon-only button, nhãn form, contrast.

## 4. Định nghĩa route & nghiệp vụ

### 4.1 `/dashboard`
- Thanh lọc Today / This Week / This Month (theo timezone khách sạn).
- KPI: occupancy rate, available rooms, daily reservations, check-ins.
- Line/area chart: occupancy theo ngày thuộc kỳ.
- Bar chart: doanh thu theo `room_type` (định nghĩa doanh thu phải nhất quán với Payments hoặc recognized stay revenue).
- Performance Review: occupancy, ADR, RevPAR, average stay, total reservations.
- Guest Trends: repeat guest rate, avg stay, top room type.
- Upcoming Bookings: check-in dự kiến gần nhất.

### 4.2 `/rooms`
- Bảng: room number, room type, floor, base price, operational status, housekeeping status.
- Tạo/sửa phòng, kiểm tra room number duy nhất; không xóa cứng phòng đã có lịch sử booking (dùng `is_active`).
- Bộ lọc: room type, active/maintenance, housekeeping.
- Availability theo **date range** phải dựa vào booking overlap, không suy ra chỉ từ `room.status`.

### 4.3 `/reservations`
- Bảng: booking code, guest, room, check-in, check-out, nights, total VND, status.
- Form tạo: khách hàng, ngày nhận/trả, loại phòng hoặc phòng cụ thể, tổng tiền preview.
- Status: `pending`, `confirmed`, `checked_in`, `checked_out`, `cancelled`.
- Flow cơ bản: tạo pending → confirm → check-in → check-out; có thể cancel khi pending/confirmed (quy tắc thay đổi phải viết rõ).
- Backend phải chặn booking overlap bằng transaction (xem §7).

### 4.4 `/guests`
- CRUD guest: full name, email, phone, note; normalize phone/email; booking history.
- Không đưa dữ liệu nhạy cảm thật vào seed.

### 4.5 `/analytics`
- KPI theo khoảng ngày tùy chọn.
- Line chart Matplotlib `occupancy_by_day` (PNG trả từ API), histogram/bar `revenue_by_room_type` (PNG).
- Cho phép download dataset báo cáo CSV; note số tiền theo VNĐ.
- Có thể bổ sung bảng thống kê top room types, daily average stay.

### 4.6 Giai đoạn mở rộng
- `/revenue`: payments, lọc paid_at, doanh thu đã thu, thanh toán chưa hoàn tất.
- `/housekeeping`: phòng clean/dirty/cleaning/maintenance và task list.
- `/settings/profile`: thông tin nhân viên; auth/permissions khi triển khai thật.

## 5. Cấu trúc thư mục đề xuất

```text
hotelhub/
├── README.md
├── GUIDE.md
├── .gitignore
├── docker-compose.yml                 # optional: MySQL
├── frontend/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── styles/globals.css
│   │   ├── components/
│   │   │   ├── layout/{AppShell,Sidebar,Topbar}.tsx
│   │   │   ├── dashboard/{MetricCard,OccupancyChart,RevenueChart,PerformanceReview,GuestInsights,UpcomingBookings}.tsx
│   │   │   ├── ui/{Button,Card,Badge,Modal,DataTable,EmptyState,Skeleton}.tsx
│   │   │   └── forms/ReservationForm.tsx
│   │   ├── pages/{DashboardPage,RoomsPage,ReservationsPage,GuestsPage,AnalyticsPage,RevenuePage,HousekeepingPage,SettingsPage}.tsx
│   │   ├── services/{api,rooms,reservations,guests,analytics}.ts
│   │   ├── hooks/useDashboard.ts
│   │   ├── types/{room,reservation,analytics}.ts
│   │   ├── lib/{currency,date,validators}.ts
│   │   └── mocks/dashboardMock.ts        # only for isolated Phase 1 preview
│   └── tests/
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/versions/
│   ├── app/
│   │   ├── main.py
│   │   ├── core/{config,database}.py
│   │   ├── api/v1/{dashboard,rooms,reservations,guests,payments,analytics,housekeeping}.py
│   │   ├── models/{room,guest,reservation,payment,housekeeping}.py
│   │   ├── schemas/{room,guest,reservation,dashboard}.py
│   │   ├── services/{availability,reservation_service,kpi_service}.py
│   │   ├── analytics/{pandas_metrics,matplotlib_charts}.py
│   │   └── scripts/seed.py
│   └── tests/{test_availability,test_reservations,test_kpis}.py
└── reference/hotelhub-dashboard-reference.png
```

> Agent có thể điều chỉnh cấu trúc theo convention framework thực tế; giữ nguyên sự phân tách concerns.

## 6. Database schema tối thiểu

```text
room_types
- id PK
- name UNIQUE (Standard, Deluxe, Executive, Suite)
- base_price_vnd INTEGER NOT NULL
- capacity INTEGER NOT NULL

rooms
- id PK
- room_number UNIQUE NOT NULL
- room_type_id FK -> room_types.id
- floor INTEGER
- is_active BOOLEAN DEFAULT TRUE
- operational_status ENUM/STRING (available, maintenance)
- housekeeping_status ENUM/STRING (clean, dirty, cleaning)

guests
- id PK
- full_name NOT NULL
- email NULLABLE
- phone NULLABLE
- note NULLABLE
- created_at UTC timestamp

reservations
- id PK
- confirmation_code UNIQUE NOT NULL
- guest_id FK -> guests.id
- room_id FK -> rooms.id
- check_in DATE NOT NULL
- check_out DATE NOT NULL
- status STRING NOT NULL
- nightly_rate_vnd INTEGER NOT NULL
- total_amount_vnd INTEGER NOT NULL
- created_at UTC timestamp
- updated_at UTC timestamp

payments (phase 2 / extension)
- id PK
- reservation_id FK -> reservations.id
- amount_vnd INTEGER NOT NULL
- method STRING
- status STRING (pending, paid, refunded)
- paid_at UTC timestamp NULLABLE

housekeeping_tasks (optional extension)
- id PK
- room_id FK -> rooms.id
- status STRING (todo, in_progress, done)
- assigned_to STRING NULLABLE
- scheduled_at UTC timestamp
- completed_at UTC timestamp NULLABLE
```

**Lưu ý:** SQLite không có ENUM native; dùng application validation / CHECK constraint. Có index cho `reservations(room_id, check_in, check_out, status)` và `payments(paid_at)`.

## 7. Logic đặt phòng không trùng lịch

Với phòng `room_id`, booking mới `[new_check_in, new_check_out)` trùng booking cũ nếu:

```text
existing.check_in < new_check_out
AND existing.check_out > new_check_in
AND existing.status IN ('confirmed', 'checked_in')
```

- Một booking checkout ngày 12/11 và booking khác checkin ngày 12/11 **không trùng**.
- Với reservation `pending`, thống nhất chính sách: MVP **không block phòng**, chỉ `confirmed` hoặc `checked_in` block. Khi confirm, kiểm tra lại trong transaction.
- Khi update booking, loại trừ `id` chính nó.
- Khi đặt phòng: validate input → kiểm tra phòng đang active/không maintenance → kiểm tra overlap → tính nights và snapshot giá → commit.
- Tránh race condition: với MySQL có thể khóa row phòng bằng `SELECT ... FOR UPDATE` trong transaction trước khi kiểm tra/commit; SQLite serialize phù hợp demo single process nhưng không nên quảng cáo như hệ thống production concurrency-ready. Test race/409 khi có thể.
- Không dùng một cờ `available=true` cố định để thay thế lịch đặt phòng theo ngày.

## 8. KPI: định nghĩa nhất quán

Trước khi code chart, chọn rõ **trục thời gian**: mặc định dùng ngày địa phương `Asia/Ho_Chi_Minh`, khoảng báo cáo là `[from_date, to_date)`.

| KPI | Công thức / ý nghĩa |
|---|---|
| Occupancy Rate | `sold_room_nights / rentable_room_nights * 100` trong kỳ. Maintenance rooms không thuộc rentable inventory của những ngày bị đóng. |
| Available Rooms (today) | Tổng phòng active/không maintenance **không có booking đã confirmed/checked_in đang chiếm phòng tại ngày tham chiếu**; rõ ràng đây là snapshot theo ngày, không phải khoảng bất kỳ. |
| Reservations Created | Số booking có `created_at` nằm trong kỳ, không lẫn với check-in count. |
| Check-ins | Số booking có `check_in` trong ngày/kỳ (scheduled) hoặc status transitioned check-in (actual); MVP chọn *scheduled* và hiển thị nhãn. |
| ADR | `room_revenue / sold_room_nights` (phải thống nhất doanh thu phòng). |
| RevPAR | `room_revenue / rentable_room_nights`. |
| Average Stay | `mean(check_out - check_in)` theo số đêm, trên tập booking được xác định. |
| Revenue by Room Type | Cộng room revenue theo loại phòng trong kỳ. Nếu chỉ có payment amount, biểu đồ đổi tên thành **Payments Received by Room Type** để không đánh tráo. |
| Repeat Guest Rate | Số khách có từ 2 booking hợp lệ / số khách có booking hợp lệ trong kỳ, ghi rõ cách tính. |

**Về doanh thu:** MVP đơn giản nhất dùng **booked room value** (`total_amount_vnd`) theo check-in date và đặt nhãn UI là `Booked Revenue`. Nếu muốn dùng nhãn `Revenue`/ADR/RevPAR kế toán, nên phân bổ doanh thu theo từng đêm lưu trú đã hoàn thành (recognized room revenue), hoặc định nghĩa rõ demo approximation. **Không** lấy tổng giá trị booking chưa ở rồi gọi là doanh thu thực nhận.

**Vai trò Python libraries phải nhìn thấy rõ khi chấm bài:**
- `Pandas`: `DataFrame`, `groupby`, `resample`, `merge`, thống kê occupancy/revenue theo ngày và loại phòng.
- `NumPy`: trung bình, phân vị, tỷ lệ tăng trưởng, xử lý trường hợp mẫu số 0 bằng `np.divide` hoặc logic tương đương.
- `Matplotlib`: `Figure`/`Axes` tạo biểu đồ line/bar từ DataFrame thực trong `analytics/matplotlib_charts.py`, trả PNG stream hoặc file báo cáo.
- `FastAPI`: cung cấp kết quả phân tích qua endpoint JSON/PNG.

## 9. API contract gợi ý

Base path: `/api/v1` — response JSON, HTTP status phù hợp.

| Method | Endpoint | Mục đích |
|---|---|---|
| GET | `/dashboard/summary?range=today` | 4 KPI, delta |
| GET | `/dashboard/occupancy?range=week` | chuỗi điểm biểu đồ line |
| GET | `/dashboard/revenue-by-room-type?range=month` | chuỗi bar |
| GET | `/dashboard/performance?range=week` | KPI review |
| GET | `/dashboard/upcoming-bookings?limit=5` | lịch check-in gần nhất |
| GET | `/rooms?search=&type=&status=` | lọc phòng, phân trang |
| POST | `/rooms` | tạo phòng |
| PATCH | `/rooms/{id}` | sửa phòng |
| GET | `/rooms/available?check_in=YYYY-MM-DD&check_out=YYYY-MM-DD` | tra phòng trống |
| GET | `/reservations?status=&from=&to=` | danh sách booking |
| POST | `/reservations` | tạo pending booking |
| GET | `/reservations/{id}` | booking detail |
| POST | `/reservations/{id}/confirm` | xác nhận + recheck overlap |
| POST | `/reservations/{id}/check-in` | check-in |
| POST | `/reservations/{id}/check-out` | check-out |
| POST | `/reservations/{id}/cancel` | hủy |
| GET/POST | `/guests` | list/create guests |
| GET/PATCH | `/guests/{id}` | detail/update guest |
| GET | `/analytics/summary?from=...&to=...` | data phân tích bằng Pandas/NumPy |
| GET | `/analytics/occupancy-chart.png?from=...&to=...` | biểu đồ Matplotlib |
| GET | `/analytics/revenue-chart.png?from=...&to=...` | biểu đồ Matplotlib |
| GET | `/analytics/export.csv?from=...&to=...` | tải dataset tổng hợp |

Ví dụ response `GET /dashboard/summary?range=week`:

```json
{
  "range": "week",
  "timezone": "Asia/Ho_Chi_Minh",
  "occupancy_rate": { "value": 81.4, "unit": "%", "previous_value": 78.2, "delta_pp": 3.2 },
  "available_rooms_today": { "value": 14, "previous_value": 17 },
  "reservations_created": { "value": 36, "previous_value": 28 },
  "scheduled_checkins": { "value": 29, "previous_value": 27 }
}
```

> JSON là minh họa schema, **không** phải số liệu từ DB. Backend seed/runtime phải tạo số thật, tính delta đúng.

## 10. UX flow quan trọng

### Flow A — Tạo booking

1. Admin vào Reservations → `New Reservation`.
2. Nhập guest, check-in/check-out → fetch danh sách phòng available.
3. Chọn phòng → hệ thống hiển thị nights × snapshot nightly rate.
4. Submit booking → status pending → trả code booking, hiển thị trong list.
5. Admin nhấn Confirm → backend kiểm tra lại overlap và chuyển confirmed; trùng lịch thì trả 409, UI giải thích và đề nghị chọn phòng khác.

### Flow B — Check-in / check-out

1. Tìm booking confirmed có check-in phù hợp.
2. Nhấn Check-in → status checked_in; dashboard cập nhật.
3. Nhấn Check-out → status checked_out, cập nhật housekeeping room dirty (nếu module được triển khai).

### Flow C — Analytics

1. Chọn khoảng ngày → gọi `/analytics/summary`.
2. Hiển thị cards và chart Matplotlib trả từ server.
3. Nhấn Export CSV → file tải về với tiêu đề cột rõ ràng; giữ timezone và currency format thích hợp.

## 11. Lộ trình triển khai cụ thể

### Phase 1 — UI trước, dữ liệu mock

- [ ] Scaffold React/Vite/TS, Tailwind, icons, router.
- [ ] Xây `AppShell`, sidebar, header, toolbar.
- [ ] Dựng 4 metric cards với mini arc/progress.
- [ ] Dựng Occupancy line/area chart và Revenue bar chart.
- [ ] Dựng Performance table, Guest Insights, Upcoming Bookings.
- [ ] Dựng các route khác với page layouts nhất quán.
- [ ] Đạt responsive 1440/1280/1024/390 px, không overflow ngang.
- [ ] Screenshot compare với ảnh tham chiếu; chỉnh spacing, card size, typography.

**Done khi:** dashboard nhìn tương tự ảnh dù chưa có backend; navigation và filter đã đổi mock data.

### Phase 2 — Python backend + database

- [ ] Scaffold FastAPI; config `.env` và SQLite.
- [ ] SQLAlchemy models, Alembic migration, seed script.
- [ ] Endpoints rooms/guests/reservations, pagination.
- [ ] State machine booking + overlap validation.
- [ ] API docs `/docs`, pytest test CRUD và conflict.

**Done khi:** tạo booking và chặn trùng phòng đúng bằng API.

### Phase 3 — Frontend–backend integration

- [ ] API client, types, query caching.
- [ ] Rooms page CRUD, Reservations page + modal, Guests page CRUD.
- [ ] Toàn bộ dashboard query API theo range.
- [ ] Loading/error/empty states và toast.

**Done khi:** seed data đã hiển thị trên dashboard và đổi theo CRUD.

### Phase 4 — Pandas, NumPy, Matplotlib

- [ ] Viết `kpi_service.py` và `pandas_metrics.py` với định nghĩa thống nhất.
- [ ] Viết 2 hàm Matplotlib render PNG server-side.
- [ ] Trang Analytics hiển thị hình PNG + bảng thống kê.
- [ ] Tải CSV; tránh duplicate rows và zero-divide.

**Done khi:** có minh chứng dùng cả 3 thư viện để thuyết trình.

### Phase 5 — Polish + tests + demo

- [ ] Kiểm thử giao diện và nghiệp vụ.
- [ ] Fix responsive, numeric formats VNĐ, loading và accessibility.
- [ ] Viết `README.md`: setup, run, seed, screenshots, API documentation.
- [ ] Chuẩn bị demo script 5–7 phút: overview → tạo phòng/guest → booking → conflict → analytics.

## 12. Chạy local (lệnh định hướng)

> Các lệnh sau chỉ áp dụng **sau khi agent đã tạo** đúng file package/requirements/migrations. Không phải khẳng định repository đã tồn tại.

```bash
# Backend
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
# Sao chép backend/.env.example thành backend/.env rồi sửa DATABASE_URL
alembic upgrade head
python -m app.scripts.seed
uvicorn app.main:app --reload --port 8000
```

```bash
# Frontend (terminal khác)
cd frontend
npm install
# Sao chép frontend/.env.example thành frontend/.env
npm run dev
```

`.env.example` đề xuất:

```dotenv
# backend/.env.example
DATABASE_URL=sqlite:///./hotelhub.db
CORS_ORIGINS=http://localhost:5173
HOTEL_TIMEZONE=Asia/Ho_Chi_Minh
```

```dotenv
# frontend/.env.example
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

**Lưu ý:** frontend và backend phải có CORS tương ứng. Đừng commit `.env`, database thật hoặc secret.

## 13. Test cases bắt buộc

| ID | Test | Kết quả kỳ vọng |
|---|---|---|
| T01 | Tạo guest và phòng hợp lệ | 201, data persist |
| T02 | Tạo booking checkout 14/11 và booking khác checkin 14/11 cùng phòng | Không conflict |
| T03 | Confirm hai booking cùng phòng giao nhau | Booking thứ hai 409 |
| T04 | `check_out <= check_in` | 422, báo input không hợp lệ |
| T05 | Booking phòng maintenance | Chặn, thông báo rõ |
| T06 | Cancel booking confirmed rồi confirm booking khác cùng lịch | Booking sau được confirm |
| T07 | Check-in booking chưa confirmed | 409/400 theo API contract |
| T08 | Search/filter rooms và reservations | Đúng dữ liệu, pagination |
| T09 | Range Today/Week/Month | KPI, charts cùng cập nhật |
| T10 | Không có dữ liệu trong khoảng | Chart empty / zero KPI, không crash |
| T11 | Ngày tính qua timezone Asia/Ho_Chi_Minh | Không bị lệch ngày |
| T12 | Export CSV và hai PNG matplotlib | File download/mime hợp lệ |
| T13 | Resize 390/1024/1440 px | Không scroll ngang ngoài ý muốn |
| T14 | Input tiền VNĐ lớn và nhiều đêm | Tính integer chính xác |

## 14. Kịch bản demo 5–7 phút

1. Giới thiệu công nghệ và trang Overview: 4 KPI, occupancy chart, revenue chart, analytics.
2. Trang Rooms: thêm một Deluxe room mới, lọc danh sách.
3. Trang Guests: tạo khách demo.
4. Trang Reservations: tạo, confirm booking; thử tạo booking trùng ngày/phòng để hiển thị validation 409.
5. Thao tác check-in/check-out; quay lại dashboard kiểm tra KPI thay đổi.
6. Trang Analytics: chọn ngày, xem biểu đồ Matplotlib và export CSV; mở mã `pandas_metrics.py` + `matplotlib_charts.py` minh chứng Python/NumPy/Pandas/Matplotlib.

## 15. Checklist đánh giá hoàn thành

- [ ] **Visual**: sidebar, greeting, toolbar, 4 cards, 2 charts, 3 bottom panels đồng nhất với reference ở màn hình desktop.
- [ ] **Functional**: CRUD room/guest và booking lifecycle thật, không button chết.
- [ ] **Data**: KPI/charts lấy từ DB sau seed và phản ánh thao tác create/update.
- [ ] **Course**: Python/NumPy/Pandas/Matplotlib dùng có ý nghĩa, code có thể trình bày.
- [ ] **Safety/logic**: chặn overlap server-side; chính xác tiền, ngày, timezone, state transitions.
- [ ] **Quality**: file README, .env.example, tests, responsive, empty/error/loading states.

## 16. Chia prompt cho AI coding agent

1. Dùng `PROMPT_AI.md` làm master instruction.
2. Đính kèm `GUIDE.md` và ảnh `reference/hotelhub-dashboard-reference.png`.
3. Nếu agent có giới hạn context, chia nhỏ theo Phase; nhắc agent **đọc code đã tạo trước khi sửa** và chạy test mỗi Phase.
4. Prompt follow-up sau Phase 1: `Now implement Phase 2 from GUIDE.md. Preserve the existing visual design; add backend/database/tests. Do not rewrite the UI unnecessarily.`
5. Prompt follow-up Phase 3: `Connect the existing React dashboard and CRUD screens to real FastAPI endpoints. Replace runtime mock data, add proper loading/errors, and verify the reservation conflict flow.`
6. Prompt follow-up Phase 4: `Implement real Pandas/NumPy calculations and backend Matplotlib PNG charts. Show them in Analytics; export CSV; add tests for KPI edge cases.`

---

**Gợi ý phạm vi thực tế:** Nếu chỉ có 1–2 tuần, hoàn thành thật tốt Dashboard + Rooms + Reservations + Guests + Analytics trước; không dàn trải authentication, payment gateway, AI insights hay multi-hotel support. Giao diện đẹp và quy tắc booking đúng sẽ giúp demo thuyết phục hơn các tính năng giả.
