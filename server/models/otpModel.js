const mongoose = require("mongoose");
const { Schema } = mongoose;

const otpSchema = new Schema(
  {
    // user reference
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    //hashed OTP
    otpHash: {
      type: String,
      required: true,
    },

    // OTP purpose
    purpose: {
      type: String,
      enum: ["registration", "password-reset"],
      required: true,
    },

    // otp experiay date
    expiresAt: {
      type: Date,
      required: true,
    },

    //wrong otp attemps
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  },
);
// Automatically Delete Expired OTP Documents

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// One OTP Document Per User And Purpose

otpSchema.index({ userId: 1, purpose: 1 }, { unique: true });

// Create OTP Model
const OTP = mongoose.model("OTP", otpSchema);

module.exports = OTP;
