/** REQUESTER (Solicitante) so abre e acompanha as proprias solicitacoes de servico - e'
 * ilimitado em qualquer plano. */
export type Role =
  | "ADMIN"
  | "TECHNICIAN"
  | "COMMERCIAL"
  /** Administrador da empresa cliente - o enum continua CLIENT para nao renomear producao. */
  | "CLIENT"
  | "CLIENT_PLANNER"
  | "CLIENT_TECHNICIAN"
  | "REQUESTER";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  clientId: string | null;
  /** Senha provisoria ainda nao trocada: a aplicacao so abre a tela de troca. */
  mustChangePassword?: boolean;
  client: { id: string; companyName: string; tradeName: string | null; contractedServices: ServiceCategory[] } | null;
}

export interface PortalUserRef {
  id: string;
  name: string;
  email: string;
  /** Gestor (usa o CMMS, ocupa vaga) ou Solicitante (so solicitacoes, nao ocupa). */
  role?: Role;
  active: boolean;
  lastLoginAt: string | null;
  /** Quando o acesso foi liberado - a lista mostra ao lado do ultimo acesso. */
  createdAt?: string;
}

export type ClientStatus = "ACTIVE" | "INACTIVE" | "PROSPECT";

export interface ClientRef {
  id: string;
  companyName: string;
  tradeName: string | null;
}

export interface ClientContact {
  id: string;
  clientId: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  isPrimary: boolean;
}

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  priceMonthly: number | null;
  maxUsers: number | null;
  maxInstruments: number | null;
  features: string[];
  active: boolean;
  createdAt: string;
  _count?: { clients: number };
}

export interface PlanUsage {
  current: number;
  limit: number | null;
}

export interface Client {
  id: string;
  companyName: string;
  tradeName: string | null;
  cnpj: string | null;
  stateRegistration: string | null;
  addressStreet: string | null;
  addressNumber: string | null;
  addressComplement: string | null;
  addressDistrict: string | null;
  addressCity: string | null;
  addressState: string | null;
  addressZip: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  technicalContactName: string | null;
  commercialContactName: string | null;
  status: ClientStatus;
  contractedServices: ServiceCategory[];
  planId: string | null;
  plan?: Plan | null;
  planStartedAt: string | null;
  planUsage?: { users: PlanUsage; instruments: PlanUsage; requesters?: number };
  notes: string | null;
  createdAt: string;
  contacts?: ClientContact[];
  /** Usuarios de portal (role CLIENT) ja vinculados a esta empresa. */
  users?: PortalUserRef[];
  _count?: { instruments: number; serviceOrders: number; contracts: number; calibrations?: number; orders?: number };
  /** Marca da propria empresa - substitui a marca do RLP Maintenance no painel do CMMS dela. */
  logoUrl?: string | null;
}

export type ServiceCategory =
  | "ELECTRICAL_MAINTENANCE"
  | "PANEL_MAINTENANCE"
  | "MOTOR_MAINTENANCE"
  | "TECHNICAL_REPORT"
  | "CALIBRATION"
  | "TECHNICAL_ASSISTANCE"
  | "EV_CHARGER"
  | "CMMS_MAINTENANCE"
  | "OTHER";

export type ServiceOrderStatus = "BUDGET" | "APPROVED" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELED";
export type ServiceOrderItemType = "CHECKLIST" | "MATERIAL";

export interface ServiceOrderItem {
  id: string;
  serviceOrderId: string;
  type: ServiceOrderItemType;
  description: string;
  done: boolean | null;
  quantity: number | null;
  unit: string | null;
}

export interface InstrumentRef {
  id: string;
  type: string;
  model: string | null;
  serialNumber: string | null;
  tag: string | null;
  description?: string | null;
}

export interface ServiceOrder {
  id: string;
  number: string;
  clientId: string;
  client?: ClientRef;
  instrumentId: string | null;
  instrument?: InstrumentRef | null;
  siteAddress: string;
  category: ServiceCategory;
  description: string;
  technicianId: string | null;
  technician?: { id: string; name: string } | null;
  scheduledDate: string | null;
  deadline: string | null;
  laborHours: number | null;
  status: ServiceOrderStatus;
  clientApprovedAt: string | null;
  createdAt: string;
  items?: ServiceOrderItem[];
}

export type InstrumentStatus = "VALID" | "DUE_SOON" | "EXPIRED" | "IN_MAINTENANCE";

/** Outro ativo, so o que a tela precisa para nomear e abrir. */
export interface AtivoRef {
  id: string;
  tag: string | null;
  description: string | null;
}

export interface Instrument {
  id: string;
  clientId: string;
  /** Maquina ou linha de que o ativo faz parte (vazio = direto na empresa). */
  parentId?: string | null;
  parent?: AtivoRef | null;
  children?: AtivoRef[];
  client?: ClientRef;
  /** Rotulo curto mostrado ao lado do TAG. */
  type: string;
  tag: string | null;
  /** Nome do ativo em linguagem de gente - junto do TAG e' o que identifica nas telas. */
  description: string | null;
  /** Sujeito a calibracao - so estes aparecem na lista de Ativos da OptiProcess. */
  calibratable: boolean;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  measurementRange: string | null;
  resolution: string | null;
  unit: string | null;
  installationLocation: string | null;
  /** Dados metrologicos numericos - alimentam os calculos da calibracao (lib/metrology). */
  rangeMin?: number | null;
  rangeMax?: number | null;
  resolutionValue?: number | null;
  /** Rotulo do certificado ("B - 2%"); o calculo usa toleranceMode + toleranceValue. */
  accuracyClass?: string | null;
  toleranceMode?: ToleranceMode | null;
  toleranceValue?: number | null;
  /** Foto principal do ativo - link temporario gerado pelo backend, nao a chave crua. */
  photoUrl?: string | null;
  photoFileName?: string | null;
  calibrationFrequencyMonths: number | null;
  lastCalibrationDate: string | null;
  nextDueDate: string | null;
  status: InstrumentStatus;
  derivedStatus?: InstrumentStatus;
  calibrations?: CalibrationSummary[];
  instrumentCalibrationPoints?: InstrumentCalibrationPoint[];
}

/** Ponto calibravel dentro de um ativo maior - ex.: um dos 10 PT-100 de uma extrusora. */
export interface InstrumentCalibrationPoint {
  id: string;
  instrumentId: string;
  label: string;
  measurementTypeId: string | null;
  measurementType?: MeasurementType | null;
  sensorTypeId: string | null;
  sensorType?: SensorType | null;
  measurementRange: string | null;
  unit: string | null;
  /** Temperaturas em que o ponto e' calibrado; targetTemperature e' a primeira delas. */
  targetTemperatures?: number[];
  targetTemperature: number | null;
  tolerancePercent: number | null;
  zeroValue: number | null;
  spanValue: number | null;
  calibrationFrequencyMonths: number | null;
  lastCalibrationDate: string | null;
  nextDueDate: string | null;
  derivedStatus?: "VALID" | "DUE_SOON" | "EXPIRED";
  sortOrder: number;
  active: boolean;
}

export type CalibrationResult = "APPROVED" | "APPROVED_WITH_RESTRICTION" | "REJECTED";
export type PointResult = "PASS" | "FAIL";
export type ToleranceMode = "PERCENT_FULL_SCALE" | "PERCENT_READING" | "ABSOLUTE";
export type UncertaintyMode = "ABSOLUTE" | "PERCENT_READING";
export type DecisionRule = "SIMPLE" | "GUARD_BAND";
export type DocumentStatus = "DRAFT" | "ISSUED";

export interface CalibrationPoint {
  id?: string;
  label?: string | null;
  sensorTypeName?: string | null;
  instrumentCalibrationPointId?: string | null;
  // false = nao foi possivel calibrar este ponto na visita (sensor quebrado, dificil
  // acesso...) - so a observacao e' exigida, sem leituras, e a data dele nao avanca.
  performed?: boolean;
  notes?: string | null;
  standardValue?: number | null;
  // Media, erro e desvio padrao das leituras abaixo - calculados no servidor, nunca
  // digitados diretamente.
  indicatedValue?: number | null;
  error?: number | null;
  deviation?: number | null;
  readings?: CalibrationReading[];
  tolerance?: number | null;
  uncertainty?: number | null;
  /** Memoria de calculo da incerteza (incertezas-padrao), quando calculada pelo sistema. */
  uStandard?: number | null;
  uResolution?: number | null;
  uRepeatability?: number | null;
  uCombined?: number | null;
  /** k e Veff do ponto. Calculado e com effectiveDof vazio = infinito. */
  coverageFactor?: number | null;
  effectiveDof?: number | null;
  uncertaintyCalculated?: boolean;
  toleranceCalculated?: boolean;
  result?: PointResult | null;
}

/** Uma leitura individual de repetibilidade de um ponto calibrado - no minimo 3 por
 * ponto, usadas para calcular media/erro/desvio (ver CalibrationPoint). */
export interface CalibrationReading {
  id?: string;
  value: number;
  sortOrder?: number;
}

export interface CalibrationStandard {
  id?: string;
  code?: string | null;
  description: string;
  manufacturer?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  certificateNumber?: string | null;
  certificateCalibratedAt?: string | null;
  certificateValidUntil?: string | null;
  laboratory?: string | null;
  expandedUncertainty?: number | null;
  uncertaintyMode?: UncertaintyMode | null;
  uncertaintyK?: number | null;
  referenceStandardId?: string | null;
}

export type AttachmentCategory = "LOCATION" | "INSTRUMENT" | "STANDARD" | "MEASUREMENT" | "DOCUMENT" | "OTHER";

export interface CalibrationAttachment {
  id: string;
  category: AttachmentCategory;
  caption: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface CalibrationSummary {
  id: string;
  certificateNumber: string;
  calibrationDate: string;
  validUntil: string;
  result: CalibrationResult;
  status: DocumentStatus;
  visibleToClient: boolean;
  revisionNumber: number;
}

export interface Calibration {
  id: string;
  certificateNumber: string;
  clientId: string;
  client?: ClientRef;
  instrumentId: string;
  instrument?: Instrument;
  serviceOrderId: string | null;
  serviceOrder?: { id: string; number: string } | null;
  calibrationDate: string;
  location: string;
  technicianId: string;
  technician?: { id: string; name: string };
  standardUsed: string | null;
  traceability: string | null;
  procedure: string | null;
  coverageFactorK: number | null;
  decisionRule?: DecisionRule;
  ambientTemperature: number | null;
  ambientHumidity: number | null;
  /** Pressao atmosferica, em hPa. */
  ambientPressure?: number | null;
  environmentalNotes: string | null;
  receivedCondition?: string | null;
  /** Ciclos crescente/decrescente; vazio = repeticoes simples. */
  readingCycles?: number | null;
  result: CalibrationResult;
  technicalConclusion: string;
  observations: string | null;
  validUntil: string;
  issuedAt: string | null;
  standards: CalibrationStandard[];
  status: DocumentStatus;
  visibleToClient: boolean;
  qrCodeToken: string;
  qrCodeUrl?: string;
  qrCodeDataUrl?: string;
  revisionNumber: number;
  previousRevisionId: string | null;
  points: CalibrationPoint[];
  pdfAttachment: { id: string; fileName: string; mimeType: string; sizeBytes: number } | null;
  createdAt: string;
}

export type TechnicalReportCategory =
  | "ELECTRICAL_INSTALLATION"
  | "THERMOGRAPHY"
  | "GROUNDING"
  | "SPDA"
  | "OTHER";

export interface TechnicalReport {
  id: string;
  number: string;
  category: TechnicalReportCategory;
  clientId: string;
  client?: ClientRef;
  location: string;
  responsibleId: string;
  responsible?: { id: string; name: string };
  reportDate: string;
  validUntil: string | null;
  status: DocumentStatus;
  observations: string | null;
  visibleToClient: boolean;
  pdfAttachment: { id: string; fileName: string; mimeType: string; sizeBytes: number } | null;
  createdAt: string;
}

export type ContractStatus = "ACTIVE" | "EXPIRING_SOON" | "EXPIRED" | "CANCELED";
export type ContractPeriodicity = "MONTHLY" | "QUARTERLY" | "SEMIANNUAL" | "ANNUAL" | "ONE_TIME" | "OTHER";

export interface ServiceContract {
  id: string;
  clientId: string;
  client?: ClientRef;
  serviceName: string;
  startDate: string;
  endDate: string | null;
  value: number | null;
  periodicity: ContractPeriodicity;
  responsibleId: string | null;
  responsible?: { id: string; name: string } | null;
  status: ContractStatus;
  derivedStatus?: string;
  notes: string | null;
  createdAt: string;
}

export type ProductStatus = "ACTIVE" | "INACTIVE" | "UNAVAILABLE";
export type InventoryMovementType = "IN" | "OUT" | "ADJUSTMENT";

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  _count?: { products: number };
}

export interface ProductImage {
  id: string;
  fileKey: string;
  fileName: string;
  mimeType: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  categoryId: string;
  category?: ProductCategory;
  brand: string | null;
  description: string | null;
  technicalSheetUrl: string | null;
  price: number | null;
  promoPrice: number | null;
  priceOnRequest: boolean;
  stockQty: number;
  minStock: number;
  status: ProductStatus;
  featured: boolean;
  images?: ProductImage[];
}

export type QuoteStatus = "NEW" | "IN_ANALYSIS" | "QUOTE_SENT" | "APPROVED" | "REJECTED" | "EXPIRED";
export type QuoteSource = "SERVICE_REQUEST" | "PRODUCT_CART" | "CONTACT";

export interface QuoteItem {
  id: string;
  quoteId: string;
  productId: string;
  product?: { id: string; name: string; sku: string; price: number | null };
  quantity: number;
  unitPriceRequested: number | null;
  unitPriceOffered: number | null;
}

export interface Quote {
  id: string;
  number: string;
  clientId: string | null;
  client?: ClientRef | null;
  source: QuoteSource;
  status: QuoteStatus;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  serviceCategory: ServiceCategory | null;
  message: string | null;
  shippingCost: number | null;
  notes: string | null;
  items: QuoteItem[];
  createdAt: string;
}

export type OrderStatus = "PENDING" | "SEPARATED" | "DELIVERED" | "CANCELED";
export type PaymentMethod = "PIX" | "BOLETO" | "OTHER";
export type PaymentStatus = "PENDING" | "PAID";

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  product?: { id: string; name: string; sku: string };
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface OrderStatusHistoryEntry {
  id: string;
  status: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface Order {
  id: string;
  number: string;
  clientId: string;
  client?: ClientRef;
  quoteId: string | null;
  status: OrderStatus;
  shippingCost: number | null;
  totalAmount: number;
  deadline: string | null;
  paymentMethod: PaymentMethod | null;
  paymentStatus: PaymentStatus;
  paymentNotes: string | null;
  items: OrderItem[];
  statusHistory: OrderStatusHistoryEntry[];
  createdAt: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: Role;
  clientId: string | null;
  client: ClientRef | null;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface RoleDefinitionDto {
  key: Role;
  label: string;
  description: string | null;
  permissions: string[];
}

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  user: { id: string; name: string; email: string } | null;
  action: string;
  entityType: string;
  entityId: string;
  description: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}


export interface AssetType {
  id: string;
  clientId: string | null;
  name: string;
  active: boolean;
}

export type MeasurementFieldProfile = "GENERIC" | "TEMPERATURE" | "SCALE";

/** Catalogo tecnico das grandezas calibradas (Temperatura, Balanca/Peso...) - decide a
 * unidade padrao e quais campos extras o ponto de calibracao mostra. */
export interface MeasurementType {
  id: string;
  name: string;
  defaultUnit: string | null;
  fieldProfile: MeasurementFieldProfile;
  active: boolean;
}

/** Tecnologia do sensor dentro de uma grandeza (ex.: PT100, Termopar tipo K, dentro de
 * Temperatura) - usada para descrever o principio de medicao no certificado. */
export interface SensorType {
  id: string;
  measurementTypeId: string;
  name: string;
  active: boolean;
}
