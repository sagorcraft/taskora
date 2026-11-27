const express = require("express");
const {
  register,
  verifyEmail,
  resendOtp,
  login,
  getMe,
  logout,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
} = require("../controllers/authControllers");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Registration Api
router.post("/registration", register);

// Email OTP Verification API
router.post("/verify-email", verifyEmail);

// Resend OTP
router.post("/resend-otp", resendOtp);

// Login routes
router.post("/login", login);

// Get Current User Profile
router.get("/me", authMiddleware, getMe);

// Logout API
router.post("/logout", authMiddleware, logout);

// Forgot Password API
router.post("/forgot-password", forgotPassword);

// Verify Password Reset OTP
router.post("/verify-reset-otp", verifyResetOtp);

// Reset Password API
router.post("/reset-password", resetPassword);

module.exports = router;
