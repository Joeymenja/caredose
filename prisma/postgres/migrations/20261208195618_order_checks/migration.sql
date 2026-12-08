-- AlterTable
ALTER TABLE "MedOrder" ADD COLUMN     "orderSource" TEXT NOT NULL DEFAULT 'PRESCRIPTION',
ADD COLUMN     "rxNumber" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedById" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "canEnterOrders" BOOLEAN NOT NULL DEFAULT false;

-- AddForeignKey
ALTER TABLE "MedOrder" ADD CONSTRAINT "MedOrder_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
