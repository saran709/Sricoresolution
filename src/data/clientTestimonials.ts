import rajeshwariPortrait from '../assets/images/exec_rajeshwari_portrait_1797306895108.jpg';
import arvindPortrait from '../assets/images/exec_arvind_portrait_1797306896230.jpg';
import karthikeyaPortrait from '../assets/images/exec_karthikeya_portrait_1797306895226.jpg';
import ananyaPortrait from '../assets/images/exec_ananya_portrait_1797306897512.jpg';

export type TestimonialTrack = 'ai' | 'iot' | 'software';

export interface EnterpriseTestimonial {
  id: string;
  track: TestimonialTrack;
  trackLabel: string;
  quote: string;
  challenge: string;
  outcome: string;
  authorName: string;
  authorInitials: string;
  authorRole: string;
  organization: string;
  industry: string;
  location: string;
  engagementName: string;
  deliveryWindow: string;
  portraitUrl: string;
  metrics: {
    value: string;
    label: string;
  }[];
  relatedCaseStudyPath: string;
}

export const ENTERPRISE_TESTIMONIALS: EnterpriseTestimonial[] = [
  {
    id: 'kaveri-precision-vision',
    track: 'ai',
    trackLabel: 'AI & Vision',
    quote:
      'Before working with Sricore Solutions, manual surface inspection on our CNC valve lines created a bottleneck at every shift handover. Their team engineered an edge computer-vision pipeline that runs directly on shop-floor hardware—we cut inspection cycle time by 64% and brought escaped defects below 0.18% within the first 90 days.',
    challenge: 'Manual quality inspection slowed three-shift CNC machining output and missed hairline burrs.',
    outcome: 'Automated inline defect detection deployed across 3 shifts with deterministic sub-40ms latency.',
    authorName: 'Rajeshwari Krishnan',
    authorInitials: 'RK',
    authorRole: 'VP of Manufacturing Operations',
    organization: 'Kaveri Precision Components',
    industry: 'Precision Manufacturing',
    location: 'Coimbatore',
    engagementName: 'Edge Optical Defect Inspection System',
    deliveryWindow: '10-week deployment',
    portraitUrl: rajeshwariPortrait,
    metrics: [
      { value: '64%', label: 'Faster inspection cycle' },
      { value: '<0.18%', label: 'Escaped defect rate' },
      { value: '90 days', label: 'Time to plant-wide ROI' },
    ],
    relatedCaseStudyPath: '/blog?tab=projects',
  },
  {
    id: 'velox-cold-chain-iot',
    track: 'iot',
    trackLabel: 'IoT & Hardware',
    quote:
      'We needed reliable temperature visibility across 140 refrigerated fleet vehicles operating through patchy highway networks. Sricore delivered ruggedized ESP32 sensor nodes with store-and-forward MQTT telemetry and instant excursion alerts, reducing our pharmaceutical spoilage claims by 41% over six months.',
    challenge: 'Blind spots during cellular dropouts caused delayed thermal alerts and cold-chain compliance write-offs.',
    outcome: 'Continuous fleet telemetry with offline buffering and automated audit logs across 140 vehicles.',
    authorName: 'Arvind Subramanian',
    authorInitials: 'AS',
    authorRole: 'Director of Digital Systems',
    organization: 'Velox Cold-Chain Logistics',
    industry: 'Cold-Chain Logistics',
    location: 'Chennai',
    engagementName: 'Fleet Telemetry & Compliance Network',
    deliveryWindow: '12-week rollout',
    portraitUrl: arvindPortrait,
    metrics: [
      { value: '41%', label: 'Drop in spoilage claims' },
      { value: '140', label: 'Monitored fleet units' },
      { value: '99.6%', label: 'Telemetry uptime' },
    ],
    relatedCaseStudyPath: '/solutions/hardware',
  },
  {
    id: 'sahyadri-predictive-maintenance',
    track: 'iot',
    trackLabel: 'IoT & Hardware',
    quote:
      'Unscheduled press stoppages used to cost us entire production days every quarter. Sricore instrumented 36 hydraulic presses with vibration and thermal gateways tied into one operations console. In two quarters, our maintenance engineers caught 11 bearing failures early and avoided ₹18.4L in unplanned downtime.',
    challenge: 'Reactive maintenance on legacy hydraulic presses led to costly mid-run stoppages.',
    outcome: 'Real-time anomaly alerts integrated into plant maintenance schedules with zero PLC disruption.',
    authorName: 'Karthikeya Deshmukh',
    authorInitials: 'KD',
    authorRole: 'Head of Plant Engineering',
    organization: 'Sahyadri Agro Machinery',
    industry: 'Industrial Equipment',
    location: 'Pune',
    engagementName: 'Predictive Vibration & Thermal Diagnostics',
    deliveryWindow: '8-week commissioning',
    portraitUrl: karthikeyaPortrait,
    metrics: [
      { value: '₹18.4L', label: 'Downtime cost avoided' },
      { value: '11', label: 'Failures caught early' },
      { value: '36', label: 'Instrumented presses' },
    ],
    relatedCaseStudyPath: '/solutions/hardware',
  },
  {
    id: 'sovereign-edugrid-erp',
    track: 'software',
    trackLabel: 'Software & Cloud',
    quote:
      'Our four campuses were running disconnected spreadsheets for fee reconciliation, attendance, and departmental reporting. Sricore architected a unified role-based platform serving 14,500 students and 420 staff members—cutting monthly finance reconciliation time by 72% within a single academic term.',
    challenge: 'Fragmented spreadsheets across four campuses delayed fee audits and leadership reporting.',
    outcome: 'Centralized multi-campus ERP with real-time role permissions and automated GST receipts.',
    authorName: 'Ananya Chatterjee',
    authorInitials: 'AC',
    authorRole: 'VP of Enterprise Operations',
    organization: 'Sovereign EduGrid Institutions',
    industry: 'Higher Education Group',
    location: 'Hyderabad',
    engagementName: 'Multi-Campus Operations & Billing Platform',
    deliveryWindow: '14-week delivery',
    portraitUrl: ananyaPortrait,
    metrics: [
      { value: '72%', label: 'Less reconciliation time' },
      { value: '14,500', label: 'Active student records' },
      { value: '4', label: 'Unified campuses' },
    ],
    relatedCaseStudyPath: '/solutions/software',
  },
];
