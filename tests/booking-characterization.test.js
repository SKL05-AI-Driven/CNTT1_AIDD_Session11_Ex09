import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {addDaysISO} from '../src/date.js';
import {startTestServer} from './support/app-server.js';

let app;
before(async () => { app = await startTestServer(); });
after(async () => { await app.stop(); });

const pad = (value) => String(value).padStart(2, '0');

const getLocalNow = () => {
  const now = new Date();
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    hour: now.getHours(),
    minute: now.getMinutes(),
  };
};

const getStartedSlotToday = () => {
  const {date, hour, minute} = getLocalNow();
  if (hour === 23) return {date, startTime: '22:00', endTime: '23:00'};
  return {
    date,
    startTime: `${pad(hour)}:${pad(minute)}`,
    endTime: `${pad(hour + 1)}:${pad(minute)}`,
  };
};

test('GET /api/rooms không truyền date trả danh sách phòng theo id, không có bookedSlots', async () => {
  const response = await app.api('/api/rooms');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 3);
  assert.deepEqual(response.body.map((room) => room.id), [1, 2, 3]);
  assert.ok(response.body.every((room) => !('bookedSlots' in room)));
});

test('GET /api/rooms?date=... chỉ trả khung giờ booked và sắp xếp tăng dần theo startTime', async () => {
  assert.equal((await app.book({roomId: 1, date: '2098-01-10', startTime: '14:00', endTime: '15:00', title: 'Chiều'})).status, 201);
  assert.equal((await app.book({roomId: 1, date: '2098-01-10', startTime: '08:00', endTime: '09:00', title: 'Sáng'})).status, 201);
  assert.equal((await app.book({roomId: 1, date: '2098-01-10', startTime: '10:00', endTime: '11:00', title: 'Bị hủy'})).status, 201);

  const cancelledTarget = (await app.listBookings()).find((item) => item.title === 'Bị hủy');
  assert.equal((await app.api(`/api/bookings/${cancelledTarget.id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);

  const response = await app.api('/api/rooms?date=2098-01-10');
  assert.equal(response.status, 200);
  const room1 = response.body.find((room) => room.id === 1);
  assert.deepEqual(room1.bookedSlots, [
    {startTime: '08:00', endTime: '09:00'},
    {startTime: '14:00', endTime: '15:00'},
  ]);
});

test('GET /api/bookings?owner=... lọc đúng chủ sở hữu và sắp xếp theo date, startTime, id', async () => {
  assert.equal((await app.book({roomId: 2, owner: 'Lan', date: '2098-02-05', startTime: '11:00', endTime: '12:00', title: 'Lan 2'})).status, 201);
  assert.equal((await app.book({roomId: 2, owner: 'Minh', date: '2098-02-01', startTime: '08:00', endTime: '09:00', title: 'Minh 1'})).status, 201);
  assert.equal((await app.book({roomId: 2, owner: 'Lan', date: '2098-02-05', startTime: '09:00', endTime: '10:00', title: 'Lan 1'})).status, 201);

  const response = await app.api('/api/bookings?owner=Lan');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.map((item) => item.title), ['Lan 1', 'Lan 2']);
  assert.ok(response.body.every((item) => item.owner === 'Lan'));
  assert.deepEqual(
    Object.keys(response.body[0]).sort(),
    ['date', 'endTime', 'id', 'owner', 'roomId', 'roomName', 'seriesId', 'startTime', 'status', 'title'],
  );
});

test('POST /api/bookings thiếu trường bắt buộc hoặc ngày sai định dạng trả 400', async () => {
  const missingTitle = await app.book({title: '', date: '2098-03-01'});
  assert.equal(missingTitle.status, 400);
  assert.deepEqual(missingTitle.body, {error: 'Thông tin chưa hợp lệ'});

  const badDate = await app.book({date: '01/03/2098'});
  assert.equal(badDate.status, 400);
  assert.deepEqual(badDate.body, {error: 'Thông tin chưa hợp lệ'});
});

test('POST /api/bookings lặp hằng tuần với weeks ngoài 2..12 hoặc không nguyên trả 400', async () => {
  for (const invalidWeeks of [1, 13, 2.5, '3']) {
    const res = await app.book({date: '2098-03-10', repeatWeekly: true, weeks: invalidWeeks});
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, {error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'});
  }
});

test('POST /api/bookings lặp hằng tuần trùng một phần với skipConflicts=true chỉ tạo tuần trống chung seriesId', async () => {
  assert.equal((await app.book({roomId: 1, date: '2098-04-11', title: 'Chặn giữa'})).status, 201);
  const res = await app.book({
    roomId: 1,
    date: '2098-04-04',
    title: 'Chuỗi bỏ qua trùng',
    repeatWeekly: true,
    weeks: 3,
    skipConflicts: true,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.createdCount, 2);
  assert.ok(res.body.seriesId);
  assert.deepEqual(res.body.dates, ['2098-04-04', '2098-04-18']);

  const saved = (await app.listBookings()).filter((item) => item.title === 'Chuỗi bỏ qua trùng');
  assert.equal(saved.length, 2);
  assert.ok(saved.every((item) => item.seriesId === res.body.seriesId));
});

test('POST /api/bookings lặp hằng tuần trùng toàn bộ các tuần trả 409 và không tạo gì', async () => {
  assert.equal((await app.book({roomId: 3, date: '2098-05-02', title: 'Chặn 1'})).status, 201);
  assert.equal((await app.book({roomId: 3, date: '2098-05-09', title: 'Chặn 2'})).status, 201);

  const res = await app.book({
    roomId: 3,
    date: '2098-05-02',
    title: 'Chuỗi trùng hết',
    repeatWeekly: true,
    weeks: 2,
    skipConflicts: true,
  });
  assert.equal(res.status, 409);
  assert.deepEqual(res.body, {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'});
  assert.equal((await app.listBookings()).filter((item) => item.title === 'Chuỗi trùng hết').length, 0);
});

test('POST /api/bookings cho phép đặt lại khung giờ đã hủy và đặt trùng giờ ở phòng khác', async () => {
  assert.equal((await app.book({roomId: 1, date: '2098-06-01', title: 'Lịch cũ'})).status, 201);
  const old = (await app.listBookings()).find((item) => item.title === 'Lịch cũ');
  assert.equal((await app.api(`/api/bookings/${old.id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);

  const rebook = await app.book({roomId: 1, date: '2098-06-01', title: 'Đặt lại khung'});
  assert.equal(rebook.status, 201);

  const otherRoom = await app.book({roomId: 2, date: '2098-06-01', title: 'Phòng khác cùng giờ'});
  assert.equal(otherRoom.status, 201);
});

test('POST /api/bookings lặp hằng tuần qua ranh giới năm cộng đúng 7 ngày', async () => {
  const res = await app.book({
    roomId: 2,
    date: '2098-12-25',
    title: 'Chuỗi qua năm',
    repeatWeekly: true,
    weeks: 3,
  });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.dates, ['2098-12-25', '2099-01-01', '2099-01-08']);
});

test('PATCH cancel scope=following giữ buổi trước, bỏ qua buổi đã hủy sẵn và chỉ hủy phần còn lại', async () => {
  const createRes = await app.book({
    roomId: 2,
    date: '2098-07-06',
    title: 'Chuỗi 4 tuần',
    repeatWeekly: true,
    weeks: 4,
  });
  assert.equal(createRes.status, 201);

  const series = (await app.listBookings()).filter((item) => item.title === 'Chuỗi 4 tuần');
  const [w1, w2, w3, w4] = series;

  // Hủy lẻ tuần 3 trước
  assert.equal((await app.api(`/api/bookings/${w3.id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);

  // Hủy các buổi còn lại từ tuần 2
  const res = await app.api(`/api/bookings/${w2.id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.cancelledIds, [w2.id, w4.id]);

  const after = (await app.listBookings()).filter((item) => item.title === 'Chuỗi 4 tuần');
  const statusById = Object.fromEntries(after.map((item) => [item.id, item.status]));
  assert.equal(statusById[w1.id], 'booked');
  assert.equal(statusById[w2.id], 'cancelled');
  assert.equal(statusById[w3.id], 'cancelled');
  assert.equal(statusById[w4.id], 'cancelled');
});

test('PATCH cancel scope=following với chuỗi lẫn quá khứ/tương lai chỉ hủy tương lai; toàn quá khứ trả 409', async () => {
  const {date: today} = getLocalNow();
  assert.equal((await app.book({
    roomId: 3,
    date: addDaysISO(today, -8),
    title: 'Chuỗi pha trộn',
    repeatWeekly: true,
    weeks: 3,
  })).status, 201);

  const mixed = (await app.listBookings()).filter((item) => item.title === 'Chuỗi pha trộn');
  const [mPast1, mPast2, mFuture] = mixed;
  const mixedRes = await app.api(`/api/bookings/${mPast1.id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(mixedRes.status, 200);
  assert.deepEqual(mixedRes.body.cancelledIds, [mFuture.id]);

  const mixedAfter = (await app.listBookings()).filter((item) => item.title === 'Chuỗi pha trộn');
  const mixedStatus = Object.fromEntries(mixedAfter.map((item) => [item.id, item.status]));
  assert.equal(mixedStatus[mPast1.id], 'booked');
  assert.equal(mixedStatus[mPast2.id], 'booked');
  assert.equal(mixedStatus[mFuture.id], 'cancelled');

  // Chuỗi toàn quá khứ
  assert.equal((await app.book({
    roomId: 1,
    date: addDaysISO(today, -14),
    title: 'Chuỗi cũ hẳn',
    repeatWeekly: true,
    weeks: 2,
  })).status, 201);
  const oldSeries = (await app.listBookings()).filter((item) => item.title === 'Chuỗi cũ hẳn');
  const oldRes = await app.api(`/api/bookings/${oldSeries[0].id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(oldRes.status, 409);
  assert.deepEqual(oldRes.body, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});
});

test('POST /api/bookings/:id/cancel với body rỗng mặc định single; hủy lại lịch đã hủy trả cancelledIds rỗng', async () => {
  assert.equal((await app.book({roomId: 1, date: '2098-08-01', title: 'Hủy bằng POST'})).status, 201);
  const target = (await app.listBookings()).find((item) => item.title === 'Hủy bằng POST');

  const first = await app.api(`/api/bookings/${target.id}/cancel`, 'POST');
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, {ok: true, id: target.id, status: 'cancelled', cancelledIds: [target.id]});

  const second = await app.api(`/api/bookings/${target.id}/cancel`, 'PATCH', {scope: 'single'});
  assert.equal(second.status, 200);
  assert.deepEqual(second.body, {ok: true, id: target.id, status: 'cancelled', cancelledIds: []});
});

test('PATCH cancel lịch hôm nay đã bắt đầu (theo giờ máy chủ) bị từ chối 409', async () => {
  const slot = getStartedSlotToday();
  assert.equal((await app.book({...slot, roomId: 3, title: 'Đang diễn ra hôm nay'})).status, 201);
  const target = (await app.listBookings()).find((item) => item.title === 'Đang diễn ra hôm nay');

  const res = await app.api(`/api/bookings/${target.id}/cancel`, 'PATCH', {scope: 'single'});
  assert.equal(res.status, 409);
  assert.deepEqual(res.body, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});
});

test('đường dẫn /api/* không tồn tại trả 404 JSON', async () => {
  const res = await app.api('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, {error: 'Không tìm thấy'});
});
