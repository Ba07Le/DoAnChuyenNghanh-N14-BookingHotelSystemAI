import Hotel from "../models/Hotel.js";
import Booking from "../models/Booking.js";
import Payment from "../models/Payment.js";
import Inventory from "../models/Inventory.js";
import Room from "../models/Room.js";
import RoomType from "../models/RoomType.js";
import Review from "../models/Review.js";
import AIInsight from "../models/AIInsight.js";
import { dateOnly } from "../utils/booking.js";
import { httpError } from "../utils/httpError.js";
const TZ = "Asia/Ho_Chi_Minh";
const inventoryTZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const DAY = 86400000;
const key = (d) => d.toISOString().slice(0, 10);
const shift = (s, n) => key(new Date(Date.parse(s + "T00:00:00Z") + n * DAY));
const todayKey = (timezone = TZ) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const valid = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s + "T00:00:00Z")) &&
  key(new Date(s + "T00:00:00Z")) === s;
const instant = (s) => new Date(s + "T00:00:00+07:00");
const range = (from, to, fn = instant) => ({
  $gte: fn(from),
  $lt: fn(shift(to, 1)),
});
const dateExpr = (field, timezone = TZ) => ({
  $dateToString: { format: "%Y-%m-%d", date: field, timezone },
});
const sum = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
const pct = (a, b) => (b > 0 ? (100 * a) / b : null);
const active = ["CONFIRMED", "CHECKED_IN", "COMPLETED"];
const bookingFields =
  "bookingCode hotelId roomTypeId rooms checkIn checkOut guestInfo.fullName status paymentStatus totalAmount createdAt assignedRooms";
export async function ownerDashboard(ownerId, query) {
  const today = todayKey(),
    operationToday = todayKey(inventoryTZ);
  const from = query.from || shift(today, -29),
    to = query.to || today;
  if (
    !valid(from) ||
    !valid(to) ||
    from > to ||
    to > today ||
    (Date.parse(to) - Date.parse(from)) / DAY > 365
  )
    throw httpError(
      400,
      "Khoảng thống kê không hợp lệ (tối đa 366 ngày, đến hôm nay).",
    );
  const allHotels = await Hotel.find({ ownerId })
    .select("name status policies")
    .lean();
  const hotels = query.hotelId
    ? allHotels.filter((h) => String(h._id) === query.hotelId)
    : allHotels;
  if (query.hotelId && !hotels.length)
    throw httpError(404, "Không tìm thấy khách sạn thuộc tài khoản.");
  const ids = hotels.map((h) => h._id),
    filter = { hotelId: { $in: ids } };
  const length = Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
  const prevFrom = shift(from, -length),
    prevTo = shift(from, -1);
  const createdRange = range(prevFrom, to),
    invRange = range(prevFrom, to, dateOnly);
  const heldExpr = {
    $max: [
      0,
      {
        $subtract: [
          "$totalRooms",
          { $add: ["$availableRooms", { $ifNull: ["$blockedRooms", 0] }] },
        ],
      },
    ],
  };
  const saleableExpr = {
    $max: [
      0,
      { $subtract: ["$totalRooms", { $ifNull: ["$blockedRooms", 0] }] },
    ],
  };
  const [
    bookingDaily,
    paymentDaily,
    invDaily,
    invTypes,
    roomStatus,
    types,
    reviewStats,
    unanswered,
    latestInsight,
    recent,
    ops,
    pending,
    low,
    stayValue,
    overdueCount,
    paymentReviewCount,
  ] = await Promise.all([
    Booking.aggregate([
      { $match: { ...filter, createdAt: createdRange } },
      {
        $group: {
          _id: {
            day: dateExpr("$createdAt"),
            status: "$status",
            roomTypeId: "$roomTypeId",
          },
          count: { $sum: 1 },
          value: { $sum: "$totalAmount" },
        },
      },
    ]),
    Booking.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: "payments",
          localField: "_id",
          foreignField: "bookingId",
          pipeline: [
            {
              $match: {
                status: "SUCCEEDED",
                method: { $ne: "MOCK" },
                paidAt: { $type: "date" },
              },
            },
            { $sort: { paidAt: 1, _id: 1 } },
            { $limit: 1 },
            { $project: { paidAt: 1, amount: 1 } },
          ],
          as: "payment",
        },
      },
      { $unwind: "$payment" },
      { $match: { "payment.paidAt": createdRange } },
      {
        $group: {
          _id: dateExpr("$payment.paidAt"),
          amount: { $sum: "$payment.amount" },
          count: { $sum: 1 },
        },
      },
    ]),
    Inventory.aggregate([
      {
        $match: {
          ...filter,
          $or: [
            { date: invRange },
            { date: range(operationToday, shift(operationToday, 6), dateOnly) },
          ],
        },
      },
      {
        $group: {
          _id: dateExpr("$date", inventoryTZ),
          total: { $sum: "$totalRooms" },
          saleable: { $sum: saleableExpr },
          held: { $sum: heldExpr },
          available: { $sum: "$availableRooms" },
          blocked: { $sum: { $ifNull: ["$blockedRooms", 0] } },
          records: { $sum: 1 },
        },
      },
    ]),
    Inventory.aggregate([
      { $match: { ...filter, date: range(from, to, dateOnly) } },
      {
        $group: {
          _id: "$roomTypeId",
          saleable: { $sum: saleableExpr },
          held: { $sum: heldExpr },
          records: { $sum: 1 },
        },
      },
    ]),
    Room.aggregate([
      { $match: filter },
      { $lookup: { from: "bookings", localField: "_id", foreignField: "assignedRooms.roomId", pipeline: [{ $match: { status: "CHECKED_IN" } }, { $limit: 1 }, { $project: { _id: 1 } }], as: "activeStay" } },
      { $lookup: { from: "bookings", localField: "_id", foreignField: "assignedRooms.roomId", pipeline: [{ $match: { status: { $in: ["PENDING", "PENDING_PAYMENT", "CONFIRMED"] }, checkOut: { $gt: dateOnly(operationToday) } } }, { $limit: 1 }, { $project: { _id: 1 } }], as: "plannedStay" } },
      { $group: { _id: { $cond: [{ $gt: [{ $size: "$activeStay" }, 0] }, "OCCUPIED", "$status"] }, count: { $sum: 1 }, plannedCount: { $sum: { $cond: [{ $gt: [{ $size: "$plannedStay" }, 0] }, 1, 0] } } } },
    ]),
    RoomType.find(filter).select("name hotelId status").lean(),
    Review.aggregate([
      {
        $match: { ...filter, status: "PUBLISHED", createdAt: range(from, to) },
      },
      {
        $group: { _id: null, count: { $sum: 1 }, rating: { $avg: "$rating" } },
      },
    ]),
    Review.countDocuments({
      ...filter,
      status: "PUBLISHED",
      $or: [
        { "hotelResponse.content": { $exists: false } },
        { "hotelResponse.content": null },
        { "hotelResponse.content": "" },
      ],
    }),
    AIInsight.findOne(filter)
      .sort({ createdAt: -1 })
      .select("hotelId period insight recommendations createdAt")
      .lean(),
    Booking.find({ ...filter, createdAt: range(from, to) })
      .select(bookingFields)
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    Booking.aggregate([
      {
        $match: {
          ...filter,
          $or: [
            {
              checkIn: range(operationToday, operationToday, dateOnly),
              status: "CONFIRMED",
            },
            {
              checkOut: range(operationToday, operationToday, dateOnly),
              status: "CHECKED_IN",
            },
            { status: "CHECKED_IN" },
          ],
        },
      },
      {
        $facet: {
          arrivals: [
            {
              $match: {
                checkIn: range(operationToday, operationToday, dateOnly),
                status: "CONFIRMED",
              },
            },
            { $count: "n" },
          ],
          departures: [
            {
              $match: {
                checkOut: range(operationToday, operationToday, dateOnly),
                status: "CHECKED_IN",
              },
            },
            { $count: "n" },
          ],
          staying: [{ $match: { status: "CHECKED_IN" } }, { $count: "n" }],
          schedule: [
            {
              $match: {
                $or: [
                  {
                    checkIn: range(operationToday, operationToday, dateOnly),
                    status: "CONFIRMED",
                  },
                  {
                    checkOut: range(operationToday, operationToday, dateOnly),
                    status: "CHECKED_IN",
                  },
                ],
              },
            },
            { $sort: { checkIn: 1 } },
            { $limit: 12 },
            {
              $project: {
                bookingCode: 1,
                hotelId: 1,
                roomTypeId: 1,
                rooms: 1,
                checkIn: 1,
                checkOut: 1,
                "guestInfo.fullName": 1,
                status: 1,
                paymentStatus: 1,
                totalAmount: 1,
              },
            },
          ],
        },
      },
    ]),
    Booking.aggregate([
      {
        $match: {
          ...filter,
          paymentStatus: "UNPAID",
          status: {
            $in: ["PENDING", "PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"],
          },
        },
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          value: { $sum: "$totalAmount" },
        },
      },
    ]),
    Inventory.find({
      ...filter,
      date: range(operationToday, shift(operationToday, 6), dateOnly),
      availableRooms: { $lte: 2 },
      totalRooms: { $gt: 0 },
    })
      .select("hotelId roomTypeId date availableRooms totalRooms")
      .sort({ date: 1, availableRooms: 1 })
      .limit(12)
      .lean(),
    Booking.aggregate([
      {
        $match: {
          ...filter,
          status: { $in: active },
          checkIn: { $lt: dateOnly(shift(to, 1)) },
          checkOut: { $gt: dateOnly(prevFrom) },
        },
      },
      {
        $project: {
          roomTypeId: 1,
          rooms: 1,
          nights: 1,
          subtotal: 1,
          checkIn: 1,
          checkOut: 1,
        },
      },
      {
        $facet: {
          current: stayPipeline(from, to),
          previous: stayPipeline(prevFrom, prevTo),
        },
      },
    ]),
    Booking.countDocuments({ ...filter, $or: [{status: {$in: ["PENDING", "PENDING_PAYMENT", "CONFIRMED"]}, checkIn: {$lt: dateOnly(operationToday)}}, {status: "CHECKED_IN", checkOut: {$lt: dateOnly(operationToday)}}] }),
    Booking.countDocuments({ ...filter, latePaymentAt: {$ne:null}, paymentReconciledAt:null }),
  ]);
  function stayPipeline(a, b) {
    return [
      {
        $set: {
          overlap: {
            $max: [
              0,
              {
                $dateDiff: {
                  startDate: { $max: ["$checkIn", dateOnly(a)] },
                  endDate: { $min: ["$checkOut", dateOnly(shift(b, 1))] },
                  unit: "day",
                  timezone: inventoryTZ,
                },
              },
            ],
          },
        },
      },
      { $match: { overlap: { $gt: 0 } } },
      {
        $group: {
          _id: "$roomTypeId",
          roomNights: { $sum: { $multiply: ["$rooms", "$overlap"] } },
          roomValue: {
            $sum: {
              $multiply: [
                { $divide: ["$subtotal", { $max: [1, "$nights"] }] },
                "$overlap",
              ],
            },
          },
        },
      },
    ];
  }
  const invMap = new Map(invDaily.map((x) => [x._id, x]));
  const paymentMap = new Map(paymentDaily.map((x) => [x._id, x.amount]));
  const metrics = (a, b, stays) => {
    const bookings = bookingDaily.filter(
        (x) => x._id.day >= a && x._id.day <= b,
      ),
      inventory = invDaily.filter((x) => x._id >= a && x._id <= b);
    const count = sum(bookings, "count"),
      cancelled = sum(
        bookings.filter((x) => x._id.status === "CANCELLED"),
        "count",
      ),
      saleable = sum(inventory, "saleable"),
      held = sum(inventory, "held"),
      roomNights = sum(stays, "roomNights"),
      roomValue = sum(stays, "roomValue");
    return {
      count,
      cancelled,
      cancelRate: pct(cancelled, count),
      bookingValue: sum(
        bookings.filter((x) => x._id.status !== "CANCELLED"),
        "value",
      ),
      revenue: sum(
        paymentDaily.filter((x) => x._id >= a && x._id <= b),
        "amount",
      ),
      heldRate: pct(held, saleable),
      adr: roomNights ? roomValue / roomNights : null,
      revpar: saleable ? roomValue / saleable : null,
      inventoryRecords: sum(inventory, "records"),
      saleable,
      held,
      roomNights,
      roomValue,
    };
  };
  const stays = stayValue[0] || { current: [], previous: [] };
  const current = metrics(from, to, stays.current),
    previous = metrics(prevFrom, prevTo, stays.previous);
  // Conservative completeness check: active room types today are an approximation for historical coverage.
  const activeTypes = types.filter((t) => t.status === "ACTIVE").length;
  for (const m of [current, previous]) {
    m.inventoryExpected = activeTypes * length;
    if (!m.inventoryExpected || m.inventoryRecords < m.inventoryExpected)
      m.revpar = null;
  }
  const statusCounts = Object.fromEntries(
    [
      "PENDING",
      "PENDING_PAYMENT",
      "CONFIRMED",
      "CHECKED_IN",
      "COMPLETED",
      "CANCELLED",
      "NO_SHOW",
    ].map((s) => [s, 0]),
  );
  bookingDaily
    .filter((x) => x._id.day >= from && x._id.day <= to)
    .forEach(
      (x) =>
        (statusCounts[x._id.status] =
          (statusCounts[x._id.status] || 0) + x.count),
    );
  const trend = Array.from({ length }, (_, i) => {
    const date = shift(from, i),
      prior = shift(prevFrom, i);
    return {
      date,
      priorDate: prior,
      current: paymentMap.get(date) || 0,
      previous: paymentMap.get(prior) || 0,
      bookingValue: sum(
        bookingDaily.filter(
          (x) => x._id.day === date && x._id.status !== "CANCELLED",
        ),
        "value",
      ),
      bookings: sum(
        bookingDaily.filter((x) => x._id.day === date),
        "count",
      ),
      previousBookingValue: sum(
        bookingDaily.filter(
          (x) => x._id.day === prior && x._id.status !== "CANCELLED",
        ),
        "value",
      ),
      previousBookings: sum(
        bookingDaily.filter((x) => x._id.day === prior),
        "count",
      ),
    };
  });
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const date = shift(operationToday, i),
      v = invMap.get(date);
    return { date, heldRate: v ? pct(v.held, v.saleable) : null, ...(v || {}) };
  });
  const typeMap = new Map(types.map((t) => [String(t._id), t]));
  const hotelMap = new Map(hotels.map((h) => [String(h._id), h]));
  const enrich = (b) => ({
    ...b,
    hotelName: hotelMap.get(String(b.hotelId))?.name,
    roomTypeName: typeMap.get(String(b.roomTypeId))?.name,
  });
  const operation = ops[0] || {};
  const performance = types
    .map((t) => {
      const bookingCount = sum(
        bookingDaily.filter(
          (x) =>
            x._id.day >= from &&
            x._id.day <= to &&
            x._id.status !== "CANCELLED" &&
            String(x._id.roomTypeId) === String(t._id),
        ),
        "count",
      );
      const v = invTypes.find((x) => String(x._id) === String(t._id)),
        s = stays.current.find((x) => String(x._id) === String(t._id));
      return {
        _id: t._id,
        name: t.name,
        hotelName: hotelMap.get(String(t.hotelId))?.name,
        bookingCount,
        heldRate: v ? pct(v.held, v.saleable) : null,
        roomNights: s?.roomNights || 0,
        roomValue: s?.roomValue || 0,
        inventoryRecords: v?.records || 0,
      };
    })
    .sort((a, b) => b.roomValue - a.roomValue);
  return {
    from,
    to,
    prevFrom,
    prevTo,
    today: operationToday,
    scopeHotels: hotels.length,
    ownedHotels: allHotels.length,
    hotelStatuses: allHotels.reduce(
      (a, h) => ((a[h.status] = (a[h.status] || 0) + 1), a),
      {},
    ),
    current,
    previous,
    trend,
    statusCounts,
    plannedRooms: sum(roomStatus, "plannedCount"),
    overdueCount,
    paymentReviewCount,
    roomStatus: Object.fromEntries(roomStatus.map((x) => [x._id, x.count])),
    rating: reviewStats[0]?.rating ?? null,
    reviewCount: reviewStats[0]?.count || 0,
    unanswered,
    pending: pending[0] || { count: 0, value: 0 },
    latestInsight: latestInsight
      ? {
          ...latestInsight,
          hotelName: hotelMap.get(String(latestInsight.hotelId))?.name,
        }
      : null,
    recent: recent.map(enrich),
    operations: {
      arrivals: operation.arrivals?.[0]?.n || 0,
      departures: operation.departures?.[0]?.n || 0,
      staying: operation.staying?.[0]?.n || 0,
      schedule: (operation.schedule || []).map((b) => ({
        ...enrich(b),
        kind: b.status === "CONFIRMED" ? "arrival" : "departure",
        time:
          hotelMap.get(String(b.hotelId))?.policies?.[
            b.status === "CONFIRMED" ? "checkInTime" : "checkOutTime"
          ] || null,
      })),
    },
    forecast,
    performance,
    low: low.map(enrich),
    inventoryTimezone: inventoryTZ,
  };
}
// Bounded drill-down; same owner/scope constraints as dashboard. No contact details returned.
export async function ownerDashboardBookings(ownerId, q) {
  const today = todayKey(),
    operationToday = todayKey(inventoryTZ),
    from = q.from,
    to = q.to;
  if (
    !valid(from) ||
    !valid(to) ||
    from > to ||
    to > today ||
    (Date.parse(to) - Date.parse(from)) / DAY > 365
  )
    throw httpError(400, "Khoảng thống kê không hợp lệ.");
  const hotels = await Hotel.find({ ownerId }).select("name policies").lean();
  const scope = q.hotelId
    ? hotels.filter((h) => String(h._id) === q.hotelId)
    : hotels;
  if (q.hotelId && !scope.length)
    throw httpError(404, "Không tìm thấy khách sạn thuộc tài khoản.");
  const filter = { hotelId: { $in: scope.map((h) => h._id) } };
  const modes = [
    "period",
    "arrivals",
    "departures",
    "staying",
    "unpaid",
    "exact",
  ];
  if (!modes.includes(q.mode)) throw httpError(400, "Bộ lọc không hợp lệ.");
  if (q.mode === "period") {
    filter.createdAt = range(from, to);
    if (q.status) {
      if (
        ![
          "PENDING",
          "PENDING_PAYMENT",
          "CONFIRMED",
          "CHECKED_IN",
          "COMPLETED",
          "CANCELLED",
      "NO_SHOW",
        ].includes(q.status)
      )
        throw httpError(400, "Trạng thái không hợp lệ.");
      filter.status = q.status;
    }
  }
  if (q.mode === "arrivals") {
    filter.checkIn = range(operationToday, operationToday, dateOnly);
    filter.status = "CONFIRMED";
  }
  if (q.mode === "departures") {
    filter.checkOut = range(operationToday, operationToday, dateOnly);
    filter.status = "CHECKED_IN";
  }
  if (q.mode === "staying") filter.status = "CHECKED_IN";
  if (q.mode === "unpaid") {
    filter.paymentStatus = "UNPAID";
    filter.status = {
      $in: ["PENDING", "PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"],
    };
  }
  if (q.mode === "exact") {
    if (typeof q.bookingId !== "string" || !/^[a-f0-9]{24}$/i.test(q.bookingId))
      throw httpError(400, "Mã booking không hợp lệ.");
    filter._id = q.bookingId;
  }
  const page = Number(q.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
    throw httpError(400, "Trang không hợp lệ.");
  const [count, bookings] = await Promise.all([
    Booking.countDocuments(filter),
    Booking.find(filter)
      .select(bookingFields)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * 20)
      .limit(20)
      .lean(),
  ]);
  const [types, cash] = await Promise.all([
    RoomType.find({
      _id: { $in: bookings.map((b) => b.roomTypeId) },
      hotelId: filter.hotelId,
    })
      .select("name")
      .lean(),
    Payment.find({
      bookingId: { $in: bookings.map((b) => b._id) },
      method: "CASH",
      status: "PENDING",
    })
      .select("bookingId")
      .lean(),
  ]);
  const map = new Map(types.map((t) => [String(t._id), t.name])),
    hm = new Map(scope.map((h) => [String(h._id), h.name])),
    cashIds = new Set(cash.map((p) => String(p.bookingId)));
  return {
    count,
    page,
    rows: bookings.map((b) => ({
      ...b,
      hotelName: hm.get(String(b.hotelId)),
      roomTypeName: map.get(String(b.roomTypeId)),
      cashPending: cashIds.has(String(b._id)),
    })),
    today: operationToday,
    inventoryTimezone: inventoryTZ,
  };
}
