const mongoose=require('mongoose');
const projectSchema=new mongoose.Schema({title:{type:String,required:true},description:{type:String,required:true},skills:{type:[String],default:[]},category:{type:String,default:'Community project'},owner:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},members:[{type:mongoose.Schema.Types.ObjectId,ref:'User'}],capacity:{type:Number,default:4}},{timestamps:true});
module.exports=mongoose.models.Project||mongoose.model('Project',projectSchema);
