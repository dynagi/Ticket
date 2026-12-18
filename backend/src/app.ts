import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { allowedOrigins, env, isTest } from "./config/env";
import prisma from "./config/prisma";
import { requestId } from "./middleware/requestId";
import { apiLimiter } from "./middleware/rateLimit";
import { authenticate } from "./middleware/authenticate";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import legacyAuthRoutes from "./routes/auth.routes";
import legacyAdminRoutes from "./routes/admin.routes";
import authRoutes from "./modules/auth/auth.routes";
import organisationRoutes from "./modules/organisations/organisations.routes";
import venueRoutes from "./modules/venues/venues.routes";
import eventRoutes from "./modules/events/events.routes";
import mediaRoutes from "./modules/media/media.routes";
import adminRoutes from "./modules/admin/admin.routes";
import notificationRoutes from "./modules/notifications/notifications.routes";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (env.TRUST_PROXY) app.set("trust proxy", env.TRUST_PROXY);

  app.use(requestId);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({ origin: allowedOrigins, credentials: true, exposedHeaders: ["x-request-id"] }));
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  if (!isTest && env.LOG_REQUESTS !== "off") app.use(morgan("dev"));

  app.get("/api/health", (_req, res) => {
    res.json({ success: true, message: "AURA backend is running", timestamp: new Date().toISOString() });
  });
  app.get("/api/ready", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ success: true, data: { database: "ok" } });
    } catch {
      res.status(503).json({ success: false, error: { code: "NOT_READY", message: "Database unavailable" } });
    }
  });
  app.get("/", (_req, res) => {
    res.send("Welcome to AURA Backend!");
  });

  app.use("/api", apiLimiter);

  // Original routes, kept for the current frontend.
  app.use("/api/auth", legacyAuthRoutes);
  app.use("/api/admin", legacyAdminRoutes);

  // Version 1.
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/admin", adminRoutes);
  // Routers with public endpoints check auth per route; everything after needs a signed-in user.
  app.use("/api/v1", mediaRoutes);
  app.use("/api/v1", authenticate, organisationRoutes, venueRoutes, eventRoutes, notificationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
