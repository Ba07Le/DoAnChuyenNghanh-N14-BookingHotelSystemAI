import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import { vnStart, vnEnd, ymd } from "../utils/dateRange.js";

export const auditCtx = (req) => ({ actorId: req.user._id, ip: req.ip });

// Ghi log không được làm hỏng thao tác chính đã thành công
export const logAudit = async (ctx, { action, entity, entityId, metadata = {} }) => {
  try {
    await AuditLog.create({ actorId: ctx.actorId, ip: ctx.ip, action, entity, entityId: String(entityId), metadata });
  } catch (e) {
    console.error("AuditLog failed:", e.message);
  }
};

// Search literal text only; do not accept regular expressions from clients.
export const listAuditLogs = async ({ page, limit, entity, action, actorId, from, to, search, sort = "newest" }) => {
  const filter = {};
  if (entity) filter.entity = entity;
  if (action) filter.action = action;
  if (actorId) filter.actorId = actorId;
  if (from || to) filter.createdAt = { ...(from && { $gte: vnStart(from) }), ...(to && { $lte: vnEnd(to) }) };
  if (search?.trim()) {
    const literal = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(literal, "i");
    const actors = await User.find({ $or: [{ fullName: rx }, { email: rx }] }).select("_id").lean();
    filter.$or = ["action", "entity", "entityId", "ip", "metadata.name", "metadata.email", "metadata.code", "metadata.bookingCode", "metadata.reason"].map(key => ({ [key]: rx }));
    if (actors.length) filter.$or.push({ actorId: { $in: actors.map(a => a._id) } });
  }
  const direction = sort === "oldest" ? 1 : -1;
  const today = ymd(new Date());
  const [items, total, all, todayCount, groups, actions] = await Promise.all([
    AuditLog.find(filter).populate("actorId", "fullName email").sort({ createdAt: direction, _id: direction }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
    AuditLog.countDocuments({}),
    AuditLog.countDocuments({ createdAt: { $gte: vnStart(today), $lte: vnEnd(today) } }),
    AuditLog.aggregate([{ $group: { _id: "$entity", count: { $sum: 1 } } }]),
    AuditLog.aggregate([{ $group: { _id: { entity: "$entity", action: "$action" } } }, { $sort: { "_id.entity": 1, "_id.action": 1 } }]),
  ]);
  return { items, total, summary: { all, today: todayCount, day: today, entities: groups.map(g => ({ entity: g._id, count: g.count })) }, actions: actions.map(g => g._id) };
};
