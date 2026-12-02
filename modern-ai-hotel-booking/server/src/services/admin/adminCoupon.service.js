import Hotel from "../../models/Hotel.js";
import RoomType from "../../models/RoomType.js";
import Booking from "../../models/Booking.js";
import Coupon from "../../models/Coupon.js";
import { httpError } from "../../utils/httpError.js";
import { vnStart, vnEnd } from "../../utils/dateRange.js";
import { logAudit } from "../audit.service.js";

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Trạng thái hiển thị: tính từ status + ngày hiệu lực (không phụ thuộc cron đổi status sang EXPIRED)
const stateOf = (c, now = new Date()) => {
  if (c.status === "EXPIRED" || c.endDate < now) return "EXPIRED";
  if (c.status === "INACTIVE") return "INACTIVE";
  if (c.startDate > now) return "SCHEDULED";
  if (c.usageLimit > 0 && c.usedCount >= c.usageLimit) return "EXHAUSTED";
  return "ACTIVE";
};
const present = (c, now = new Date()) => ({ ...c, state: stateOf(c, now), scheduled: stateOf(c, now) === "SCHEDULED" });
const exhausted = { $and: [{ $gt: ["$usageLimit", 0] }, { $gte: ["$usedCount", "$usageLimit"] }] };

const stateFilter = (state, now) => ({
  ACTIVE: { status: "ACTIVE", startDate: { $lte: now }, endDate: { $gte: now }, $expr: { $not: [exhausted] } },
  SCHEDULED: { status: "ACTIVE", startDate: { $gt: now }, endDate: { $gte: now } },
  EXHAUSTED: { status: "ACTIVE", startDate: { $lte: now }, endDate: { $gte: now }, $expr: exhausted },
  INACTIVE: { status: "INACTIVE", endDate: { $gte: now } },
  EXPIRED: { $or: [{ status: "EXPIRED" }, { endDate: { $lt: now } }] },
}[state]);

export const listCoupons = async ({ page, limit, search, state, sort = "newest", discountType, featured }) => {
  const now = new Date();
  const and = [];
  if (state) and.push(stateFilter(state, now));
  if (discountType) and.push({ discountType });
  if (featured === "yes") and.push({ featured: true });
  const states = ["ACTIVE", "INACTIVE", "EXPIRED", "SCHEDULED", "EXHAUSTED"];
  const order = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, ending: { endDate: 1 }, used: { usedCount: -1 } }[sort] || { createdAt: -1 };
  if (search) { const rx = new RegExp(esc(search), "i"); and.push({ $or: [{ code: rx }, { title: rx }] }); }
  const filter = and.length ? { $and: and } : {};
  const [items, total, ...counts] = await Promise.all([
    Coupon.find(filter).sort({ ...order, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Coupon.countDocuments(filter),
    ...states.map((s) => Coupon.countDocuments(stateFilter(s, now))),
  ]);
  // Keep original reference IDs intact, even if a legacy reference no longer resolves.
  const [history, hotels, roomTypes] = await Promise.all([
    Booking.aggregate([{ $match: { couponCode: { $in: items.map(c => c.code) } } }, { $group: { _id: "$couponCode", count: { $sum: 1 } } }]),
    Hotel.find({ _id: { $in: items.flatMap(c => c.applicableHotels || []) } }).select("name").lean(),
    RoomType.find({ _id: { $in: items.flatMap(c => c.applicableRoomTypes || []) } }).select("name hotelId").lean(),
  ]);
  const byCode = new Map(history.map(h => [h._id, h.count]));
  const byHotel = new Map(hotels.map(h => [String(h._id), h.name]));
  const byRoom = new Map(roomTypes.map(r => [String(r._id), r.name]));
  const enriched = items.map(c => ({ ...present(c, now), bookingCount: byCode.get(c.code) || 0,
    scopeHotels: (c.applicableHotels || []).map(id => ({ id: String(id), name: byHotel.get(String(id)) || "Khách sạn không còn tồn tại" })),
    scopeRoomTypes: (c.applicableRoomTypes || []).map(id => ({ id: String(id), name: byRoom.get(String(id)) || "Loại phòng không còn tồn tại" })),
  }));
  return { items: enriched, total, stateCounts: Object.fromEntries(states.map((key,i) => [key, counts[i]])) };
};

const toDoc = ({ startDate, endDate, ...rest }) => ({
  ...rest,
  ...(startDate && { startDate: vnStart(startDate) }),
  ...(endDate && { endDate: vnEnd(endDate) }),
});

// Scope fields are optional on PATCH; a missing field never clears an existing restriction.
const validateScope = async (body, current = {}) => {
  if (body.applicableHotels === undefined && body.applicableRoomTypes === undefined) return;
  const hotelIds = [...new Set((body.applicableHotels ?? current.applicableHotels ?? []).map(id => String(id).toLowerCase()))];
  const roomIds = [...new Set((body.applicableRoomTypes ?? current.applicableRoomTypes ?? []).map(id => String(id).toLowerCase()))];
  const [hotelCount, roomTypes] = await Promise.all([
    Hotel.countDocuments({ _id: { $in: hotelIds } }),
    RoomType.find({ _id: { $in: roomIds } }).select("hotelId").lean(),
  ]);
  if (hotelCount !== hotelIds.length || roomTypes.length !== roomIds.length)
    throw httpError(400, "Phạm vi có khách sạn hoặc loại phòng không còn tồn tại.");
  if (hotelIds.length && roomTypes.some(r => !hotelIds.includes(String(r.hotelId))))
    throw httpError(400, "Loại phòng được chọn phải thuộc các khách sạn được áp dụng.");
  if (body.applicableHotels !== undefined) body.applicableHotels = hotelIds;
  if (body.applicableRoomTypes !== undefined) body.applicableRoomTypes = roomIds;
};

export const createCoupon = async (ctx, body) => {
  await validateScope(body);
  if (body.discountType === "FIXED") body.maxDiscount = 0;
  try {
    const coupon = await Coupon.create(toDoc(body));
    await logAudit(ctx, { action: "COUPON_CREATED", entity: "Coupon", entityId: coupon._id, metadata: { code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue } });
    return present(coupon.toObject());
  } catch (e) {
    if (e.code === 11000) throw httpError(409, "Mã giảm giá này đã tồn tại.");
    throw e;
  }
};

export const updateCoupon = async (ctx, id, body) => {
  const current = await Coupon.findById(id).lean();
  if (!current) throw httpError(404, "Không tìm thấy mã giảm giá.");
  const patch = toDoc(body);
  await validateScope(patch, current);
  // Kiểm tra chéo ngày khi chỉ gửi một trong hai
  const start = patch.startDate || current.startDate, end = patch.endDate || current.endDate;
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) throw httpError(400, "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.");
  if (patch.usageLimit && patch.usageLimit < current.usedCount) throw httpError(400, `Giới hạn lượt dùng không được nhỏ hơn số lượt đã dùng (${current.usedCount}).`);
  const type = patch.discountType || current.discountType, value = patch.discountValue ?? current.discountValue;
  if (type === "PERCENTAGE" && value > 100) throw httpError(400, "Giảm theo % không được vượt quá 100.");
  if (type === "FIXED") patch.maxDiscount = 0;
  if (type === "FIXED" && !Number.isInteger(value)) throw httpError(400, "Số tiền giảm phải là số nguyên VNĐ.");
  const updated = await Coupon.findOneAndUpdate({ _id: id, updatedAt: current.updatedAt, usedCount: current.usedCount }, patch, { new: true, runValidators: true }).lean();
  if (!updated) throw httpError(409, "Mã vừa thay đổi hoặc được sử dụng. Vui lòng tải lại và thử lại.");
  await logAudit(ctx, { action: "COUPON_UPDATED", entity: "Coupon", entityId: id, metadata: { code: current.code, fields: Object.keys(body) } });
  return present(updated);
};

export const setCouponStatus = async (ctx, id, { status }) => {
  const updated = await Coupon.findOneAndUpdate({ _id: id, status: { $ne: status }, ...(status === "ACTIVE" && { endDate: { $gte: new Date() } }) }, { status }, { new: true }).lean();
  if (!updated) {
    if (!(await Coupon.exists({ _id: id }))) throw httpError(404, "Không tìm thấy mã giảm giá.");
    throw httpError(409, "Mã đã ở trạng thái này hoặc đã hết hạn.");
  }
  await logAudit(ctx, { action: status === "ACTIVE" ? "COUPON_ACTIVATED" : "COUPON_DEACTIVATED", entity: "Coupon", entityId: id, metadata: { code: updated.code } });
  return present(updated);
};

// Mã đã có người dùng thì chỉ được tắt, không xoá, để lịch sử booking còn đối chiếu được
export const deleteCoupon = async (ctx, id) => {
  const coupon = await Coupon.findById(id).lean();
  if (!coupon) throw httpError(404, "Không tìm thấy mã giảm giá.");
  if (coupon.usedCount > 0) throw httpError(409, "Mã đã được sử dụng nên không thể xoá. Hãy tắt mã thay vì xoá.");
  if (await Booking.exists({ couponCode: coupon.code })) throw httpError(409, "Mã có lịch sử đặt phòng nên không thể xóa.");
  const deleted = await Coupon.deleteOne({ _id: id, usedCount: 0, updatedAt: coupon.updatedAt });
  if (deleted.deletedCount !== 1) throw httpError(409, "Mã vừa được sử dụng hoặc thay đổi. Hãy tải lại.");
  await logAudit(ctx, { action: "COUPON_DELETED", entity: "Coupon", entityId: id, metadata: { code: coupon.code } });
  return { _id: id };
};
