import Review from '../models/Review.js';
import { getRatingSummary } from './review.service.js';
const positive = (v,d) => Math.max(1, Math.min(1000000, parseInt(v,10)||d));
export async function ownerReviews(hotelId, query={}) {
  const base={hotelId,status:'PUBLISHED'};
  const filter={...base};
  const page=positive(query.page,1), size=Math.min(50,positive(query.size,10));
  if (/^[1-5]$/.test(String(query.rating))) filter.rating=Number(query.rating);
  if(query.rating==='positive') filter.rating={$in:[4,5]};
  if(query.reply==='pending') filter['hotelResponse.content']={$in:[null,'']};
  if(query.reply==='answered') filter['hotelResponse.content']={$exists:true,$nin:[null,'']};
  const search=String(query.search||'').trim().slice(0,100);
  if(search){const pattern=search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');filter.$or=['title','comment','hotelResponse.content'].map(k=>({[k]:{$regex:pattern,$options:'i'}}));}
  const sort=query.sort==='low'?{rating:1,createdAt:-1,_id:-1}:query.sort==='high'?{rating:-1,createdAt:-1,_id:-1}:{createdAt:-1,_id:-1};
  const [summary,pending,total,items,trend]=await Promise.all([
    getRatingSummary(hotelId),Review.countDocuments({...base,'hotelResponse.content':{$in:[null,'']}}),Review.countDocuments(filter),
    Review.find(filter).sort(sort).skip((page-1)*size).limit(size).populate('userId','fullName').populate({path:'bookingId',match:{hotelId},select:'bookingCode checkIn checkOut checkedInAt checkedOutAt reconciledAt assignedRooms roomTypeId status',populate:{path:'roomTypeId',select:'name'}}).lean(),
    Review.aggregate([{$match:base},{$group:{_id:{$dateToString:{format:'%Y-%m',date:'$createdAt',timezone:'Asia/Ho_Chi_Minh'}},average:{$avg:'$rating'},count:{$sum:1}}},{$sort:{_id:-1}},{$limit:6},{$sort:{_id:1}}])
  ]);
  return {summary,pending,total,page,size,items,trend};
}
