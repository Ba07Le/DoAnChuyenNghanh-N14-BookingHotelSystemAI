import mongoose from 'mongoose';
const schema=new mongoose.Schema({ownerId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},name:{type:String,required:true,trim:true,maxlength:100},key:{type:String,required:true}},{timestamps:true,collection:'bed_types'});
schema.index({ownerId:1,key:1},{unique:true});
export default mongoose.model('BedType',schema);
