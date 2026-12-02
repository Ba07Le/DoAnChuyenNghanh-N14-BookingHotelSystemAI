import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "ID không hợp lệ.");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD.");
const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
};
const search = z.string().trim().max(100).optional();
const reason = z.string().trim().min(5, "Vui lòng nhập lý do (tối thiểu 5 ký tự).").max(500);

export const idParam = z.object({ id: objectId });

// ---- Users
export const userListQuery = z.object({
  ...paging, search,
  sort: z.enum(["newest", "oldest", "name"]).default("newest"),
  role: z.enum(["CUSTOMER", "HOTEL_OWNER", "ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "BLOCKED"]).optional(),
});
export const userStatusBody = z.object({ status: z.enum(["ACTIVE", "INACTIVE", "BLOCKED"]), reason: z.string().trim().max(500).optional() }).refine(d => d.status !== "BLOCKED" || (d.reason?.length ?? 0) >= 5, { path: ["reason"], message: "Nhập lý do khóa từ 5–500 ký tự." });
export const userRoleBody = z.object({ role: z.enum(["CUSTOMER", "HOTEL_OWNER", "ADMIN"]) });

// ---- Hotels
export const hotelListQuery = z.object({
  ...paging, search,
  sort: z.enum(["default", "newest", "oldest", "name", "rating"]).default("default"),
  status: z.enum(["DRAFT", "PENDING_APPROVAL", "APPROVED", "REJECTED", "SUSPENDED"]).optional(),
});
export const hotelRejectBody = z.object({ reason });
export const hotelStatusBody = z.object({ status: z.enum(["APPROVED", "SUSPENDED"]), reason: z.string().trim().max(500).optional() }).refine(d=>d.status!=="SUSPENDED" || (d.reason?.length ?? 0)>=5,{path:["reason"],message:"Nhập lý do tạm ngưng từ 5–500 ký tự."});

// ---- Bookings
export const bookingListQuery = z.object({
  ...paging, search,
  status: z.enum(["PENDING", "PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN", "COMPLETED", "CANCELLED", "NO_SHOW"]).optional(),
  paymentStatus: z.enum(["UNPAID", "PAID", "REFUNDED"]).optional(),
  hotelId: objectId.optional(),
  mode: z.enum(["all", "arrivals", "departures", "staying", "overdue", "paymentReview", "unpaid"]).default("all"),
  sort: z.enum(["newest", "oldest", "arrival", "departure", "amount"]).default("newest"),
  dateField: z.enum(["createdAt", "checkIn", "checkOut"]).default("createdAt"),
  from: day.optional(), to: day.optional(),
}).refine(q => !q.from || !q.to || q.from <= q.to, {message:"Khoảng ngày không hợp lệ.",path:["to"]});
export const bookingCancelBody = z.object({ reason });

// ---- Dashboard / analytics
export const rangeQuery = z.object({
  from: day.optional(), to: day.optional(),
  groupBy: z.enum(["day", "month"]).default("day"),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

// ---- Audit logs
const auditDay = day.refine(v => {
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}, "Ngày không hợp lệ.");
export const auditListQuery = z.object({
  ...paging, search,
  sort: z.enum(["newest", "oldest"]).default("newest"),
  entity: z.string().trim().max(50).optional(),
  action: z.string().trim().max(80).optional(),
  actorId: objectId.optional(),
  from: auditDay.optional(), to: auditDay.optional(),
}).refine(q => !q.from || !q.to || q.from <= q.to, { path: ["to"], message: "Khoảng ngày không hợp lệ." });

// ---- Coupons (mã giảm giá)
// Các trường KHÔNG có default: schema cập nhật dùng lại để PATCH một phần không ghi đè dữ liệu cũ bằng giá trị mặc định
const couponFields = {
  title: z.string().trim().min(3, "Tiêu đề tối thiểu 3 ký tự.").max(120),
  description: z.string().trim().max(500),
  shortDescription: z.string().trim().max(200).optional(),
  badge: z.string().trim().max(60).optional(),
  terms: z.array(z.string().trim().min(1).max(250)).max(12).optional(),
  applicableHotels: z.array(objectId).max(200).optional(),
  applicableRoomTypes: z.array(objectId).max(500).optional(),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.coerce.number().positive("Giá trị giảm phải lớn hơn 0."),
  minBookingAmount: z.coerce.number().int().min(0),
  maxDiscount: z.coerce.number().int().min(0), // 0 = không giới hạn
  usageLimit: z.coerce.number().int().min(0), // 0 = không giới hạn
  startDate: day, endDate: day,
  featured: z.boolean(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
};
const couponRules = (d, ctx) => {
  if (d.discountType === "FIXED" && d.discountValue !== undefined && !Number.isInteger(d.discountValue))
    ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Số tiền giảm phải là số nguyên VNĐ." });
  if (d.discountType === "PERCENTAGE" && d.discountValue > 100)
    ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Giảm theo % không được vượt quá 100." });
  for (const key of ["startDate", "endDate"]) {
    if (d[key]) { const date = new Date(d[key] + "T00:00:00Z"); if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== d[key]) ctx.addIssue({ code: "custom", path: [key], message: "Ngày không hợp lệ." }); }
  }
  if (d.startDate && d.endDate && d.startDate > d.endDate)
    ctx.addIssue({ code: "custom", path: ["endDate"], message: "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu." });
};
export const couponCreateBody = z.object({
  ...couponFields,
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,20}$/, "Mã gồm 3–20 ký tự: chữ, số, gạch ngang hoặc gạch dưới."),
  description: couponFields.description.default(""),
  minBookingAmount: couponFields.minBookingAmount.default(0),
  maxDiscount: couponFields.maxDiscount.default(0),
  usageLimit: couponFields.usageLimit.default(0),
  featured: couponFields.featured.default(false),
  status: couponFields.status.default("ACTIVE"),
}).superRefine(couponRules);
// Không cho đổi `code` vì mã đã phát cho khách
export const couponUpdateBody = z.object(couponFields).partial().superRefine(couponRules);
export const couponStatusBody = z.object({ status: couponFields.status });
export const couponListQuery = z.object({
  ...paging, search,
  state: z.enum(["ACTIVE", "INACTIVE", "EXPIRED", "SCHEDULED", "EXHAUSTED"]).optional(),
  discountType: z.enum(["PERCENTAGE", "FIXED"]).optional(),
  featured: z.enum(["yes"]).optional(),
  sort: z.enum(["newest", "oldest", "ending", "used"]).default("newest"),
});

export const aiInsightListQuery = z.object({ ...paging, limit: z.coerce.number().int().min(1).max(20).default(3), source: z.enum(["AI", "RULES", "legacy"]).optional() });
