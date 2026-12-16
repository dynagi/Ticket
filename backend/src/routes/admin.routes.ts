import { Router } from "express";
import {
  getDashboardStats,
  getAllUsers,
} from "../controllers/admin.controller";
import {
  authenticate,
  authorizeAdmin,
} from "../middleware/auth.middleware";

const router = Router();

router.use(authenticate, authorizeAdmin);

router.get("/stats", getDashboardStats);
router.get("/users", getAllUsers);

export default router;
