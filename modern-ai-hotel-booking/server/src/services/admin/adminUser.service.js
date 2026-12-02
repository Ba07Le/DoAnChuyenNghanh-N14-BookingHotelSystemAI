import Payment from "../../models/Payment.js";
import Review from "../../models/Review.js";
import AuditLog from "../../models/AuditLog.js";
import User from "../../models/User.js";
import Booking from "../../models/Booking.js";
import Hotel from "../../models/Hotel.js";
import { httpError } from "../../utils/httpError.js";
import { logAudit } from "../audit.service.js";

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const listUsers = async ({ page, limit, search, role, status, sort = "newest" }) => {
  const filter = {};
  if (role) filter.role = role;
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(esc(search), "i");
    filter.$or = [{ fullName: rx }, { email: rx }, { phone: rx }];
  }
  const order = sort === "oldest" ? { createdAt: 1, _id: 1 } : sort === "name" ? { fullName: 1, _id: 1 } : { createdAt: -1, _id: -1 };
  const [items, total, groups] = await Promise.all([
    User.find(filter).select("fullName email phone role status emailVerified createdAt avatar").sort(order).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
    User.aggregate([{ $group: { _id: { role: "$role", status: "$status" }, count: { $sum: 1 } } }]),
  ]);
  const counts = await Booking.aggregate([
    { $match: { userId: { $in: items.map((u) => u._id) } } },
    { $group: { _id: "$userId", n: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c.n]));
  const summary = { total: 0, CUSTOMER: 0, HOTEL_OWNER: 0, ADMIN: 0, ACTIVE: 0, BLOCKED: 0, INACTIVE: 0 };
  for (const g of groups) { summary.total += g.count; for (const key of [g._id.role, g._id.status]) if (Object.hasOwn(summary, key) && key !== "total") summary[key] += g.count; }
  return { summary, items: items.map((u) => ({ ...u, bookingCount: map.get(String(u._id)) || 0 })), total };
};

export const getUser = async (id) => {
  const user = await User.findById(id).select("fullName email phone role status emailVerified avatar createdAt updatedAt lastLoginAt").lean();
  if (!user) throw httpError(404, "Không tìm thấy người dùng.");
  const [states, recentBookings, hotelCount, ownedHotels, receipts, reviewCount, activity] = await Promise.all([
    Booking.aggregate([{ $match: { userId: user._id } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Booking.find({ userId: user._id }).populate("hotelId", "name").sort({ createdAt: -1, _id: -1 }).limit(5).select("bookingCode hotelId status paymentStatus totalAmount createdAt checkIn checkOut").lean(),
    Hotel.countDocuments({ ownerId: user._id }),
    Hotel.find({ ownerId: user._id }).select("name status address.city").sort({ createdAt: -1 }).limit(5).lean(),
    Payment.aggregate([
      { $match: { status: "SUCCEEDED", method: { $ne: "MOCK" }, paidAt: { $type: "date" } } },
      { $lookup: { from: "bookings", localField: "bookingId", foreignField: "_id", as: "booking" } },
      { $unwind: "$booking" }, { $match: { "booking.userId": user._id } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    Review.countDocuments({ userId: user._id, status: "PUBLISHED" }),
    AuditLog.find({ entity: "User", entityId: String(user._id), action: { $in: ["USER_BLOCKED", "USER_ACTIVATED", "USER_DEACTIVATED", "USER_ROLE_CHANGED"] } }).populate("actorId", "fullName").select("action actorId createdAt metadata.before metadata.after metadata.reason").sort({ createdAt: -1, _id: -1 }).limit(10).lean(),
  ]);
  const bookingStates = Object.fromEntries(states.map(x => [x._id, x.count]));
  return { ...user, stats: { bookingCount: states.reduce((n,x)=>n+x.count,0), totalSpent: receipts[0]?.total || 0, hotelCount, reviewCount, bookingStates }, recentBookings, ownedHotels, activity };
};

const loadTarget = async (ctx, id) => {
  const user = await User.findById(id).select("-passwordHash").lean();
  if (!user) throw httpError(404, "Không tìm thấy người dùng.");
  if (String(user._id) === String(ctx.actorId)) throw httpError(400, "Bạn không thể thay đổi tài khoản của chính mình.");
  if (user.role === "ADMIN") throw httpError(403, "Không thể thay đổi tài khoản admin khác.");
  return user;
};

export const setUserStatus = async (ctx, id, { status, reason }) => {
  const user = await loadTarget(ctx, id);
  if (user.status === status) throw httpError(400, "Tài khoản đã ở trạng thái này.");
  // authenticate() kiểm tra status mỗi request nên token cũ bị từ chối ngay
  if (status === "BLOCKED" && (typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 500)) throw httpError(400, "Nhập lý do khóa từ 5–500 ký tự.");
  const update = { $set: { status }, $inc: { tokenVersion: 1 } };
  const updated = await User.findOneAndUpdate({ _id: id, status: user.status, role: user.role }, update, { new: true, runValidators: true }).select("fullName email phone role status emailVerified createdAt").lean();
  if (!updated) throw httpError(409, "Tài khoản vừa được cập nhật. Vui lòng tải lại.");
  await logAudit(ctx, {
    action: status === "BLOCKED" ? "USER_BLOCKED" : status === "ACTIVE" ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    entity: "User", entityId: id, metadata: { before: user.status, after: status, reason: reason || "", email: user.email },
  });
  return updated;
};

export const setUserRole = async (ctx, id, { role }) => {
  const user = await loadTarget(ctx, id);
  if (user.role === role) throw httpError(400, "Người dùng đã có vai trò này.");
  const updated = await User.findByIdAndUpdate(id, { role }, { new: true }).select("-passwordHash").lean();
  await logAudit(ctx, { action: "USER_ROLE_CHANGED", entity: "User", entityId: id, metadata: { before: user.role, after: role, email: user.email } });
  return updated;
};
