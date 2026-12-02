import Booking from "../models/Booking.js";
import Payment from "../models/Payment.js";
import Inventory from "../models/Inventory.js";
import Room from "../models/Room.js";
import RoomType from "../models/RoomType.js";
import { dateOnly } from "../utils/booking.js";
import { httpError } from "../utils/httpError.js";

export const bookingStatuses = [
  "PENDING",
  "PENDING_PAYMENT",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
];
const paymentStatuses = ["UNPAID", "PAID", "REFUNDED"];
const methods = ["CASH", "SEPAY", "ZALOPAY", "STRIPE", "MOCK"];
const fail = (message, status = 400) => {
  throw httpError(status, message);
};
const id = (v) => typeof v === "string" && /^[a-f\d]{24}$/i.test(v);
export const dayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => dateOnly(dayKey(new Date()));
function parseDay(v) {
  const d =
    typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && dateOnly(v);
  if (!d || dayKey(d) !== v) fail("Ngày không hợp lệ.");
  return d;
}
const nextDay = (d) => {
  const n = new Date(d);
  n.setDate(n.getDate() + 1);
  return n;
};
const bookingFields =
  "bookingCode hotelId roomTypeId checkIn checkOut guests rooms guestInfo pricePerNight nights subtotal discount totalAmount couponCode status paymentStatus createdAt updatedAt assignedRooms checkedInAt checkedOutAt reconciledAt cancelledAt cancellationReason cancelledBy latePaymentAt noShowAt noShowReason paymentReconciledAt paymentReconciliationNote";
const paymentFields =
  "bookingId method status amount paidAt createdAt providerMessage providerOrderId providerTransactionId";
export function operationFilters(d) {
  const end = nextDay(d);
  return {
    all: {},
    arrivals: { status: "CONFIRMED", checkIn: { $gte: d, $lt: end } },
    departures: { status: "CHECKED_IN", checkOut: { $gte: d, $lt: end } },
    staying: { status: "CHECKED_IN" },
    overdue: {
      $or: [
        {
          status: { $in: ["PENDING", "PENDING_PAYMENT", "CONFIRMED"] },
          checkIn: { $lt: d },
        },
        { status: "CHECKED_IN", checkOut: { $lt: d } },
      ],
    },
    paymentReview: { latePaymentAt: { $ne: null }, paymentReconciledAt: null },
    unpaid: {
      status: {
        $in: ["PENDING", "PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"],
      },
      paymentStatus: "UNPAID",
    },
  };
}
export function buildBookingFilter(hotelId, q, d = today()) {
  const clauses = [{ hotelId }];
  const modes = {
    ...operationFilters(d),
    "scheduled-arrivals": { status: "CONFIRMED" },
    "scheduled-departures": { status: { $in: ["CONFIRMED", "CHECKED_IN"] } },
  };
  const mode = q.mode || "all";
  if (!Object.hasOwn(modes, mode)) fail("Chế độ lọc không hợp lệ.");
  clauses.push(modes[mode]);
  if (q.status) {
    if (!bookingStatuses.includes(q.status))
      fail("Trạng thái booking không hợp lệ.");
    clauses.push({ status: q.status });
  }
  if (q.paymentStatus) {
    if (!paymentStatuses.includes(q.paymentStatus))
      fail("Trạng thái thanh toán không hợp lệ.");
    clauses.push({ paymentStatus: q.paymentStatus });
  }
  if (q.roomTypeId) {
    if (!id(q.roomTypeId)) fail("Loại phòng không hợp lệ.");
    clauses.push({ roomTypeId: q.roomTypeId });
  }
  if (q.search) {
    if (typeof q.search !== "string" || q.search.length > 120)
      fail("Từ khóa quá dài.");
    const term = q.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (term)
      clauses.push({
        $or: [
          "bookingCode",
          "guestInfo.fullName",
          "guestInfo.email",
          "guestInfo.phone",
          "assignedRooms.roomNumber",
        ].map((k) => ({ [k]: { $regex: term, $options: "i" } })),
      });
  }
  const field = q.dateField || "createdAt";
  if (!["createdAt", "checkIn", "checkOut"].includes(field))
    fail("Kiểu ngày không hợp lệ.");
  if (q.from || q.to) {
    const a = q.from ? parseDay(q.from) : null,
      b = q.to ? parseDay(q.to) : null;
    if (a && b && a > b) fail("Khoảng ngày không hợp lệ.");
    clauses.push({
      [field]: { ...(a ? { $gte: a } : {}), ...(b ? { $lt: nextDay(b) } : {}) },
    });
  }
  return { $and: clauses };
}
export const reservingStatuses = ["PENDING", "PENDING_PAYMENT", "CONFIRMED"];
export function allocationConflict(other, b, d = today(), checkin = false) {
  const start = new Date(b.status === "CHECKED_IN" || checkin ? d : b.checkIn),
    end = new Date(b.checkOut);
  if (other.status === "CHECKED_IN") {
    if (checkin || b.status === "CHECKED_IN") return true;
    // Overdue occupants have no reliable departure time.
    if (new Date(other.checkOut) <= d) return true;
    return start < new Date(other.checkOut);
  }
  return (
    reservingStatuses.includes(other.status) &&
    new Date(other.checkIn) < end &&
    new Date(other.checkOut) > start
  );
}
async function conflictingBookings(b, d, session, checkin = false) {
  let q = Booking.find({
    hotelId: b.hotelId,
    roomTypeId: b.roomTypeId,
    _id: { $ne: b._id },
    status: { $in: [...reservingStatuses, "CHECKED_IN"] },
  }).select("status checkIn checkOut assignedRooms rooms");
  if (session) q = q.session(session);
  return (await q.lean()).filter((x) => allocationConflict(x, b, d, checkin));
}
export function overdueKind(b, d = today()) {
  if (b.status === "CHECKED_IN" && d > new Date(b.checkOut)) return "departure";
  if (reservingStatuses.includes(b.status) && d >= new Date(b.checkOut))
    return "stay";
  if (reservingStatuses.includes(b.status) && d > new Date(b.checkIn))
    return "arrival";
  return null;
}
export function bookingActions(b, payments, d = today()) {
  const cashPending = payments.some(
    (p) =>
      p.method === "CASH" &&
      p.status === "PENDING" &&
      p.amount === b.totalAmount,
  );
  const noSuccessfulPayment = !payments.some((p) => p.status === "SUCCEEDED");
  const inStay = d >= new Date(b.checkIn) && d < new Date(b.checkOut);
  const assigned = (b.assignedRooms || []).length;
  const noShow =
    reservingStatuses.includes(b.status) &&
    !b.checkedInAt &&
    d >= new Date(b.checkOut);
  const canAllocate =
    [...reservingStatuses, "CHECKED_IN"].includes(b.status) &&
    !b.checkedOutAt &&
    d < new Date(b.checkOut) &&
    b.paymentStatus !== "REFUNDED";
  return {
    noShow,
    paymentReview: !!b.latePaymentAt && !b.paymentReconciledAt,
    cancel:
      reservingStatuses.includes(b.status) &&
      b.paymentStatus === "UNPAID" &&
      noSuccessfulPayment &&
      !b.checkedInAt &&
      d < new Date(b.checkIn),
    waitForArrival:
      b.status === "CONFIRMED" &&
      b.paymentStatus === "PAID" &&
      d < new Date(b.checkIn),
    changeRoom: canAllocate && assigned === b.rooms,
    cash:
      b.paymentStatus === "UNPAID" &&
      cashPending &&
      noSuccessfulPayment &&
      ["CONFIRMED", "CHECKED_IN"].includes(b.status),
    checkin:
      b.status === "CONFIRMED" &&
      inStay &&
      b.paymentStatus === "PAID" &&
      assigned === b.rooms,
    checkout:
      b.status === "CHECKED_IN" &&
      b.paymentStatus === "PAID" &&
      d >= new Date(b.checkOut),
    assign: canAllocate && assigned !== b.rooms,
    reconcile:
      b.status === "CONFIRMED" &&
      b.paymentStatus === "PAID" &&
      d >= new Date(b.checkOut),
  };
}
async function upcomingSchedule(hotelId, start) {
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const key = (field) => ({
    $dateToString: { format: "%Y-%m-%d", date: `$${field}`, timezone },
  });
  const [result] = await Booking.aggregate([
    {
      $match: {
        hotelId,
        status: { $in: ["CONFIRMED", "CHECKED_IN"] },
        $or: [
          { checkIn: { $gte: start, $lt: end } },
          { checkOut: { $gte: start, $lt: end } },
        ],
      },
    },
    {
      $facet: {
        arrivals: [
          {
            $match: { status: "CONFIRMED", checkIn: { $gte: start, $lt: end } },
          },
          { $group: { _id: key("checkIn"), count: { $sum: 1 } } },
        ],
        departures: [
          { $match: { checkOut: { $gte: start, $lt: end } } },
          { $group: { _id: key("checkOut"), count: { $sum: 1 } } },
        ],
      },
    },
  ]);
  const arr = new Map((result?.arrivals || []).map((x) => [x._id, x.count])),
    dep = new Map((result?.departures || []).map((x) => [x._id, x.count]));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const date = dayKey(d);
    return {
      date,
      arrivals: arr.get(date) || 0,
      departures: dep.get(date) || 0,
    };
  });
}
export async function listOwnerBookings(hotelId, q) {
  const d = today(),
    filter = buildBookingFilter(hotelId, q, d),
    page = Number(q.page || 1),
    size = Number(q.size || 10);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    ![10, 20, 50].includes(size)
  )
    fail("Phân trang không hợp lệ.");
  const sorts = {
    newest: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    arrival: { checkIn: 1, _id: 1 },
    departure: { checkOut: 1, _id: 1 },
    amount: { totalAmount: -1, _id: 1 },
  };
  if (!Object.hasOwn(sorts, q.sort || "newest")) fail("Sắp xếp không hợp lệ.");
  const modes = operationFilters(d),
    keys = Object.keys(modes);
  const [count, rows, counts, types, schedule] = await Promise.all([
    Booking.countDocuments(filter),
    Booking.find(filter)
      .select(bookingFields)
      .sort(sorts[q.sort || "newest"])
      .skip((page - 1) * size)
      .limit(size)
      .lean(),
    Promise.all(
      keys.map((k) => Booking.countDocuments({ hotelId, ...modes[k] })),
    ),
    RoomType.find({ hotelId }).select("name").lean(),
    upcomingSchedule(hotelId, d),
  ]);
  const payments = await Payment.find({
    bookingId: { $in: rows.map((b) => b._id) },
  })
    .select(paymentFields)
    .lean();
  const map = new Map(types.map((t) => [String(t._id), t.name]));
  const pm = new Map();
  for (const p of payments) {
    const k = String(p.bookingId);
    if (!pm.has(k)) pm.set(k, []);
    pm.get(k).push(p);
  }
  return {
    count,
    page,
    size,
    schedule,
    today: dayKey(d),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    counts: Object.fromEntries(keys.map((k, i) => [k, counts[i]])),
    rows: rows.map((b) => ({
      ...b,
      roomTypeName: map.get(String(b.roomTypeId)),
      actions: bookingActions(b, pm.get(String(b._id)) || [], d),
      overdueKind: overdueKind(b, d),
      paymentMethods: [
        ...new Set((pm.get(String(b._id)) || []).map((p) => p.method)),
      ],
    })),
  };
}
export async function ownerBookingDetail(hotelId, bookingId) {
  if (!id(bookingId)) fail("Mã booking không hợp lệ.");
  const b = await Booking.findOne({ hotelId, _id: bookingId })
    .select(bookingFields + " roomAssignmentHistory")
    .lean();
  if (!b) fail("Không tìm thấy booking.", 404);
  const [t, payments, stays, rooms] = await Promise.all([
    RoomType.findOne({ hotelId, _id: b.roomTypeId })
      .select("name status salesPaused")
      .lean(),
    Payment.find({ bookingId: b._id })
      .select(paymentFields)
      .sort({ createdAt: -1 })
      .lean(),
    conflictingBookings(b, today()),
    Room.find({
      hotelId,
      roomTypeId: b.roomTypeId,
      status: "AVAILABLE",
      pausedByType: { $ne: true },
    })
      .select("roomNumber floor")
      .sort({ floor: 1, roomNumber: 1 })
      .lean(),
  ]);
  const used = new Set(
    stays.flatMap((x) => (x.assignedRooms || []).map((a) => String(a.roomId))),
  );
  const legacy = stays.some(
    (x) =>
      x.status === "CHECKED_IN" && (x.assignedRooms || []).length !== x.rooms,
  );
  return {
    ...b,
    roomTypeName: t?.name,
    payments,
    actions: bookingActions(b, payments),
    overdueKind: overdueKind(b),
    availableRooms:
      t?.status === "ACTIVE" && !t.salesPaused
        ? rooms.filter((r) => !used.has(String(r._id)))
        : [],
    legacyUnassigned: legacy,
    today: dayKey(today()),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}
// Called only inside the same transaction and after taking the type write gate.
export async function assignPhysicalRooms(
  b,
  t,
  ids,
  s,
  { legacy = false, checkin = false } = {},
) {
  if (
    !Array.isArray(ids) ||
    ids.length !== b.rooms ||
    ids.some((v) => !id(v)) ||
    new Set(ids.map((v) => v.toLowerCase())).size !== ids.length
  )
    fail(`Chọn đúng ${b.rooms} phòng khác nhau.`);
  if (t.status !== "ACTIVE" || t.salesPaused)
    fail("Loại phòng không đang mở bán.", 409);
  const stays = await conflictingBookings(b, today(), s, checkin);
  if (
    !legacy &&
    stays.some(
      (x) =>
        x.status === "CHECKED_IN" && (x.assignedRooms || []).length !== x.rooms,
    )
  )
    fail(
      "Còn đơn đang lưu trú chưa được gán phòng. Hãy đối soát và gán phòng trước.",
      409,
    );
  const used = new Set(
    stays.flatMap((x) => (x.assignedRooms || []).map((a) => String(a.roomId))),
  );
  if (ids.some((v) => used.has(v.toLowerCase())))
    fail("Có phòng đã được gán cho đơn khác trùng kỳ hoặc đang có khách.", 409);
  const rooms = await Room.find({
    hotelId: b.hotelId,
    roomTypeId: b.roomTypeId,
    _id: { $in: ids },
    status: "AVAILABLE",
    pausedByType: { $ne: true },
  })
    .session(s)
    .lean();
  if (rooms.length !== ids.length)
    fail("Có phòng không sẵn sàng hoặc không thuộc loại phòng này.", 409);
  const previous = (b.assignedRooms || []).map((r) => ({
    roomId: r.roomId,
    roomNumber: r.roomNumber,
    floor: r.floor,
  }));
  const next = rooms.map((r) => ({
    roomId: r._id,
    roomNumber: r.roomNumber,
    floor: r.floor,
  }));
  if (
    previous.length === next.length &&
    next.every((r) =>
      previous.some((p) => String(p.roomId) === String(r.roomId)),
    )
  ) {
    if (checkin) return;
    fail("Chưa thay đổi phòng nào.", 409);
  }
  b.assignedRooms = next;
  (b.roomAssignmentHistory ||= []).push({
    at: new Date(),
    from: previous,
    to: next,
  });
}
// Caller holds the room-type write gate and transaction. Never reopen a paid booking.
export async function cancelOwnerBooking(b, payments, s, reason, d = today(), actor = "OWNER") {
  if (!bookingActions(b, payments, d).cancel)
    fail(
      "Chỉ hủy đơn chưa thanh toán, chưa nhận phòng và trước ngày nhận phòng.",
      409,
    );
  if (
    typeof reason !== "string" ||
    !reason.trim() ||
    reason.trim().length > 500
  )
    fail("Nhập lý do hủy (1–500 ký tự).");
  if (!Number.isSafeInteger(b.rooms) || b.rooms < 1)
    fail("Số lượng phòng của đơn không hợp lệ.", 409);
  const dates = [];
  for (
    let day = new Date(b.checkIn);
    day < new Date(b.checkOut);
    day.setUTCDate(day.getUTCDate() + 1)
  )
    dates.push(new Date(day));
  if (!dates.length) fail("Kỳ lưu trú không hợp lệ.", 409);
  const result = await Inventory.updateMany(
    {
      hotelId: b.hotelId,
      roomTypeId: b.roomTypeId,
      date: { $in: dates },
      $expr: {
        $lte: [
          {
            $add: [
              "$availableRooms",
              b.rooms,
              { $ifNull: ["$blockedRooms", 0] },
            ],
          },
          "$totalRooms",
        ],
      },
    },
    { $inc: { availableRooms: b.rooms } },
    { session: s },
  );
  if (result.modifiedCount !== dates.length)
    fail("Không thể hoàn tồn phòng đầy đủ; cần đối soát dữ liệu.", 409);
  await Payment.updateMany(
    { bookingId: b._id, status: "PENDING" },
    {
      $set: {
        status: "FAILED",
        providerMessage:
          `Đơn đã hủy bởi ${({ADMIN:"quản trị viên", CUSTOMER:"khách hàng", OWNER:"khách sạn"})[actor] || "hệ thống"}; cần đối soát nếu tiền về muộn.`,
      },
    },
    { session: s },
  );
  b.status = "CANCELLED";
  b.cancelledAt = new Date();
  b.cancelledBy = actor;
  b.cancellationReason = reason.trim();
}
export async function protectAssignedRooms(hotelId, ids, s) {
  if (
    await Booking.exists({
      hotelId,
      $or: [
        { status: "CHECKED_IN" },
        { status: { $in: reservingStatuses }, checkOut: { $gt: today() } },
      ],
      "assignedRooms.roomId": { $in: ids },
    }).session(s)
  )
    fail(
      "Phòng đang lưu trú hoặc đã được gán trước. Hãy đổi phòng cho đơn liên quan trước.",
      409,
    );
}

// No-show is a verified exception, not a completed stay. Historical inventory is retained.
export async function resolveNoShow(b, payments, s, reason, d = today()) {
  if (!bookingActions(b, payments, d).noShow)
    fail(
      "Chỉ xác nhận khách không đến sau khi hết kỳ lưu trú và chưa nhận phòng.",
      409,
    );
  if (
    typeof reason !== "string" ||
    !reason.trim() ||
    reason.trim().length > 500
  )
    fail("Nhập lý do xác minh (1–500 ký tự).");
  await Payment.updateMany(
    { bookingId: b._id, status: "PENDING" },
    {
      $set: {
        status: "FAILED",
        providerMessage: "Khách không đến; giao dịch chờ đã đóng.",
      },
    },
    { session: s },
  );
  b.status = "NO_SHOW";
  b.noShowAt = new Date();
  b.noShowReason = reason.trim();
}
export function recordPaymentReview(b, payments, note) {
  if (
    !bookingActions(b, payments).paymentReview ||
    !payments.some((p) => p.status === "SUCCEEDED")
  )
    fail("Không có giao dịch bất thường cần xác minh.", 409);
  if (typeof note !== "string" || !note.trim() || note.trim().length > 500)
    fail("Nhập kết quả đối soát (1–500 ký tự).");
  b.paymentReconciledAt = new Date();
  b.paymentReconciliationNote = note.trim();
}
