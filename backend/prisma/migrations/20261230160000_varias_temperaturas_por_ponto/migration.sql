-- Um mesmo ponto (ex.: PT-100 da Zona 1) pode ser calibrado em varias temperaturas.
-- "targetTemperature" continua guardando a primeira da lista.
ALTER TABLE "instrument_calibration_points" ADD COLUMN "targetTemperatures" DOUBLE PRECISION[] DEFAULT ARRAY[]::DOUBLE PRECISION[];

UPDATE "instrument_calibration_points"
SET "targetTemperatures" = ARRAY["targetTemperature"]
WHERE "targetTemperature" IS NOT NULL;
