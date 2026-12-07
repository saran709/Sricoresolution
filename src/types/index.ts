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

export interface Enquiry {
  id?: string;
  clientId?: string;
  firstName?: string;
  lastName?: string;
  company?: string;
  serviceInterest?: string;
  projectDetails?: string;
  name?: string;
  email: string;
  subject?: string;
  message?: string;
  quotationAmount?: number;
  quotationStatus?: 'pending' | 'sent' | 'approved' | 'revision_requested';
  quotationNotes?: string;
  status: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'PROPOSAL' | 'NEGOTIATION' | 'APPROVED' | 'REJECTED' | 'CONVERTED';
  enquiryType: 'commercial' | 'student' | 'research' | 'internship' | 'general';
  createdAt: any;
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
  paymentType: 'advance' | 'milestone' | 'final' | 'internship_fee' | 'other';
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
  resourceType: 'project' | 'enquiry' | 'internship' | 'payment' | 'task' | 'ticket' | 'user' | 'system' | 'content';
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

