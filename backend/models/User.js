const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  course: { type: String, default: '' },
  year: { type: String, default: '1st year' },
  bio: { type: String, default: '' },
  teachSkills: { type: [String], default: [] },
  learnSkills: { type: [String], default: [] },
  availability: { type: String, default: 'Flexible' },
  credits: { type: Number, default: 120, min: 0 },
  roles: { type: [String], enum: ['mentor', 'learner'], default: ['mentor', 'learner'] },
  role: { type: String, enum: ['mentor', 'learner'], default: 'learner' },
  rating: { type: Number, default: 5 },
  sessionsTaught: { type: Number, default: 0 },
  resetTokenHash: String,
  resetTokenExpires: Date
}, { timestamps: true });

userSchema.pre('validate', function(next) {
  if (!this.roles || this.roles.length === 0) this.roles = ['mentor', 'learner'];
  if (this.role && !this.roles.includes(this.role)) this.roles.push(this.role);
  next();
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
