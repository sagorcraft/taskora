const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const TokenBlacklist = require("../models/tokenBlacklistModel");

const authMiddleware = async (req, res, next) => {
  try {
    // Step 1: Get Authorization Header
    const authHeader = req.headers.authorization;

    // Step 2: Check Bearer Token
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Access denied. No token provided.",
      });
    }

    // Step 3: Extract Token
    const token = authHeader.split(" ")[1];

    // Step 4: Verify JWT Token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Step 5: Create Token Hash
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    // Step 6: Check Blacklist
    const blacklistedToken = await TokenBlacklist.findOne({
      tokenHash,
    });

    if (blacklistedToken) {
      return res.status(401).json({
        success: false,
        message: "Token has been logged out",
      });
    }

    // Step 7: Attach User Information
    req.user = decoded;
    req.token = token;

    // Step 8: Continue
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

module.exports = authMiddleware;
