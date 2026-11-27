require("dotenv").config();
const express = require("express");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const authMiddleware = require("./middleware/authMiddleware");
const cors = require("cors");

const app = express();

// Middleware
app.use(express.json());
app.use(cors());

// API Health Check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Backend API Connected Successfully!",
  });
});

// Home API
app.get("/", (req, res) => {
  res.send("Welcome to Taskora API!");
});

// Protected Profile API
app.get("/api/auth/profile", authMiddleware, (req, res) => {
  res.status(200).json({
    success: true,
    message: "You are authenticated!",
    userId: req.user.userId,
  });
});

//auth Routes

app.use("/api/auth", authRoutes);

// Server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();
