const mongoose = require('mongoose');
async function connectDB() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing. Add your MongoDB Atlas connection string to backend/.env');
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.collection('users').updateMany({$or:[{role:'student'},{role:{$exists:false}}]},[{$set:{role:{$cond:[{$gt:[{$size:{$ifNull:['$teachSkills',[]]}},0]},'mentor','learner']}}}]);
  await mongoose.connection.collection('sessions').updateMany({status:'booked'},{$set:{status:'accepted'}});
  console.log('MongoDB connected successfully');
}
module.exports = { connectDB };
