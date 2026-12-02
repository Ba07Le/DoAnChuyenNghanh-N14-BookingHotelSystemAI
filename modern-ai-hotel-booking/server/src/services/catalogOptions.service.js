import mongoose from 'mongoose';
import Amenity from '../models/Amenity.js';
import Hotel from '../models/Hotel.js';
import RoomType from '../models/RoomType.js';
import BedType from '../models/BedType.js';
import { httpError } from '../utils/httpError.js';
export const categories = ['BASIC','ROOM','HOTEL','FOOD','WELLNESS','OTHER'];
export const normalizeCatalog = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]/g,'');
const preferred = {wifimienphi:'wifi',hoboi:'swimming-pool',buasang:'breakfast',phonggym:'gym',baidoxe:'parking',dieuhoa:'air-conditioning',bontam:'bathtub',smarttv:'smart-tv'};
export function groupAmenityOptions(rows) {
  const groups = new Map();
  for (const a of rows) { const key=normalizeCatalog(a.name)||String(a._id); if(!groups.has(key))groups.set(key,[]); groups.get(key).push(a); }
  return [...groups.entries()].map(([key,entries])=>{
    const sorted=[...entries].sort((a,b)=>Number(b.slug===preferred[key])-Number(a.slug===preferred[key])||Number(Boolean(a.ownerId))-Number(Boolean(b.ownerId))||String(a.slug).localeCompare(String(b.slug))||String(a._id).localeCompare(String(b._id)));
    const a=sorted[0];return {value:a.slug,label:key==='wifimienphi'?'Wi-Fi miễn phí':a.name,category:categories.includes(a.category)?a.category:'OTHER',icon:a.icon,aliases:sorted.map(x=>x.slug)};
  }).sort((a,b)=>a.label.localeCompare(b.label,'vi'));
}
export function dedupeAmenityDocuments(rows=[]) {
  return groupAmenityOptions(rows.filter(Boolean)).map(o=>({...rows.find(a=>a?.slug===o.value),name:o.label}));
}
export function groupBedOptions(values){
  const groups=new Map();for(const value of values){if(typeof value!=='string'||!value.trim())continue;const key=normalizeCatalog(value);if(!key)continue;if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(value);}
  return [...groups.values()].map(set=>{const aliases=[...set].sort((a,b)=>a.localeCompare(b,'vi')||a.localeCompare(b));return {value:aliases[0],label:aliases[0],aliases};}).sort((a,b)=>a.label.localeCompare(b.label,'vi'));
}
export const visibleAmenities = ownerId => ({archived:{$ne:true},$or:[{ownerId:null},{ownerId}]});
export async function catalogTransaction(fn){
  const session=await mongoose.startSession();
  try { let result; await session.withTransaction(async()=>{result=await fn(session);}); return result; } finally { await session.endSession(); }
}
export async function validateAmenityIds(ids,ownerId,{session=null}={}) {
  if(!Array.isArray(ids)||ids.length>100||ids.some(id=>!mongoose.isValidObjectId(id)))throw httpError(400,'Tiện nghi không hợp lệ.');
  const unique=[...new Set(ids.map(String))];
  const query={_id:{$in:unique},archived:{$ne:true},$or:[{ownerId:null},{ownerId}]};
  if(await Amenity.countDocuments(query).session(session)!==unique.length)throw httpError(400,'Tiện nghi không tồn tại, đã ngừng sử dụng hoặc không thuộc quyền quản lý.');
  // Serialize custom amenity assignment against archiving; no hard-deletion of legacy IDs.
  if(session && unique.length) await Amenity.updateMany({_id:{$in:unique},ownerId,archived:{$ne:true}},{$inc:{catalogRevision:1}},{session});
  return unique;
}
const fail=(message,status=400)=>{throw httpError(status,message);};
function cleanName(value){if(typeof value!=='string')fail('Tên không hợp lệ.');const name=value.trim().replace(/\s+/g,' ');if(!name||name.length>100||!normalizeCatalog(name)||/[\u0000-\u001f,]/.test(name))fail('Tên từ 1–100 ký tự, không chứa dấu phẩy hoặc ký tự điều khiển.');return name;}
export const validateBedName=cleanName;
export async function saveAmenity(ownerId,id,body){
  const name=cleanName(body.name),category=body.category;if(!categories.includes(category))fail('Nhóm tiện nghi không hợp lệ.');
  const key=normalizeCatalog(name);const existing=await Amenity.find(visibleAmenities(ownerId)).select('name ownerId slug').lean();
  if(existing.some(a=>String(a._id)!==String(id)&&normalizeCatalog(a.name)===key))fail('Tiện nghi này đã có trong danh mục.',409);
  if(id){const a=await Amenity.findOne({_id:id,ownerId,archived:{$ne:true}});if(!a)fail('Chỉ được sửa tiện nghi riêng của bạn.',404);a.name=name;a.category=category;a.catalogKey=key;await a.save();return a;}
  const old=await Amenity.findOne({ownerId,catalogKey:key,archived:true});if(old){old.name=name;old.category=category;old.archived=false;await old.save();return old;}
  const _id=new mongoose.Types.ObjectId();return Amenity.create({_id,name,category,slug:`owner-${_id}`,ownerId,catalogKey:key});
}
export async function archiveAmenity(ownerId,id,session){
  const a=await Amenity.findOneAndUpdate({_id:id,ownerId,archived:{$ne:true}},{$inc:{catalogRevision:1}},{new:true,session});if(!a)fail('Chỉ được xóa tiện nghi riêng của bạn.',404);
  if(await Hotel.exists({amenities:a._id}).session(session)||await RoomType.exists({amenities:a._id}).session(session))fail('Tiện nghi đang được sử dụng. Hãy bỏ chọn và lưu ở các hồ sơ trước.',409);
  a.archived=true;await a.save({session});return {archived:true};
}
export async function publicCatalog(){
  const hotels=await Hotel.find({status:'APPROVED'}).select('_id amenities').lean();
  const rooms=await RoomType.find({hotelId:{$in:hotels.map(h=>h._id)},status:'ACTIVE'}).select('amenities bedType').lean();
  const refs=[...hotels.flatMap(h=>h.amenities||[]),...rooms.flatMap(r=>r.amenities||[])];
  const amenities=await Amenity.find({archived:{$ne:true},$or:[{ownerId:null},{_id:{$in:refs}}]}).lean();
  // Retain shared legacy aliases for a used group, but do not advertise unused options.
  const usedIds=new Set(refs.map(String));
  const usedKeys=new Set(amenities.filter(a=>usedIds.has(String(a._id))).map(a=>normalizeCatalog(a.name)||String(a._id)));
  return {amenities:groupAmenityOptions(amenities.filter(a=>usedKeys.has(normalizeCatalog(a.name)||String(a._id)))),bedTypes:groupBedOptions(rooms.map(r=>r.bedType)).map(b=>({...b,value:normalizeCatalog(b.value)}))};
}
export async function ownerBeds(ownerId,session=null){
  const hotels=await Hotel.find({ownerId}).select('_id').session(session).lean();
  const rooms=await RoomType.find({hotelId:{$in:hotels.map(h=>h._id)}}).select('bedType hotelId').session(session).lean();
  const saved=await BedType.find({ownerId}).session(session).lean();
  const options=groupBedOptions([...saved.map(r=>r.name),...rooms.map(r=>r.bedType)]);
  return options.map(o=>{const key=normalizeCatalog(o.value);const entry=saved.find(r=>r.key===key);return {...o,key,label:entry?.name||o.label,value:entry?.name||o.value,used:rooms.filter(r=>normalizeCatalog(r.bedType)===key).length};});
}
export async function saveBed(ownerId,oldKey,body,session){
  const name=cleanName(body.name),key=normalizeCatalog(name),list=await ownerBeds(ownerId,session);
  const old=oldKey?list.find(x=>x.key===oldKey):null;
  if(oldKey&&!old)fail('Không tìm thấy loại giường.',404);
  if(list.some(x=>x.key===key&&x.key!==oldKey))fail('Loại giường này đã có.',409);
  if(old){const hotels=await Hotel.find({ownerId}).select('_id').session(session).lean();await RoomType.updateMany({hotelId:{$in:hotels.map(h=>h._id)},bedType:{$in:old.aliases}},{$set:{bedType:name}},{session,runValidators:true});if(oldKey!==key)await BedType.deleteOne({ownerId,key:oldKey},{session});}
  await BedType.findOneAndUpdate({ownerId,key},{$set:{name}},{upsert:true,new:true,session,runValidators:true});return {name};
}
export async function deleteBed(ownerId,key,session){const entry=(await ownerBeds(ownerId,session)).find(x=>x.key===key);if(!entry)fail('Không tìm thấy loại giường.',404);if(entry.used)fail('Loại giường đang được sử dụng. Hãy đổi loại giường tại các loại phòng liên quan trước.',409);await BedType.deleteOne({ownerId,key},{session});return {deleted:true};}
