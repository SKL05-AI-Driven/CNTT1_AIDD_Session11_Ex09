# Báo cáo S11 Bài 09 — Dọn máy chủ mà không đổi hành vi

## 1. Mục tiêu và quy tắc

- Tách phần xử lý lịch đặt từ `server/index.js` sang `server/bookings.js`.
- Không đổi mã trả về, nội dung trả về, hay dữ liệu lưu.
- Không sửa tệp test trong lúc tách (`git diff --stat -- tests` phải trống).

## 2. Hành vi các đường API mà bộ test gốc (9 test) chưa canh

| # | Phương thức / Đường dẫn | Hành vi chưa được canh | Đã bổ sung ở `tests/booking-characterization.test.js`? |
|---|---|---|---|
| 1 | `GET /api/rooms` (không có `date`) | Trả đủ 3 phòng sắp xếp theo `id`, không kèm trường `bookedSlots`. | Có (test 10) |
| 2 | `GET /api/rooms?date=YYYY-MM-DD` | Chỉ trả khung giờ có `status = 'booked'` (loại lịch `cancelled`), sắp xếp `startTime` tăng dần. | Có (test 11) |
| 3 | `GET /api/bookings?owner=...` | Lọc đúng theo `owner`, trả đúng schema camelCase (`roomId`, `roomName`, `seriesId`, ...) và sắp xếp `date, startTime, id` tăng dần. | Có (test 12) |
| 4 | `POST /api/bookings` (dữ liệu thiếu / sai định dạng ngày) | Trả `400` `{error: 'Thông tin chưa hợp lệ'}` khi thiếu `title` hoặc ngày không đúng `YYYY-MM-DD`. | Có (test 13) |
| 5 | `POST /api/bookings` (`repeatWeekly: true`, `weeks` sai) | Trả `400` `{error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'}` với `1`, `13`, `2.5`, `'3'`. | Có (test 14) |
| 6 | `POST /api/bookings` (`repeatWeekly: true`, `skipConflicts: true`) | Trùng một phần thì vẫn tạo các tuần trống chung `seriesId`, giữ nguyên lịch chặn, trả `201` kèm `createdCount`, `seriesId`, `dates`. | Có (test 15) |
| 7 | `POST /api/bookings` (`repeatWeekly: true`, trùng toàn bộ) | Trả `409` `{error: 'Tất cả các tuần được chọn đều đã có lịch đặt'}` kể cả khi `skipConflicts: true`, không tạo gì. | Có (test 16) |
| 8 | `POST /api/bookings` (khung đã hủy / khác phòng) | Cho phép đặt lại khung giờ đã bị hủy và đặt trùng giờ ở phòng khác. | Có (test 17) |
| 9 | `POST /api/bookings` (lặp qua năm mới) | Cộng đúng 7 ngày qua ranh giới năm (`2098-12-25` → `2099-01-01` → `2099-01-08`). | Có (test 18) |
| 10 | `PATCH /api/bookings/:id/cancel` (`scope: 'following'`) | Giữ nguyên buổi trước ngày chọn, bỏ qua buổi đã hủy sẵn (không đưa lại vào `cancelledIds`). | Có (test 19) |
| 11 | `PATCH /api/bookings/:id/cancel` (`scope: 'following'`, pha trộn/toàn quá khứ) | Chuỗi pha trộn chỉ hủy buổi tương lai; chuỗi toàn quá khứ trả `409`. | Có (test 20) |
| 12 | `POST /api/bookings/:id/cancel` (body rỗng / hủy lặp) | Chấp nhận `POST` với body rỗng (mặc định `single`); hủy lại lịch đã hủy trả `200` với `cancelledIds: []`. | Có (test 21) |
| 13 | `PATCH /api/bookings/:id/cancel` (hôm nay đã bắt đầu) | So theo giờ máy chủ, trả `409` với lịch bắt đầu đúng phút hiện tại. | Có (test 22) |
| 14 | `/api/*` không tồn tại | Trả `404` `{error: 'Không tìm thấy'}`. | Có (test 23) |

### Kiểm chứng lỗ hổng trước khi thêm test (`evidence/mutation-before-tests.txt`)

- Tạm làm hỏng `WHERE b.owner = ?` thành `WHERE b.owner != ?` trong `GET /api/bookings` ở `server/index.js`.
- Chạy `npm test` (bộ test gốc): **`tests 9, pass 9, fail 0` (vẫn xanh!)**.
- Điều này chứng minh bộ test gốc chưa canh bộ lọc `owner`. Đã hoàn tác ngay sau khi lưu log.

## 3. Thử làm hỏng sau khi thêm test (`evidence/mutation-after-tests.txt`)

Sau khi thêm `tests/booking-characterization.test.js` (14 test mới, nâng tổng lên `23/23 pass`), lần lượt làm hỏng 5 chỗ riêng lẻ trong `server/index.js`:

| # | Chỗ bị làm hỏng | Kết quả `npm test` | Test bắt được lỗi |
|---|---|---|---|
| 1 | `GET /api/bookings?owner=...`: đổi `WHERE b.owner = ?` → `WHERE b.owner != ?` | **Đỏ** (`22 pass, 1 fail`) | Test 12 |
| 2 | `GET /api/rooms?date=...`: đổi `status = 'booked'` → `status = 'cancelled'` | **Đỏ** (`22 pass, 1 fail`) | Test 11 |
| 3 | `POST /api/bookings`: đổi `!skipConflicts` → `true` | **Đỏ** (`22 pass, 1 fail`) | Test 15 |
| 4 | `PATCH cancel scope=following`: đổi `date >= ?` → `date > ?` | **Đỏ** (`22 pass, 1 fail`) | Test 19 |
| 5 | `isBookingNotStarted`: đổi `startTime > current.time` → `>=` | **Đỏ** (`22 pass, 1 fail`) | Test 22 |

Hoàn tác toàn bộ thay đổi thử nghiệm, rồi commit riêng tệp test mới ở commit `71520c4`.

## 4. Tách `server/bookings.js` và kiểm tra sau khi tách

| Mốc | Commit | Thay đổi | Kết quả `npm test` | `git diff --stat -- tests` |
|---|---|---|---|---|
| Bản gốc (Baseline) | `fc4675c` | 19 tệp starter | `9 / 9 / 0` (`evidence/test-baseline.txt`) | — |
| Thêm test giữ hành vi | `71520c4` | Chỉ `tests/booking-characterization.test.js` (+243 dòng) | `23 / 23 / 0` (`evidence/test-characterization-green.txt`) | Commit riêng tệp test |
| **Tách `server/bookings.js`** | `4b4326a` | Tạo `server/bookings.js` (190 dòng), rút gọn `server/index.js` (+2 / −158 dòng) | `23 / 23 / 0` (`evidence/test-after-refactor.txt`) | **Trống hoàn toàn** (`evidence/diff-tests-check.txt`) |

Các hàm được tách vào `server/bookings.js`:
- `getCurrentLocalDateTime`, `isBookingNotStarted`, `readBody`
- `listBookings`, `createBooking`, `cancelBooking`
- Export `handleBookingsRequest(request, response, url, send)` cho `server/index.js` gọi.

## 5. Kiểm tra 3 màn hình trên web (`http://localhost:5190`)

Chạy với CSDL mới (dữ liệu seed chuẩn), không có lỗi console (`[]`) và không có request lỗi (`[]`):

| Màn hình | Quan sát | Tệp ảnh |
|---|---|---|
| `Đặt phòng` | Form chọn phòng (3 phòng: Sen, Trúc, Mai), nội dung, ngày, giờ, tùy chọn lặp hằng tuần hiển thị đầy đủ. | `evidence/01-screen-dat-phong.png` |
| `Phòng họp` | Hiển thị đủ 3 thẻ phòng với bộ lọc ngày `14/12/2026` và khung giờ đã đặt/còn trống đúng dữ liệu seed. | `evidence/02-screen-phong-hop.png` |
| `Lịch của tôi` | Hiển thị đúng 2 thẻ lịch của `Nam` (`Họp nhóm tuần`, `Demo cho khách`), định dạng ngày `DD/MM/YYYY`. | `evidence/03-screen-lich-cua-toi.png` |

## 6. Ghi chú hành vi còn giữ nguyên khi tách

- Khi gọi `PATCH /api/bookings/:id/cancel` với `scope: 'following'` trên một buổi **đã qua** nhưng trong chuỗi vẫn còn buổi tương lai, mã gốc trả `status: 'cancelled'` ở JSON gốc dù buổi đầu vẫn giữ `'booked'` trong DB. Đã **giữ nguyên 100%** để tuân thủ yêu cầu không đổi hành vi khi tách.
- Tệp này cũng chưa có test tự động cho static file serving (`serveFrontend`, MIME types, chặn path traversal) và request body JSON hỏng.
