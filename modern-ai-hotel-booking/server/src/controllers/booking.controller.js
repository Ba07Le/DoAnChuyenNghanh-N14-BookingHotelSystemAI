import mongoose from "mongoose";

import Booking from "../models/Booking.js";
import Payment from "../models/Payment.js";
import RoomType from "../models/RoomType.js";
import Hotel from "../models/Hotel.js";
import Notification from "../models/Notification.js";
import { bookingActions, cancelOwnerBooking } from "../services/ownerBooking.service.js";
import { cancelBooking as adminCancelBooking } from "../services/admin/adminBooking.service.js";
import { auditCtx } from "../services/audit.service.js";
import { dateOnly } from "../utils/booking.js";
import { ymd } from "../utils/dateRange.js";
import { httpError } from "../utils/httpError.js";

import * as bookingService from "../services/booking.service.js";
import { completePastBookings } from "../services/bookingLifecycle.service.js";

// Chuyển lỗi async về Express error handler
const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

// XEM BÁO GIÁ VÀ TỒN PHÒNG
export const quoteBooking = asyncHandler(async (req, res) => {
  const data = await bookingService.getQuote(res.locals.query);

  return res.json({
    success: true,
    data,
  });
});

// TẠO BOOKING - KHÁCH ĐĂNG NHẬP HOẶC VÃNG LAI
export const createBooking = asyncHandler(async (req, res) => {
  const data = await bookingService.createBooking(req.user ?? null, req.body);

  return res.status(201).json({
    success: true,
    message: "Đặt phòng thành công.",
    data,
  });
});

// TRA CỨU BOOKING CỦA KHÁCH VÃNG LAI
export const lookupBooking = asyncHandler(async (req, res) => {
  const data = await bookingService.lookupBooking(res.locals.query);

  return res.json({
    success: true,
    data,
  });
});

// DANH SÁCH BOOKING CỦA NGƯỜI DÙNG
export const myBookings = asyncHandler(async (req, res) => {
  await completePastBookings(req.user._id);

  const data = await Booking.find({
    userId: req.user._id,
  })
    .populate("hotelId", "name slug images address")
    .populate("roomTypeId", "name basePrice")
    .sort({ createdAt: -1 })
    .lean();

  const paid = await Payment.find({bookingId:{$in:data.map(b=>b._id)},status:"SUCCEEDED"}).select("bookingId status").lean();
  const paidIds = new Set(paid.map(p=>String(p.bookingId)));
  const today = dateOnly(ymd(new Date()));
  return res.json({
    success: true,
    data: data.map(b=>({...b, canCancel:bookingActions(b,paidIds.has(String(b._id))?[{status:"SUCCEEDED"}]:[],today).cancel})),
  });
});

// CHI TIẾT BOOKING
export const getBooking = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Mã booking không hợp lệ.",
    });
  }

  const filter =
    req.user.role === "ADMIN"
      ? { _id: req.params.id }
      : {
          _id: req.params.id,
          userId: req.user._id,
        };

  const data = await Booking.findOne(filter)
    .populate("hotelId", "name slug images address policies contact")
    .populate("roomTypeId", "name basePrice capacity bedType images")
    .lean();

  if (!data) {
    return res.status(404).json({
      success: false,
      message: "Không tìm thấy đơn đặt phòng.",
    });
  }

  return res.json({
    success: true,
    data,
  });
});

// THANH TOÁN DEMO - CHỈ ADMIN TRONG MÔI TRƯỜNG DEV
export const markPaid = asyncHandler(async (req, res) => {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.ENABLE_MOCK_PAYMENT !== "true"
  ) {
    return res.status(403).json({
      success: false,
      message: "Chức năng thanh toán demo đã bị tắt.",
    });
  }

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Mã booking không hợp lệ.",
    });
  }

  const session = await mongoose.startSession();
  let updatedBooking;

  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(req.params.id).session(session);

      if (!booking) {
        const error = new Error("Không tìm thấy booking.");
        error.status = 404;
        throw error;
      }

      if (
        ["CANCELLED", "COMPLETED", "NO_SHOW"].includes(booking.status) ||
        booking.paymentStatus !== "UNPAID"
      ) {
        const error = new Error("Booking không thể thanh toán demo.");
        error.status = 409;
        throw error;
      }

      const payment = await Payment.findOne({
        bookingId: booking._id,
        method: "MOCK",
        status: "PENDING",
      }).session(session);

      if (!payment) {
        const error = new Error("Không tìm thấy giao dịch MOCK đang chờ.");
        error.status = 409;
        throw error;
      }

      payment.status = "SUCCEEDED";
      payment.paidAt = new Date();
      await payment.save({ session });

      booking.paymentStatus = "PAID";
      booking.status = "CONFIRMED";
      await booking.save({ session });

      updatedBooking = booking;
    });
  } finally {
    await session.endSession();
  }

  return res.json({
    success: true,
    message: "Thanh toán demo thành công.",
    data: updatedBooking,
  });
});

// Hủy booking: cùng quy tắc và khóa giao dịch với Owner/Admin.
export const cancelBooking = asyncHandler(async (req,res)=>{
  const id=req.params.id;
  if(!mongoose.isValidObjectId(id)) throw httpError(400,"Mã booking không hợp lệ.");
  if(req.user.role==="ADMIN") {
    const reason=typeof req.body?.reason==="string"?req.body.reason.trim():"";
    if(reason.length<5||reason.length>500) throw httpError(400,"Nhập lý do hủy từ 5–500 ký tự.");
    const data=await adminCancelBooking(auditCtx(req),id,{reason});
    return res.json({success:true,message:"Đã hủy booking.",data});
  }
  const session=await mongoose.startSession();
  let data;
  try {
    await session.withTransaction(async()=>{
      const b=await Booking.findOne({_id:id,userId:req.user._id}).session(session);
      if(!b) throw httpError(404,"Không tìm thấy booking.");
      const gate=await RoomType.updateOne({_id:b.roomTypeId,hotelId:b.hotelId},{$inc:{operationRevision:1}},{session});
      if(!gate.matchedCount) throw httpError(409,"Không tìm thấy loại phòng liên quan.");
      const payments=await Payment.find({bookingId:b._id}).select("method status amount").session(session).lean();
      await cancelOwnerBooking(b,payments,session,"Khách hàng yêu cầu hủy đơn.",dateOnly(ymd(new Date())),"CUSTOMER");
      await b.save({session});
      const hotel=await Hotel.findById(b.hotelId).select("ownerId").session(session).lean();
      const recipients=[...new Set([b.userId,hotel?.ownerId].filter(Boolean).map(String))];
      if(recipients.length) await Notification.create(recipients.map(userId=>({userId,type:"BOOKING_CANCELLED",title:"Đơn đặt phòng đã hủy",message:`Đơn ${b.bookingCode} đã được khách hàng hủy.`,data:{bookingId:b._id,hotelId:b.hotelId}})),{session});
      data=b.toObject();
    });
  } finally {await session.endSession();}
  return res.json({success:true,message:"Đã hủy booking.",data});
});

// DANH SÁCH BOOKING DÀNH CHO ADMIN
export const allBookings = asyncHandler(async (req, res) => {
  await completePastBookings();

  const data = await Booking.find({})
    .populate("userId", "fullName email")
    .populate("hotelId", "name")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  return res.json({
    success: true,
    data,
  });
});
