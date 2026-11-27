const User = require("../models/userModel");
const OTP = require("../models/otpModel");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const TokenBlacklist = require("../models/tokenBlacklistModel");
const PasswordResetToken = require("../models/passwordResetTokenModel");

const sendOtpEmail = require("../utils/sendOtpEmail");

// Registration Controller

const register = async (req, res) => {
  let newUser;
  try {
    //Frontend theke data grohon
    const { fullName, email, password } = req.body;

    //required field validation

    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    // normalize data

    const normalizeName = fullName.trim();
    const normalizeEmail = email.trim().toLowerCase();

    if (!normalizeName) {
      return res.status(400).json({
        success: false,
        message: "Full name is required",
      });
    }

    //  Existing user check

    const existingUser = await User.findOne({
      email: normalizeEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered",
      });
    }

    // password hash

    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user

    newUser = await User.create({
      fullName: normalizeName,
      email: normalizeEmail,
      password: hashedPassword,
    });

    // genarate 6 digit otp
    const otp = crypto.randomInt(100000, 1000000).toString();

    // otp hash
    const otpHash = await bcrypt.hash(otp, 10);

    //save otp in database
    await OTP.create({
      userId: newUser._id,
      otpHash: otpHash,
      purpose: "registration",
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    //send otp Email
    await sendOtpEmail(normalizeEmail, otp, "registration");

    // success response
    return res.status(201).json({
      success: true,
      message: "Registration successfully. Please verify your email.",
      userId: newUser._id,
      email: newUser.email,
    });
  } catch (error) {
    if (newUser) {
      await OTP.deleteOne({
        userId: newUser._id,
        purpose: "registration",
      });

      await User.deleteOne({
        _id: newUser._id,
      });
    }

    console.log("Registration error", error.message);

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again.",
    });
  }
};

// verify email controller

const verifyEmail = async (req, res) => {
  try {
    // 1. Get Data From Frontend
    const { userId, otp } = req.body;

    // 2. Required Field Validation
    if (!userId || !otp) {
      return res.status(400).json({
        success: false,
        message: "User ID and OTP are required",
      });
    }

    // 3. Validate User ID
    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    // 4. Validate OTP Format
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "OTP must be 6 digits",
      });
    }

    // 5. Find User
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // 6. Check Already Verified
    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "Email already verified",
      });
    }

    // 7. Find Registration OTP
    const otpRecord = await OTP.findOne({
      userId: userId,
      purpose: "registration",
    });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: "OTP not found. Please request a new OTP.",
      });
    }

    // 8. Check OTP Expiry
    if (otpRecord.expiresAt.getTime() <= Date.now()) {
      await OTP.deleteOne({ _id: otpRecord._id });

      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please request a new OTP.",
      });
    }

    // 9. Check Maximum Attempts
    if (otpRecord.attempts >= 5) {
      await OTP.deleteOne({ _id: otpRecord._id });

      return res.status(429).json({
        success: false,
        message: "Too many attempts. Please request a new OTP.",
      });
    }

    // 10. Compare OTP
    const isMatch = await bcrypt.compare(otp, otpRecord.otpHash);

    // 11. Handle Wrong OTP
    if (!isMatch) {
      const updatedOTP = await OTP.findOneAndUpdate(
        { _id: otpRecord._id },
        { $inc: { attempts: 1 } },
        { new: true },
      );

      if (updatedOTP && updatedOTP.attempts >= 5) {
        await OTP.deleteOne({ _id: otpRecord._id });

        return res.status(429).json({
          success: false,
          message: "Too many attempts. Please request a new OTP.",
        });
      }

      return res.status(400).json({
        success: false,
        message: "Invalid OTP",
        remainingAttempts: updatedOTP ? 5 - updatedOTP.attempts : 0,
      });
    }

    // 12. Verify User Email
    user.isVerified = true;
    await user.save();

    // 13. Delete Used OTP
    await OTP.deleteOne({
      _id: otpRecord._id,
    });

    // 14. Success Response
    return res.status(200).json({
      success: true,
      message: "Email verified successfully. You can now login.",
    });
  } catch (error) {
    console.log("Email Verification Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Email verification failed. Please try again.",
    });
  }
};

//resend otp controller
const resendOtp = async (req, res) => {
  try {
    // 1. Get User ID
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    // 2. Validate User ID
    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    // 3. Find User
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // 4. Check Email Verification
    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "Email already verified",
      });
    }

    // 5. Check Resend Time Window
    const now = Date.now();

    const windowStart = user.otpResendWindowStart
      ? user.otpResendWindowStart.getTime()
      : 0;

    const windowExpired = !windowStart || now - windowStart >= 15 * 60 * 1000;

    if (windowExpired) {
      user.otpResendCount = 0;
      user.otpResendWindowStart = new Date(now);
    }

    // 6. Maximum Resend Limit
    if (user.otpResendCount >= 3) {
      return res.status(429).json({
        success: false,
        message: "Resend limit reached. Try again after 15 minutes.",
      });
    }

    // 7. Generate New OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    // 8. Hash New OTP
    const otpHash = await bcrypt.hash(otp, 10);

    // 9. Update Old OTP or Create New OTP
    await OTP.findOneAndUpdate(
      {
        userId: user._id,
        purpose: "registration",
      },
      {
        $set: {
          otpHash: otpHash,
          expiresAt: new Date(now + 5 * 60 * 1000),
          attempts: 0,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      },
    );

    // 10. Update Resend Count
    user.otpResendCount += 1;
    await user.save();

    // 11. Send New OTP Email
    await sendOtpEmail(user.email, otp, "registration");

    // 12. Success Response
    return res.status(200).json({
      success: true,
      message: "A new OTP has been sent to your email.",
      remainingResends: 3 - user.otpResendCount,
    });
  } catch (error) {
    console.log("Resend OTP Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to resend OTP. Please try again.",
    });
  }
};

// Login Controller
const login = async (req, res) => {
  try {
    // Step 1: Get data from request body
    const { email, password, rememberMe } = req.body;

    // Step 2: Check required fields
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    // Step 3: Find user by email
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Step 4: Check email verification
    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email first",
      });
    }

    // Step 5: Compare password
    const isPasswordMatch = await bcrypt.compare(password, user.password);

    if (!isPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Step 6: Set token expiration
    const tokenExpiry = rememberMe ? "30d" : "1d";

    // Step 7: Generate JWT token
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
      expiresIn: tokenExpiry,
    });

    // Step 8: Send response
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Login failed",
      error: error.message,
    });
  }
};

// Get Current Logged-in User
const getMe = async (req, res) => {
  try {
    // Step 1: Get user ID from JWT Middleware
    const userId = req.user.userId;

    // Step 2: Find user from database
    const user = await User.findById(userId).select("-password");

    // Step 3: Check user exists
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Step 4: Send user information
    return res.status(200).json({
      success: true,
      message: "User profile fetched successfully",
      user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch user profile",
      error: error.message,
    });
  }
};

// Logout Controller
const logout = async (req, res) => {
  try {
    // Step 1: Get token from middleware
    const token = req.token;

    // Step 2: Create token hash
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    // Step 3: Calculate token expiration
    const decoded = jwt.decode(token);

    const expiresAt = new Date(decoded.exp * 1000);

    // Step 4: Save token in blacklist
    await TokenBlacklist.create({
      tokenHash,
      expiresAt,
    });

    // Step 5: Send response
    return res.status(200).json({
      success: true,
      message: "Logout successful",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Logout failed",
      error: error.message,
    });
  }
};

// Forgot Password Controller
const forgotPassword = async (req, res) => {
  try {
    // Step 1: Get email from request body
    const { email } = req.body;

    // Step 2: Check email
    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Step 3: Find verified user
    const user = await User.findOne({
      email: normalizedEmail,
      isVerified: true,
    });

    // Step 4: Do not reveal whether email exists
    if (!user) {
      return res.status(200).json({
        success: true,
        message:
          "If an eligible account exists, a password reset OTP has been sent.",
      });
    }

    // Step 5: Generate 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    // Step 6: Hash OTP
    const otpHash = await bcrypt.hash(otp, 10);

    // Step 7: Save or update OTP
    await OTP.findOneAndUpdate(
      {
        userId: user._id,
        purpose: "password-reset",
      },
      {
        $set: {
          otpHash,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
          attempts: 0,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      },
    );

    // Step 8: Send OTP email
    await sendOtpEmail(user.email, otp, "password-reset");

    // Step 9: Send response
    return res.status(200).json({
      success: true,
      message:
        "If an eligible account exists, a password reset OTP has been sent.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to process password reset request",
    });
  }
};

// Verify Password Reset OTP Controller
const verifyResetOtp = async (req, res) => {
  try {
    // Step 1: Get email and OTP
    const { email, otp } = req.body;

    // Step 2: Check required fields
    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and OTP are required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Step 3: Validate OTP format
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "OTP must be 6 digits",
      });
    }

    // Step 4: Find verified user
    const user = await User.findOne({
      email: normalizedEmail,
      isVerified: true,
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    // Step 5: Find password reset OTP
    const otpRecord = await OTP.findOne({
      userId: user._id,
      purpose: "password-reset",
    });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    // Step 6: Check OTP expiration
    if (otpRecord.expiresAt.getTime() <= Date.now()) {
      await OTP.deleteOne({ _id: otpRecord._id });

      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please request a new OTP.",
      });
    }

    // Step 7: Check maximum attempts
    if (otpRecord.attempts >= 5) {
      await OTP.deleteOne({ _id: otpRecord._id });

      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Request a new OTP.",
      });
    }

    // Step 8: Compare OTP
    const isOtpMatch = await bcrypt.compare(otp, otpRecord.otpHash);

    if (!isOtpMatch) {
      await OTP.updateOne({ _id: otpRecord._id }, { $inc: { attempts: 1 } });

      return res.status(400).json({
        success: false,
        message: "Incorrect OTP",
      });
    }

    // Step 9: Generate Password Reset Token
    const resetToken = crypto.randomBytes(32).toString("hex");

    // Step 10: Hash Reset Token
    const tokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    // Step 11: Remove any previous reset token
    await PasswordResetToken.deleteMany({
      userId: user._id,
    });

    // Step 12: Save new reset token
    await PasswordResetToken.create({
      userId: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    // Step 13: Delete used OTP
    await OTP.deleteOne({
      _id: otpRecord._id,
    });

    // Step 14: Send reset token
    return res.status(200).json({
      success: true,
      message: "OTP verified successfully",
      resetToken,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "OTP verification failed",
    });
  }
};

// Reset Password Controller
const resetPassword = async (req, res) => {
  try {
    // Step 1: Get data from request body
    const { resetToken, newPassword, confirmPassword } = req.body;

    // Step 2: Check required fields
    if (!resetToken || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    // Step 3: Check password length
    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    // Step 4: Check password confirmation
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    // Step 5: Hash the reset token
    const tokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    // Step 6: Find reset token
    const resetRecord = await PasswordResetToken.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    });

    if (!resetRecord) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset token",
      });
    }

    // Step 7: Find user
    const user = await User.findById(resetRecord.userId);

    if (!user || !user.isVerified) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Step 8: Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Step 9: Update password
    user.password = hashedPassword;
    await user.save();

    // Step 10: Delete used reset token
    await PasswordResetToken.deleteOne({
      _id: resetRecord._id,
    });

    // Step 11: Send response
    return res.status(200).json({
      success: true,
      message: "Password reset successful. Please login again.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Password reset failed",
    });
  }
};

module.exports = {
  register,
  verifyEmail,
  resendOtp,
  login,
  getMe,
  logout,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
};
