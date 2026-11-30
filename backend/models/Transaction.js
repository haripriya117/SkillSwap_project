const mongoose=require('mongoose');
const transactionSchema=new mongoose.Schema({user:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},session:{type:mongoose.Schema.Types.ObjectId,ref:'Session',default:null},kind:{type:String,enum:['earned','spent','refunded'],required:true},amount:{type:Number,required:true},description:{type:String,required:true},balanceAfter:{type:Number,required:true}},{timestamps:true});
module.exports=mongoose.models.Transaction||mongoose.model('Transaction',transactionSchema);
