import Booking from '../models/Booking.js';
import { httpError } from '../utils/httpError.js';

const TZ = 'Asia/Ho_Chi_Minh';
const DAY = 86400000;
const dayKey = d => d.toISOString().slice(0,10);
const shift = (s,n) => dayKey(new Date(Date.parse(s+'T00:00:00Z')+n*DAY));
const instant = s => new Date(s+'T00:00:00+07:00');
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const valid = s => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s+'T00:00:00Z')) && dayKey(new Date(s+'T00:00:00Z'))===s;
const methods = ['CASH','SEPAY','ZALOPAY','STRIPE','MOCK'];
const statuses = ['PENDING','SUCCEEDED','FAILED','REFUNDED'];
const bookingStatuses = ['PENDING','PENDING_PAYMENT','CONFIRMED','CHECKED_IN','COMPLETED','CANCELLED','NO_SHOW'];
const oneOf = (v,values) => {if(v==null||v==='')return '';if(typeof v!=='string'||!values.includes(v))throw httpError(400,'Bộ lọc không hợp lệ.');return v;};
const range = (a,b) => ({$gte:instant(a),$lt:instant(shift(b,1))});
const eq = (a,b) => ({$eq:[a,b]});
const and = (...a) => ({$and:a});
const real = {$ne:['$payment.method','MOCK']};
// Only dated successful, non-demo payment records are included in collected money.
const collected = and(real,eq('$payment.status','SUCCEEDED'),eq({$type:'$payment.paidAt'},'date'));
const pendingReview = and(eq({$type:'$latePaymentAt'},'date'),eq({$ifNull:['$paymentReconciledAt',null]},null));
const amount = '$payment.amount';
const sumIf = (condition,value=amount) => ({$sum:{$cond:[condition,value,0]}});
const metrics = () => ({_id:null, collected:sumIf(collected), successfulCount:sumIf(collected,1), completed:sumIf(and(collected,eq('$status','COMPLETED'))), noShow:sumIf(and(collected,eq('$status','NO_SHOW'))), cancelled:sumIf(and(collected,eq('$status','CANCELLED'))), open:sumIf(and(collected,{$not:[{$in:['$status',['COMPLETED','NO_SHOW','CANCELLED']]}]})), pendingAmount:sumIf(and(real,eq('$payment.status','PENDING'))), failedAmount:sumIf(and(real,eq('$payment.status','FAILED'))), refundedAmount:sumIf(and(real,eq('$payment.status','REFUNDED'))), mockCount:sumIf(eq('$payment.method','MOCK'),1), undatedAmount:sumIf(and(real,eq('$payment.status','SUCCEEDED'),{$ne:[{$type:'$payment.paidAt'},'date']})), count:{$sum:1}});
export function revenueQuery(q={}) {
 const end=today(),from=q.from||shift(end,-29),to=q.to||end;
 if(!valid(from)||!valid(to)||from>to||to>end||(Date.parse(to)-Date.parse(from))/DAY>365)throw httpError(400,'Chọn khoảng ngày hợp lệ, tối đa 366 ngày và không vượt hôm nay.');
 const length=(Date.parse(to)-Date.parse(from))/DAY+1;
 const method=oneOf(q.method,methods),status=oneOf(q.status,statuses),bookingStatus=oneOf(q.bookingStatus,bookingStatuses),review=oneOf(q.review,['needed','reviewed']),sort=oneOf(q.sort,['newest','oldest','highest','lowest'])||'newest';
 const page=Number(q.page||1),size=Number(q.size||10);
 if(!Number.isSafeInteger(page)||page<1||page>100000||![10,20,50].includes(size))throw httpError(400,'Phân trang không hợp lệ.');
 if(q.search!=null&&(typeof q.search!=='string'||q.search.length>120))throw httpError(400,'Từ khóa không hợp lệ.');
 return {from,to,prevFrom:shift(from,-length),prevTo:shift(from,-1),length,method,status,bookingStatus,review,sort,page,size,search:(q.search||'').trim()};
}
export function revenuePipeline(hotelId,p){
 const filter={};
 if(p.method)filter['payment.method']=p.method;
 if(p.status)filter['payment.status']=p.status;
 if(p.bookingStatus)filter.status=p.bookingStatus;
 if(p.review==='needed')filter.reviewState='needed';
 if(p.review==='reviewed')filter.reviewState='reviewed';
 if(p.search){const regex=p.search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');filter.$or=['bookingCode','payment.providerOrderId','payment.providerTransactionId','guestInfo.fullName'].map(k=>({[k]:{$regex:regex,$options:'i'}}));}
 const order=p.sort==='highest'?{'payment.amount':-1,'payment._id':-1}:p.sort==='lowest'?{'payment.amount':1,'payment._id':1}:p.sort==='oldest'?{eventAt:1,'payment._id':1}:{eventAt:-1,'payment._id':-1};
 const period={$match:{eventAt:range(p.from,p.to)}};
 return [{$match:{hotelId}},{$project:{bookingCode:1,status:1,paymentStatus:1,totalAmount:1,guestInfo:{fullName:1},latePaymentAt:1,paymentReconciledAt:1,paymentReconciliationNote:1}},
 {$lookup:{from:'payments',localField:'_id',foreignField:'bookingId',pipeline:[{$match:{$or:[{paidAt:range(p.prevFrom,p.to)},{createdAt:range(p.prevFrom,p.to)}]}},{$project:{method:1,status:1,amount:1,createdAt:1,paidAt:1,providerOrderId:1,providerTransactionId:1}}],as:'payment'}},{$unwind:'$payment'},
 {$set:{eventAt:{$ifNull:['$payment.paidAt','$payment.createdAt']},reviewState:{$switch:{branches:[{case:pendingReview,then:'needed'},{case:eq({$type:'$paymentReconciledAt'},'date'),then:'reviewed'}],default:'none'}}}},
 {$match:{eventAt:range(p.prevFrom,p.to)}},
 {$facet:{summary:[period,{$group:metrics()}],previous:[{$match:{eventAt:range(p.prevFrom,p.prevTo)}},{$group:{_id:null,collected:sumIf(collected)}}],daily:[period,{$match:{$expr:collected}},{$group:{_id:{$dateToString:{date:'$eventAt',format:'%Y-%m-%d',timezone:TZ}},collected:{$sum:amount},completed:sumIf(eq('$status','COMPLETED')),noShow:sumIf(eq('$status','NO_SHOW')),cancelled:sumIf(eq('$status','CANCELLED'))}},{$sort:{_id:1}}],methods:[period,{$group:{_id:'$payment.method',collected:sumIf(collected),count:{$sum:1}}}],states:[period,{$group:{_id:'$payment.status',count:{$sum:1}}}],count:[period,{$match:filter},{$count:'total'}],rows:[period,{$match:filter},{$sort:order},{$skip:(p.page-1)*p.size},{$limit:p.size},{$project:{_id:'$payment._id',bookingId:'$_id',bookingCode:1,bookingStatus:'$status',paymentStatus:1,totalAmount:1,guestName:'$guestInfo.fullName',method:'$payment.method',status:'$payment.status',amount:'$payment.amount',createdAt:'$payment.createdAt',paidAt:'$payment.paidAt',eventAt:1,providerOrderId:'$payment.providerOrderId',providerTransactionId:'$payment.providerTransactionId',reviewState:1,latePaymentAt:1,paymentReconciledAt:1,paymentReconciliationNote:1}}]}}];
}
export async function ownerRevenue(hotelId,q){
 const p=revenueQuery(q);
 const [result,snapshot]=await Promise.all([Booking.aggregate(revenuePipeline(hotelId,p)).allowDiskUse(true),Booking.aggregate([{$match:{hotelId}},{$group:{_id:null,unpaidValue:sumIf(and(eq('$paymentStatus','UNPAID'),{$in:['$status',['PENDING','PENDING_PAYMENT','CONFIRMED','CHECKED_IN']]}),'$totalAmount'),unpaidCount:sumIf(and(eq('$paymentStatus','UNPAID'),{$in:['$status',['PENDING','PENDING_PAYMENT','CONFIRMED','CHECKED_IN']]}),1),reviewCount:sumIf(pendingReview,1)}}])]);
 const a=result[0]||{},s=a.summary?.[0]||{},prev=a.previous?.[0]?.collected||0;
 const dailyMap=new Map((a.daily||[]).map(d=>[d._id,d]));
 const daily=Array.from({length:p.length},(_,i)=>{const date=shift(p.from,i);return {date,collected:0,completed:0,noShow:0,cancelled:0,...dailyMap.get(date)};});
 return {from:p.from,to:p.to,prevFrom:p.prevFrom,prevTo:p.prevTo,timezone:TZ,summary:{collected:0,successfulCount:0,completed:0,noShow:0,cancelled:0,open:0,pendingAmount:0,failedAmount:0,refundedAmount:0,mockCount:0,undatedAmount:0,count:0,...s,previousCollected:prev,changePercent:prev>0?((s.collected||0)-prev)/prev*100:null},snapshot:{unpaidValue:0,unpaidCount:0,reviewCount:0,...snapshot[0]},daily,methods:a.methods||[],states:a.states||[],rows:a.rows||[],count:a.count?.[0]?.total||0,page:p.page,size:p.size};
}
