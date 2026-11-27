const mongoose = require("mongoose");
const { Schema } = mongoose;

// User Schema

const userSchema = new Schema(
  {
    // FullName
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    // Email
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // Password
    password: {
      type: String,
      required: true,
    },

    //Email verification status
    isVerified: {
      type: Boolean,
      default: false,
    },

    // OTP Resend Count
    otpResendCount: {
      type: Number,
      default: 0,
    },

    // OTP Resend Window Start
    otpResendWindowStart: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

//  Create User Model

const User = mongoose.model("User", userSchema);

module.exports = User;
