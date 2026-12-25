
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import connectDB from "./config/mongodb.config.js";
import userRouter from "./routes/user.routes.js";
import jobRouter from "./routes/job.routes.js";

const app = express();

// 1. Allowed frontend origins
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// 2. Security headers
app.disable("x-powered-by");

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

// 3. CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without Origin (health checks, server-to-server)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// 4. Body parsers and cookies
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: false, limit: "2mb" }));
app.use(cookieParser());

// 5. MongoDB connection middleware
// Ensure connectDB() caches and reuses the connection.
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("Database connection failed:", error.message);

    return res.status(503).json({
      message: "Database temporarily unavailable",
    });
  }
});

// 6. Health check
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "jobshield-api",
  });
});

// 7. API routes
app.use("/api/user", userRouter);
app.use("/api/job", jobRouter);

// 8. 404 handler
app.use((req, res) => {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.path}`,
  });
});

// 9. Global error handler
app.use((error, _req, res, _next) => {
  if (
    error?.type === "entity.too.large" ||
    error?.code === "LIMIT_FILE_SIZE"
  ) {
    return res.status(413).json({
      message: "Request payload is too large",
    });
  }

  if (
    error?.name === "MulterError" ||
    /Only PNG, JPEG and WEBP/i.test(error?.message || "")
  ) {
    return res.status(400).json({
      message: error.message || "Invalid uploaded file",
    });
  }

  if (error?.message === "Origin is not allowed by CORS") {
    return res.status(403).json({
      message: "Origin is not allowed by CORS",
    });
  }

  console.error("Unhandled API error:", error?.message || error);

  return res.status(500).json({
    message: "Unexpected server error",
  });
});

// 10. Export Express app for Vercel
export default app;
