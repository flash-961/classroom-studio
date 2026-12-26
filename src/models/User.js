'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['student', 'teacher', 'admin'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'student', index: true },
    avatarColor: { type: String, default: '#338F83' },
    avatarUpload: { type: mongoose.Schema.Types.ObjectId, ref: 'Upload' }, // optional profile photo
    active: { type: Boolean, default: true },
    // Lightweight profile fields
    school: { type: String, default: '', trim: true },
    bio: { type: String, default: '', maxlength: 500 },
    lastLoginAt: { type: Date },
    tokenVersion: { type: Number, default: 0 }, // bumped to sign every session out
    // Auth linkage: Google-created accounts have no user-set password until they
    // create one via "Forgot password" / change-password.
    googleLinked: { type: Boolean, default: false },
    hasLocalPassword: { type: Boolean, default: true },
    // Demo/seed marker so we never wipe real users.
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.methods.verifyPassword = function verifyPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.statics.hashPassword = function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
};

// Never leak the password hash.
userSchema.methods.toPublic = function toPublic() {
  const o = this.toObject();
  delete o.passwordHash;
  return o;
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
