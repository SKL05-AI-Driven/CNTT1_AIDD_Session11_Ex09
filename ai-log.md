# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 | "Commit bản nhận được trước khi giao việc đầu tiên và chạy `npm test` làm mốc nền." | Commit `fc4675c` (19 tệp starter) và chạy `npm test` đạt `9/9 pass` (`evidence/test-baseline.txt`). | Xác nhận `git log` sạch, chưa sửa mã nguồn. |
| 2 | "Liệt kê hành vi của các đường API mà bộ test gốc chưa canh. Làm hỏng một chỗ để kiểm xem bộ test gốc vẫn xanh không." | Liệt kê 14 nhóm hành vi chưa canh (ghi bảng trong `answers.md`). Đổi `WHERE b.owner = ?` → `!= ?` trong `GET /api/bookings`, chạy `npm test` vẫn `9/9 pass` (`evidence/mutation-before-tests.txt`), rồi khôi phục. | Đọc log thấy cả 9 test đều `ok`, xác nhận rõ khoảng trống kiểm thử trước khi tách. |
| 3 | "Viết thêm test giữ hành vi cho ít nhất ba hành vi đó trước khi tách, rồi làm hỏng từng chỗ để thấy đỏ và commit." | Thêm `tests/booking-characterization.test.js` gồm 14 test mới (`23/23 pass`), sau đó làm hỏng 5 chỗ khác nhau — cả 5 lần đều đỏ đúng 1 test mục tiêu (`evidence/mutation-after-tests.txt`). Hoàn tác code và commit riêng tệp test (`71520c4`). | Kiểm tra `git show --stat 71520c4` chỉ gồm 1 tệp `tests/booking-characterization.test.js`. |
| 4 | "Tách phần xử lý lịch đặt từ `server/index.js` sang `server/bookings.js`, không đổi hành vi và không sửa tệp test. Chạy `npm test`, `git status` và `git diff --stat -- tests`." | Tạo `server/bookings.js` (190 dòng), rút gọn `server/index.js` còn 98 dòng (−158 dòng). Chạy `npm test` đạt `23/23 pass`, `git diff --stat -- tests` trống hoàn toàn (`evidence/diff-tests-check.txt`). Commit `4b4326a`. | Đọc lại cả `server/bookings.js` và `server/index.js` xác nhận mã trạng thái, chuỗi thông báo tiếng Việt, SQL và JSON trả về giữ nguyên. |
| 5 | "Mở web đi qua ba màn hình (`Đặt phòng`, `Phòng họp`, `Lịch của tôi`) và chụp ảnh." | Chạy server + Vite trên `http://localhost:5190` với CSDL sạch, chụp đủ 3 ảnh trong `evidence/`, kiểm `console errors: []` và `failed requests: []`. | Mở kiểm trực tiếp từng ảnh xác nhận đủ 3 màn hình, đúng định dạng `DD/MM/YYYY` và dữ liệu seed. |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `npm test` | `tests 9, pass 9, fail 0` | Không có | `fc4675c` |
| Trước khi thêm test (đã làm hỏng `owner`) | `npm test` | `tests 9, pass 9, fail 0` | Không bắt được lỗi! | Chưa commit (đã hoàn tác) |
| Sau khi thêm 14 test giữ hành vi | `npm test` | `tests 23, pass 23, fail 0` | Không có | `71520c4` |
| Sau khi tách `server/bookings.js` | `npm test` | `tests 23, pass 23, fail 0` | Không có (`git diff --stat -- tests` trống) | `4b4326a` |

## 3. Thử làm hỏng

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| (Trước khi thêm test) `GET /api/bookings`: `WHERE b.owner = ?` → `WHERE b.owner != ?` | **Xanh** (`9/9 pass`) | Ghi nhận lỗ hổng, viết test giữ hành vi trước khi tách. |
| (Sau khi thêm test) 1. `GET /api/bookings`: `WHERE b.owner = ?` → `!= ?` | **Đỏ** (`22 pass, 1 fail`, test 12) | Hoàn tác, tiếp tục kiểm chỗ khác. |
| (Sau khi thêm test) 2. `GET /api/rooms?date=...`: `'booked'` → `'cancelled'` | **Đỏ** (`22 pass, 1 fail`, test 11) | Hoàn tác, tiếp tục kiểm chỗ khác. |
| (Sau khi thêm test) 3. `POST /api/bookings`: `!skipConflicts` → `true` | **Đỏ** (`22 pass, 1 fail`, test 15) | Hoàn tác, tiếp tục kiểm chỗ khác. |
| (Sau khi thêm test) 4. `PATCH cancel following`: `date >= ?` → `date > ?` | **Đỏ** (`22 pass, 1 fail`, test 19) | Hoàn tác, tiếp tục kiểm chỗ khác. |
| (Sau khi thêm test) 5. `isBookingNotStarted`: `startTime > current.time` → `>=` | **Đỏ** (`22 pass, 1 fail`, test 22) | Hoàn tác, lưu log `evidence/mutation-after-tests.txt`, commit test rồi mới tách tệp. |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- **Lệch gì:** Trong script Playwright đầu tiên kiểm tra 3 màn hình sau khi tách, selector chờ `select.form-control option` theo trạng thái mặc định `visible` bị timeout dù 3 `<option>` đã tồn tại trong DOM (vì `<option>` của `<select>` đóng không ở trạng thái `visible` trong Chromium). Ngoài ra, `npm install` tự chạm vào `package-lock.json` nhưng không có thay đổi phụ thuộc.
- **Phát hiện bằng cách nào:** Quan sát log timeout của Playwright (`locator resolved to 3 elements: <option value="1">Phòng Sen</option>`) và `git status --short` (`M package-lock.json`).
- **Đã xử lý và kiểm lại ra sao:** Hoàn tác `package-lock.json` bằng `git checkout -- package-lock.json`; sửa selector chờ sang `state="attached"` và chạy lại chụp thành công cả 3 màn hình với `console errors: []` và `failed requests: []`. Về phía mã ứng dụng `server/bookings.js`, đã đối chiếu từng nhánh xử lý và xác nhận không có lệch hành vi so với `server/index.js` gốc.

## 5. Giải thích bằng lời của mình

- **Test nào canh quy tắc, nó gửi gì và mong gì?**
  - Các test mới `10–12` canh `GET /api/rooms` và `GET /api/bookings`: xác nhận phòng không có `date` không chứa `bookedSlots`; có `date` chỉ hiện slot `booked` theo thứ tự giờ tăng; `owner` lọc đúng người và trả đúng trường camelCase.
  - Các test `13–18` canh `POST /api/bookings`: kiểm tra đầu vào sai, `weeks` ngoài `2..12`, `skipConflicts: true` chỉ tạo các tuần trống chung `seriesId`, trùng toàn bộ thì `409`, đặt lại slot đã hủy được phép, và lặp qua năm mới cộng đúng 7 ngày.
  - Các test `19–22` canh hủy lịch: `following` bỏ qua buổi trước đó và buổi đã hủy sẵn; chuỗi lẫn quá khứ/tương lai chỉ hủy tương lai, toàn quá khứ trả `409`; `POST` body rỗng mặc định `single`; hủy lịch hôm nay đã bắt đầu trả `409`.
  - Test `23` canh fallback `404` cho `/api/*` không tồn tại.
- **Bộ test còn chưa canh điều gì?**
  - Chưa canh phần phục vụ tệp tĩnh (`serveFrontend`, MIME types, chặn path traversal `../`).
  - Chưa canh lỗi khi body gửi lên không phải JSON hợp lệ.
  - Trong `cancelBooking` (giữ nguyên hành vi bản gốc), khi hủy `following` từ một buổi đã qua nhưng các buổi sau còn tương lai, JSON trả về vẫn ghi `status: 'cancelled'` ở cấp ngoài cùng dù buổi đầu vẫn là `booked` trong DB — test 20 hiện kiểm `cancelledIds` và trạng thái thực tế trong DB, chưa ép đổi trường `status` trả về để bảo đảm giữ nguyên hành vi cũ.
