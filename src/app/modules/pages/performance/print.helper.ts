import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

let logoBase64: string | null = null;
let schoolLogoBase64: string | null = null;

const getLogoBase64 = async (): Promise<string> => {
  if (logoBase64) return logoBase64;
  try {
    const response = await fetch('/assets/z7i_logo.png');
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        logoBase64 = reader.result as string;
        resolve(logoBase64);
      };
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
};

const getSchoolLogoBase64 = async (): Promise<string> => {
  if (schoolLogoBase64) return schoolLogoBase64;
  try {
    const response = await fetch('/assets/suguna_pip_logo.jpeg');
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => { schoolLogoBase64 = reader.result as string; resolve(schoolLogoBase64!); };
      reader.readAsDataURL(blob);
    });
  } catch { return ''; }
};

export interface PrintStudent {
  studentName: string;
  admissionNo: string;
  classNo: number | null;
  programName: string;
  batchCode: string;
  academicYear?: string;
  section?: string;
}

export interface PrintMockExam {
  examId: string;
  examName: string;
  syncedAt: number;
  obtainedMarks: number;
  totalMarks: number;
  rank: number | null;
  sectionResults: {
    sectionId: string;
    subjectName: string;
    obtainedMarks: number;
    totalMarks: number;
  }[];
}

export interface PrintSchoolExam {
  examId?: string;
  examName: string;
  examDate: number;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number | null;
  subjects: {
    subjectName: string;
    obtainedMarks: number;
    maxMarks: number | null;
    grade: string | null;
    avgObtained?: number | null;
    maxObtained?: number | null;
  }[];
}

export interface SectionStats {
  sectionId: string;
  subjectName: string;
  avgObtained: number;
  maxObtained: number;
}

const formatDate = (ts: number): string => {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
};

const formatDateDMY = (ts: number): string => {
  if (!ts) return '—';
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
};

const formatMonthYear = (ts: number): string => {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

const ROMAN_NUMERALS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const toRoman = (num: number | null): string => {
  if (num == null) return '—';
  return num >= 1 && num <= 12 ? ROMAN_NUMERALS[num] : String(num);
};

const SUBJECT_ABBREV: Record<string, string> = {
  english: 'ENG', hindi: 'HIN', tamil: 'TAM', mathematics: 'MATH', maths: 'MATH',
  science: 'SCI', 'social science': 'SOC', telugu: 'TEL', kannada: 'KAN',
  malayalam: 'MAL', 'computer science': 'COMP', 'physical education': 'PE',
};
const subjectAbbrev = (name: string): string => {
  if (!name) return '—';
  const key = name.trim().toLowerCase();
  return SUBJECT_ABBREV[key] || name.trim().slice(0, 4).toUpperCase();
};

const GRADE_BANDS = [
  { desc: '91-100', grade: 'A1' },
  { desc: '81-90', grade: 'A2' },
  { desc: '71-80', grade: 'B1' },
  { desc: '61-70', grade: 'B2' },
  { desc: '51-60', grade: 'C1' },
  { desc: '41-50', grade: 'C2' },
  { desc: '33-40', grade: 'D' },
  { desc: '0-32', grade: 'E' },
];

const SCHOOL_NAME = 'SUGUNA PIP SCHOOL';
const SCHOOL_AFFILIATION = '(A CBSE Affiliated Senior Secondary School)';
const SCHOOL_ADDRESS = 'Nehru Nagar, Kalapatty Road, Coimbatore – 641014';
const SCHOOL_PHONE = '+91 75026 89000';
const SCHOOL_WEBSITE = 'www.sugunapips.in';

// ─────────────────────────────────────────────────────────────────────────────
// CPT PRINT HTML
// ─────────────────────────────────────────────────────────────────────────────

// Shared CSS for one exam scorecard block, used by both the standalone
// single-student document and the bulk wrapAllPages() document.
const REPORT_COMMON_CSS = `
    .header-divider { border: none; border-top: 1px solid #333; margin: 10px 0 14px; }
    .report-main-title { text-align: center; font-size: 15pt; font-weight: 700; color: #111; margin-bottom: 12px; }
    .section-heading { font-size: 11pt; font-weight: 700; color: #111; margin-bottom: 6px; }
    .scorecard-heading { text-align: center; font-size: 11.5pt; font-weight: 700; color: #111; margin: 12px 0 8px; }
    .student-details-table { border-collapse: collapse; margin-bottom: 10px; font-size: 10.5pt; }
    .student-details-table td { padding: 2px 6px 2px 0; vertical-align: top; }
    .student-details-table td.lbl { font-weight: 700; white-space: nowrap; width: 105px; }
    .student-details-table td.sep { font-weight: 700; width: 10px; }
    .exam-block { margin-bottom: 18px; page-break-inside: avoid; break-inside: avoid; }
    .exam-heading { font-size: 11pt; font-weight: 700; color: #111; margin-bottom: 6px; }
    .marks-table { width: 100%; border-collapse: collapse; font-size: 10pt; margin-bottom: 8px; }
    .marks-table th { border: 1px solid #000; padding: 6px 10px; font-weight: 700; text-align: center; background: #fff; }
    .marks-table td { border: 1px solid #000; padding: 6px 10px; text-align: center; background: #fff; }
    .marks-table tr.total-row td { font-weight: 700; }
    .ab-mark { color: #dc2626; font-weight: 700; }
    .report-signoff { margin-top: 18px; font-size: 10.5pt; color: #222; }
    .report-signoff .team { font-weight: 700; color: #111; margin-top: 2px; }
`;

const esc = (v: any): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const buildStudentDetailsHtml = (student: PrintStudent): string => `
  <div class="section-heading">Student Details</div>
  <table class="student-details-table">
    <tbody>
      <tr><td class="lbl">Name</td><td class="sep">:</td><td>${esc(student.studentName || '—')}</td></tr>
      <tr><td class="lbl">Enrollment No</td><td class="sep">:</td><td>${esc(student.admissionNo || '—')}</td></tr>
      <tr><td class="lbl">Batch Name</td><td class="sep">:</td><td>${esc(student.batchCode || '—')}</td></tr>
      <tr><td class="lbl">Program</td><td class="sep">:</td><td>${esc(student.programName || '—')}</td></tr>
    </tbody>
  </table>
`;

const buildCPTExamTableHtml = (
  exam: PrintMockExam,
  batchStatsMap: Map<string, SectionStats[]>,
  highestTotalMap?: Map<string, number>,
): string => {
  const stats = batchStatsMap.get(exam.examId) || [];
  const statsMap = new Map(stats.map((s) => [s.sectionId, s]));
  const highestTotal = highestTotalMap?.get(exam.examId);
  const examName = exam.examName || 'Exam';

  let avgTotal = 0;
  let avgTotalKnown = false;
  const rows = (exam.sectionResults || [])
    .map((sec: any) => {
      const stat = statsMap.get(sec.sectionId);
      if (stat) {
        avgTotal += stat.avgObtained;
        avgTotalKnown = true;
      }
      const isAb = sec.isAbsent === true || String(sec.obtainedMarks ?? '').trim().toUpperCase() === 'AB';
      const yourMarks = isAb ? 'AB' : (sec.obtainedMarks ?? '—');
      return `
      <tr>
        <td>${esc(sec.subjectName || sec.sectionId || '—')}</td>
        <td class="${isAb ? 'ab-mark' : ''}">${esc(yourMarks)}</td>
        <td>${sec.totalMarks ?? '—'}</td>
        <td>${stat ? stat.maxObtained : '—'}</td>
        <td>${stat ? Math.round(stat.avgObtained) : '—'}</td>
      </tr>`;
    })
    .join('');

  const isOverallAb =
    (exam as any).isAbsent === true ||
    String(exam.obtainedMarks ?? '').trim().toUpperCase() === 'AB' ||
    ((exam.sectionResults || []).length > 0 &&
      (exam.sectionResults || []).every((s: any) => s.isAbsent === true));

  return `
    <div class="exam-block">
      <div class="exam-heading">Exam Name: ${esc(examName)}</div>
      <table class="marks-table">
        <thead>
          <tr>
            <th>Subject</th>
            <th>Your Marks</th>
            <th>Out of</th>
            <th>Highest</th>
            <th>Average</th>
          </tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="5" style="text-align:center;color:#888;">No subject data</td></tr>'}
          <tr class="total-row">
            <td>Total</td>
            <td class="${isOverallAb ? 'ab-mark' : ''}">${isOverallAb ? 'AB' : (exam.obtainedMarks ?? '—')}</td>
            <td>${exam.totalMarks ?? '—'}</td>
            <td>${highestTotal != null ? highestTotal : '—'}</td>
            <td>${avgTotalKnown ? Math.round(avgTotal) : '—'}</td>
          </tr>
        </tbody>
      </table>
    </div>`;
};

export const buildCPTPrintHtml = async (
  student: PrintStudent,
  mockExams: PrintMockExam[],
  batchStatsMap: Map<string, SectionStats[]>,
  highestTotalMap?: Map<string, number>,
): Promise<string> => {
  const pageHtml = await buildCPTPageHtml(student, mockExams, batchStatsMap, highestTotalMap);
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Academic Performance Report — ${esc(student.studentName)}</title>
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11pt; color: #111; padding: 20px 30px; }
        .page { page-break-after: always; }
        .page:last-child { page-break-after: auto; }
        .logo-header { text-align: center; margin-bottom: 6px; }
        .logo-header img { display: block; margin: 0 auto; }
        ${REPORT_COMMON_CSS}
        @media print {
          body { padding: 8px 15px; }
          .page { page-break-after: always; }
          @page { margin: 10mm 12mm; }
        }
      </style>
    </head>
    <body>
      ${pageHtml}
    </body>
    </html>`;
};

// ─────────────────────────────────────────────────────────────────────────────
// SCHOOL PRINT HTML
// ─────────────────────────────────────────────────────────────────────────────

const computeCbseGrade = (pct: number | null): string => {
  if (pct == null || Number.isNaN(pct)) return '—';
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  if (pct >= 33) return 'D';
  return 'E';
};

const gradeBadgeClass = (grade: string): string => {
  const g = (grade || '').trim().toUpperCase();
  if (g === 'A1') return 'grade-a1';
  if (g === 'A2') return 'grade-a2';
  if (g === 'B1' || g === 'B2') return 'grade-b';
  if (g === 'C1' || g === 'C2') return 'grade-c';
  if (g === 'D' || g === 'E') return 'grade-d';
  return 'grade-neutral';
};

const formatBarVal = (v: number): string => {
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
};

// Shared CSS for one report-card block, used by both the standalone
// single-student document and the bulk wrapAllPages() document.
const SCHOOL_BLOCK_CSS = `
    .exam-block {
      background: #ffffff;
      padding: 0;
      margin-bottom: 0;
      min-height: 1080px;
      display: flex;
      flex-direction: column;
      page-break-inside: avoid;
      break-inside: avoid;
      font-family: 'Segoe UI', Arial, sans-serif;
      color: #0f172a;
    }
    .sp-header {
      background: #0d2553;
      color: #ffffff;
      padding: 16px 24px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 4px solid #f5b82e;
    }
    .sp-header-left {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .sp-logo-box {
      width: 58px;
      height: 58px;
      background: #ffffff;
      border-radius: 6px;
      padding: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .sp-logo-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .sp-school-name {
      font-size: 16pt;
      font-weight: 800;
      color: #f5b82e;
      letter-spacing: 0.4px;
      line-height: 1.15;
    }
    .sp-affiliation {
      font-size: 8.5pt;
      font-weight: 600;
      color: #ffffff;
      margin-top: 2px;
    }
    .sp-addr, .sp-contact {
      font-size: 7.8pt;
      color: #cbd5e1;
      margin-top: 1px;
    }
    .sp-header-right {
      text-align: right;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }
    .sp-pill {
      display: inline-block;
      border: 1px solid #f5b82e;
      color: #f5b82e;
      border-radius: 999px;
      padding: 3px 12px;
      font-size: 7.5pt;
      font-weight: 700;
      letter-spacing: 0.7px;
      text-transform: uppercase;
    }
    .sp-exam-name {
      font-size: 13pt;
      font-weight: 700;
      color: #f5b82e;
      margin-top: 8px;
      line-height: 1.2;
    }
    .sp-session {
      font-size: 8.5pt;
      color: #e2e8f0;
      margin-top: 2px;
    }
    .sp-body {
      padding: 16px 24px 12px;
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .sp-top-cards {
      display: flex;
      gap: 14px;
      margin-bottom: 16px;
    }
    .sp-student-card {
      flex: 1;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 16px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      row-gap: 10px;
      column-gap: 16px;
    }
    .sp-field-label {
      font-size: 7.2pt;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin-bottom: 2px;
    }
    .sp-field-val {
      font-size: 9.5pt;
      font-weight: 700;
      color: #0f172a;
    }
    .sp-overall-card {
      width: 215px;
      background: #0d2553;
      border-radius: 8px;
      padding: 12px 16px;
      text-align: center;
      color: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: center;
      flex-shrink: 0;
    }
    .sp-overall-label {
      font-size: 7.2pt;
      font-weight: 600;
      color: #cbd5e1;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .sp-overall-pct {
      font-size: 21pt;
      font-weight: 800;
      color: #f5b82e;
      line-height: 1.15;
      margin: 3px 0;
    }
    .sp-overall-sub {
      font-size: 7.8pt;
      color: #e2e8f0;
    }
    .sp-sec-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .sp-sec-title {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 9.5pt;
      font-weight: 800;
      color: #0d2553;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .sp-gold-bar {
      display: inline-block;
      width: 3px;
      height: 13px;
      background: #f5b82e;
      border-radius: 2px;
    }
    .sp-table-wrap {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
      margin-bottom: 16px;
    }
    .sp-marks-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9pt;
    }
    .sp-marks-table th {
      background: #0d2553;
      color: #ffffff;
      padding: 8px 12px;
      font-size: 7.8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      text-align: center;
    }
    .sp-marks-table th:first-child { text-align: left; }
    .sp-marks-table td {
      padding: 7px 12px;
      border-bottom: 1px solid #f1f5f9;
      text-align: center;
      color: #1e293b;
      background: #ffffff;
    }
    .sp-marks-table td:first-child { text-align: left; font-weight: 500; }
    .sp-marks-table tr.sp-total-row td {
      background: #f8fafc;
      font-weight: 700;
      color: #0f172a;
      border-bottom: none;
      border-top: 1px solid #e2e8f0;
    }
    .sp-grade-pill {
      display: inline-block;
      min-width: 28px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 7.8pt;
      font-weight: 700;
      text-align: center;
    }
    .grade-a1 { background: #dcfce7; color: #15803d; }
    .grade-a2 { background: #dbeafe; color: #1d4ed8; }
    .grade-b { background: #fef3c7; color: #b45309; }
    .grade-c { background: #ffedd5; color: #c2410c; }
    .grade-d { background: #fee2e2; color: #b91c1c; }
    .grade-neutral { background: #f1f5f9; color: #334155; }
    .sp-legend {
      display: flex;
      gap: 14px;
      font-size: 8pt;
      color: #334155;
      align-items: center;
    }
    .sp-legend-item { display: flex; align-items: center; gap: 5px; }
    .sp-legend-dot {
      display: inline-block;
      width: 9px;
      height: 9px;
      border-radius: 2px;
    }
    .sp-legend-dot.student { background: #0d2553; }
    .sp-legend-dot.highest { background: #f5b82e; }
    .sp-legend-dot.average { background: #64748b; }
    .sp-chart-card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 16px 10px;
      margin-bottom: 16px;
      background: #ffffff;
    }
    .sp-chart-inner {
      display: flex;
      align-items: stretch;
      height: 175px;
    }
    .sp-y-title {
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      font-size: 7.5pt;
      color: #64748b;
      text-align: center;
      padding-left: 4px;
      margin-right: 4px;
    }
    .sp-ygrid {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      font-size: 7.5pt;
      color: #64748b;
      padding-right: 8px;
      text-align: right;
      width: 28px;
      padding-bottom: 18px;
    }
    .sp-plot-area {
      flex: 1;
      position: relative;
      display: flex;
      flex-direction: column;
    }
    .sp-bars-stage {
      flex: 1;
      position: relative;
      display: flex;
      align-items: flex-end;
      gap: 8px;
      border-bottom: 1px solid #cbd5e1;
      padding: 0 10px;
    }
    .sp-gridline {
      position: absolute;
      left: 0;
      right: 0;
      border-top: 1px dashed #e2e8f0;
      pointer-events: none;
    }
    .sp-bar-group {
      flex: 1;
      height: 100%;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      position: relative;
      z-index: 1;
    }
    .sp-bar-set {
      width: 100%;
      max-width: 68px;
      height: 100%;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 3px;
    }
    .sp-bar-col {
      flex: 1;
      max-width: 18px;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      align-items: center;
    }
    .sp-bar-val {
      font-size: 6.5pt;
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 2px;
      line-height: 1;
    }
    .sp-bar-fill {
      width: 100%;
      border-radius: 2px 2px 0 0;
    }
    .sp-bar-fill.student { background: #0d2553; }
    .sp-bar-fill.highest { background: #f5b82e; }
    .sp-bar-fill.average { background: #64748b; }
    .sp-x-labels {
      display: flex;
      gap: 8px;
      padding: 5px 10px 0;
      height: 18px;
    }
    .sp-x-label {
      flex: 1;
      text-align: center;
      font-size: 7.5pt;
      font-weight: 700;
      color: #334155;
    }
    .sp-ind-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8pt;
    }
    .sp-ind-table th {
      background: #0d2553;
      color: #ffffff;
      padding: 6px 8px;
      font-weight: 600;
      text-align: center;
      border-right: 1px solid #1e3a6d;
    }
    .sp-ind-table th:first-child { text-align: left; padding-left: 12px; }
    .sp-ind-table th:last-child { border-right: none; }
    .sp-ind-table td {
      background: #ffffff;
      color: #0f172a;
      padding: 6px 8px;
      text-align: center;
      font-weight: 700;
      border-right: 1px solid #f1f5f9;
    }
    .sp-ind-table td:first-child { text-align: left; padding-left: 12px; font-weight: 600; color: #334155; }
    .sp-ind-table td:last-child { border-right: none; }
    .sp-footer {
      margin-top: auto;
      padding: 14px 24px 12px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: flex-end;
      align-items: flex-end;
    }
    .sp-issued {
      text-align: right;
      font-size: 7.5pt;
      color: #64748b;
      line-height: 1.4;
    }
    .sp-issued strong { color: #334155; }
`;

// One complete report-card block (header + marks table + chart + indicators)
// for a single exam. The chart shows Student/Highest/Average per subject —
// avgObtained/maxObtained now come embedded directly on each subject from
// performance/student/school-list, on the same maxMarks scale as the
// student's own obtainedMarks, so all three bars stay proportionally
// comparable even where maxMarks itself looks off for a given record.
const buildSchoolExamBlockHtml = (
  student: PrintStudent,
  exam: PrintSchoolExam,
  logoHtml: string,
): string => {
  const subjects = exam.subjects || [];
  const hasBatchStats = subjects.some((s) => s.avgObtained != null || s.maxObtained != null);

  let sumMax = 0;
  let sumObt = 0;
  const rows = subjects
    .map((sub) => {
      const maxM = sub.maxMarks != null ? Number(sub.maxMarks) : null;
      const obtM = sub.obtainedMarks != null ? Number(sub.obtainedMarks) : null;
      if (maxM != null && !Number.isNaN(maxM)) sumMax += maxM;
      if (obtM != null && !Number.isNaN(obtM)) sumObt += obtM;
      const pctVal = maxM && obtM != null ? Math.round((obtM / maxM) * 100) : null;
      const grade = (sub.grade || '').trim() || computeCbseGrade(pctVal);
      return `
      <tr>
        <td>${esc(sub.subjectName || '—')}</td>
        <td>${sub.maxMarks ?? '—'}</td>
        <td>${sub.obtainedMarks ?? '—'}</td>
        <td>${pctVal != null ? pctVal : '—'}</td>
        <td><span class="sp-grade-pill ${gradeBadgeClass(grade)}">${esc(grade)}</span></td>
      </tr>`;
    })
    .join('');

  const totalMax = exam.totalMarks ?? sumMax;
  const totalObt = exam.obtainedMarks ?? sumObt;
  const overallPctNum =
    exam.percentage != null
      ? Number(exam.percentage)
      : totalMax
      ? (totalObt / totalMax) * 100
      : null;
  const overallPctStr = overallPctNum != null ? overallPctNum.toFixed(1) : '—';
  const overallGrade = computeCbseGrade(overallPctNum);

  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  const bars = subjects
    .map((sub) => {
      const studentPct = sub.maxMarks ? (Number(sub.obtainedMarks || 0) / Number(sub.maxMarks)) * 100 : 0;
      const highestPct =
        sub.maxObtained != null && sub.maxMarks
          ? (Number(sub.maxObtained) / Number(sub.maxMarks)) * 100
          : null;
      const avgPct =
        sub.avgObtained != null && sub.maxMarks
          ? (Number(sub.avgObtained) / Number(sub.maxMarks)) * 100
          : null;
      const studentBar = `
          <div class="sp-bar-col">
            <div class="sp-bar-val">${formatBarVal(studentPct)}</div>
            <div class="sp-bar-fill student" style="height:${clamp(studentPct)}%;"></div>
          </div>`;
      const highestBar =
        highestPct != null
          ? `
          <div class="sp-bar-col">
            <div class="sp-bar-val">${formatBarVal(highestPct)}</div>
            <div class="sp-bar-fill highest" style="height:${clamp(highestPct)}%;"></div>
          </div>`
          : '';
      const avgBar =
        avgPct != null
          ? `
          <div class="sp-bar-col">
            <div class="sp-bar-val">${formatBarVal(avgPct)}</div>
            <div class="sp-bar-fill average" style="height:${clamp(avgPct)}%;"></div>
          </div>`
          : '';
      return `
      <div class="sp-bar-group">
        <div class="sp-bar-set">${studentBar}${highestBar}${avgBar}</div>
      </div>`;
    })
    .join('');

  const xLabels = subjects
    .map((sub) => `<div class="sp-x-label">${esc(subjectAbbrev(sub.subjectName))}</div>`)
    .join('');

  const reportDateStr = exam.examDate ? formatDateDMY(exam.examDate) : formatDateDMY(Date.now());
  const classSection = `${toRoman(student.classNo)}${student.section ? ' – ' + student.section : ''}`;

  return `
    <div class="exam-block">
      <div class="sp-header">
        <div class="sp-header-left">
          <div class="sp-logo-box">${logoHtml}</div>
          <div>
            <div class="sp-school-name">${SCHOOL_NAME}</div>
            <div class="sp-affiliation">${SCHOOL_AFFILIATION}</div>
            <div class="sp-addr">${SCHOOL_ADDRESS}</div>
            <div class="sp-contact">${SCHOOL_PHONE}  |  ${SCHOOL_WEBSITE}</div>
          </div>
        </div>
        <div class="sp-header-right">
          <div class="sp-pill">SCHOLASTIC PERFORMANCE</div>
          <div class="sp-exam-name">${esc(exam.examName || 'Exam')}</div>
          ${student.academicYear ? `<div class="sp-session">Academic Session ${esc(student.academicYear)}</div>` : ''}
        </div>
      </div>

      <div class="sp-body">
        <div class="sp-top-cards">
          <div class="sp-student-card">
            <div>
              <div class="sp-field-label">NAME OF THE STUDENT</div>
              <div class="sp-field-val">${esc(student.studentName || '—')}</div>
            </div>
            <div>
              <div class="sp-field-label">STUDENT ID NO.</div>
              <div class="sp-field-val">${esc(student.admissionNo || '—')}</div>
            </div>
            <div>
              <div class="sp-field-label">CLASS &amp; SECTION</div>
              <div class="sp-field-val">${esc(classSection)}</div>
            </div>
            <div>
              <div class="sp-field-label">REPORT DATE</div>
              <div class="sp-field-val">${esc(reportDateStr)}</div>
            </div>
          </div>
          <div class="sp-overall-card">
            <div class="sp-overall-label">OVERALL PERCENTAGE</div>
            <div class="sp-overall-pct">${overallPctStr !== '—' ? overallPctStr + '%' : '—'}</div>
            <div class="sp-overall-sub">Total: ${totalObt ?? '—'} / ${totalMax ?? '—'} &nbsp;•&nbsp; Grade: ${esc(overallGrade)}</div>
          </div>
        </div>

        <div class="sp-sec-head">
          <div class="sp-sec-title"><span class="sp-gold-bar"></span> SUBJECT-WISE MARKS BREAKDOWN</div>
        </div>
        <div class="sp-table-wrap">
          <table class="sp-marks-table">
            <thead>
              <tr>
                <th>SUBJECTS</th>
                <th>MAX MARK</th>
                <th>${esc((exam.examName || 'MARKS').toUpperCase())}</th>
                <th>PERCENTAGE (%)</th>
                <th>GRADE</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="5" style="text-align:center;color:#888;">No subject data</td></tr>'}
              <tr class="sp-total-row">
                <td>Overall Total / Percentage</td>
                <td>${totalMax ?? '—'}</td>
                <td>${totalObt ?? '—'}</td>
                <td>${overallPctStr !== '—' ? overallPctStr + '%' : '—'}</td>
                <td><span class="sp-grade-pill ${gradeBadgeClass(overallGrade)}">${esc(overallGrade)}</span></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="sp-sec-head">
          <div class="sp-sec-title"><span class="sp-gold-bar"></span> PERFORMANCE COMPARISON (MARKS %)</div>
          <div class="sp-legend">
            <span class="sp-legend-item"><span class="sp-legend-dot student"></span>Student Score</span>
            ${hasBatchStats ? '<span class="sp-legend-item"><span class="sp-legend-dot highest"></span>Highest Score</span>' : ''}
            ${hasBatchStats ? '<span class="sp-legend-item"><span class="sp-legend-dot average"></span>Average Score</span>' : ''}
          </div>
        </div>
        <div class="sp-chart-card">
          <div class="sp-chart-inner">
            <div class="sp-y-title">Mark, Average (%)</div>
            <div class="sp-ygrid">
              <span>100</span><span>80</span><span>60</span><span>40</span><span>20</span><span>0</span>
            </div>
            <div class="sp-plot-area">
              <div class="sp-bars-stage">
                <div class="sp-gridline" style="top:0%;"></div>
                <div class="sp-gridline" style="top:20%;"></div>
                <div class="sp-gridline" style="top:40%;"></div>
                <div class="sp-gridline" style="top:60%;"></div>
                <div class="sp-gridline" style="top:80%;"></div>
                ${bars}
              </div>
              <div class="sp-x-labels">${xLabels}</div>
            </div>
          </div>
        </div>

        <div class="sp-sec-head">
          <div class="sp-sec-title"><span class="sp-gold-bar"></span> DESCRIPTIVE INDICATORS (SCHOLASTIC)</div>
        </div>
        <div class="sp-table-wrap" style="margin-bottom:0;">
          <table class="sp-ind-table">
            <thead>
              <tr>
                <th>Mark Range</th>
                ${GRADE_BANDS.map((b) => `<th>${b.desc.replace('-', '–')}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Grade</td>
                ${GRADE_BANDS.map((b) => `<td>${b.grade}</td>`).join('')}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="sp-footer">
        <div class="sp-issued">
          <div>Issued on: <strong>${esc(reportDateStr)}</strong></div>
          <div>Suguna PIP School • Coimbatore</div>
        </div>
      </div>
    </div>`;
};

const buildSchoolExamTableHtml = (exam: PrintSchoolExam): string => {
  const subjects = exam.subjects || [];
  let highestSum = 0;
  let hasHighest = false;
  let avgSum = 0;
  let hasAvg = false;

  const rows = subjects
    .map((sub) => {
      if (sub.maxObtained != null) {
        highestSum += Number(sub.maxObtained);
        hasHighest = true;
      }
      if (sub.avgObtained != null) {
        avgSum += Number(sub.avgObtained);
        hasAvg = true;
      }
      const isAb = String(sub.obtainedMarks ?? '').trim().toUpperCase() === 'AB';
      return `
      <tr>
        <td>${esc(sub.subjectName || '—')}</td>
        <td class="${isAb ? 'ab-mark' : ''}">${isAb ? 'AB' : (sub.obtainedMarks ?? '—')}</td>
        <td>${sub.maxMarks ?? '—'}</td>
        <td>${sub.maxObtained != null ? Math.round(sub.maxObtained) : '—'}</td>
        <td>${sub.avgObtained != null ? Math.round(sub.avgObtained) : '—'}</td>
      </tr>`;
    })
    .join('');

  return `
    <div class="exam-block">
      <div class="exam-heading">Exam Name: ${esc(exam.examName || 'School Exam')}</div>
      <table class="marks-table">
        <thead>
          <tr>
            <th>Subject</th>
            <th>Your Marks</th>
            <th>Out of</th>
            <th>Highest</th>
            <th>Average</th>
          </tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="5" style="text-align:center;color:#888;">No subject data</td></tr>'}
          <tr class="total-row">
            <td>Total</td>
            <td>${exam.obtainedMarks ?? '—'}</td>
            <td>${exam.totalMarks ?? '—'}</td>
            <td>${hasHighest ? Math.round(highestSum) : '—'}</td>
            <td>${hasAvg ? Math.round(avgSum) : '—'}</td>
          </tr>
        </tbody>
      </table>
    </div>`;
};

export const buildSchoolPrintHtml = async (
  student: PrintStudent,
  schoolExams: PrintSchoolExam[],
): Promise<string> => {
  const pageHtml = await buildSchoolPageHtml(student, schoolExams);
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Scholastic Performance — ${esc(student.studentName)}</title>
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11pt; color: #111; padding: 0; }
        .page { page-break-after: always; }
        .page:last-child { page-break-after: auto; }
        ${SCHOOL_BLOCK_CSS}
        @media print {
          body { padding: 0; }
          .page { page-break-after: always; }
          @page { margin: 8mm; }
        }
      </style>
    </head>
    <body>
      ${pageHtml}
    </body>
    </html>`;
};

// ─────────────────────────────────────────────────────────────────────────────
// OPEN PRINT WINDOW
// ─────────────────────────────────────────────────────────────────────────────
export const openPrintWindow = (html: string): void => {
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.onload = () => {
    setTimeout(() => win.print(), 300);
  };
};

export const buildCPTPageHtml = async (
  student: PrintStudent,
  mockExams: PrintMockExam[],
  batchStatsMap: Map<string, SectionStats[]>,
  highestTotalMap?: Map<string, number>,
): Promise<string> => {
  const logo = await getLogoBase64();
  const logoHtml = logo
    ? `<img src="${logo}" alt="Z7i" style="height:60px;max-width:200px;object-fit:contain;" />`
    : `<h2 style="font-size:18pt;font-weight:800;">Z7i INSTITUTE</h2>`;
  const examBlocksHtml = mockExams
    .map((exam: any) => buildCPTExamTableHtml(exam, batchStatsMap, highestTotalMap))
    .join('');

  return `
    <div class="page">
      <div class="logo-header">${logoHtml}</div>
      <hr class="header-divider" />
      <div class="report-main-title">Academic Performance Report</div>
      ${buildStudentDetailsHtml(student)}
      <div class="scorecard-heading">Score Card</div>
      ${examBlocksHtml || '<p style="text-align:center;color:#888;padding:20px;">No mock exam data available.</p>'}
      <div class="report-signoff">
        <div>Regards,</div>
        <div class="team">Team Z7i</div>
      </div>
    </div>`;
};

export const buildSchoolPageHtml = async (
  student: PrintStudent,
  schoolExams: PrintSchoolExam[],
): Promise<string> => {
  const logo = await getSchoolLogoBase64();
  const logoHtml = logo
    ? `<img src="${logo}" alt="Suguna PIP School" />`
    : `<span style="font-size:10pt;font-weight:800;color:#0d2553;">PIP</span>`;
  const examBlocksHtml = (schoolExams || [])
    .map((exam: any) => buildSchoolExamBlockHtml(student, exam, logoHtml))
    .join('');

  return `
    <div class="page">
      ${examBlocksHtml || '<p style="text-align:center;color:#888;padding:20px;">No school exam data available.</p>'}
    </div>`;
};

// export const wrapAllPages = (
//   pages: string[],
//   type: 'cpt' | 'school',
// ): string => {
//   const cptStyles = `
//     .logo-header { text-align:center; margin-bottom:16px; }
//     .logo-header h2 { font-size:20pt; font-weight:800; }
//     .logo-header p { font-size:10pt; color:#555; }
//     .student-table { width:100%; border-collapse:collapse; margin-bottom:20px; border:1px solid #ccc; }
//     .student-table th { background:#1a3a6b; color:#fff; text-align:center; padding:6px 10px; }
//     .student-table td { padding:5px 10px; border:1px solid #ccc; }
//     .student-table td:first-child { font-weight:600; width:160px; background:#f8f9fa; }
//     .exam-header { background:#1a56db; color:#fff; padding:6px 12px; font-size:10pt; font-weight:700; margin-bottom:0; }
//     .marks-table { width:100%; border-collapse:collapse; font-size:10pt; }
//     .marks-table th { background:#e8f0fe; border:1px solid #ccc; padding:5px 8px; font-weight:700; font-style:italic; }
//     .marks-table td { border:1px solid #ccc; padding:5px 8px; }
//     .total-row { display:flex; justify-content:space-between; padding:5px 10px; background:#f0f4ff; border:1px solid #ccc; border-top:none; font-size:10.5pt; }
//     .exam-block { margin-bottom:18px; page-break-inside: avoid; break-inside: avoid; }
//     .logo-header { text-align:center; margin-bottom:16px; }
//     .logo-header img { display:block; margin:0 auto; }`;

//   const schoolStyles = `
//     .school-header { text-align:center; margin-bottom:6px; }
//     .school-header h2 { font-size:16pt; font-weight:800; }
//     .school-header hr { border:1px solid #333; margin:6px 0; }
//     .exam-block { margin-bottom:22px; }
//     .school-exam-header { font-size:11pt; font-weight:700; text-decoration:underline; margin-bottom:6px; color:#1a3a6b; }
//     .student-meta { font-size:10pt; margin-bottom:8px; }
//     .marks-table { width:100%; border-collapse:collapse; font-size:10.5pt; margin-bottom:4px; }
//     .marks-table th { border:1px solid #333; padding:5px 10px; font-weight:700; background:#f0f0f0; }
//     .marks-table td { border:1px solid #333; padding:5px 10px; }
//     .marks-table tfoot td { font-weight:700; background:#f8f9fa; }`;

//   return `
//     <!DOCTYPE html>
//     <html>
//     <head>
//       <title>${type === 'cpt' ? 'CPT Results' : 'School Performance'}</title>
//       <style>
//         * { box-sizing:border-box; margin:0; padding:0; }
//         body { font-family:'Segoe UI',Arial,sans-serif; font-size:11pt; color:#111; padding:20px 30px; }
//         .page { page-break-after:always; }
//         .page:last-child { page-break-after:auto; }
//         .text-center { text-align:center !important; }
//         .fw-bold { font-weight:700; }
//         ${type === 'cpt' ? cptStyles : schoolStyles}
//         @media print {
//           body { padding:8px 15px; }
//           .page { page-break-after:always; }
//           @page { margin:10mm 12mm; }
//         }
//       </style>
//     </head>
//     <body>${pages.join('')}</body>
//     </html>`;
// };

export const wrapAllPages = (pages: string[], type: 'cpt' | 'school'): string => {
  const sharedStyles = type === 'school'
    ? SCHOOL_BLOCK_CSS
    : `
    .logo-header { text-align:center; margin-bottom:6px; }
    .logo-header img { display:block; margin:0 auto; }
    ${REPORT_COMMON_CSS}`;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>${type === 'cpt' ? 'Z7i Performance Report' : 'School Performance Report'}</title>
      <style>
        * { box-sizing:border-box; margin:0; padding:0; }
        body { font-family:'Segoe UI',Arial,sans-serif; font-size:11pt; color:#111; }
        .page { padding:${type === 'school' ? '0' : '20px 30px'}; }
        .text-center { text-align:center !important; }
        .fw-bold { font-weight:700; }
        ${sharedStyles}
      </style>
    </head>
    <body>${pages.join('')}</body>
    </html>`;
};

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const bigint = parseInt(full, 16);
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
};

export const exportToPdf = async (
  html: string,
  fileName: string = 'performance.pdf',
  pageBackground?: string,
): Promise<void> => {
  const container = document.createElement('div');
  container.style.cssText = `
    position: fixed;
    top: -9999px;
    left: -9999px;
    width: 794px;
    background: white;
    padding: 0;
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 11pt;
    color: #111;
    z-index: -1;
  `;
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  container.innerHTML = bodyMatch ? bodyMatch[1] : html;
  const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  if (styleMatch) {
    const styleEl = document.createElement('style');
    styleEl.textContent = styleMatch[1];
    container.prepend(styleEl);
  }
  document.body.appendChild(container);
  try {
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfWidth = 210;
    const pdfHeight = 297;
    const margin = 10;
    const blockGapMm = 6;
    const usableWidth = pdfWidth - margin * 2;
    const usableHeight = pdfHeight - margin * 2;
    const pxToMm = usableWidth / 794;
    const fillPageBackground = () => {
      if (!pageBackground) return;
      const [r, g, b] = hexToRgb(pageBackground);
      pdf.setFillColor(r, g, b);
      pdf.rect(0, 0, pdfWidth, pdfHeight, 'F');
    };
    fillPageBackground();
    let isFirst = true;
    let currentYMm = margin;
    const pageEls = container.querySelectorAll<HTMLElement>('.page');
    const pageList = pageEls.length ? Array.from(pageEls) : [container];

    for (const pageEl of pageList) {
      const imgs = pageEl.querySelectorAll('img');
      await Promise.all(Array.from(imgs).map(img =>
        new Promise<void>(resolve => {
          if (img.complete) resolve();
          else { img.onload = () => resolve(); img.onerror = () => resolve(); }
        })
      ));
      // .school-header is now nested inside .exam-block (the school report
      // card redesign), so it must not also be selected standalone here —
      // that would rasterize the header twice (once alone, once as part of
      // its parent .exam-block).
      const blocks = pageEl.querySelectorAll<HTMLElement>(
        '.logo-header,.student-table, .exam-block'
      );
      const blockList = blocks.length ? Array.from(blocks) : [pageEl];
      const renderScale = pageList.length > 5 || blockList.length > 5 ? 1.5 : 2;
      const jpegQuality = renderScale < 2 ? 0.85 : 0.92;
      for (const block of blockList) {
        block.style.pageBreakInside = 'avoid';
        block.style.breakInside = 'avoid';
        const canvas = await html2canvas(block, {
          scale: renderScale,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          width: 794,
          windowWidth: 794,
          logging: false
        });
        const imgData = canvas.toDataURL('image/jpeg', jpegQuality);
        const blockHeightMm = (canvas.height / renderScale) * pxToMm;
        if (!isFirst && currentYMm + blockHeightMm > pdfHeight - margin) {
          pdf.addPage();
          fillPageBackground();
          currentYMm = margin;
        }
        if (isFirst) {
          isFirst = false;
        }
        if (blockHeightMm > usableHeight) {
          const canvasWidth = canvas.width;
          const canvasHeight = canvas.height;
          const sliceHeightPx = Math.floor(usableHeight / pxToMm) * renderScale;
          let yPosPx = 0;
          while (yPosPx < canvasHeight) {
            const remainPx = canvasHeight - yPosPx;
            const currentSlicePx = Math.min(sliceHeightPx, remainPx);
            const currentSliceMm = (currentSlicePx / renderScale) * pxToMm;
            if (currentYMm + currentSliceMm > pdfHeight - margin && yPosPx > 0) {
              pdf.addPage();
              fillPageBackground();
              currentYMm = margin;
            }
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvasWidth;
            sliceCanvas.height = currentSlicePx;
            const ctx = sliceCanvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(canvas, 0, yPosPx, canvasWidth, currentSlicePx, 0, 0, canvasWidth, currentSlicePx);
            }
            const sliceData = sliceCanvas.toDataURL('image/jpeg', jpegQuality);
            pdf.addImage(sliceData, 'JPEG', margin, currentYMm, usableWidth, currentSliceMm);
            currentYMm += currentSliceMm;
            yPosPx += currentSlicePx;
          }
          currentYMm += blockGapMm;
        } else {
          pdf.addImage(imgData, 'JPEG', margin, currentYMm, usableWidth, blockHeightMm);
          currentYMm += blockHeightMm + blockGapMm;
        }
      }
      if (pageList.indexOf(pageEl) < pageList.length - 1) {
        pdf.addPage();
        fillPageBackground();
        currentYMm = margin;
        isFirst = false;
      }
    }
    pdf.save(fileName);
  } finally {
    document.body.removeChild(container);
  }
};

// export const exportToPdf = async (
//   html: string,
//   fileName: string = 'performance.pdf'
// ): Promise<void> => {
//   const container = document.createElement('div');
//   container.style.cssText = `
//     position: fixed;
//     top: -9999px;
//     left: -9999px;
//     width: 794px;
//     background: white;
//     padding: 20px 30px;
//     font-family: 'Segoe UI', Arial, sans-serif;
//     font-size: 11pt;
//     color: #111;
//     z-index: -1;
//   `;
//   const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
//   container.innerHTML = bodyMatch ? bodyMatch[1] : html;
//   const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
//   if (styleMatch) {
//     const styleEl = document.createElement('style');
//     styleEl.textContent = styleMatch[1];
//     container.prepend(styleEl);
//   }
//   document.body.appendChild(container);
//   try {
//     const pdf = new jsPDF('p', 'mm', 'a4');
//     const pageWidth = 794;
//     const a4HeightPx = 1123;
//     const pdfWidth = 210;
//     const pdfHeight = 297;
//     const margin = 10;
//     const pages = container.querySelectorAll<HTMLElement>('.page');
//     const pageList: HTMLElement[] = pages.length
//       ? Array.from(pages)
//       : [container];
//     let isFirst = true;
//     for (const page of pageList) {
//       page.style.pageBreakAfter = 'auto';
//       const canvas = await html2canvas(page, {
//         scale: 2,
//         useCORS: true,
//         allowTaint: true,
//         backgroundColor: '#ffffff',
//         width: pageWidth,
//         windowWidth: pageWidth
//       });
//       const imgData = canvas.toDataURL('image/jpeg', 0.95);
//       const canvasWidth = canvas.width;
//       const canvasHeight = canvas.height;
//       const ratio = (pdfWidth - margin * 2) / canvasWidth;
//       const imgHeightMm = canvasHeight * ratio;
//       const usableHeight = pdfHeight - margin * 2;
//       let yOffset = 0;
//       let remainingHeight = imgHeightMm;
//       while (remainingHeight > 0) {
//         if (!isFirst) pdf.addPage();
//         isFirst = false;
//         const sliceHeightMm = Math.min(remainingHeight, usableHeight);
//         const sliceHeightPx = sliceHeightMm / ratio;
//         const sliceCanvas = document.createElement('canvas');
//         sliceCanvas.width = canvasWidth;
//         sliceCanvas.height = Math.min(sliceHeightPx, canvasHeight - yOffset / ratio);
//         const ctx = sliceCanvas.getContext('2d');
//         if (ctx) {
//           ctx.drawImage(
//             canvas,
//             0, yOffset / ratio,
//             canvasWidth, sliceCanvas.height,
//             0, 0,
//             canvasWidth, sliceCanvas.height
//           );
//         }
//         const sliceData = sliceCanvas.toDataURL('image/jpeg', 0.95);
//         pdf.addImage(
//           sliceData,
//           'JPEG',
//           margin,
//           margin,
//           pdfWidth - margin * 2,
//           sliceHeightMm
//         );
//         yOffset += sliceHeightMm;
//         remainingHeight -= sliceHeightMm;
//       }
//     }
//     pdf.save(fileName);
//   } finally {
//     document.body.removeChild(container);
//   }
// };
