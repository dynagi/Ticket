import { Router } from "express";
import {
  getDashboardStats,
  getAllUsers,
} from "../controllers/admin.controller";
import { authenticate, requireAdmin } from "../middleware/authenticate";

const router = Router();

router.use(authenticate, requireAdmin());

router.get("/stats", getDashboardStats);
router.get("/users", getAllUsers);

export default router;
