-- Ativo dentro de outro (maquina ou linha > equipamento), sempre opcional
ALTER TABLE "instruments" ADD COLUMN     "parentId" TEXT;

CREATE INDEX "instruments_parentId_idx" ON "instruments"("parentId");

ALTER TABLE "instruments" ADD CONSTRAINT "instruments_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "instruments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
