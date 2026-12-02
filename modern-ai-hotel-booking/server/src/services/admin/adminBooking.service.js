import mongoose from "mongoose";
import Booking from "../../models/Booking.js";
import Payment from "../../models/Payment.js";
import Hotel from "../../models/Hotel.js";
import User from "../../models/User.js";
import RoomType from "../../models/RoomType.js";
import Notification from "../../models/Notification.js";
import { httpError } from "../../utils/httpError.js";
import { vnStart, vnEnd, ymd } from "../../utils/dateRange.js";
import { dateOnly } from "../../utils/booking.js";
import { bookingActions, operationFilters, overdueKind, cancelOwnerBooking } from "../ownerBooking.service.js";
import { logAudit } from "../audit.service.js";

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const today = () => dateOnly(ymd(new Date()));
const payFields = "bookingId method status amount paidAt createdAt providerTransactionId providerOrderId providerMessage";
const sorts = {newest:{createdAt:-1,_id:-1},oldest:{createdAt:1,_id:1},arrival:{checkIn:1,_id:1},departure:{checkOut:1,_id:1},amount:{totalAmount:-1,_id:-1}};
const enrich = (b, payments, d) => ({...b, actions:bookingActions(b,payments,d), overdueKind:overdueKind(b,d), paymentMethods:[...new Set(payments.map(p=>p.method))]});
function validDay(v) {
  const utc = new Date(`${v}T00:00:00Z`);
  if (!Number.isFinite(+utc) || utc.toISOString().slice(0,10)!==v) throw httpError(400,"Ngày không hợp lệ.");
}
export const listBookings = async ({page,limit,search,status,paymentStatus,hotelId,from,to,mode="all",sort="newest",dateField="createdAt"}) => {
  const d=today(), modes=operationFilters(d), clauses=[modes[mode] || {}];
  if(status) clauses.push({status});
  if(paymentStatus) clauses.push({paymentStatus});
  if(hotelId) clauses.push({hotelId});
  if(from) validDay(from); if(to) validDay(to);
  if(from && to && from>to) throw httpError(400,"Khoảng ngày không hợp lệ.");
  if(from || to) {
    const start=from && (dateField==="createdAt"?vnStart(from):dateOnly(from));
    const end=to && (dateField==="createdAt"?vnEnd(to):dateOnly(to));
    if(end && dateField!=="createdAt") end.setDate(end.getDate()+1);
    clauses.push({[dateField]:{...(start?{$gte:start}:{}),...(end?(dateField==="createdAt"?{$lte:end}:{$lt:end}):{})}});
  }
  if(search) {
    const rx=new RegExp(esc(search),"i");
    const [matchingHotels, matchingUsers]=await Promise.all([Hotel.find({name:rx}).select("_id").lean(),User.find({$or:[{fullName:rx},{email:rx},{phone:rx}]}).select("_id").lean()]);
    clauses.push({$or:[{bookingCode:rx},{"guestInfo.fullName":rx},{"guestInfo.email":rx},{"guestInfo.phone":rx},{"assignedRooms.roomNumber":rx},{hotelId:{$in:matchingHotels.map(h=>h._id)}},{userId:{$in:matchingUsers.map(u=>u._id)}}]});
  }
  const filter={$and:clauses};
  const keys=Object.keys(modes);
  const [rows,total,counts,hotels]=await Promise.all([
    Booking.find(filter).populate("userId","fullName email").populate("hotelId","name").populate("roomTypeId","name").sort(sorts[sort]||sorts.newest).skip((page-1)*limit).limit(limit).lean(),
    Booking.countDocuments(filter),
    Promise.all(keys.map(k=>Booking.countDocuments(modes[k]))),
    Hotel.find().select("name").sort({name:1,_id:1}).lean(),
  ]);
  const payments=await Payment.find({bookingId:{$in:rows.map(b=>b._id)}}).select(payFields).lean();
  const groups=new Map();
  for(const p of payments){const key=String(p.bookingId); if(!groups.has(key))groups.set(key,[]); groups.get(key).push(p);}
  return {items:rows.map(b=>enrich(b,groups.get(String(b._id))||[],d)),total,counts:Object.fromEntries(keys.map((k,i)=>[k,counts[i]])),hotels};
};
export const getBooking = async id => {
  const b=await Booking.findById(id).populate("userId","fullName email phone").populate("hotelId","name address").populate("roomTypeId","name basePrice").lean();
  if(!b) throw httpError(404,"Không tìm thấy đặt phòng.");
  const payments=await Payment.find({bookingId:id}).select(payFields).sort({createdAt:-1,_id:-1}).lean();
  return {...enrich(b,payments,today()),payments,payment:payments[0]||null};
};
// Admin giám sát và hủy hợp lệ; không xác nhận thu tiền, check-in/out hoặc hoàn tiền giả.
export const cancelBooking = async (ctx,id,{reason}) => {
  const session=await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async()=>{
      const b=await Booking.findById(id).session(session);
      if(!b) throw httpError(404,"Không tìm thấy đặt phòng.");
      // Dùng cùng khóa ghi loại phòng với Owner và luồng tạo booking.
      const gate=await RoomType.updateOne({_id:b.roomTypeId,hotelId:b.hotelId},{$inc:{operationRevision:1}},{session});
      if(!gate.matchedCount) throw httpError(409,"Không tìm thấy loại phòng liên quan.");
      const payments=await Payment.find({bookingId:b._id}).select(payFields).session(session).lean();
      await cancelOwnerBooking(b,payments,session,reason,today(),"ADMIN");
      await b.save({session});
      const hotel=await Hotel.findById(b.hotelId).select("ownerId").session(session).lean();
      const recipients=[...new Set([b.userId,hotel?.ownerId].filter(Boolean).map(String))];
      if(recipients.length) await Notification.create(recipients.map(userId=>({userId,type:"BOOKING_CANCELLED",title:"Đơn đặt phòng đã bị hủy",message:`Đơn ${b.bookingCode} đã bị hủy bởi quản trị viên. Lý do: ${reason}`.slice(0,500),data:{bookingId:b._id,hotelId:b.hotelId}})),{session});
      result=b.toObject();
    });
    await logAudit(ctx,{action:"BOOKING_CANCELLED_BY_ADMIN",entity:"Booking",entityId:id,metadata:{bookingCode:result.bookingCode,reason,refunded:false}});
    return result;
  } finally { await session.endSession(); }
};
