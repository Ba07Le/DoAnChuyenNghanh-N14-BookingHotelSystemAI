import Booking from '../models/Booking.js';
import Inventory from '../models/Inventory.js';
import Review from '../models/Review.js';
import Room from '../models/Room.js';
import AIInsight from '../models/AIInsight.js';
import { ownerRevenue, revenueQuery } from './ownerRevenue.service.js';
import { operationFilters } from './ownerBooking.service.js';
import { dateOnly } from '../utils/booking.js';
import { httpError } from '../utils/httpError.js';
import { openai } from './embedding.js';

const keys = ['cleanliness','amenities','service','comfort','location','value'];
const names = ['Vệ sinh','Tiện nghi','Nhân viên & dịch vụ','Sự thoải mái','Vị trí','Đáng giá tiền'];
const sum = (rows,k) => rows.reduce((a,r)=>a+Number(r[k]||0),0);
const round = n => Math.round(n*100)/100;
const shift = (s,n) => new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const instant = s => new Date(s+'T00:00:00+07:00');
const money = n => Number(n).toLocaleString('vi-VN')+' đ';
export function summarizeInventory(rows, days) {
  const total=sum(rows,'total'), blocked=sum(rows,'blocked'), held=sum(rows,'held');
  const sellable=total-blocked, invalid=sum(rows,'invalid');
  return { totalRoomNights:total, blockedRoomNights:blocked, heldRoomNights:held, sellableRoomNights:sellable, recordedDays:rows.length, requestedDays:days, invalidRows:invalid, heldRate:invalid===0&&sellable>0?round(held/sellable*100):null };
}
export async function insightSnapshot(hotelId, query={}) {
  const p=revenueQuery({from:query.from,to:query.to});
  if(p.length>90) throw httpError(400,'Chọn tối đa 90 ngày để phân tích.');
  const createdAt={$gte:instant(p.from),$lt:instant(shift(p.to,1))};
  // Inventory uses the same local-midnight convention as booking and owner routes.
  const date={$gte:dateOnly(p.from),$lt:dateOnly(shift(p.to,1))};
  const base={hotelId};
  const today=dateOnly(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date()));
  const rev=operationFilters(today);
  const reviewGroup={_id:null,count:{$sum:1},average:{$avg:'$rating'},positive:{$sum:{$cond:[{$gte:['$rating',4]},1,0]}},unanswered:{$sum:{$cond:[{$eq:[{$ifNull:['$hotelResponse.content','']},'']},1,0]}}};
  for(const k of keys){const value='$criteria.'+k;const valid={$and:[{$isNumber:value},{$gte:[value,1]},{$lte:[value,5]}]};reviewGroup[k]={$avg:{$cond:[valid,value,null]}};reviewGroup[k+'Count']={$sum:{$cond:[valid,1,0]}};}
  const [revenue,bookings,inventory,reviews,physical,overdue,staying]=await Promise.all([
    ownerRevenue(hotelId,{from:p.from,to:p.to,size:10}),
    Booking.aggregate([{$match:{...base,createdAt}},{$group:{_id:'$status',count:{$sum:1},value:{$sum:'$totalAmount'}}}]),
    Inventory.aggregate([{$match:{...base,date}},{$project:{date:1,total:'$totalRooms',blocked:{$ifNull:['$blockedRooms',0]},available:'$availableRooms'}},{$set:{held:{$subtract:[{$subtract:['$total','$blocked']},'$available']}}},{$group:{_id:{$dateToString:{date:'$date',format:'%Y-%m-%d',timezone:'Asia/Ho_Chi_Minh'}},total:{$sum:'$total'},blocked:{$sum:'$blocked'},held:{$sum:'$held'},invalid:{$sum:{$cond:[{$or:[{$lt:['$held',0]},{$lt:['$available',0]},{$lt:['$blocked',0]}]},1,0]}}}}]),
    Review.aggregate([{$match:{...base,createdAt,status:'PUBLISHED'}},{$group:reviewGroup}]),
    Room.aggregate([{$match:base},{$group:{_id:'$status',count:{$sum:1}}}]),
    Booking.countDocuments({...base,...rev.overdue}),Booking.countDocuments({...base,status:'CHECKED_IN'})
  ]);
  const r=reviews[0]||{}, total=sum(bookings,'count');
  const status=Object.fromEntries(bookings.map(b=>[b._id,b.count]));
  const {collected,successfulCount,completed,open,noShow,cancelled,previousCollected,changePercent,undatedAmount,refundedAmount,mockCount}=revenue.summary;
  return {from:p.from,to:p.to,timezone:'Asia/Ho_Chi_Minh',generatedAt:new Date(),
    revenue:{collected,successfulCount,completed,open,noShow,cancelled,previousCollected,changePercent,undatedAmount,refundedAmount,mockCount,prevFrom:revenue.prevFrom,prevTo:revenue.prevTo},
    bookings:{total,status,cancelRate:total?round((status.CANCELLED||0)/total*100):null,noShowRate:total?round((status.NO_SHOW||0)/total*100):null,averageBookingValue:total?round(sum(bookings,'value')/total):null},
    inventory:summarizeInventory(inventory,p.length),
    reviews:{count:r.count||0,average:r.average==null?null:round(r.average),positive:r.count?round(r.positive/r.count*100):null,unanswered:r.unanswered||0,criteria:keys.map((k,i)=>({key:k,label:names[i],average:r[k]==null?null:round(r[k]),count:r[k+'Count']||0}))},
    current:{...revenue.snapshot,overdue,staying,physicalRooms:sum(physical,'count'),physicalStatus:Object.fromEntries(physical.map(x=>[x._id,x.count]))},
    limitations:['Tiền thu theo giao dịch thành công có ngày thanh toán, không tính MOCK; không phải lợi nhuận hay doanh thu kế toán.', 'Booking theo ngày tạo và trạng thái hiện tại; không phải số lượt khách thực tế trong kỳ.', 'Tỷ lệ giữ phòng = phòng-đêm đã giữ / phòng-đêm có thể bán (tổng trừ khóa), chỉ trên Inventory hiện còn dữ liệu; không phải tỷ lệ lấp đầy thực tế.', 'Điểm đánh giá theo ngày tạo, chỉ tính đánh giá công khai; chỉ số vận hành hiện tại không giới hạn kỳ báo cáo.']};
}
export function localAnalysis(s, focus='all') {
  const rec=[];
  if(['all','revenue'].includes(focus)){
    if(s.current.reviewCount)rec.push('Kiểm tra '+s.current.reviewCount+' đơn cần đối soát tiền trong Đặt phòng.');
    if(s.current.unpaidCount)rec.push('Theo dõi '+s.current.unpaidCount+' đơn chưa thanh toán; chỉ xác nhận tiền mặt khi đã thực nhận.');
    if(!s.revenue.successfulCount)rec.push('Chưa có giao dịch thành công trong kỳ; kiểm tra kỳ báo cáo và dữ liệu thanh toán trước khi đánh giá tăng trưởng.');
    if(s.revenue.changePercent!=null&&s.revenue.changePercent<0)rec.push('Tiền thu thấp hơn kỳ trước; kiểm tra cơ cấu giao dịch và thời điểm thu tiền trước khi điều chỉnh giá.');
  }
  if(['all','operations'].includes(focus)){
    if(s.current.overdue)rec.push('Xác minh '+s.current.overdue+' đơn quá hạn; xử lý Check-out, No-show hoặc đối soát lưu trú theo thực tế.');
    if(s.inventory.recordedDays<s.inventory.requestedDays||s.inventory.heldRate==null)rec.push('Kiểm tra độ phủ và tính nhất quán của Inventory; chưa đủ cơ sở kết luận về công suất thực tế.');
    if(s.bookings.status.CANCELLED)rec.push('Rà soát nguyên nhân hủy của '+s.bookings.status.CANCELLED+' đơn tạo trong kỳ.');
  }
  if(['all','reviews'].includes(focus)){
    if(s.reviews.unanswered)rec.push('Ưu tiên phản hồi '+s.reviews.unanswered+' đánh giá chưa trả lời trong kỳ.');
    const low=s.reviews.criteria.filter(x=>x.count>0).sort((a,b)=>a.average-b.average)[0];
    if(low&&low.average<4)rec.push('Xem xét tiêu chí '+low.label+' ('+low.average+'/5 từ '+low.count+' đánh giá), đọc nhận xét thực tế trước khi quyết định.');
    if(!s.reviews.count)rec.push('Chưa có đánh giá công khai trong kỳ; không suy diễn mức độ hài lòng.');
  }
  if(!rec.length)rec.push('Tiếp tục theo dõi dữ liệu và kiểm tra lại ở kỳ báo cáo tiếp theo; chưa có đủ tín hiệu để đề xuất thay đổi lớn.');
  return {insight:`Trong kỳ ${s.from} – ${s.to}, tiền thu ghi nhận ${money(s.revenue.collected)} từ ${s.revenue.successfulCount} giao dịch; ${s.bookings.total} đơn được tạo. ${s.reviews.count?`Điểm tổng thể ${s.reviews.average}/5 từ ${s.reviews.count} đánh giá công khai.`:'Chưa có đánh giá công khai trong kỳ.'} Tỷ lệ giữ phòng trên dữ liệu Inventory ${s.inventory.heldRate==null?'chưa xác định':s.inventory.heldRate+'%'} (${s.inventory.recordedDays}/${s.inventory.requestedDays} ngày có bản ghi), không phải công suất thực tế.`,recommendations:rec.slice(0,8)};
}
export async function createOwnerInsight(hotelId, body={}) {
  const focus=body.focus||'all', mode=body.mode||'ai';
  if(!['all','revenue','operations','reviews'].includes(focus)||!['ai','rules'].includes(mode)) throw httpError(400,'Chế độ phân tích không hợp lệ.');
  const snapshot=await insightSnapshot(hotelId,body);
  let result, source='RULES';
  if(mode==='ai'){
    if(!process.env.OPENAI_API_KEY)throw httpError(503,'Chưa cấu hình OPENAI_API_KEY. Có thể dùng phân tích theo dữ liệu.');
    try {
      const response=await openai.chat.completions.create({model:process.env.OPENAI_CHAT_MODEL||'gpt-4o-mini',messages:[{role:'system',content:'Bạn là trợ lý phân tích khách sạn. Chỉ dùng số liệu tổng hợp trong JSON, không suy đoán nguyên nhân hoặc bịa số liệu. Viết tiếng Việt ngắn gọn. Phân biệt phòng-đêm với phòng vật lý, tỷ lệ giữ với lấp đầy thực tế, tiền thu với lợi nhuận, chỉ số trong kỳ với ảnh chụp hiện tại. Nếu mẫu nhỏ hoặc thiếu dữ liệu hãy nêu rõ. Không đề nghị tự động đổi giá, hủy đơn hoặc hoàn tiền. Trả JSON {"insight":"...","recommendations":["..."]}, tối đa 5 khuyến nghị có thể thực hiện.'},{role:'user',content:JSON.stringify({focus,snapshot})}],response_format:{type:'json_object'},temperature:0.2,max_tokens:1200},{timeout:45000,maxRetries:0});
      result=JSON.parse(response.choices[0].message.content);
      if(typeof result.insight!=='string'||!result.insight.trim()||!Array.isArray(result.recommendations)||result.recommendations.some(x=>typeof x!=='string'))throw new Error('Invalid response');
      source='AI';
    }catch{throw httpError(502,'Không tạo được phân tích AI. Thử lại hoặc chọn phân tích theo dữ liệu; không có báo cáo AI giả được lưu.');}
  }else result=localAnalysis(snapshot,focus);
  return AIInsight.create({hotelId,period:`${snapshot.from} – ${snapshot.to}`,focus,source,snapshot,metricVersion:2,occupancyRate:null,revenue:snapshot.revenue.collected,averageBookingValue:snapshot.bookings.averageBookingValue||0,insight:result.insight.trim().slice(0,6000),recommendations:result.recommendations.slice(0,8).map(x=>x.trim().slice(0,1000)).filter(Boolean)});
}
