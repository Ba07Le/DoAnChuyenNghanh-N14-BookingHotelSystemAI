import mongoose from 'mongoose';
import Destination from '../models/Destination.js';
import Hotel from '../models/Hotel.js';
import { auditCtx, logAudit } from '../services/audit.service.js';
import { catalogTransaction } from '../services/catalogOptions.service.js';

const slugify = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fields = ['name','slug','region','country','shortDescription','description','highlights','activities','cuisine','travelTips','bestTime','featured','status','sortOrder','image','gallery'];
const cleanText = (v, max = 10000) => String(v ?? '').trim().slice(0, max);
const validUrl = value => { try { return typeof value === 'string' && ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; } };
const invalid = text => { const error = new Error(text); error.name = 'ValidationError'; throw error; };
const cleanUrls = values => {
  if (!Array.isArray(values) || values.length > 12 || values.some(x => !validUrl(x))) invalid('Thư viện ảnh phải có tối đa 12 URL HTTP/HTTPS hợp lệ.');
  return [...new Set(values.map(x => x.trim()))];
};
function payload(body = {}) {
  const out = {};
  for (const key of fields) if (Object.prototype.hasOwnProperty.call(body, key)) out[key] = body[key];
  for (const key of ['name','slug','region','country','shortDescription','description','highlights','activities','cuisine','travelTips','bestTime']) if (key in out) out[key] = cleanText(out[key], key === 'description' ? 10000 : 2000);
  if ('slug' in out) out.slug = slugify(out.slug);
  if ('gallery' in out) out.gallery = cleanUrls(out.gallery);
  if ('image' in out) {
    if (!out.image || typeof out.image.url !== 'string' || (out.image.url.trim() && !validUrl(out.image.url.trim()))) invalid('URL ảnh bìa không hợp lệ.');
    out.image = { url: out.image.url.trim(), publicId: '' };
  }
  if ('featured' in out) out.featured = out.featured === true;
  if ('sortOrder' in out) { if (!Number.isSafeInteger(Number(out.sortOrder))) invalid('Thứ tự hiển thị phải là số nguyên.'); out.sortOrder = Number(out.sortOrder); }
  if ('status' in out && !['ACTIVE','INACTIVE'].includes(out.status)) invalid('Trạng thái điểm đến không hợp lệ.');
  return out;
}
const message = (res, code, msg) => res.status(code).json({success:false,message:msg});
const wrap = fn => async (req,res,next) => { try { await fn(req,res); } catch(err) { if(err?.code === 11000) return message(res,409,'Slug điểm đến đã tồn tại.'); if(err?.name === 'ValidationError' || err?.name === 'CastError') return message(res,400,err.message); next(err); }};
export async function withCounts(items, admin = false) {
  const ids = items.map(d => d._id);
  if (!ids.length) return [];
  const counts = await Hotel.aggregate([{$match:{destinationId:{$in:ids}}},{$group:{_id:'$destinationId',count:{$sum:{$cond:[{$eq:['$status','APPROVED']},1,0]}},total:{$sum:1}}}]);
  const map = new Map(counts.map(c=>[String(c._id),c]));
  return items.map(d=>({...d,hotelCount:map.get(String(d._id))?.count || 0,...(admin?{linkedHotelCount:map.get(String(d._id))?.total || 0}:{})}));
}
export const list = wrap(async(req,res)=>{
  res.set("Cache-Control", "no-store");
  const filter = {status:'ACTIVE'};
  if(req.query.region) filter.region = req.query.region;
  const items = await Destination.find(filter).sort({featured:-1,sortOrder:1,name:1}).lean();
  res.json({success:true,data:await withCounts(items)});
});
export const detail = wrap(async(req,res)=>{
  res.set('Cache-Control','no-store');
  const item = await Destination.findOne({slug:req.params.slug,status:'ACTIVE'}).lean();
  if(!item) return message(res,404,'Điểm đến không tồn tại hoặc đang ẩn.');
  res.json({success:true,data:(await withCounts([item]))[0]});
});
export const adminList = wrap(async(req,res)=>{
  res.set("Cache-Control", "no-store");
  const items = await Destination.find({}).sort({sortOrder:1,name:1}).lean();
  res.json({success:true,data:await withCounts(items,true)});
});
export const create = wrap(async(req,res)=>{
  const data = payload(req.body);
  if(!data.name) return message(res,400,'Vui lòng nhập tên điểm đến.');
  data.slug = slugify(data.slug || data.name);
  if(!data.slug) return message(res,400,'Slug không hợp lệ.');
  const item = await Destination.create(data);
  await logAudit(auditCtx(req),{action:'DESTINATION_CREATED',entity:'Destination',entityId:item._id,metadata:{name:item.name,after:item.status}});
  res.status(201).json({success:true,data:item});
});
export const update = wrap(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id)) return message(res,400,'ID không hợp lệ.');
  const data = payload(req.body);
  if('name' in data && !data.name) return message(res,400,'Tên không được trống.');
  if('slug' in data && !data.slug) return message(res,400,'Slug không hợp lệ.');
  const before = await Destination.findById(req.params.id).lean();
  if(!before) return message(res,404,'Không tìm thấy điểm đến.');
  if('slug' in data && data.slug !== before.slug) return message(res,409,'Không đổi slug đã tạo để giữ liên kết công khai.');
  if(req.body?.expectedUpdatedAt && new Date(req.body.expectedUpdatedAt).getTime() !== new Date(before.updatedAt).getTime()) return message(res,409,'Hồ sơ đã thay đổi. Hãy làm mới trước khi chỉnh sửa.');
  if(data.image?.url === before.image?.url && data.image) data.image.publicId = before.image.publicId || '';
  const item = await Destination.findOneAndUpdate({_id:before._id,updatedAt:before.updatedAt},{$set:data},{new:true,runValidators:true});
  if(!item) return message(res,409,'Dữ liệu vừa thay đổi. Hãy làm mới và thử lại.');
  await logAudit(auditCtx(req),{action:before.status !== item.status ? (item.status==='ACTIVE'?'DESTINATION_ACTIVATED':'DESTINATION_HIDDEN'):'DESTINATION_UPDATED',entity:'Destination',entityId:item._id,metadata:{name:item.name,before:before.status,after:item.status,fields:Object.keys(data)}});
  res.json({success:true,data:item});
});
export const remove = wrap(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id)) return message(res,400,'ID không hợp lệ.');
  const result = await catalogTransaction(async session => {
    const item = await Destination.findById(req.params.id).session(session);
    if(!item) return {code:404,text:'Không tìm thấy điểm đến.'};
    if(item.status !== 'INACTIVE') return {code:409,text:'Hãy ẩn điểm đến trước khi xóa.'};
    await Destination.updateOne({_id:item._id},{$inc:{linkRevision:1}},{session,timestamps:false});
    const linked = await Hotel.countDocuments({destinationId:item._id}).session(session);
    if(linked) return {code:409,text:`Điểm đến có ${linked} khách sạn liên kết. Không thể xóa.`};
    await Destination.deleteOne({_id:item._id},{session});
    return {item};
  });
  if(result.code) return message(res,result.code,result.text);
  await logAudit(auditCtx(req),{action:'DESTINATION_DELETED',entity:'Destination',entityId:result.item._id,metadata:{name:result.item.name}});
  res.json({success:true,message:'Đã xóa điểm đến.'});
});
