import { Prisma, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export type Tx = Prisma.TransactionClient;
export type Db = PrismaClient | Tx;

export default prisma;
