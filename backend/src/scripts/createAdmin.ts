import "../config/env";
import prisma from "../config/prisma";
import { hashPassword } from "../utils/password";

const createAdmin = async () => {
  try {
    const name = process.env.ADMIN_NAME;
    const email = process.env.ADMIN_EMAIL?.toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (!name || !email || !password) {
      throw new Error(
        "ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD must be configured in .env"
      );
    }

    if (password.length < 12) {
      throw new Error("Admin password must be at least 12 characters");
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      const admin = await prisma.user.update({
        where: { email },
        data: { role: "ADMIN", adminRole: "SUPER_ADMIN", emailVerifiedAt: existingUser.emailVerifiedAt ?? new Date() },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          adminRole: true,
        },
      });

      console.log("Existing account promoted to ADMIN:");
      console.log(admin);
    } else {
      const passwordHash = await hashPassword(password);

      const admin = await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: "ADMIN",
          adminRole: "SUPER_ADMIN",
          emailVerifiedAt: new Date(),
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      });

      console.log("Admin account created successfully:");
      console.log(admin);
    }
  } catch (error) {
    console.error("Admin setup failed:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

createAdmin();
