import jsPDF from 'jspdf';
import { Evaluation, Payment, ProjectTask, PublicProfile, User } from '../types';

const BRAND_NAVY: [number, number, number] = [16, 24, 40]; // #101828
const BRAND_YELLOW: [number, number, number] = [245, 184, 0]; // #F5B800
const SLATE_TEXT: [number, number, number] = [51, 65, 85];
const MUTED_TEXT: [number, number, number] = [100, 116, 139];

function formatDateValue(val: any): string {
  if (!val) return new Date().toLocaleDateString('en-IN');
  if (typeof val?.toDate === 'function') {
    return val.toDate().toLocaleDateString('en-IN');
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN');
}

function ensurePageSpace(doc: jsPDF, currentY: number, needed = 24): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + needed > pageHeight - 18) {
    doc.addPage();
    return 20;
  }
  return currentY;
}

/**
 * Generates a branded professional profile PDF for /profile/:slug and UserProfile Studio.
 * Only includes sections marked visible in profile.visibility.
 */
export function exportPublicProfilePdf(profile: PublicProfile, origin?: string): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;

  // Brand Header Band
  doc.setFillColor(...BRAND_NAVY);
  doc.rect(0, 0, pageWidth, 38, 'F');
  doc.setFillColor(...BRAND_YELLOW);
  doc.rect(0, 38, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(profile.displayName || 'Sri Core Solutions Member', margin, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const subtitleParts = [
    profile.designation,
    profile.organization || 'Sri Core Solutions',
    profile.department,
  ].filter(Boolean);
  doc.text(subtitleParts.join('  •  ') || profile.role.replace('_', ' '), margin, 25);

  doc.setTextColor(245, 184, 0);
  doc.setFontSize(8.5);
  const profileUrl = `${origin || 'https://sricoresolution.vercel.app'}/profile/${profile.slug}`;
  doc.text(`Verified Sri Core Solutions Profile  |  ${profileUrl}`, margin, 33);

  let y = 50;

  const drawSectionHeading = (title: string) => {
    y = ensurePageSpace(doc, y, 16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...BRAND_NAVY);
    doc.text(title.toUpperCase(), margin, y);
    doc.setDrawColor(...BRAND_YELLOW);
    doc.setLineWidth(0.6);
    doc.line(margin, y + 1.8, margin + 28, y + 1.8);
    y += 7;
  };

  if (profile.visibility.summary && profile.summary) {
    drawSectionHeading('Professional Summary');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...SLATE_TEXT);
    const lines = doc.splitTextToSize(profile.summary, maxWidth);
    doc.text(lines, margin, y);
    y += lines.length * 4.8 + 5;
  }

  if (profile.visibility.roleDetails) {
    const detailLines: string[] = [];
    if (profile.role === 'CLIENT') {
      if (profile.industry) detailLines.push(`Industry: ${profile.industry}`);
      if (profile.companyDescription) detailLines.push(profile.companyDescription);
    } else if (profile.role === 'MENTOR' && profile.mentoringAreas?.length) {
      detailLines.push(`Mentoring Focus: ${profile.mentoringAreas.join(', ')}`);
    } else if (profile.role === 'INTERN_STUDENT') {
      if (profile.internshipTrack) detailLines.push(`Internship Track: ${profile.internshipTrack}`);
      if (profile.internshipDuration) detailLines.push(`Duration: ${profile.internshipDuration}`);
    }
    if (detailLines.length > 0) {
      drawSectionHeading('Role Overview');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...SLATE_TEXT);
      detailLines.forEach((line) => {
        const wrapped = doc.splitTextToSize(line, maxWidth);
        y = ensurePageSpace(doc, y, wrapped.length * 5 + 3);
        doc.text(wrapped, margin, y);
        y += wrapped.length * 4.8 + 2;
      });
      y += 3;
    }
  }

  if (profile.visibility.skills && profile.skills.length > 0) {
    drawSectionHeading('Core Skills & Competencies');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...SLATE_TEXT);
    const wrapped = doc.splitTextToSize(profile.skills.join('  •  '), maxWidth);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 5 + 5;
  }

  if (profile.visibility.experience && profile.experience.length > 0) {
    drawSectionHeading('Experience');
    profile.experience.forEach((exp) => {
      y = ensurePageSpace(doc, y, 16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...BRAND_NAVY);
      doc.text(`${exp.role} — ${exp.organization}`, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED_TEXT);
      doc.text(exp.period || '', pageWidth - margin, y, { align: 'right' });
      y += 4.8;
      if (exp.summary) {
        doc.setFontSize(9);
        doc.setTextColor(...SLATE_TEXT);
        const lines = doc.splitTextToSize(exp.summary, maxWidth);
        doc.text(lines, margin, y);
        y += lines.length * 4.5 + 3;
      } else {
        y += 2;
      }
    });
    y += 2;
  }

  if (profile.visibility.projects && profile.projects.length > 0) {
    drawSectionHeading('Featured Projects');
    profile.projects.forEach((proj) => {
      y = ensurePageSpace(doc, y, 16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...BRAND_NAVY);
      doc.text(proj.title, margin, y);
      y += 4.5;
      if (proj.summary) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...SLATE_TEXT);
        const lines = doc.splitTextToSize(proj.summary, maxWidth);
        doc.text(lines, margin, y);
        y += lines.length * 4.5;
      }
      const meta = [
        proj.techStack?.length ? `Stack: ${proj.techStack.join(', ')}` : '',
        proj.repoUrl ? `Repo: ${proj.repoUrl}` : '',
        proj.demoUrl ? `Demo: ${proj.demoUrl}` : '',
      ].filter(Boolean);
      if (meta.length > 0) {
        doc.setFontSize(8.2);
        doc.setTextColor(...MUTED_TEXT);
        const mLines = doc.splitTextToSize(meta.join('  |  '), maxWidth);
        doc.text(mLines, margin, y + 1);
        y += mLines.length * 4 + 3;
      } else {
        y += 3;
      }
    });
  }

  if (profile.visibility.education && profile.education.length > 0) {
    drawSectionHeading('Education');
    profile.education.forEach((edu) => {
      y = ensurePageSpace(doc, y, 12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...BRAND_NAVY);
      doc.text(`${edu.degree}${edu.field ? ` in ${edu.field}` : ''}`, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED_TEXT);
      doc.text(edu.yearRange || '', pageWidth - margin, y, { align: 'right' });
      y += 4.5;
      doc.setTextColor(...SLATE_TEXT);
      doc.text(edu.institution, margin, y);
      y += 5.5;
    });
  }

  if (profile.visibility.certifications && profile.certifications.length > 0) {
    drawSectionHeading('Certifications');
    profile.certifications.forEach((cert) => {
      y = ensurePageSpace(doc, y, 10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...BRAND_NAVY);
      doc.text(cert.title, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED_TEXT);
      doc.text(`${cert.issuer}${cert.issueDate ? ` • ${cert.issueDate}` : ''}`, margin, y + 4.3);
      y += 9;
    });
  }

  if (profile.visibility.achievements && profile.achievements.length > 0) {
    drawSectionHeading('Achievements');
    profile.achievements.forEach((ach) => {
      y = ensurePageSpace(doc, y, 10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...BRAND_NAVY);
      doc.text(`• ${ach.title}${ach.date ? ` (${ach.date})` : ''}`, margin, y);
      y += 4.5;
      if (ach.description) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(...SLATE_TEXT);
        const lines = doc.splitTextToSize(ach.description, maxWidth - 4);
        doc.text(lines, margin + 3, y);
        y += lines.length * 4.3 + 2;
      }
    });
  }

  if (profile.visibility.links) {
    const linkEntries = [
      profile.links?.linkedin ? `LinkedIn: ${profile.links.linkedin}` : '',
      profile.links?.github ? `GitHub: ${profile.links.github}` : '',
      profile.links?.portfolio ? `Portfolio: ${profile.links.portfolio}` : '',
      profile.links?.website ? `Website: ${profile.links.website}` : '',
    ].filter(Boolean);
    if (linkEntries.length > 0) {
      drawSectionHeading('Professional Links');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(...SLATE_TEXT);
      linkEntries.forEach((entry) => {
        y = ensurePageSpace(doc, y, 6);
        doc.text(entry, margin, y);
        y += 4.8;
      });
    }
  }

  const safeSlug = profile.slug || 'profile';
  doc.save(`sricore-profile-${safeSlug}.pdf`);
}

/**
 * Generates an official client invoice / payment receipt PDF.
 */
export function exportInvoicePdf(params: {
  payment: Payment;
  clientName: string;
  companyName?: string;
  projectName?: string;
}): void {
  const { payment, clientName, companyName, projectName } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;

  doc.setFillColor(...BRAND_NAVY);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...BRAND_YELLOW);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SRI CORE SOLUTIONS', margin, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Software Engineering, AI/ML & Hardware Innovation', margin, 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...BRAND_YELLOW);
  doc.text('INVOICE / RECEIPT', pageWidth - margin, 18, { align: 'right' });

  const invoiceNo =
    payment.invoiceNumber ||
    `SCS-${String(payment.id || 'INV').slice(0, 8).toUpperCase()}`;

  let y = 48;
  doc.setTextColor(...BRAND_NAVY);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Billed To:', margin, y);
  doc.text('Invoice Details:', pageWidth - margin - 65, y);

  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_TEXT);
  doc.text(clientName || 'Client Account', margin, y);
  doc.text(`Invoice #: ${invoiceNo}`, pageWidth - margin - 65, y);

  y += 5.5;
  if (companyName) {
    doc.text(companyName, margin, y);
  }
  doc.text(`Date: ${formatDateValue(payment.createdAt || payment.date)}`, pageWidth - margin - 65, y);

  y += 5.5;
  doc.text(
    `Status: ${String(payment.status || 'PENDING').toUpperCase()}`,
    pageWidth - margin - 65,
    y
  );

  y += 14;
  // Summary Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y, pageWidth - margin * 2, 10, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...BRAND_NAVY);
  doc.text('Description', margin + 4, y + 6.5);
  doc.text('Type', margin + 92, y + 6.5);
  doc.text('Amount', pageWidth - margin - 4, y + 6.5, { align: 'right' });

  y += 10;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_TEXT);
  doc.rect(margin, y, pageWidth - margin * 2, 14, 'S');
  doc.text(projectName || payment.projectName || 'Engineering Engagement', margin + 4, y + 8.5);
  doc.text(String(payment.paymentType || 'milestone').replace('_', ' ').toUpperCase(), margin + 92, y + 8.5);
  const currency = payment.currency === 'USD' ? '$' : 'INR ';
  doc.setFont('helvetica', 'bold');
  doc.text(`${currency}${Number(payment.amount || 0).toLocaleString('en-IN')}`, pageWidth - margin - 4, y + 8.5, {
    align: 'right',
  });

  y += 24;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(`Payment Method: ${payment.method || 'UPI / Bank Transfer'}`, margin, y);
  y += 5.5;
  doc.text(
    `Reference / UTR: ${payment.transactionId || payment.paymentId || 'Pending submission'}`,
    margin,
    y
  );
  y += 5.5;
  doc.text(
    `Verification Status: ${String(payment.verificationStatus || payment.status || 'pending').toUpperCase()}`,
    margin,
    y
  );

  if (payment.refundStatus && payment.refundStatus !== 'none') {
    y += 8;
    doc.setTextColor(180, 83, 9);
    doc.text(
      `Refund Status: ${payment.refundStatus.toUpperCase()}${
        payment.refundAmount ? ` (${currency}${Number(payment.refundAmount).toLocaleString('en-IN')})` : ''
      }`,
      margin,
      y
    );
  }

  doc.setFontSize(8);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(
    'This is an electronically generated document from the Sri Core Solutions platform.',
    margin,
    280
  );

  doc.save(`${invoiceNo}.pdf`);
}

/**
 * Generates an Internship Completion Certificate PDF once requirements are fulfilled.
 */
export function exportInternshipCertificatePdf(params: {
  internName: string;
  programTitle: string;
  mentorName?: string;
  completedTasksCount: number;
  completionDate?: string;
  certificateId: string;
}): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Outer Navy Frame & Inner Gold Rule
  doc.setDrawColor(...BRAND_NAVY);
  doc.setLineWidth(4);
  doc.rect(10, 10, w - 20, h - 20);
  doc.setDrawColor(...BRAND_YELLOW);
  doc.setLineWidth(1.2);
  doc.rect(14, 14, w - 28, h - 28);

  doc.setTextColor(...BRAND_NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('SRI CORE SOLUTIONS', w / 2, 34, { align: 'center' });

  doc.setFontSize(28);
  doc.text('CERTIFICATE OF COMPLETION', w / 2, 56, { align: 'center' });

  doc.setDrawColor(...BRAND_YELLOW);
  doc.setLineWidth(1.5);
  doc.line(w / 2 - 40, 62, w / 2 + 40, 62);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...SLATE_TEXT);
  doc.text('This is to certify that', w / 2, 80, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(...BRAND_NAVY);
  doc.text(params.internName, w / 2, 96, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...SLATE_TEXT);
  const body = `has successfully completed the ${params.programTitle} internship track at Sri Core Solutions, delivering ${params.completedTasksCount} verified technical milestones under structured engineering mentorship.`;
  const wrapped = doc.splitTextToSize(body, 210);
  doc.text(wrapped, w / 2, 112, { align: 'center' });

  doc.setFontSize(10);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(`Issue Date: ${params.completionDate || new Date().toLocaleDateString('en-IN')}`, 40, 162);
  doc.text(`Mentor: ${params.mentorName || 'Sri Core Mentorship Panel'}`, w / 2, 162, {
    align: 'center',
  });
  doc.text(`Credential ID: ${params.certificateId}`, w - 40, 162, { align: 'right' });

  doc.save(`sricore-certificate-${params.certificateId}.pdf`);
}

/**
 * Generates a Mentor Student Performance Report PDF.
 */
export function exportStudentPerformanceReportPdf(params: {
  intern: User;
  mentorName: string;
  tasks: ProjectTask[];
  evaluations: Evaluation[];
  attendanceCount: number;
}): void {
  const { intern, mentorName, tasks, evaluations, attendanceCount } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;

  doc.setFillColor(...BRAND_NAVY);
  doc.rect(0, 0, pageWidth, 32, 'F');
  doc.setFillColor(...BRAND_YELLOW);
  doc.rect(0, 32, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('INTERN PERFORMANCE REPORT', margin, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Sri Core Solutions Mentorship Evaluation  •  Generated ${new Date().toLocaleDateString('en-IN')}`, margin, 24);

  const internName = `${intern.firstName || ''} ${intern.lastName || ''}`.trim() || intern.email;
  const completedCount = tasks.filter((t) => t.status === 'COMPLETED').length;
  const avgScore =
    evaluations.length > 0
      ? Math.round(
          (evaluations.reduce((sum, e) => sum + (e.maxScore ? (e.score / e.maxScore) * 100 : e.score), 0) /
            evaluations.length)
        )
      : null;

  let y = 45;
  doc.setTextColor(...BRAND_NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Student / Intern: ${internName}`, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE_TEXT);
  y += 6;
  doc.text(`Assigned Mentor: ${mentorName}`, margin, y);
  y += 6;
  doc.text(
    `Tasks Completed: ${completedCount} / ${tasks.length}   |   Attendance Logs: ${attendanceCount}   |   Avg Evaluation: ${
      avgScore !== null ? `${avgScore}%` : 'Pending'
    }`,
    margin,
    y
  );

  y += 12;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...BRAND_NAVY);
  doc.text('ASSIGNMENT SUMMARY', margin, y);
  y += 6;

  tasks.slice(0, 20).forEach((task) => {
    y = ensurePageSpace(doc, y, 12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...BRAND_NAVY);
    doc.text(`• ${task.title}`, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...MUTED_TEXT);
    doc.text(
      `${task.status}${typeof task.score === 'number' ? ` (${task.score}/${task.maxScore || 100})` : ''}`,
      pageWidth - margin,
      y,
      { align: 'right' }
    );
    y += 5;
  });

  if (evaluations.length > 0) {
    y += 6;
    y = ensurePageSpace(doc, y, 16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...BRAND_NAVY);
    doc.text('EVALUATION FEEDBACK', margin, y);
    y += 6;
    evaluations.slice(0, 10).forEach((ev) => {
      y = ensurePageSpace(doc, y, 16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(`${ev.taskTitle || ev.period || 'Evaluation'} — ${ev.score}/${ev.maxScore}`, margin, y);
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...SLATE_TEXT);
      const lines = doc.splitTextToSize(ev.feedback, pageWidth - margin * 2);
      doc.text(lines, margin, y);
      y += lines.length * 4.5 + 4;
    });
  }

  doc.save(`performance-report-${internName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}
