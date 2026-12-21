import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { AssessmentCertificate, AssessmentResult } from '../../types/coding';
import { formatDateOnly, formatTimestamp } from './constants';

export function downloadResultReportPdf(result: AssessmentResult) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  // Brand header bar (Black + Yellow/Amber accent)
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595.28, 92, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 92, 595.28, 5, 'F');

  doc.setTextColor(245, 158, 11);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('SRI CORE SOLUTIONS', 40, 36);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.text('Python Coding Assessment Report', 40, 62);

  doc.setTextColor(203, 213, 225);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 78);

  // Summary card
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Candidate & Assessment Summary', 40, 124);

  autoTable(doc, {
    startY: 134,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 9 },
    bodyStyles: { fontSize: 9.5, textColor: [30, 41, 59] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 150 } },
    body: [
      ['Candidate Name', result.userName || 'N/A'],
      ['Email', result.userEmail || 'N/A'],
      ['Assessment', result.assessmentTitle],
      ['Submission Date', formatTimestamp(result.submittedAt)],
      ['Marks Obtained', `${result.marksObtained} / ${result.totalMarks} (${result.percentage.toFixed(1)}%)`],
      ['Result Status', result.passed ? 'PASSED' : 'NOT PASSED'],
      ['Correct / Incorrect', `${result.correctCount} correct  |  ${result.incorrectCount} incorrect`],
    ],
  });

  // Topic performance
  const afterSummaryY = (doc as any).lastAutoTable.finalY + 22;
  if (result.topicPerformance && result.topicPerformance.length > 0) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Performance by Topic', 40, afterSummaryY);

    autoTable(doc, {
      startY: afterSummaryY + 8,
      theme: 'striped',
      headStyles: { fillColor: [217, 119, 6], textColor: [255, 255, 255], fontSize: 9 },
      bodyStyles: { fontSize: 9 },
      head: [['Topic', 'Marks', 'Questions Passed', 'Accuracy']],
      body: result.topicPerformance.map((tp) => [
        tp.topic,
        `${tp.marksObtained} / ${tp.maxMarks}`,
        `${tp.passedCount} / ${tp.questionsCount}`,
        `${tp.percentage.toFixed(1)}%`,
      ]),
    });
  }

  // Question breakdown
  const afterTopicY = ((doc as any).lastAutoTable?.finalY || afterSummaryY) + 22;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Question Breakdown', 40, afterTopicY);

  autoTable(doc, {
    startY: afterTopicY + 8,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [['Question', 'Type', 'Topic', 'Status', 'Tests', 'Marks']],
    body: result.questionResults.map((qr) => [
      qr.questionTitle,
      qr.questionType.replace(/_/g, ' '),
      qr.topic,
      qr.status,
      qr.testCasesTotal > 0 ? `${qr.testCasesPassed}/${qr.testCasesTotal}` : '-',
      `${qr.marksObtained}/${qr.maxMarks}`,
    ]),
  });

  if (result.evaluatorFeedback) {
    const fbY = ((doc as any).lastAutoTable?.finalY || 500) + 24;
    if (fbY < 740) {
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text('Evaluator Feedback', 40, fbY);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      const lines = doc.splitTextToSize(result.evaluatorFeedback, 515);
      doc.text(lines, 40, fbY + 16);
    }
  }

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Sri Core Solutions — Official Coding Assessment Evaluation Report. Confidential.',
    40,
    812
  );

  const safeName = result.assessmentTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase();
  doc.save(`sricore_result_${safeName}_${result.id || 'report'}.pdf`);
}

export async function downloadCertificatePdf(certificate: AssessmentCertificate) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const W = 841.89;
  const H = 595.28;

  // Background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, W, H, 'F');

  // Borders (Black outer, Gold/Amber inner)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(14);
  doc.rect(18, 18, W - 36, H - 36);

  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(3);
  doc.rect(34, 34, W - 68, H - 68);

  // Corner accent bars
  doc.setFillColor(245, 158, 11);
  doc.rect(34, 34, 160, 10, 'F');
  doc.rect(W - 194, H - 44, 160, 10, 'F');

  // Company title
  doc.setTextColor(217, 119, 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(certificate.companyName.toUpperCase(), W / 2, 92, { align: 'center' });

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('PYTHON CODING ASSESSMENT PLATFORM', W / 2, 110, { align: 'center' });

  // Certificate heading
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(34);
  doc.text('CERTIFICATE OF ACHIEVEMENT', W / 2, 168, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(71, 85, 105);
  doc.text('This is proudly presented to', W / 2, 206, { align: 'center' });

  // Student name
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(30);
  doc.text(certificate.studentName, W / 2, 252, { align: 'center' });

  // Underline
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(1.5);
  doc.line(W / 2 - 180, 264, W / 2 + 180, 264);

  // Body text
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(51, 65, 85);
  doc.text('for successfully completing the Python Coding Assessment', W / 2, 298, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(180, 83, 9);
  doc.text(certificate.assessmentTitle, W / 2, 330, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Score: ${certificate.score} / ${certificate.totalMarks} (${certificate.percentage.toFixed(1)}%)   |   Completed: ${formatDateOnly(certificate.completionDate)}`,
    W / 2,
    364,
    { align: 'center' }
  );

  // Signature block (left)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(1);
  doc.line(90, 472, 290, 472);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(certificate.signerName, 190, 492, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(certificate.signerTitle, 190, 508, { align: 'center' });

  // Certificate ID block (center)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Certificate ID: ${certificate.certificateId}`, W / 2, 488, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Verify at: ${certificate.verificationUrl}`, W / 2, 506, { align: 'center' });

  // Real QR Code (right)
  try {
    const qrDataUrl = await QRCode.toDataURL(certificate.verificationUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    doc.addImage(qrDataUrl, 'PNG', W - 180, 412, 100, 100);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Scan to Verify', W - 130, 524, { align: 'center' });
  } catch (err) {
    console.warn('Could not embed QR code:', err);
  }

  doc.save(`SriCore_Certificate_${certificate.certificateId}.pdf`);
}
