export type UserRole = 
  | 'ADMIN'
  | 'CLIENT' 
  | 'EMPLOYEE' 
  | 'MENTOR' 
  | 'INTERN_STUDENT'
  // Legacy aliases mapped automatically to the 5 canonical roles
  | 'ADMINISTRATOR' 
  | 'INTERN' 
  | 'EMPLOYER'
  | 'CANDIDATE';

export interface User {
  id?: string;
  uid?: string;
  email: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  phone?: string;
  createdAt: any;
  updatedAt: any;
  isActive: boolean;
  status?: 'active' | 'pending_verification' | 'suspended' | 'inactive' | string;
  emailVerified?: boolean;
  verificationExpiresAt?: any;
  verifiedAt?: any;
  permissionOverrides?: Record<string, boolean>;
  limitOverrides?: Record<string, any>;
}

export interface Employee extends User {
  departmentId: string;
  position: string;
  hireDate: any;
}

export interface Mentor extends Employee {
  expertise: string[];
  assignedInterns: string[];
}

export interface Intern extends User {
  mentorId?: string;
  programId: string;
  startDate: any;
  endDate: any;
  status: 'onboarding' | 'active' | 'completed' | 'terminated';
}

export interface Client extends User {
  companyName: string;
  industry?: string;
}

export interface Candidate extends User {
  appliedFor: string;
  applicationStatus: 'pending' | 'reviewed' | 'interviewing' | 'accepted' | 'rejected';
}

export interface Department {
  id?: string;
  name: string;
  managerId: string;
}

export type ProjectStage = 
  // Client Project
  | 'enquiry'
  | 'requirement_discussion'
  | 'technical_analysis'
  | 'feasibility'
  | 'cost_estimation'
  | 'quotation'
  | 'client_approval'
  | 'agreement'
  | 'advance_payment'
  | 'team_formation'
  | 'development'
  | 'testing'
  | 'demonstration'
  | 'client_feedback'
  | 'revision'
  | 'final_approval'
  | 'final_payment'
  | 'delivery'
  | 'support'
  // Student Project
  | 'student_enquiry'
  | 'requirement'
  | 'project_idea'
  | 'student_feasibility'
  | 'proposal'
  | 'cost_discussion'
  | 'student_approval'
  | 'student_payment'
  | 'student_development'
  | 'student_testing'
  | 'documentation'
  | 'student_demo'
  | 'completion'
  // Research Services
  | 'topic_discussion'
  | 'literature_review'
  | 'methodology_assistance'
  | 'data_analysis'
  | 'model_development'
  | 'technical_documentation'
  | 'paper_preparation'
  | 'formatting'
  | 'submission_assistance'
  | 'revision_assistance';

export type ProjectType = 
  | 'software' 
  | 'ai_ml' 
  | 'iot' 
  | 'android' 
  | 'research' 
  | 'academic' 
  | 'innovation' 
  | 'other'
  | 'commercial'
  | 'student';

export type ProjectOwnershipType = 
  | 'internal' 
  | 'academic' 
  | 'personal' 
  | 'client' 
  | 'collaboration' 
  | 'unknown';

export type ProjectStatus = 
  | 'proposed' 
  | 'in_progress' 
  | 'on_hold' 
  | 'completed' 
  | 'cancelled' 
  | 'unknown'
  | 'active';

export type DataVerificationStatus = 
  | 'verified' 
  | 'partially_verified' 
  | 'needs_review';

export interface Project {
  id?: string;
  projectId?: string;
  projectCode?: string;
  projectTitle?: string;
  projectSlug?: string;
  name: string; // backwards compatibility alias for projectTitle
  description: string; // backwards compatibility alias for projectDescription
  projectDescription?: string;
  problemStatement?: string;
  proposedSolution?: string;
  projectCategory?: string;
  projectType: ProjectType;
  ownershipType?: ProjectOwnershipType;
  clientId?: string;
  clientNameSnapshot?: string;
  employerId?: string;
  employerNameSnapshot?: string;
  projectManagerId?: string;
  teamMemberIds?: string[];
  assignedEmployees?: string[]; // backwards compatibility
  assignedInterns?: string[];
  departmentId?: string;
  departmentNameSnapshot?: string;
  technologyStack?: string[];
  features?: string[];
  objectives?: string[];
  scope?: string;
  deliverables?: string[];
  startDate?: any;
  expectedEndDate?: any;
  actualEndDate?: any;
  endDate?: any;
  budget?: number | null;
  currency?: string;
  paymentStatus?: string;
  projectStatus?: ProjectStatus;
  status: 'active' | 'on_hold' | 'completed' | 'cancelled' | 'in_progress' | 'proposed' | 'unknown';
  stage?: ProjectStage | string;
  projectStage?: string;
  progressPercentage?: number;
  repositoryUrl?: string;
  demoUrl?: string;
  deliverableUrl?: string;
  clientFeedback?: string;
  approvalStatus?: 'pending' | 'approved' | 'revision_requested';
  quotationAmount?: number;
  quotationStatus?: 'pending' | 'approved' | 'revision_requested';
  milestones?: Array<{
    id: string;
    title: string;
    dueDate?: string;
    status: 'pending' | 'in_progress' | 'completed';
  }>;
  deliveryConfirmed?: boolean;
  deliveryConfirmedAt?: any;
  deliveryConfirmedBy?: string;
  maintenanceSubscriptionId?: string;
  maintenancePlanName?: string;
  documentationPath?: string;
  imageUrl?: string;
  portfolioVisibility?: boolean;
  featured?: boolean;
  sourceReferences?: string[];
  dataVerificationStatus?: DataVerificationStatus;
  verificationNotes?: string;
  missingInformationFlags?: string[];
  createdBy?: string;
  createdAt: any;
  updatedAt: any;
}

export interface ProjectTask {
  id?: string;
  projectId: string;
  title: string;
  description: string;
  assignedTo: string;
  assignedBy?: string;
  status: 'TODO' | 'IN_PROGRESS' | 'BLOCKED' | 'REVIEW' | 'COMPLETED';
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  dueDate?: any;
  referenceUrl?: string;
  submissionUrl?: string;
  submissionNote?: string;
  mentorFeedback?: string;
  score?: number;
  maxScore?: number;
  cohortName?: string;
  submittedAt?: any;
  evaluatedAt?: any;
  createdAt?: any;
}

export interface Milestone {
  id?: string;
  projectId: string;
  title: string;
  description: string;
  dueDate: any;
  status: 'pending' | 'completed';
  createdAt: any;
}

export interface InternshipProgram {
  id?: string;
  title: string;
  description: string;
  durationMonths: number;
  mode: 'online' | 'offline' | 'hybrid';
  technologies: string[];
  learningObjectives: string[];
  fees: number;
  eligibility: string;
  capacity: number;
  startDate: any;
  endDate: any;
  status: 'draft' | 'published' | 'closed';
  isOpen: boolean;
}

export interface InternshipApplication {
  id?: string;
  candidateId: string;
  candidateName?: string;
  candidateEmail?: string;
  programId: string;
  programTitle?: string;
  resumeUrl?: string;
  portfolioUrl?: string;
  skills?: string;
  education?: string;
  status: 
    | 'internship_enquiry' 
    | 'program_selection' 
    | 'registration' 
    | 'payment' 
    | 'application_verification' 
    | 'approved' 
    | 'onboarding' 
    | 'mentor_assignment' 
    | 'training' 
    | 'assignments' 
    | 'practical_work' 
    | 'project' 
    | 'evaluation' 
    | 'completed' 
    | 'certificate'
    | 'rejected';
  createdAt: any;
  updatedAt?: any;
}

export interface LeadCommunicationNote {
  id: string;
  channel: 'call' | 'email' | 'meeting' | 'whatsapp' | 'note';
  summary: string;
  authorId: string;
  authorName?: string;
  createdAt: string;
}

export interface Enquiry {
  id?: string;
  clientId?: string;
  firstName?: string;
  lastName?: string;
  company?: string;
  phone?: string;
  serviceInterest?: string;
  projectDetails?: string;
  name?: string;
  email: string;
  subject?: string;
  message?: string;
  quotationId?: string;
  quotationAmount?: number;
  quotationStatus?: 'pending' | 'sent' | 'approved' | 'revision_requested';
  quotationNotes?: string;
  estimatedValue?: number;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  assignedTo?: string;
  assignedToName?: string;
  nextFollowUpDate?: string;
  lostReason?: string;
  source?: string;
  communications?: LeadCommunicationNote[];
  referenceCode?: string;
  serviceSlug?: string;
  budgetRange?: string;
  expectedDeliveryDate?: string;
  attachmentUrl?: string;
  referralCode?: string;
  convertedProjectId?: string;
  convertedAt?: any;
  status:
    | 'NEW'
    | 'CONTACTED'
    | 'QUALIFIED'
    | 'QUOTATION_SENT'
    | 'PROPOSAL'
    | 'NEGOTIATION'
    | 'APPROVED'
    | 'WON'
    | 'LOST'
    | 'REJECTED'
    | 'CONVERTED';
  enquiryType: 'commercial' | 'student' | 'research' | 'internship' | 'general';
  createdAt: any;
  updatedAt?: any;
}

export interface Payment {
  id?: string;
  orderId?: string; // Legacy/reference
  invoiceNumber?: string;
  paymentId?: string; // Reference/UTR number
  transactionId?: string; // UPI UTR or Ref number entered by payer
  clientId: string;
  projectId?: string;
  projectName?: string;
  amount: number;
  currency?: string;
  date: any;
  status: 'PENDING' | 'INITIATED' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'REFUNDED';
  verificationStatus?: 'pending' | 'verified' | 'failed';
  method?: string; // e.g. 'UPI_QR' or 'NEFT'
  invoiceId?: string;
  subscriptionId?: string;
  productOrderId?: string;
  revenueStream?: RevenueStreamType;
  paymentType:
    | 'advance'
    | 'milestone'
    | 'final'
    | 'internship_fee' // Deprecated legacy value (read-only backward compatibility; internships are strictly free)
    | 'subscription'
    | 'software_product'
    | 'digital_product'
    | 'maintenance_plan'
    | 'training_fee'
    | 'consultation'
    | 'other';
  receiptUrl?: string;
  proofUrl?: string;
  proofFileName?: string;
  refundStatus?: 'none' | 'requested' | 'processed';
  refundAmount?: number;
  refundDate?: any;
  refundReason?: string;
  approvedAt?: any;
  approvedBy?: string;
  notes?: string;
  createdAt?: any;
  updatedAt?: any;
}


export interface CompanySettings {
  id?: string;
  companyName: string;
  legalName?: string;
  address: string;
  phone: string;
  email: string;
  taxId?: string;
  bankDetails?: string;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifscCode?: string;
  upiId?: string;
  upiName?: string;
  qrCodeUrl?: string;
  termsAndConditions?: string;
}

export interface Document {
  id?: string;
  ownerId: string;
  title: string;
  fileUrl: string;
  accessLevel: 'private' | 'company' | 'public' | 'client' | 'own';
  allowedRoles?: UserRole[];
  projectId?: string;
  documentType: 'resume' | 'project_file' | 'requirement' | 'quotation' | 'report' | 'certificate' | 'research' | 'technical' | 'onboarding' | 'learning' | 'other';
  createdAt: any;
}

export interface ActivityHistory {
  id?: string;
  action: string;
  performedBy: string; // userId
  resourceId: string;
  resourceType:
    | 'project'
    | 'enquiry'
    | 'internship'
    | 'payment'
    | 'task'
    | 'ticket'
    | 'user'
    | 'system'
    | 'content'
    | 'quotation'
    | 'invoice'
    | 'expense'
    | 'payroll'
    | 'subscription'
    | 'automation'
    | 'resource'
    | 'order'
    | 'product'
    | 'digital_product'
    | 'training'
    | 'consultation'
    | 'partner';
  details: string;
  timestamp: any;
}

// Retain other existing models
export interface Notification {
  id?: string;
  userId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: any;
}

export interface Attendance {
  id?: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  userRole?: UserRole | string;
  departmentId?: string;
  date: any;
  checkIn: any;
  checkOut?: any;
  status: 'present' | 'absent' | 'late' | 'half_day' | 'remote';
  autoMarked?: boolean;
  modifiedByAdmin?: boolean;
  adminNotes?: string;
  notes?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface LeaveRequest {
  id?: string;
  userId: string;
  userName?: string;
  type?: string;
  startDate: any;
  endDate: any;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: any;
}

export interface Announcement {
  id?: string;
  title: string;
  content: string;
  authorId: string;
  authorName?: string;
  targetRoles: UserRole[];
  cohortName?: string;
  createdAt: any;
}

export interface Vendor {
  id?: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  servicesProvided: string;
}

export interface AuditLog {
  id?: string;
  action: string;
  performedBy: string;
  resourceId: string;
  resourceType: string;
  details: any;
  timestamp: any;
}

export interface WebsiteContent {
  id?: string;
  section: string;
  content: any;
  lastUpdatedBy: string;
  lastUpdatedAt: any;
}

// ---------------------------------------------------------------------------
// Professional Public Profile & Enhanced Workspace Models
// ---------------------------------------------------------------------------

export interface PublicProfileVisibility {
  summary: boolean;
  skills: boolean;
  education: boolean;
  experience: boolean;
  projects: boolean;
  certifications: boolean;
  achievements: boolean;
  links: boolean;
  roleDetails: boolean;
}

export interface ProfileEducationItem {
  id: string;
  institution: string;
  degree: string;
  field?: string;
  yearRange: string;
}

export interface ProfileExperienceItem {
  id: string;
  role: string;
  organization: string;
  period: string;
  summary?: string;
}

export interface ProfileProjectItem {
  id: string;
  title: string;
  summary: string;
  techStack?: string[];
  repoUrl?: string;
  demoUrl?: string;
  status?: string;
}

export interface ProfileCertificationItem {
  id: string;
  title: string;
  issuer: string;
  issueDate: string;
  credentialUrl?: string;
}

export interface ProfileAchievementItem {
  id: string;
  title: string;
  date?: string;
  description?: string;
}

export interface PublicProfile {
  uid: string;
  slug: string;
  isPublished: boolean;
  role: 'CLIENT' | 'EMPLOYEE' | 'MENTOR' | 'INTERN_STUDENT' | 'ADMIN';
  displayName: string;
  designation?: string;
  organization?: string;
  department?: string;
  location?: string;
  photoUrl?: string;
  bannerUrl?: string;
  summary?: string;
  // Role-specific approved highlights
  industry?: string;
  companyDescription?: string;
  mentoringAreas?: string[];
  internshipTrack?: string;
  internshipDuration?: string;
  skills: string[];
  education: ProfileEducationItem[];
  experience: ProfileExperienceItem[];
  projects: ProfileProjectItem[];
  certifications: ProfileCertificationItem[];
  achievements: ProfileAchievementItem[];
  links: {
    linkedin?: string;
    github?: string;
    portfolio?: string;
    website?: string;
  };
  visibility: PublicProfileVisibility;
  updatedAt?: any;
  createdAt?: any;
}

export interface SupportRequest {
  id?: string;
  userId: string;
  userName?: string;
  userRole?: string;
  projectId?: string;
  projectName?: string;
  subject: string;
  category: 'technical' | 'billing' | 'deliverable' | 'account' | 'general';
  requestScope?: 'maintenance_bug' | 'new_feature_quote' | 'general';
  subscriptionId?: string;
  priority: 'low' | 'medium' | 'high';
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminResponse?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ProjectComment {
  id?: string;
  projectId: string;
  projectClientId?: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  message: string;
  type?: 'update' | 'approval' | 'revision' | 'question';
  attachmentUrl?: string;
  createdAt?: any;
}

export interface Evaluation {
  id?: string;
  subjectUserId: string;
  subjectName?: string;
  evaluatorId: string;
  evaluatorName?: string;
  evaluatorRole?: string;
  taskId?: string;
  taskTitle?: string;
  period?: string;
  score: number;
  maxScore: number;
  rating?: 'exceeds' | 'meets' | 'developing' | 'needs_improvement';
  feedback: string;
  strengths?: string;
  improvements?: string;
  status?: 'approved' | 'revision_requested' | 'published';
  createdAt?: any;
}

export interface MentoringSession {
  id?: string;
  mentorId: string;
  mentorName?: string;
  internIds: string[];
  cohortName?: string;
  title: string;
  topic?: string;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes?: number;
  meetingUrl?: string;
  notes?: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  createdAt?: any;
}

export interface AttendanceCorrection {
  id?: string;
  userId: string;
  userName?: string;
  date: string;
  requestedStatus: 'present' | 'late' | 'half_day' | 'remote';
  requestedCheckIn?: string;
  requestedCheckOut?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNotes?: string;
  createdAt?: any;
}

// ---------------------------------------------------------------------------
// Zero-Cost Business Automation, Finance, Recurring Revenue & Quota Models
// ---------------------------------------------------------------------------

export interface QuotationLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface Quotation {
  id?: string;
  quoteNumber: string;
  enquiryId?: string;
  projectId?: string;
  clientId?: string;
  clientName: string;
  clientEmail?: string;
  companyName?: string;
  serviceCategory: string;
  items: QuotationLineItem[];
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  advancePercent: number;
  currency: string;
  validUntil: string;
  status: 'draft' | 'sent' | 'approved' | 'revision_requested' | 'rejected' | 'expired';
  clientDecisionNote?: string;
  notes?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Invoice {
  id?: string;
  invoiceNumber: string;
  quotationId?: string;
  projectId?: string;
  projectName?: string;
  subscriptionId?: string;
  clientId?: string;
  clientName: string;
  clientEmail?: string;
  billingType: 'advance' | 'milestone' | 'final' | 'subscription' | 'internship_fee' | 'other';
  items: QuotationLineItem[];
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  /** Strictly updated ONLY from admin-verified payments (`status === 'SUCCESS' && verificationStatus === 'verified'`). */
  verifiedPaidAmount: number;
  outstandingAmount: number;
  currency: string;
  issueDate: string;
  dueDate: string;
  status: 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';
  notes?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface BusinessExpense {
  id?: string;
  title: string;
  category:
    | 'infrastructure'
    | 'hardware_components'
    | 'software_tools'
    | 'vendor_service'
    | 'office_operations'
    | 'marketing'
    | 'travel'
    | 'other';
  amount: number;
  currency: string;
  expenseDate: string;
  projectId?: string;
  projectName?: string;
  vendorName?: string;
  paymentMethod?: string;
  receiptUrl?: string;
  status: 'recorded' | 'approved' | 'reimbursed';
  notes?: string;
  recordedBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface PayrollRecord {
  id?: string;
  userId: string;
  userName: string;
  userEmail?: string;
  roleType: 'EMPLOYEE' | 'MENTOR' | 'INTERN_STUDENT';
  recordType: 'salary' | 'stipend' | 'bonus' | 'reimbursement';
  periodMonth: string; // YYYY-MM
  baseAmount: number;
  bonusAmount: number;
  deductions: number;
  netAmount: number;
  currency: string;
  status: 'pending_approval' | 'approved' | 'paid' | 'on_hold';
  approvedBy?: string;
  paidDate?: string;
  transactionRef?: string;
  notes?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ServiceSubscription {
  id?: string;
  planName: string;
  serviceType: 'maintenance' | 'cloud_hosting_support' | 'iot_monitoring' | 'ai_retainer' | 'software_support';
  clientId?: string;
  clientName: string;
  clientEmail?: string;
  projectId?: string;
  projectName?: string;
  billingCycle: 'monthly' | 'quarterly' | 'annual';
  amount: number;
  mrrEquivalent: number;
  currency: string;
  startDate: string;
  renewalDate: string;
  endDate?: string;
  status: 'active' | 'expiring_soon' | 'overdue' | 'paused' | 'cancelled' | 'expired';
  autoRemind: boolean;
  lastReminderSentAt?: string;
  notes?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AutomationAlert {
  id: string;
  category: 'invoice' | 'subscription' | 'task' | 'lead' | 'quota' | 'hr';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  targetPath: string;
  entityId?: string;
  dueDate?: string;
}

export interface AutomationLog {
  id?: string;
  ruleName: string;
  triggerType: 'manual' | 'session_check' | 'github_action';
  status: 'completed' | 'warning' | 'failed';
  alertsGenerated: number;
  summary: string;
  metricsSnapshot?: Record<string, number>;
  executedBy: string;
  executedAt?: any;
}

export interface ResourceUsageSnapshot {
  id?: string;
  dateKey: string; // YYYY-MM-DD
  firestoreReads: number;
  firestoreWrites: number;
  firestoreDeletes: number;
  automationRuns: number;
  estimatedStorageMB: number;
  authUsersCount: number;
  lowReadModeActive: boolean;
  updatedBy?: string;
  updatedAt?: any;
}

// ---------------------------------------------------------------------------
// Multi-Revenue Software Business Platform Models (7 Independent Streams)
// ---------------------------------------------------------------------------

export type RevenueStreamType =
  | 'custom_project'
  | 'software_product'
  | 'digital_product'
  | 'maintenance_plan'
  | 'training_program'
  | 'consultation'
  | 'referral';

export type ProductOrderType =
  | 'custom_project'
  | 'software_product'
  | 'digital_product'
  | 'maintenance_plan'
  | 'training_program'
  | 'consultation';

export type ProductOrderStatus =
  | 'pending_payment'
  | 'payment_submitted'
  | 'under_review'
  | 'verified'
  | 'rejected'
  | 'refunded';

export interface SoftwareServiceCatalogItem {
  slug: string;
  title: string;
  shortTitle: string;
  category:
    | 'Web & Commerce'
    | 'Business Systems'
    | 'Mobile & Cloud'
    | 'Automation & APIs';
  tagline: string;
  description: string;
  startingPriceInr: number;
  typicalTimeline: string;
  idealFor: string;
  deliverables: string[];
  techStack: string[];
  workflowSteps: string[];
  faq: Array<{ question: string; answer: string }>;
}

export interface SoftwareProduct {
  id?: string;
  slug: string;
  name: string;
  tagline: string;
  category:
    | 'Inventory & Billing'
    | 'Education & Campus'
    | 'HR & Workforce'
    | 'CRM & Bookings'
    | 'Retail & POS'
    | 'Custom SaaS';
  description: string;
  features: string[];
  techStack: string[];
  pricingModel: 'subscription' | 'one_time' | 'hybrid';
  monthlyPriceInr?: number;
  annualPriceInr?: number;
  oneTimePriceInr?: number;
  setupFeeInr?: number;
  demoUrl?: string;
  documentationSummary?: string;
  deploymentType: 'Hosted SaaS' | 'Self-Hosted Deployment' | 'Hybrid';
  status: 'active' | 'coming_soon' | 'archived';
  featured?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

/** Public catalog record — MUST NEVER contain private download URLs or secrets. */
export interface DigitalProduct {
  id?: string;
  slug: string;
  title: string;
  tagline: string;
  category:
    | 'Website Templates'
    | 'Admin Dashboards'
    | 'Full-Stack Kits'
    | 'API Boilerplates'
    | 'UI Component Kits'
    | 'Automation Scripts';
  description: string;
  priceInr: number;
  version: string;
  licenseType: 'Single Project Commercial License' | 'Multi-Project Agency License' | 'Personal & Learning License';
  includedItems: string[];
  techStack: string[];
  previewUrl?: string;
  changelogSummary?: string;
  status: 'active' | 'draft' | 'archived';
  featured?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

/** ADMIN-only private delivery instructions/URLs for Digital Products. */
export interface DigitalProductSecret {
  id?: string; // matches digital_products/{productId}
  productId: string;
  deliveryUrl: string;
  accessInstructions: string;
  version: string;
  licenseNotes?: string;
  updatedBy: string;
  updatedAt?: any;
}

/** Buyer-only + ADMIN unlocked entitlement created strictly on verified payment. */
export interface DigitalEntitlement {
  id?: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  orderId: string;
  orderNumber: string;
  licenseKey: string;
  licenseType: string;
  version: string;
  deliveryUrl: string;
  accessInstructions: string;
  downloadCount: number;
  status: 'active' | 'revoked';
  grantedBy: string;
  grantedAt?: any;
  lastDownloadedAt?: any;
  updatedAt?: any;
}

export interface MaintenancePlan {
  id?: string;
  slug: string;
  name: string;
  tier: 'basic' | 'standard' | 'premium';
  tagline: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  responseSlaHours: number;
  monthlySupportHours: number;
  features: string[];
  exclusions: string[];
  recommended?: boolean;
  status: 'active' | 'archived';
  updatedAt?: any;
}

/** Optional paid skills training — strictly separated from FREE internships. */
export interface TrainingProgram {
  id?: string;
  slug: string;
  title: string;
  tagline: string;
  category:
    | 'Full-Stack Engineering'
    | 'Backend & Firebase'
    | 'Mobile Development'
    | 'UI/UX & Frontend'
    | 'Embedded & AI';
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  durationWeeks: number;
  scheduleFormat: string;
  priceInr: number;
  description: string;
  syllabus: Array<{ week: string; topic: string; outcome: string }>;
  deliverables: string[];
  prerequisites: string;
  seatsTotal?: number;
  isPaidTrainingOnly: true; // Explicit student-protection marker: never an internship
  status: 'active' | 'upcoming' | 'archived';
  featured?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface TrainingEnrolment {
  id?: string;
  userId: string;
  userName: string;
  userEmail: string;
  programId: string;
  programSlug: string;
  programTitle: string;
  orderId: string;
  orderNumber: string;
  status: 'active' | 'completed' | 'revoked';
  completedModules: string[];
  progressPercent: number;
  certificateCode?: string;
  certificateIssuedAt?: any;
  accessNotes?: string;
  grantedBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ConsultationService {
  id?: string;
  slug: string;
  title: string;
  tagline: string;
  durationMinutes: number;
  priceInr: number;
  description: string;
  deliverables: string[];
  idealFor: string;
  availableSlots: string[];
  status: 'active' | 'archived';
}

export interface ConsultationBooking {
  id?: string;
  bookingNumber: string;
  userId: string;
  userName: string;
  userEmail: string;
  serviceId: string;
  serviceTitle: string;
  orderId?: string;
  orderNumber?: string;
  preferredDate: string;
  preferredSlot: string;
  topicSummary: string;
  preparationNotes?: string;
  amountInr: number;
  status: 'pending_payment' | 'confirmed' | 'completed' | 'cancelled' | 'rescheduled';
  meetingLink?: string;
  writtenSummary?: string;
  adminNotes?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ProductOrder {
  id?: string;
  orderNumber: string; // e.g. SCS-ORD-2026-0001
  userId: string;
  userName: string;
  userEmail: string;
  orderType: ProductOrderType;
  itemId: string;
  itemSlug?: string;
  itemName: string;
  billingCycle?: 'one_time' | 'monthly' | 'quarterly' | 'annual';
  amount: number;
  currency: string;
  status: ProductOrderStatus;
  paymentMethod: 'UPI_QR' | 'BANK_TRANSFER';
  transactionRef?: string;
  proofUrl?: string;
  payerNotes?: string;
  referralCode?: string;
  linkedPaymentId?: string;
  linkedEntitlementId?: string;
  linkedSubscriptionId?: string;
  linkedEnrolmentId?: string;
  linkedBookingId?: string;
  linkedProjectId?: string;
  linkedInvoiceId?: string;
  metadata?: Record<string, string>;
  verifiedBy?: string;
  verifiedAt?: any;
  rejectionReason?: string;
  refundReason?: string;
  submittedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface ReferralPartner {
  id?: string;
  userId: string;
  partnerName: string;
  partnerEmail: string;
  organization?: string;
  referralCode: string; // e.g. SCS-PARTNER-AB12
  commissionRatePercent: number; // default 10%
  upiOrPayoutDetails?: string;
  promotionChannels?: string;
  status: 'pending' | 'approved' | 'suspended';
  totalReferrals: number;
  verifiedSalesAmount: number;
  totalCommissionEarned: number;
  totalCommissionPaid: number;
  approvedBy?: string;
  approvedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface ReferralTransaction {
  id?: string;
  partnerId: string;
  partnerUserId: string;
  referralCode: string;
  orderId: string;
  orderNumber: string;
  buyerUserId: string;
  buyerName: string;
  orderType: ProductOrderType;
  orderAmount: number;
  commissionRatePercent: number;
  commissionAmount: number;
  status: 'eligible' | 'approved' | 'paid' | 'voided';
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface CommissionRecord {
  id?: string;
  partnerId: string;
  partnerUserId: string;
  partnerName: string;
  amount: number;
  currency: string;
  transactionIds: string[];
  payoutMethod: 'UPI' | 'BANK_TRANSFER';
  payoutReference?: string;
  status: 'pending' | 'paid' | 'cancelled';
  notes?: string;
  processedBy: string;
  paidAt?: any;
  createdAt?: any;
  updatedAt?: any;
}



