import User from "../../models/User.js";
import Room from "../../models/Room.js";
import AuditLog from "../../models/AuditLog.js";
import Hotel from "../../models/Hotel.js";
import RoomType from "../../models/RoomType.js";
import Booking from "../../models/Booking.js";
import Notification from "../../models/Notification.js";
import { httpError } from "../../utils/httpError.js";
import { logAudit } from "../audit.service.js";
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const OPEN = ["PENDING", "PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"];
const openFilter = hotelId => ({ hotelId, status: { $in: OPEN } });

export const listHotels = async ({ page, limit, status, search, sort = "default" }) => {
  const filter = {};
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(esc(search), "i");
    const owners = await User.find({ $or: [{ fullName: rx }, { email: rx }] }).select("_id").lean();
    filter.$or = [{ name: rx }, { "address.city": rx }, { "address.addressLine": rx }, { ownerId: { $in: owners.map(o => o._id) } }];
  }
  const order = sort === "name" ? { name: 1, _id: 1 } : sort === "rating" ? { averageRating: -1, reviewCount: -1, _id: 1 } : { createdAt: sort === "oldest" || (sort === "default" && status === "PENDING_APPROVAL") ? 1 : -1, _id: 1 };
  const [items, total, counts] = await Promise.all([
    Hotel.find(filter)
      .select("name slug status images address starRating hotelType ownerId destinationId rejectReason suspensionReason averageRating reviewCount createdAt reviewedAt")
      .populate("ownerId", "fullName email").populate("destinationId", "name")
      // Tab "chờ duyệt": hồ sơ nộp trước hiện trước
      .sort(order).skip((page - 1) * limit).limit(limit).lean(),
    Hotel.countDocuments(filter),
    Hotel.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const open = await Booking.aggregate([{ $match: { ...openFilter({ $in: items.map(h=>h._id) }) } }, { $group: { _id: "$hotelId", count: { $sum: 1 } } }]);
  const byHotel = new Map(open.map(x=>[String(x._id),x.count]));
  return { items: items.map(h=>({...h, openBookings: byHotel.get(String(h._id)) || 0})), total, statusCounts: Object.fromEntries(counts.map((c) => [c._id, c.n])) };
};

export const getHotel = async (id) => {
  const hotel = await Hotel.findById(id)
    .populate("ownerId", "fullName email phone status").populate("reviewedBy", "fullName").populate("destinationId", "name").populate("hotelTypeId", "name").populate("amenities", "name").lean();
  if (!hotel) throw httpError(404, "Không tìm thấy khách sạn.");
  const [roomTypes, bookingStats, roomStats, activity, recentOpenBookings] = await Promise.all([
    RoomType.find({ hotelId: id }).select("name basePrice capacity totalRooms status bedType").sort({ name: 1 }).lean(),
    Booking.aggregate([{ $match: { hotelId: hotel._id } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    Room.aggregate([{ $match: { hotelId: hotel._id } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    AuditLog.find({ entity: "Hotel", entityId: String(id) }).select("actorId action metadata createdAt").populate("actorId", "fullName").sort({ createdAt: -1 }).limit(10).lean(),
    Booking.find(openFilter(hotel._id)).select("bookingCode checkIn checkOut status paymentStatus rooms").sort({ checkIn: 1, _id: 1 }).limit(5).lean(),
  ]);
  return { ...hotel, roomTypes, recentOpenBookings, roomStats: Object.fromEntries(roomStats.map(b=>[b._id,b.n])), activity, openBookings: bookingStats.filter(b=>OPEN.includes(b._id)).reduce((n,b)=>n+b.n,0), bookingStats: Object.fromEntries(bookingStats.map((b) => [b._id, b.n])) };
};

// Chuyển trạng thái có điều kiện "từ trạng thái nào" trong 1 câu update -> không thể duyệt 2 lần
const transition = async (ctx, id, from, patch) => {
  const hotel = await Hotel.findOneAndUpdate(
    { _id: id, status: from },
    { ...patch, reviewedBy: ctx.actorId, reviewedAt: new Date() },
    { new: true, runValidators: true },
  ).lean();
  if (hotel) return hotel;
  const exists = await Hotel.exists({ _id: id });
  if (!exists) throw httpError(404, "Không tìm thấy khách sạn.");
  throw httpError(409, "Trạng thái hiện tại của khách sạn không cho phép thao tác này.");
};

const notifyOwner = (hotel, title, message) =>
  Notification.create({ userId: hotel.ownerId, type: "SYSTEM", title, message: message.slice(0,500), data: { hotelId: hotel._id } }).catch((e) => console.error("Notify failed:", e.message));

export const approveHotel = async (ctx, id) => {
  const hotel = await transition(ctx, id, "PENDING_APPROVAL", { status: "APPROVED", rejectReason: "", suspensionReason: "" });
  await Promise.all([
    logAudit(ctx, { action: "HOTEL_APPROVED", entity: "Hotel", entityId: id, metadata: { name: hotel.name, before: "PENDING_APPROVAL", after: "APPROVED" } }),
    notifyOwner(hotel, "Khách sạn đã được duyệt", `"${hotel.name}" đã được duyệt và hiển thị với khách hàng.`),
  ]);
  return hotel;
};

export const rejectHotel = async (ctx, id, { reason }) => {
  const hotel = await transition(ctx, id, "PENDING_APPROVAL", { status: "REJECTED", rejectReason: reason });
  await Promise.all([
    logAudit(ctx, { action: "HOTEL_REJECTED", entity: "Hotel", entityId: id, metadata: { name: hotel.name, before: "PENDING_APPROVAL", after: "REJECTED", reason } }),
    notifyOwner(hotel, "Khách sạn bị từ chối", `"${hotel.name}" chưa được duyệt. Lý do: ${reason}`),
  ]);
  return hotel;
};

// Suspend sales only; existing stays and payment processing remain intact.
export const setHotelVisibility = async (ctx, id, { status, reason }) => {
  if (!["APPROVED", "SUSPENDED"].includes(status)) throw httpError(400, "Trạng thái không hợp lệ.");
  if (status === "SUSPENDED" && (typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 500)) throw httpError(400, "Nhập lý do tạm ngưng từ 5–500 ký tự.");
  const suspended = status === "SUSPENDED";
  const from = suspended ? "APPROVED" : "SUSPENDED";
  const hotel = await transition(ctx, id, from, { status, suspensionReason: suspended ? reason.trim() : "" });
  const openBookings = await Booking.countDocuments(openFilter(hotel._id));
  await Promise.all([
    logAudit(ctx, { action: suspended ? "HOTEL_SUSPENDED" : "HOTEL_RESTORED", entity: "Hotel", entityId: id, metadata: { name: hotel.name, before: from, after: status, reason: suspended ? reason.trim() : "", openBookings } }),
    notifyOwner(hotel, suspended ? "Khách sạn bị tạm ngưng" : "Khách sạn được mở lại", suspended ? `"${hotel.name}" đã tạm ngưng nhận đơn mới. Các đơn cũ vẫn cần xử lý. Lý do: ${reason.trim()}` : `"${hotel.name}" đã được mở lại và có thể nhận đơn nếu còn phòng.`),
  ]);
  return { ...hotel, openBookings };
};
