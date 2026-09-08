import type { Business, Shift, ShiftBooking } from './models.ts'

function futureIso(dayOffset: number, hour: number, minute = 0) {
  const value = new Date()
  value.setSeconds(0, 0)
  value.setDate(value.getDate() + dayOffset)
  value.setHours(hour, minute, 0, 0)
  return value.toISOString()
}

export const demoBusinesses: Business[] = [
  {
    id: 'business-may',
    name: 'Mây Coffee',
    isVerified: true,
    address: '12 Võ Thị Sáu, Thuận Hóa, Huế',
    contactName: 'Chị Hân',
    contactPhone: '0900000001',
  },
  {
    id: 'business-gao',
    name: 'Bếp Nhà Gạo',
    isVerified: true,
    address: '34 Nguyễn Công Trứ, Thuận Hóa, Huế',
    contactName: 'Anh Nam',
    contactPhone: '0900000002',
  },
  {
    id: 'business-event',
    name: 'Huế Event Crew',
    isVerified: true,
    address: 'Đường Lê Lợi, Thuận Hóa, Huế',
    contactName: 'Chị Trâm',
    contactPhone: '0900000003',
  },
]

export const demoShifts: Shift[] = [
  {
    id: 'shift-may-evening',
    businessId: 'business-may',
    jobType: 'service',
    title: 'Phục vụ ca tối',
    description:
      'Đón khách, nhận món và dọn bàn trong khung giờ cao điểm. Ca có quản lý hướng dẫn đầu ca, phù hợp cả với người mới có thái độ nhanh nhẹn.',
    startsAt: futureIso(1, 17, 30),
    endsAt: futureIso(1, 22, 0),
    slotsTotal: 3,
    payAmountVnd: 150000,
    address: '12 Võ Thị Sáu, Thuận Hóa, Huế',
    requirements: ['Có mặt trước ca 10 phút', 'Mặc quần dài tối màu', 'Giao tiếp lịch sự với khách'],
    benefits: ['Có nước uống trong ca', 'Được hướng dẫn công việc đầu ca'],
    status: 'open',
  },
  {
    id: 'shift-gao-morning',
    businessId: 'business-gao',
    jobType: 'kitchen_support',
    title: 'Phụ bếp ca sáng',
    description:
      'Hỗ trợ sơ chế nguyên liệu, chuẩn bị khu vực bếp và vệ sinh dụng cụ sau giờ phục vụ sáng.',
    startsAt: futureIso(2, 6, 30),
    endsAt: futureIso(2, 11, 30),
    slotsTotal: 2,
    payAmountVnd: 170000,
    address: '34 Nguyễn Công Trứ, Thuận Hóa, Huế',
    requirements: ['Tóc gọn gàng', 'Mang giày kín mũi', 'Có thể làm việc liên tục 5 giờ'],
    benefits: ['Có bữa ăn sau ca'],
    status: 'open',
  },
  {
    id: 'shift-event-setup',
    businessId: 'business-event',
    jobType: 'event_setup',
    title: 'Setup sự kiện bên sông Hương',
    description:
      'Hỗ trợ dựng bàn ghế, khu vực check-in và thu dọn vật dụng sau chương trình theo phân công của trưởng nhóm.',
    startsAt: futureIso(3, 14, 0),
    endsAt: futureIso(3, 19, 0),
    slotsTotal: 6,
    payAmountVnd: 200000,
    address: 'Khu vực đường Lê Lợi, Thuận Hóa, Huế',
    requirements: ['Có thể mang vật dụng nhẹ', 'Ưu tiên đến đúng giờ vì làm theo nhóm'],
    benefits: ['Có áo đồng phục dùng trong ca', 'Có nước uống'],
    status: 'open',
  },
  {
    id: 'shift-event-night',
    businessId: 'business-event',
    jobType: 'event_staff',
    title: 'Nhân sự check-in sự kiện',
    description:
      'Đón khách, kiểm tra danh sách và hướng dẫn khách vào khu vực chương trình. Không yêu cầu kinh nghiệm sự kiện trước đó.',
    startsAt: futureIso(4, 17, 0),
    endsAt: futureIso(4, 21, 30),
    slotsTotal: 4,
    payAmountVnd: 190000,
    address: 'Khu vực trung tâm Thuận Hóa, Huế',
    requirements: ['Trang phục gọn gàng', 'Giao tiếp rõ ràng', 'Có mặt trước ca 15 phút'],
    benefits: ['Được brief trước khi bắt đầu'],
    status: 'open',
  },
]

export const demoBookings: ShiftBooking[] = [
  {
    id: 'seed-booking-1',
    shiftId: 'shift-may-evening',
    workerId: 'worker-seed-1',
    status: 'booked',
    bookedAt: futureIso(0, 9, 0),
  },
  {
    id: 'seed-booking-2',
    shiftId: 'shift-gao-morning',
    workerId: 'worker-seed-2',
    status: 'confirmed',
    bookedAt: futureIso(0, 9, 15),
  },
  {
    id: 'seed-booking-3',
    shiftId: 'shift-event-setup',
    workerId: 'worker-seed-3',
    status: 'booked',
    bookedAt: futureIso(0, 10, 0),
  },
  {
    id: 'seed-booking-4',
    shiftId: 'shift-event-setup',
    workerId: 'worker-seed-4',
    status: 'booked',
    bookedAt: futureIso(0, 10, 5),
  },
]
