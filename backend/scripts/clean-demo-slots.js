require('dotenv').config();
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Slot = require('../models/Slot');

const demoEmails = [
  'priya.demo@skillswap.local', 'rahul.demo@skillswap.local',
  'maya.demo@skillswap.local', 'arjun.demo@skillswap.local',
  'sana.demo@skillswap.local', 'dev.demo@skillswap.local',
  'aditi.demo@skillswap.local', 'karan.demo@skillswap.local',
  'neha.demo@skillswap.local', 'ishaan.demo@skillswap.local',
  'zoya.demo@skillswap.local', 'vikram.demo@skillswap.local'
];

(async () => {
  await connectDB();
  const users = await User.find({ email: { $in: demoEmails } }).select('_id');
  const ids = users.map(user => user._id);
  const result = await Slot.deleteMany({ mentor: { $in: ids }, topic: 'Peer learning' });
  console.log(`Removed ${result.deletedCount} old automatically seeded demo slots.`);
  console.log('Real user-created slots were not touched.');
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
