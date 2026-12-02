import { ownerReviews } from "../services/ownerReviews.service.js";
import { ownerRevenue } from "../services/ownerRevenue.service.js";
import { listOwnerBookings, ownerBookingDetail, assignPhysicalRooms, protectAssignedRooms, bookingActions, cancelOwnerBooking, resolveNoShow, recordPaymentReview } from "../services/ownerBooking.service.js";
import { visibleAmenities, validateAmenityIds, saveAmenity, archiveAmenity, ownerBeds, saveBed, deleteBed, validateBedName } from "../services/catalogOptions.service.js";
import { normalizeOwnerImages, uploadOwnerPhoto } from "../services/ownerMedia.service.js";
import rateLimit from "express-rate-limit";
import {
  ownerDashboard,
  ownerDashboardBookings,
} from "../services/ownerDashboard.service.js";
import express from "express";
import mongoose from "mongoose";
import { authenticate, authorize } from "../middleware/auth.js";
import Hotel from "../models/Hotel.js";
import RoomType from "../models/RoomType.js";
import Room from "../models/Room.js";
import Inventory from "../models/Inventory.js";
import Booking from "../models/Booking.js";
import Payment from "../models/Payment.js";
import Review from "../models/Review.js";
import Amenity from "../models/Amenity.js";
import AIInsight from "../models/AIInsight.js";
import Notification from "../models/Notification.js";
import { insightSnapshot, createOwnerInsight } from "../services/ownerInsight.service.js";
import { dateOnly } from "../utils/booking.js";
import { httpError } from "../utils/httpError.js";
const r = express.Router();
r.use(authenticate, authorize("HOTEL_OWNER"));
const fail = (m, s = 400) => {
  throw httpError(s, m);
};
const ok = (res, data) => res.json({ success: true, data });
const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e.code === 11000) return next(httpError(409, "Dữ liệu bị trùng."));
    if (["ValidationError", "CastError"].includes(e.name))
      return next(httpError(400, e.message));
    next(e);
  }
};
const today = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
const text = (v, n = 2000) =>
  String(v ?? "")
    .trim()
    .slice(0, n);
const num = (v, min = 0, max = 1e9) => {
  const n = Number(v);
  if (v === "" || v == null || !Number.isFinite(n) || n < min || n > max)
    fail("Giá trị số không hợp lệ.");
  return n;
};
const integer = (v, min, max) => {
  const n = num(v, min, max);
  if (!Number.isInteger(n)) fail("Cần nhập số nguyên.");
  return n;
};
const tx = async (fn) => {
  const s = await mongoose.startSession();
  try {
    let out;
    await s.withTransaction(async () => {
      out = await fn(s);
    });
    return out;
  } finally {
    await s.endSession();
  }
};
const owned = async (req, s = null) => {
  const h = await Hotel.findOne({
    _id: req.params.hotelId,
    ownerId: req.user._id,
  }).session(s);
  if (!h) fail("Không tìm thấy khách sạn thuộc tài khoản.", 404);
  return h;
};
const type = async (h, id, s = null) => {
  const t = await RoomType.findOne({ _id: id, hotelId: h._id }).session(s);
  if (!t) fail("Không tìm thấy loại phòng.", 404);
  return t;
};
const days = (from, to) => {
  const valid = (v) =>
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    dateOnly(v) &&
    [
      dateOnly(v).getFullYear(),
      String(dateOnly(v).getMonth() + 1).padStart(2, "0"),
      String(dateOnly(v).getDate()).padStart(2, "0"),
    ].join("-") === v;
  if (!valid(from) || !valid(to)) fail("Ngày không hợp lệ.");
  const a = dateOnly(from),
    b = dateOnly(to);
  if (!a || !b || a < today() || b < a || (b - a) / 864e5 > 365)
    fail("Khoảng ngày phải từ hôm nay và tối đa 366 ngày.");
  const out = [];
  for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1))
    out.push(new Date(d));
  return out;
};
r.get(
  "/dashboard/bookings",
  wrap(async (req, res) =>
    ok(res, await ownerDashboardBookings(req.user._id, req.query)),
  ),
);
r.get(
  "/dashboard",
  wrap(async (req, res) =>
    ok(res, await ownerDashboard(req.user._id, req.query)),
  ),
);
r.get(
  "/amenities",
  wrap(async (req, res) =>
    ok(res, await Amenity.find(visibleAmenities(req.user._id)).sort({ name: 1 }).lean()),
  ),
);
r.post("/amenities", wrap(async(req,res)=>ok(res,await saveAmenity(req.user._id,null,req.body))));
r.patch("/amenities/:id", wrap(async(req,res)=>ok(res,await saveAmenity(req.user._id,req.params.id,req.body))));
r.delete("/amenities/:id", wrap(async(req,res)=>ok(res,await tx(s=>archiveAmenity(req.user._id,req.params.id,s)))));
r.get("/bed-types", wrap(async(req,res)=>ok(res,await ownerBeds(req.user._id))));
r.post("/bed-types", wrap(async(req,res)=>ok(res,await tx(s=>saveBed(req.user._id,null,req.body,s)))));
r.patch("/bed-types/:key", wrap(async(req,res)=>ok(res,await tx(s=>saveBed(req.user._id,req.params.key,req.body,s)))));
r.delete("/bed-types/:key", wrap(async(req,res)=>ok(res,await tx(s=>deleteBed(req.user._id,req.params.key,s)))));
r.get("/hotels/:hotelId/revenue", wrap(async (req,res) => {
  const h = await owned(req);
  ok(res, await ownerRevenue(h._id, req.query));
}));
r.get(
  "/hotels/:hotelId",
  wrap(async (req, res) => {
    const h = await owned(req);
    const filter = { hotelId: h._id };
    const [types, rooms, bookings, reviews, insights, inventory, stats] =
      await Promise.all([
        RoomType.find(filter).lean(),
        Room.find(filter).lean(),
        Booking.find(filter).sort({ createdAt: -1 }).limit(200).lean(),
        Review.find({ ...filter, status: "PUBLISHED" })
          .sort({ createdAt: -1 })
          .limit(200)
          .lean(),
        AIInsight.find(filter).sort({ createdAt: -1 }).limit(20).lean(),
        Inventory.find({ ...filter, date: { $gte: today() } })
          .sort({ date: 1 })
          .limit(5000)
          .lean(),
        Booking.aggregate([
          { $match: filter },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
              paid: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$paymentStatus", "PAID"] },
                        { $ne: ["$status", "CANCELLED"] },
                      ],
                    },
                    "$totalAmount",
                    0,
                  ],
                },
              },
            },
          },
        ]),
      ]);
    const payments = await Payment.find({
      bookingId: { $in: bookings.map((b) => b._id) },
    })
      .select("bookingId method status amount paidAt")
      .lean();
    const activeAssignments = await Booking.find({ ...filter, status: "CHECKED_IN" }).select("bookingCode assignedRooms").lean();
    const occupied = new Map(activeAssignments.flatMap(b => (b.assignedRooms || []).map(a => [String(a.roomId), b.bookingCode])));
    const planned = await Booking.find({...filter,status:{$in:["PENDING","PENDING_PAYMENT","CONFIRMED"]},checkOut:{$gt:today()},"assignedRooms.0":{$exists:true}}).select("bookingCode assignedRooms checkIn checkOut").sort({checkIn:1}).lean();
    const plans = new Map();
    for(const b of planned) for(const a of b.assignedRooms){const key=String(a.roomId);if(!plans.has(key))plans.set(key,[]);plans.get(key).push({bookingCode:b.bookingCode,checkIn:b.checkIn,checkOut:b.checkOut});}
    ok(res, {
      hotel: h,
      types,
      rooms: rooms.map(room => ({ ...room, occupiedBookingCode: occupied.get(String(room._id)) || null, plannedAssignments:plans.get(String(room._id))||[] })),
      bookings,
      reviews,
      insights,
      inventory,
      stats,
      payments,
    });
  }),
);
r.post(
  "/hotels/:hotelId/media/upload",
  rateLimit({ windowMs: 60_000, limit: 30, message: { success: false, message: "Quá nhiều lượt tải ảnh. Thử lại sau một phút." } }),
  wrap(async (req, res) => {
    const h = await owned(req);
    ok(res, await uploadOwnerPhoto(h._id, req.body?.image));
  }),
);
r.patch(
  "/hotels/:hotelId/details",
  wrap(async (req, res) => {
    const result = await tx(async(s)=>{
    const h = await owned(req,s);
    const b = req.body;
    for (const k of ["name", "description"])
      if (k in b) h[k] = text(b[k], k === "name" ? 150 : 5000);
    if (b.starRating != null) h.starRating = integer(b.starRating, 1, 5);
    for (const [key, fields] of Object.entries({
      address: [
        "addressLine",
        "ward",
        "district",
        "city",
        "country",
        "postalCode",
      ],
      contact: ["phone", "email", "website"],
      policies: [
        "checkInTime",
        "checkOutTime",
        "cancellationPolicy",
        "childPolicy",
        "petPolicy",
      ],
    }))
      if (b[key])
        for (const f of fields)
          if (f in b[key]) h.set(`${key}.${f}`, text(b[key][f]));
    if (b.amenities) h.amenities = await validateAmenityIds(b.amenities, req.user._id, {session:s});
    if (b.images) h.images = await normalizeOwnerImages(b.images, h.images, h._id);
    await h.save({session:s});
    return h;
    });
    ok(res, result);
  }),
);
r.post(
  "/hotels/:hotelId/submit",
  wrap(async (req, res) => {
    const h = await owned(req);
    if (!["DRAFT", "REJECTED"].includes(h.status))
      fail("Không thể gửi duyệt ở trạng thái này.", 409);
    h.status = "PENDING_APPROVAL";
    await h.save();
    ok(res, h);
  }),
);
// totalRooms is derived from physical rooms; schema permits zero until rooms are added.
r.post(
  "/hotels/:hotelId/types",
  wrap(async (req, res) => {
    const result = await tx(async(s)=>{
    const h = await owned(req,s);
    const b = req.body;
    const name = text(b.name, 150),
      slug = text(b.slug, 150).toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) fail("Slug không hợp lệ.");
    if (!name || !slug || !text(b.bedType))
      fail("Thiếu tên, slug hoặc giường.");
    const adults = integer(b.adults, 1, 30),
      children = integer(b.children ?? 0, 0, 30);
    const [created] = await RoomType.create([{
        hotelId: h._id,
        name,
        slug,
        description: text(b.description),
        bedType: validateBedName(b.bedType),
        size: num(b.size ?? 0),
        basePrice: num(b.basePrice),
        capacity: { adults, children, total: adults + children },
        totalRooms: 0,
        status: "INACTIVE",
        amenities: await validateAmenityIds(b.amenities ?? [], req.user._id, {session:s}),
        images: await normalizeOwnerImages(b.images ?? [], [], h._id),
      }],{session:s});
    return created;
    });
    ok(res,result);
  }),
);
r.patch(
  "/hotels/:hotelId/types/:id",
  wrap(async (req, res) => {
    ok(
      res,
      await tx(async (s) => {
        const h = await owned(req, s);
        const t = await type(h, req.params.id, s);
        await lockType(t, s);
        const b = req.body;
        if (
          b.status !== undefined &&
          !["ACTIVE", "INACTIVE"].includes(b.status)
        )
          fail("Trạng thái không hợp lệ.");
        for (const k of ["name", "description"])
          if (k in b) t[k] = text(b[k]);
        if ("bedType" in b) t.bedType = validateBedName(b.bedType);
        if (!t.name || !t.bedType) fail("Thiếu tên hoặc loại giường.");
        if ("basePrice" in b) t.basePrice = num(b.basePrice);
        if ("size" in b) t.size = num(b.size);
        if ("adults" in b) {
          const adults = integer(b.adults, 1, 30),
            children = integer(b.children ?? 0, 0, 30);
          t.capacity = { adults, children, total: adults + children };
        }
        if (b.amenities) t.amenities = await validateAmenityIds(b.amenities, req.user._id, {session:s});
        if (b.images) t.images = await normalizeOwnerImages(b.images, t.images, h._id);
        if (b.status !== undefined && b.status !== t.status)
          await changeSales(t, b.status, s);
        await t.save({ session: s });
        return t;
      }),
    );
  }),
);
r.delete(
  "/hotels/:hotelId/types/:id",
  wrap(async (req, res) => {
    await tx(async (s) => {
      const h = await owned(req, s),
        t = await type(h, req.params.id, s);
      await lockType(t, s);
      if (
        (await Room.exists({ roomTypeId: t._id }).session(s)) ||
        (await Booking.exists({ roomTypeId: t._id }).session(s))
      )
        fail("Loại phòng có dữ liệu liên quan; hãy ngừng bán.", 409);
      await Inventory.deleteMany({ roomTypeId: t._id }, { session: s });
      await t.deleteOne({ session: s });
    });
    ok(res, true);
  }),
);
// Shared write gate serializes room/booking/inventory changes on the same type.
async function lockType(t, s) {
  await RoomType.updateOne(
    { _id: t._id },
    { $inc: { operationRevision: 1 } },
    { session: s },
  );
}
async function changeSales(t, status, s) {
  if (!["ACTIVE", "INACTIVE"].includes(status))
    fail("Trạng thái không hợp lệ.");
  if (status === "ACTIVE" && t.status === "ACTIVE" && !t.salesPaused) return;
  if (status === "INACTIVE" && t.salesPaused) return;
  const filter = { hotelId: t.hotelId, roomTypeId: t._id };
  const future = { ...filter, date: { $gte: today() } };
  const rows = await Inventory.find(future).session(s);
  if (status === "INACTIVE") {
    // No physical assignment exists, so conservatively refuse while any stay is held.
    if (
      await Booking.exists({
        ...filter,
        $or: [
          { status: "CHECKED_IN" },
          {
            status: { $in: ["PENDING", "PENDING_PAYMENT", "CONFIRMED"] },
            checkOut: { $gt: today() },
          },
        ],
      }).session(s)
    )
      fail(
        "Còn đơn đặt phòng hoặc khách đang lưu trú. Hãy xử lý các đơn trước khi ngừng bán.",
        409,
      );
    for (const row of rows) {
      const block = row.blockedRooms ?? 0;
      if (
        (row.pausedRooms ?? 0) !== 0 ||
        ![row.totalRooms, row.availableRooms, block].every(
          (n) => Number.isInteger(n) && n >= 0,
        ) ||
        row.totalRooms - row.availableRooms - block !== 0
      )
        fail(
          "Tồn phòng còn giữ chỗ hoặc chưa nhất quán; không thể ngừng bán.",
          409,
        );
    }
    await Room.updateMany(
      { ...filter, status: "AVAILABLE" },
      { $set: { status: "INACTIVE", pausedByType: true } },
      { session: s },
    );
    // Keep manual blocks and prices. Paused supply has no available rooms.
    for (const row of rows) {
      row.pausedRooms = row.availableRooms;
      row.blockedRooms = (row.blockedRooms ?? 0) + row.pausedRooms;
      row.availableRooms = 0;
      await row.save({ session: s });
    }
    t.salesPaused = true;
  } else {
    const capacity = await Room.countDocuments({
      ...filter,
      $or: [
        { status: "AVAILABLE" },
        { status: "INACTIVE", pausedByType: true },
      ],
    }).session(s);
    if (!capacity)
      fail("Cần ít nhất một phòng vật lý sẵn sàng để mở bán.", 409);
    for (const row of rows) {
      const blocked = row.blockedRooms ?? 0;
      const paused = row.pausedRooms ?? 0;
      const block = blocked - paused;
      const held = row.totalRooms - row.availableRooms - blocked;
      if (
        ![
          row.totalRooms,
          row.availableRooms,
          blocked,
          paused,
          held,
          block,
        ].every((n) => Number.isInteger(n) && n >= 0) ||
        capacity < held + block
      )
        fail("Số phòng không đủ cho tồn phòng đang giữ hoặc khóa.", 409);
      row.totalRooms = capacity;
      row.blockedRooms = block;
      row.pausedRooms = 0;
      row.availableRooms = capacity - held - block;
      await row.save({ session: s });
    }
    await Room.updateMany(
      { ...filter, status: "INACTIVE", pausedByType: true },
      { $set: { status: "AVAILABLE", pausedByType: false } },
      { session: s },
    );
    t.salesPaused = false;
  }
  t.totalRooms = await Room.countDocuments(filter).session(s);
  t.status = status;
}
// Synchronize changes to sellable capacity without overwriting reservations or manual blocks.
async function sync(t, s, delta, physicalDelta) {
  await lockType(t, s);
  if (t.salesPaused)
    fail(
      "Loại phòng đang ngừng bán. Mở bán lại trước khi thay đổi phòng vật lý.",
      409,
    );
  const filter = {
    hotelId: t.hotelId,
    roomTypeId: t._id,
    date: { $gte: today() },
  };
  // Bookings reserve a type, not an individual room. Check overlapping stays
  // even if a future inventory row is missing or an overdue stay is still open.
  if (delta < 0) {
    const capacity =
      (await Room.countDocuments({
        hotelId: t.hotelId,
        roomTypeId: t._id,
        status: "AVAILABLE",
      }).session(s)) + delta;
    const start = today().getTime();
    const stays = await Booking.find({
      hotelId: t.hotelId,
      roomTypeId: t._id,
      $or: [
        { status: "CHECKED_IN" },
        {
          status: { $in: ["PENDING", "PENDING_PAYMENT", "CONFIRMED"] },
          checkOut: { $gt: new Date(start) },
        },
      ],
    })
      .select("checkIn checkOut rooms status")
      .session(s)
      .lean();
    const events = new Map();
    for (const stay of stays) {
      const end = new Date(stay.checkOut).getTime();
      if (stay.status === "CHECKED_IN" && end <= start)
        fail(
          "Còn khách quá hạn trả phòng. Hãy xử lý booking trước khi giảm nguồn cung.",
          409,
        );
      const begin = Math.max(start, new Date(stay.checkIn).getTime());
      const count = stay.rooms;
      if (
        !Number.isInteger(count) ||
        count < 1 ||
        !Number.isFinite(begin) ||
        !Number.isFinite(end) ||
        end <= begin
      )
        fail("Dữ liệu booking chưa nhất quán; không thể giảm nguồn cung.", 409);
      events.set(begin, (events.get(begin) || 0) + count);
      events.set(end, (events.get(end) || 0) - count);
    }
    let held = 0;
    for (const [, change] of [...events].sort((a, b) => a[0] - b[0])) {
      held += change;
      if (held > capacity) fail("Không đủ phòng cho các booking hiện có.", 409);
    }
  }
  if (
    delta < 0 &&
    (await Inventory.exists({
      ...filter,
      availableRooms: { $lt: -delta },
    }).session(s))
  )
    fail("Không thể giảm số phòng: đã có đặt chỗ hoặc khóa phòng.", 409);
  if (delta)
    await Inventory.updateMany(
      filter,
      { $inc: { totalRooms: delta, availableRooms: delta } },
      { session: s },
    );
  t.totalRooms += physicalDelta;
  if (t.totalRooms === 0) t.status = "INACTIVE";
  await t.save({ session: s });
}
r.post(
  "/hotels/:hotelId/rooms",
  wrap(async (req, res) => {
    ok(
      res,
      await tx(async (s) => {
        const h = await owned(req, s),
          t = await type(h, req.body.roomTypeId, s);
        const roomNumber = text(req.body.roomNumber, 60);
        if (!roomNumber) fail("Thiếu số phòng.");
        const [room] = await Room.create(
          [
            {
              hotelId: h._id,
              roomTypeId: t._id,
              roomNumber,
              floor: integer(req.body.floor ?? 1, -10, 200),
              status: "AVAILABLE",
            },
          ],
          { session: s },
        );
        await sync(t, s, 1, 1);
        return room;
      }),
    );
  }),
);
// Atomic bulk creation; duplicate numbers roll back the entire batch.
r.post(
  "/hotels/:hotelId/rooms/bulk",
  wrap(async (req, res) => {
    const b = req.body;
    if (
      !Array.isArray(b.roomNumbers) ||
      b.roomNumbers.length < 1 ||
      b.roomNumbers.length > 50 ||
      b.roomNumbers.some(
        (n) => typeof n !== "string" || !n.trim() || n.trim().length > 60,
      )
    )
      fail("Nhập từ 1 đến 50 số phòng hợp lệ (tối đa 60 ký tự).");
    const numbers = b.roomNumbers.map((n) => n.trim());
    if (new Set(numbers).size !== numbers.length)
      fail("Số phòng bị trùng trong danh sách.", 409);
    const floor = integer(b.floor ?? 1, -10, 200);
    ok(
      res,
      await tx(async (s) => {
        const h = await owned(req, s),
          t = await type(h, b.roomTypeId, s);
        await sync(t, s, numbers.length, numbers.length);
        return Room.insertMany(
          numbers.map((roomNumber) => ({
            hotelId: h._id,
            roomTypeId: t._id,
            roomNumber,
            floor,
            status: "AVAILABLE",
          })),
          { session: s },
        );
      }),
    );
  }),
);
// One transaction for all selected rooms, grouped by type to update capacity once.
r.patch(
  "/hotels/:hotelId/rooms/bulk-status",
  wrap(async (req, res) => {
    const { ids, status } = req.body;
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 50 ||
      ids.some(
        (id) => typeof id !== "string" || !mongoose.isValidObjectId(id),
      ) ||
      new Set(ids).size !== ids.length
    )
      fail("Chọn từ 1 đến 50 phòng hợp lệ.");
    if (!["AVAILABLE", "MAINTENANCE", "INACTIVE"].includes(status))
      fail("Trạng thái phòng không hợp lệ.");
    ok(
      res,
      await tx(async (s) => {
        const h = await owned(req, s);
        const rooms = await Room.find({
          hotelId: h._id,
          _id: { $in: ids },
        }).session(s);
        if (rooms.length !== ids.length)
          fail("Có phòng không thuộc khách sạn hoặc không còn tồn tại.", 404);
        const groups = new Map();
        for (const room of rooms) {
          if (room.pausedByType)
            fail("Hãy mở bán lại loại phòng trước khi chỉnh sửa.", 409);
          const id = String(room.roomTypeId);
          groups.set(
            id,
            (groups.get(id) || 0) +
              Number(status === "AVAILABLE") -
              Number(room.status === "AVAILABLE"),
          );
        }
        for (const [id, delta] of [...groups].sort(([a], [b]) =>
          a.localeCompare(b),
        )) {
          const t = await type(h, id, s);
          await sync(t, s, delta, 0);
        }
        if (status !== "AVAILABLE") await protectAssignedRooms(h._id, ids, s);
        await Room.updateMany(
          { hotelId: h._id, _id: { $in: ids } },
          { $set: { status } },
          { session: s },
        );
        return { count: rooms.length };
      }),
    );
  }),
);
r.patch(
  "/hotels/:hotelId/rooms/:id",
  wrap(async (req, res) => {
    ok(
      res,
      await tx(async (s) => {
        const h = await owned(req, s),
          room = await Room.findOne({
            _id: req.params.id,
            hotelId: h._id,
          }).session(s);
        if (!room) fail("Không tìm thấy phòng.", 404);
        const t = await type(h, room.roomTypeId, s);
        const status = req.body.status ?? room.status;
        if (!["AVAILABLE", "MAINTENANCE", "INACTIVE"].includes(status))
          fail("Trạng thái phòng không hợp lệ.");
        const delta =
          Number(status === "AVAILABLE") - Number(room.status === "AVAILABLE");
        await sync(t, s, delta, 0);
        await protectAssignedRooms(h._id, [room._id], s);
        room.status = status;
        if ("roomNumber" in req.body) {
          const number = text(req.body.roomNumber, 60);
          if (!number) fail("Thiếu số phòng.");
          room.roomNumber = number;
        }
        if ("floor" in req.body) room.floor = integer(req.body.floor, -10, 200);
        await room.save({ session: s });
        return room;
      }),
    );
  }),
);
r.delete(
  "/hotels/:hotelId/rooms/:id",
  wrap(async (req, res) => {
    await tx(async (s) => {
      const h = await owned(req, s),
        room = await Room.findOne({
          _id: req.params.id,
          hotelId: h._id,
        }).session(s);
      if (!room) fail("Không tìm thấy phòng.", 404);
      const t = await type(h, room.roomTypeId, s);
      await sync(t, s, room.status === "AVAILABLE" ? -1 : 0, -1);
      await protectAssignedRooms(h._id, [room._id], s);
      await room.deleteOne({ session: s });
    });
    ok(res, true);
  }),
);
// Calendar reads an exact month (including historical rows), not the dashboard limit.
r.get(
  "/hotels/:hotelId/inventory",
  wrap(async (req, res) => {
    const h = await owned(req);
    const month = String(req.query.month || "");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail("Tháng không hợp lệ.");
    const start = dateOnly(`${month}-01`);
    const end = new Date(start);
    end.setMonth(end.getMonth() + 1);
    const t = await type(h, req.query.roomTypeId);
    const rows = await Inventory.find({
      hotelId: h._id,
      roomTypeId: t._id,
      date: { $gte: start, $lt: end },
    })
      .sort({ date: 1 })
      .lean();
    const key = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    ok(res, {
      today: key(today()),
      typeStatus: t.status,
      rows: rows.map((row) => ({ ...row, dateKey: key(new Date(row.date)) })),
    });
  }),
);
r.post(
  "/hotels/:hotelId/inventory",
  wrap(async (req, res) => {
    const b = req.body,
      dates = days(b.from, b.to);
    if (b.weekdays != null) {
      if (
        !Array.isArray(b.weekdays) ||
        !b.weekdays.length ||
        b.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
      )
        fail("Ngày trong tuần không hợp lệ.");
      for (let i = dates.length - 1; i >= 0; i--)
        if (!b.weekdays.includes(dates[i].getDay())) dates.splice(i, 1);
      if (!dates.length) fail("Không có ngày phù hợp trong khoảng đã chọn.");
    }
    ok(
      res,
      await tx(async (s) => {
        const h = await owned(req, s),
          t = await type(h, b.roomTypeId, s);
        await lockType(t, s);
        if (t.salesPaused || t.status !== "ACTIVE")
          fail(
            "Loại phòng chưa mở bán. Hãy mở bán trước khi cập nhật tồn phòng.",
            409,
          );
        const total = await Room.countDocuments({
          hotelId: h._id,
          roomTypeId: t._id,
          status: "AVAILABLE",
        }).session(s);
        const price = b.price === "" || b.price == null ? null : num(b.price);
        const blocked =
          b.blockedRooms === "" || b.blockedRooms == null
            ? null
            : integer(b.blockedRooms, 0, total);
        for (const date of dates) {
          let row = await Inventory.findOne({
            roomTypeId: t._id,
            date,
          }).session(s);
          if (!row) {
            const reserved = await Booking.aggregate([
              {
                $match: {
                  hotelId: h._id,
                  roomTypeId: t._id,
                  status: { $nin: ["CANCELLED", "NO_SHOW"] },
                  checkIn: { $lte: date },
                  checkOut: { $gt: date },
                },
              },
              { $group: { _id: null, n: { $sum: "$rooms" } } },
            ]).session(s);
            const used = reserved[0]?.n ?? 0;
            const block = blocked ?? 0;
            if (total < used + block)
              fail("Không đủ phòng cho ngày đã chọn.", 409);
            await Inventory.create(
              [
                {
                  hotelId: h._id,
                  roomTypeId: t._id,
                  date,
                  totalRooms: total,
                  availableRooms: total - used - block,
                  blockedRooms: block,
                  price: price ?? t.basePrice,
                },
              ],
              { session: s },
            );
            continue;
          }
          const used =
            row.totalRooms - row.availableRooms - (row.blockedRooms ?? 0);
          const block = blocked ?? row.blockedRooms ?? 0;
          if (used < 0 || total < used + block)
            fail("Tồn phòng không nhất quán hoặc không đủ phòng.", 409);
          row.totalRooms = total;
          row.blockedRooms = block;
          row.availableRooms = total - used - block;
          if (price !== null) row.price = price;
          await row.save({ session: s });
        }
        return { days: dates.length };
      }),
    );
  }),
);
r.get("/hotels/:hotelId/bookings", wrap(async (req,res) => { const h=await owned(req); ok(res,await listOwnerBookings(h._id,req.query)); }));
r.get("/hotels/:hotelId/bookings/:id", wrap(async (req,res) => { const h=await owned(req); ok(res,await ownerBookingDetail(h._id,req.params.id)); }));
r.patch(
  "/hotels/:hotelId/bookings/:id",
  wrap(async (req, res) => {
    const h = await owned(req);
    const action = req.body.action;
    const result = await tx(async (s) => {
      const b = await Booking.findOne({
        _id: req.params.id,
        hotelId: h._id,
      }).session(s);
      if (!b) fail("Không tìm thấy booking.", 404);
      const t = await type(h, b.roomTypeId, s);
      await lockType(t, s);
      const payments = await Payment.find({ bookingId: b._id }).select("method status amount").session(s).lean();
      const actions = bookingActions(b, payments, today());
      if (action === "cancel") {
        await cancelOwnerBooking(b, payments, s, req.body.reason, today());
      } else if (action === "cash") {
        if (!actions.cash) fail("Không có giao dịch tiền mặt hợp lệ đang chờ thu.", 409);
        if (
          b.paymentStatus !== "UNPAID" ||
          !["CONFIRMED", "CHECKED_IN"].includes(b.status)
        )
          fail("Không thể thu tiền.", 409);
        const p = await Payment.findOneAndUpdate(
          { bookingId: b._id, method: "CASH", status: "PENDING", amount: b.totalAmount },
          { $set: { status: "SUCCEEDED", paidAt: new Date() } },
          { new: true, session: s },
        );
        if (!p) fail("Chỉ xác nhận giao dịch tiền mặt đang chờ.", 409);
        b.paymentStatus = "PAID";
      } else if (action === "checkin") {
        if (
          b.status !== "CONFIRMED" ||
          today() < b.checkIn ||
          today() >= b.checkOut
        )
          fail("Chỉ nhận phòng trong kỳ lưu trú đã xác nhận.", 409);
        if (!actions.checkin) fail("Cần thanh toán thành công và lưu đủ phòng đã gán trước khi Check-in.", 409);
        await assignPhysicalRooms(b, t, b.assignedRooms.map(a=>String(a.roomId)), s, {checkin:true});
        b.status = "CHECKED_IN";
        b.checkedInAt = new Date();
      } else if (action === "changeRoom") {
        if (!actions.changeRoom) fail("Chỉ đổi phòng trước ngày trả phòng khi đơn còn hiệu lực.", 409);
        await assignPhysicalRooms(b, t, req.body.roomIds, s);
      } else if (action === "assign") {
        if (!actions.assign) fail("Chỉ gán phòng cho đơn còn hiệu lực và trước ngày trả phòng.", 409);
        await assignPhysicalRooms(b, t, req.body.roomIds, s, { legacy: b.status === "CHECKED_IN" });
      } else if (action === "checkout") {
        if (
          b.status !== "CHECKED_IN" ||
          b.paymentStatus !== "PAID" ||
          today() < b.checkOut
        )
          fail("Chỉ hoàn tất khi đã thanh toán và đến ngày trả phòng.", 409);
        b.status = "COMPLETED";
        b.checkedOutAt = new Date();
      } else if (action === "noShow") {
        await resolveNoShow(b, payments, s, req.body.reason, today());
      } else if (action === "paymentReview") {
        recordPaymentReview(b, payments, req.body.reason);
      } else if (action === "reconcile") {
        if (!actions.reconcile || req.body.attestStayed !== true) fail("Chỉ đối soát đơn đã thanh toán, đến hạn trả phòng và đã xác minh khách thực sự lưu trú.", 409);
        b.status = "COMPLETED";
        b.reconciledAt = new Date();
      } else fail("Thao tác không hợp lệ.");
      await b.save({ session: s });
      if (b.userId && ["cash", "checkout", "reconcile", "cancel", "checkin", "changeRoom", "assign", "noShow"].includes(action))
        await Notification.create(
          [
            {
              userId: b.userId,
              type: action === "noShow" ? "SYSTEM" : action === "cancel" ? "BOOKING_CANCELLED" : action === "cash" ? "PAYMENT_SUCCESS" : ["checkin","changeRoom","assign"].includes(action) ? "SYSTEM" : "REVIEW_REMINDER",
              title:
                action === "noShow" ? "Khách không đến nhận phòng" : action === "cancel" ? "Đơn đặt phòng đã hủy" : action === "cash" ? "Đã thanh toán" : ["checkin","changeRoom","assign"].includes(action) ? "Cập nhật phòng lưu trú" : "Kỳ lưu trú hoàn tất",
              message: `Đơn ${b.bookingCode}: ${action === "noShow" ? "được ghi nhận khách không đến sau khi xác minh." : action === "cancel" ? "đã hủy bởi khách sạn." : action === "cash" ? "đã nhận tiền mặt." : ["checkin","changeRoom","assign"].includes(action) ? "phòng " + b.assignedRooms.map(r=>r.roomNumber).join(", ") : "có thể gửi đánh giá."}`,
              data: { bookingId: b._id, hotelId: h._id },
            },
          ],
          { session: s },
        );
      return b;
    });
    ok(res, result);
  }),
);
r.get("/hotels/:hotelId/reviews", wrap(async (req,res)=>{ const h=await owned(req); ok(res,await ownerReviews(h._id,req.query)); }));
r.patch(
  "/hotels/:hotelId/reviews/:id",
  wrap(async (req, res) => {
    const h = await owned(req);
    const content = text(req.body.content);
    if (!content) fail("Nhập nội dung phản hồi.");
    const review = await Review.findOneAndUpdate(
      { _id: req.params.id, hotelId: h._id, status: "PUBLISHED" },
      {
        $set: {
          hotelResponse: {
            content,
            respondedAt: new Date(),
            respondedBy: req.user._id,
          },
        },
      },
      { new: true, runValidators: true },
    );
    if (!review) fail("Không tìm thấy đánh giá.", 404);
    ok(res, review);
  }),
);
r.get("/hotels/:hotelId/insights/preview", wrap(async (req,res)=>{
  const h=await owned(req); ok(res,await insightSnapshot(h._id,req.query));
}));
r.get("/hotels/:hotelId/insights", wrap(async(req,res)=>{
  const h=await owned(req);
  const page=Number(req.query.page||1);
  if(!Number.isSafeInteger(page)||page<1||page>10000) fail("Trang không hợp lệ.");
  const filter={hotelId:h._id};
  const [items,total]=await Promise.all([AIInsight.find(filter).sort({createdAt:-1,_id:-1}).skip((page-1)*10).limit(10).lean(),AIInsight.countDocuments(filter)]);
  ok(res,{items,total,page,size:10});
}));
r.post("/hotels/:hotelId/insights", rateLimit({windowMs:60000,limit:5,message:{success:false,message:"Quá nhiều yêu cầu phân tích. Thử lại sau một phút."}}), wrap(async(req,res)=>{
  const h=await owned(req); ok(res,await createOwnerInsight(h._id,req.body||{}));
}));
export default r;
