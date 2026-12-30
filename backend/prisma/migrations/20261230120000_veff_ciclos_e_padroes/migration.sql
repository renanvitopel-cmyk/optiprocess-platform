-- k e Veff calculados por ponto (Welch-Satterthwaite)
ALTER TABLE "calibration_points" ADD COLUMN     "coverageFactor" DOUBLE PRECISION,
ADD COLUMN     "effectiveDof" INTEGER;

-- Codigo do padrao e data da calibracao dele, como saem na tabela do certificado
ALTER TABLE "calibration_standards" ADD COLUMN     "certificateCalibratedAt" TIMESTAMP(3),
ADD COLUMN     "code" TEXT;

-- Leituras em ciclos (crescente/decrescente), pressao atmosferica e condicao de recebimento
ALTER TABLE "calibrations" ADD COLUMN     "ambientPressure" DOUBLE PRECISION,
ADD COLUMN     "readingCycles" INTEGER,
ADD COLUMN     "receivedCondition" TEXT;

ALTER TABLE "reference_standards" ADD COLUMN     "code" TEXT;
