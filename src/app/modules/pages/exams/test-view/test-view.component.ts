import { Component, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { BredcrumpService } from '../../../../service/bredcrump/bredcrump.service';
import { CommonapiService } from '../../../../service/commonapi/commonapi.service';
import { AlertService } from '../../../../service/alert/alert.service';
import { AuthService } from '../../../../service/auth/auth.service';
import { BackNavigationService } from '../../../../service/navigation/back-navigation.service';
import { ChartConfiguration, ChartData } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import katex from 'katex';
import { DomSanitizer } from '@angular/platform-browser';
// xlsx-js-style (not the plain `xlsx` package) — the community `xlsx`
// package silently drops cell `.s` styling (bold/fill/color) when writing
// .xlsx files; this is a drop-in-compatible fork that actually writes it.
import * as XLSX from 'xlsx-js-style';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-ass-view',
  standalone: false,
  templateUrl: './test-view.component.html',
  styleUrl: './test-view.component.scss',
})
export class TestViewComponent implements OnInit {
  examData: any = {};
  loading = false;
  isDraft = false;
  tenantId = '';
  sectionTypeCountMap: Record<string, Record<string, number>> = {};
  activeTab: 'details' | 'results' | 'question-wise' | 'participants' =
    'details';
  resultSubTab: 'batches' | 'leaderboard' | 'attempts' | 'timing' = 'batches';
  hasResults = false;
  questionWiseLoading = false;
  questionWiseData: any[] = [];
  questionWiseChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  questionWiseChartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
      title: {
        display: true,
        text: 'Question Performance Overview',
        font: { size: 15, weight: 'bold' },
      },
    },
    scales: {
      x: { stacked: true, title: { display: true, text: 'Question No' } },
      y: {
        stacked: true,
        title: { display: true, text: 'Participants' },
        beginAtZero: true,
        ticks: { stepSize: 1 },
      },
    },
  };
  participantsLoading = false;
  participantsData: any[] = [];
  batchLoading = false;
  batchData: any[] = [];
  totalBatchRecords = 0;
  batchColumns = [
    { key: 'batchId', label: 'Batch Code', sortable: false },
    { key: 'statusDisplay', label: 'Status', sortable: false },
    { key: 'studentCount', label: 'Students', sortable: false },
    { key: 'assignedCount', label: 'Assigned', sortable: false },
    { key: 'startedCount', label: 'Started', sortable: false },
    { key: 'completedCount', label: 'Completed', sortable: false },
  ];
  batchTableData: any[] = [];
  batchActions = [
    {
      type: 'icon',
      icon: 'fa-regular fa-eye',
      tooltip: 'View Batch Results',
      color: '#6B7280',
      hoverColor: '#0066FF',
      callback: (row: any) => this.viewBatchResult(row),
    },
  ];
  analyticsLoading = false;
  analyticsData: any[] = [];
  sectionAnalyticsMap: Record<string, any[]> = {};
  subjectMap: Record<string, string> = {};
  attemptsChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  attemptsChartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
      title: {
        display: true,
        text: 'Section-wise Attempts',
        font: { size: 15, weight: 'bold' },
      },
    },
    scales: {
      x: { stacked: true, title: { display: true, text: 'Section' } },
      y: {
        stacked: true,
        title: { display: true, text: 'Count' },
        beginAtZero: true,
        ticks: { stepSize: 1 },
      },
    },
  };
  timingLoading = false;
  timingData: any[] = [];
  sectionTimingMap: Record<string, any[]> = {};
  timingChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  timingChartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
      title: {
        display: true,
        text: 'Section-wise Avg Time',
        font: { size: 15, weight: 'bold' },
      },
      tooltip: {
        callbacks: {
          label: (ctx: any) => {
            const sec = Math.round(ctx.raw || 0);
            let formatted: string;
            if (sec >= 3600)
              formatted =
                Math.floor(sec / 3600) +
                'h ' +
                Math.floor((sec % 3600) / 60) +
                'm ' +
                (sec % 60) +
                's';
            else if (sec >= 60)
              formatted = Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
            else formatted = sec + 's';
            return ctx.dataset.label + ': ' + formatted;
          },
        },
      },
    },
    scales: {
      x: { title: { display: true, text: 'Section' } },
      y: {
        title: { display: true, text: 'Time' },
        beginAtZero: true,
        ticks: {
          callback: (value: any) => {
            const sec = Number(value);
            if (sec >= 3600)
              return (
                Math.floor(sec / 3600) +
                'h ' +
                Math.floor((sec % 3600) / 60) +
                'm'
              );
            if (sec >= 60)
              return Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
            return sec + 's';
          },
        },
      },
    },
  };
  leaderboardLoading = false;
  leaderboardData: any[] = [];
  totalLeaderboardRecords = 0;
  leaderboardPage = 1;
  leaderboardLimit = 20;
  leaderboardBatchId = '';
  selectedBatchId = '';
  allBatches: any[] = [];
  showBatchModal = false;
  batchAssignRow: any = null;
  allAssignableBatches: any[] = [];
  enabledBatchIds: Set<string> = new Set();
  selectedBatchIds: Set<string> = new Set();
  batchModalLoading = false;
  batchAssigning = false;
  showPublishResultModal = false;
  publishResultNote = '';
  publishingResult = false;
  showReevaluateModal = false;
  reevaluateNote = '';
  reevaluating = false;
  showGraceModal = false;
  graceRow: any = null;
  graceApplying = false;
  graceRemovingGraceId: string | null = null;
  graceForm!: FormGroup;
  graceQuestions: any[] = [];
  graceQuestionsLoading = false;
  actualTotalMarks = 0;
  actualQuestionCount = 0;
  marksMismatch = false;
  exportingReport = false;
  exportingAbsenteesReport = false;
  exportingQuestionWiseMarks = false;

  constructor(
    private breadcrumb: BredcrumpService,
    private router: Router,
    private commonApi: CommonapiService,
    private alert: AlertService,
    private fb: FormBuilder,
    public authService: AuthService,
    private sanitizer: DomSanitizer,
    private backNav: BackNavigationService,
  ) {
    const state: any = history.state;
    if (state?.exam) {
      this.examData = state.exam;
      sessionStorage.setItem('examViewData', JSON.stringify(state.exam));
    } else {
      try {
        const cached = sessionStorage.getItem('examViewData');
        if (cached) {
          this.examData = JSON.parse(cached);
        }
      } catch {
        // Ignore malformed cached exam data
      }
    }
    console.log('this.examData ', this.examData);
    this.tenantId = localStorage.getItem('tenantId') || '';
  }

  ngOnInit(): void {
    const listRoute = this.examData?.isImported
      ? '/app/exams/imported-exams'
      : '/app/exams/exams';
    const listLabel = this.examData?.isImported ? 'Imported Exams' : 'Exams';
    this.breadcrumb.set([
      { label: listLabel, link: listRoute },
      { label: 'View' },
    ]);

    if (!this.examData?.examId) {
      this.alert.error('Exam data not found');
      this.router.navigate([listRoute]);
      return;
    }
    this.isDraft = this.examData.status === 'draft';
    this.hasResults = this.examData.status !== 'draft';
    this.initGraceForm();
    this.fetchSubjects();
    this.loadSectionQuestionTypeCounts();
    if (this.hasResults) {
      this.fetchBatches();
      this.fetchAnalytics();
      this.fetchTimingAnalytics();
    }
  }

  sanitizeHtml(html: string): any {
    return this.sanitizer.bypassSecurityTrustHtml(html || '');
  }
  get canPublishResult(): boolean {
    const status = this.examData?.status;
    const hasGraces = this.examData?.graces && this.examData.graces.length > 0;
    return status === 'published' || hasGraces;
  }
  get canAssignBatch(): boolean {
    const status = this.examData?.status;
    return status !== 'draft' && status !== 'result_published';
  }
  get canRearrange(): boolean {
    const status = this.examData?.status;
    return status !== 'result_published' && status !== 'completed';
  }
  get canShowGrace(): boolean {
    return this.examData?.status !== 'draft';
  }
  get canAddOfflineMarks(): boolean {
    return !this.examData?.isImported && this.examData?.status !== 'draft';
  }
  get allQuestionsImported(): boolean {
    const limit = this.examData?.totalQuestions || 0;
    return limit > 0 && this.actualQuestionCount >= limit;
  }

  get canShowAbsenteesReport(): boolean {
    const endTime = this.examData?.endTime;
    const windowClosed = !!endTime && Date.now() >= endTime;
    return windowClosed || this.examData?.status === 'result_published';
  }

  get canImportQuestions(): boolean {
    return (
      this.examData?.status === 'draft' &&
      !this.examData?.isImported &&
      !this.allQuestionsImported
    );
  }

  importQuestions(): void {
    this.router.navigate(['/app/exams/exams/question-import'], {
      state: { questions: this.examData },
    });
  }

  /** The participants report has no explicit "offline" flag — but a
   * result submitted via the offline endpoints never has a real logged-in
   * session, so `studentId` is never populated for those rows (confirmed
   * against real data: every offline row has studentId: null, a
   * startedAt pinned to the exam's scheduled start time, and a huge/bogus
   * timeTakenMins as a result — this is the reliable signal to key off). */
  isOfflineParticipant(p: any): boolean {
    return !p?.studentId;
  }

  /* ================= OFFLINE MARKS ================= */
  openOfflineMarks(prefillAdmissionNo: string | null = null): void {
    this.router.navigate(['/app/exams/exams/offline-marks', this.examData.examId], {
      state: { exam: this.examData, prefillAdmissionNo },
    });
  }

  /* ================= NAV ACTIONS ================= */
  showDuplicateModal = false;
  promptDuplicateExam() {
    this.showDuplicateModal = true;
  }
  duplicateExam(withQuestions: boolean) {
    if (!this.examData) return;

    this.loading = true;
    const d = this.examData;
    const suffix = ' - Copy';

    const payload: any = {
      entiId: this.tenantId,
      examCode: `${d.examCode}${suffix}`,
      examName: `${d.examName}${suffix}`,
      password: d.password || '123456',
      description: d.description,
      testType: d.testType,
      medium: d.medium,
      duration: d.duration,
      totalMarks: d.totalMarks,
      totalQuestions: d.totalQuestions,
      startTime: Date.now() + 86400000,
      endTime: Date.now() + 86400000 + d.duration * 60000,
      autoPublishAt: null,
      instructionId: d.instructionId,
      calculatorType: d.calculatorType,
      sections: (d.sections || []).map((s: any) => ({
        sectionCode: s.sectionCode,
        sectionName: s.sectionName,
        subjectId: s.subjectId?._id || s.subjectId,
        numberOfQuestions: s.numberOfQuestions,
        sortOrder: s.sortOrder,
      })),
    };

    const endpoint = withQuestions ? 'duplicate' : 'create';
    if (withQuestions) {
      payload.refExamId = d.examId;
    }

    this.commonApi.fetchData(payload, 'exam', endpoint).subscribe({
      next: (res: any) => {
        this.loading = false;
        if (res?.status) {
          this.alert.success(
            `Exam duplicated successfully ${withQuestions ? 'with' : 'without'} questions`,
          );
          this.showDuplicateModal = false;
        } else {
          this.alert.error(res?.message || 'Error duplicating exam');
        }
      },
      error: (err: any) => {
        this.loading = false;
        this.alert.error(err?.error?.message || 'Error duplicating exam');
      },
    });
  }
  closeDuplicateModal() {
    this.showDuplicateModal = false;
  }
  goBack() {
    const route = this.examData?.isImported
      ? '/app/exams/imported-exams'
      : '/app/exams/exams';
    this.backNav.goBack({ route });
  }
  rearrangeQuestions() {
    this.router.navigate(['/app/exams/exams/question-rearrange'], {
      state: { questions: this.examData },
    });
  }
  importAnswers() {
    this.router.navigate(['/app/exams/exams/answer-import'], {
      state: { exam: this.examData, source: 'exam-view' },
    });
  }

  /* ================= PUBLISH RESULT ================= */
  openPublishResultModal() {
    this.publishResultNote = '';
    this.showPublishResultModal = true;
  }
  cancelPublishResult() {
    this.showPublishResultModal = false;
    this.publishResultNote = '';
  }
  confirmPublishResult() {
    if (this.publishingResult) return;

    const payload = {
      entiId: this.tenantId,
      examId: this.examData.examId,
      publishedAt: Date.now(),
      note: this.publishResultNote.trim() || 'Result published',
    };

    this.publishingResult = true;
    this.commonApi.fetchData(payload, 'exam', 'publish-result').subscribe({
      next: (res: any) => {
        this.publishingResult = false;
        if (res?.status) {
          this.alert.success('Result published successfully');
          this.showPublishResultModal = false;
          this.publishResultNote = '';
          this.examData.status = 'result_published';
          this.hasResults = true;
        } else {
          this.alert.error(res?.message || 'Failed to publish result');
        }
      },
      error: (err: any) => {
        this.publishingResult = false;
        this.alert.error(err?.error?.message || 'Error publishing result');
      },
    });
  }

  /* ================= REEVALUATE RESULT ================= */
  reevaluateResults() {
    this.reevaluateNote = '';
    this.showReevaluateModal = true;
  }

  cancelReevaluate() {
    this.showReevaluateModal = false;
    this.reevaluateNote = '';
  }

  confirmReevaluate() {
    if (this.reevaluating) return;
    const payload = {
      entiId: this.tenantId,
      userId: localStorage.getItem('userId'),
      examId: this.examData.examId,
      note: this.reevaluateNote.trim() || 'Reevaluated result',
    };
    this.reevaluating = true;
    this.commonApi.fetchData(payload, 'exam/grace', 'reevaluate').subscribe({
      next: (res: any) => {
        this.reevaluating = false;
        if (res?.status) {
          this.alert.success('Result reevaluated successfully');
          this.showReevaluateModal = false;
          this.reevaluateNote = '';
          this.loadExamData();
          this.questionWiseData = [];
          this.participantsData = [];
          if (this.hasResults) {
            this.fetchBatches();
            this.fetchAnalytics();
            this.fetchTimingAnalytics();
            if (this.resultSubTab === 'leaderboard') this.fetchLeaderboard();
            if (this.activeTab === 'question-wise')
              this.fetchQuestionWiseReport();
            if (this.activeTab === 'participants')
              this.fetchParticipantsReport();
          }
        } else {
          this.alert.error(res?.message || 'Failed to reevaluate result');
        }
      },
      error: (err: any) => {
        this.reevaluating = false;
        this.alert.error(err?.error?.message || 'Error reevaluating result');
      },
    });
  }

  /* ================= BATCH ASSIGN ================= */
  openBatchModal() {
    this.batchAssignRow = this.examData;
    this.enabledBatchIds = new Set();
    this.selectedBatchIds = new Set();
    this.showBatchModal = true;
    this.loadAssignableBatches();
  }
  closeBatchModal() {
    this.showBatchModal = false;
    this.batchAssignRow = null;
    this.allAssignableBatches = [];
    this.enabledBatchIds = new Set();
    this.selectedBatchIds = new Set();
  }
  private loadAssignableBatches() {
    this.batchModalLoading = true;
    const entiId = this.tenantId;

    this.commonApi.fetchData({ entiId }, 'batch', 'list?list=full').subscribe({
      next: (allRes: any) => {
        this.allAssignableBatches = allRes?.data || [];

        this.commonApi
          .fetchData(
            { entiId, examId: this.examData.examId },
            'exam/batch',
            'list-by-exam',
          )
          .subscribe({
            next: (assignedRes: any) => {
              const assignedBatches = assignedRes?.data || [];
              const assignableCodes = new Set(
                this.allAssignableBatches
                  .map((x: any) => String(x?.batchCode || '').trim())
                  .filter(Boolean),
              );
              const idToCode = new Map<string, string>();
              this.allAssignableBatches.forEach((x: any) => {
                const code = String(x?.batchCode || '').trim();
                const bid = String(x?.batchId || x?._id || '').trim();
                if (bid && code) idToCode.set(bid, code);
              });
              assignedBatches.forEach((b: any) => {
                if (b.status === 'enabled') {
                  const resolvedCode = String(
                    b.batchCode || idToCode.get(String(b.batchId || '').trim()) || b.batchId || '',
                  ).trim();
                  if (resolvedCode && assignableCodes.has(resolvedCode)) {
                    this.enabledBatchIds.add(resolvedCode);
                    this.selectedBatchIds.add(resolvedCode);
                  }
                }
              });
              this.batchModalLoading = false;
            },
            error: () => {
              this.batchModalLoading = false;
            },
          });
      },
      error: () => {
        this.batchModalLoading = false;
        this.alert.error('Error loading batches');
      },
    });
  }
  toggleBatchSelect(batchId: string) {
    if (this.selectedBatchIds.has(batchId)) {
      this.selectedBatchIds.delete(batchId);
    } else {
      this.selectedBatchIds.add(batchId);
    }
  }
  saveBatchChanges() {
    const entiId = this.tenantId;
    const examId = this.examData.examId;

    const toAssign = Array.from(this.selectedBatchIds).filter(
      (id) => !this.enabledBatchIds.has(id),
    );
    const toDisable = Array.from(this.enabledBatchIds).filter(
      (id) => !this.selectedBatchIds.has(id),
    );

    if (!toAssign.length && !toDisable.length) {
      this.alert.error('No changes to save');
      return;
    }

    this.batchAssigning = true;
    let pending = 0;
    let hasError = false;

    const checkDone = () => {
      pending--;
      if (pending <= 0) {
        this.batchAssigning = false;
        if (!hasError) {
          this.alert.success('Batch changes saved successfully');
          this.closeBatchModal();
          if (this.hasResults) this.fetchBatches();
        }
      }
    };

    if (toAssign.length) {
      pending++;
      this.commonApi
        .fetchData(
          { entiId, examId, batchIds: toAssign },
          'exam/batch',
          'assign',
        )
        .subscribe({
          next: (res: any) => {
            if (!res?.status) {
              hasError = true;
              this.alert.error('Error assigning batches');
            }
            checkDone();
          },
          error: (err) => {
            hasError = true;
            this.alert.error(err?.error?.message || 'Error assigning batches');
            checkDone();
          },
        });
    }
    if (toDisable.length) {
      pending++;
      this.commonApi
        .fetchData(
          { entiId, examId, batchIds: toDisable },
          'exam/batch',
          'disable',
        )
        .subscribe({
          next: (res: any) => {
            if (!res?.status) {
              hasError = true;
              this.alert.error('Error disabling batches');
            }
            checkDone();
          },
          error: (err) => {
            hasError = true;
            this.alert.error(err?.error?.message || 'Error disabling batches');
            checkDone();
          },
        });
    }
  }

  /* ================= GRACE MARKS ================= */
  private initGraceForm() {
    this.graceForm = this.fb.group({
      subjectId: [''],
      questionId: ['', Validators.required],
      graceMarks: [1, [Validators.required, Validators.min(1)]],
      note: ['', Validators.required],
    });
    this.graceForm.get('subjectId')?.valueChanges.subscribe(() => {
      this.graceForm.patchValue({ questionId: '' });
    });
  }

  openGraceModal() {
    this.graceRow = { ...this.examData };
    if (this.graceRow.graces) {
      this.graceRow.graces = this.graceRow.graces.filter(
        (g: any) => g.isActive,
      );
    }
    this.graceQuestions = [];
    this.graceForm.reset({
      subjectId: '',
      questionId: '',
      graceMarks: 1,
      note: '',
    });
    this.showGraceModal = true;
    this.loadGraceQuestions();
  }
  closeGraceModal() {
    this.showGraceModal = false;
    this.graceRow = null;
  }
  loadSectionQuestionTypeCounts() {
    this.commonApi
      .fetchData(
        { entiId: this.tenantId, examId: this.examData.examId },
        'exam/questions',
        'getallquestions',
      )
      .subscribe({
        next: (res: any) => {
          if (res?.status) {
            const questions: any[] = res.data?.questions || [];
            this.actualQuestionCount = questions.length;
            const map: Record<string, Record<string, number>> = {};
            questions.forEach((q: any) => {
              const rawSubject = q.subjectId;
              const subjectKey =
                rawSubject && typeof rawSubject === 'object'
                  ? rawSubject._id
                  : rawSubject;
              if (!subjectKey) return;
              const type = q.questionType || 'other';
              if (!map[subjectKey]) map[subjectKey] = {};
              map[subjectKey][type] = (map[subjectKey][type] || 0) + 1;
            });
            // this.sectionTypeCountMap = map;
            this.sectionTypeCountMap = map;

            // Compute actual total marks from questions
            const actualMarks = questions.reduce(
              (sum: number, q: any) => sum + (parseFloat(q.positiveMarks) || 0),
              0,
            );
            this.actualTotalMarks = actualMarks;
            this.marksMismatch =
              !!this.examData?.totalMarks &&
              actualMarks !== parseFloat(this.examData.totalMarks);
          }
        },
        error: (err) =>
          console.error('Error loading question type counts:', err),
      });
  }

  getTypeCountsForSection(
    sectionId: string,
  ): { type: string; count: number }[] {
    const counts = this.sectionTypeCountMap[sectionId] || {};
    return Object.entries(counts).map(([type, count]) => ({ type, count }));
  }

  formatQuestionType(type: string): string {
    const map: Record<string, string> = {
      mcq_single: 'MCQ (Single)',
      mcq_multi: 'MCQ (Multi)',
      true_false: 'True/False',
      integer: 'Integer',
      numeric: 'Numerical',
      subjective: 'Subjective',
      matrix: 'Matrix',
      passage_qns: 'Passage',
    };
    return map[type] || type;
  }

  loadGraceQuestions() {
    this.graceQuestionsLoading = true;
    this.commonApi
      .fetchData(
        { entiId: this.tenantId, examId: this.graceRow.examId },
        'exam/questions',
        'getallquestions',
      )
      .subscribe({
        next: (res: any) => {
          if (res?.status) {
            const loadedQuestions = res.data?.questions || [];
            this.graceQuestions = loadedQuestions.map((q: any) => ({
              ...q,
              questionHtml: this.renderLatexInHtml(
                q.questionHtml || q.question || '',
              ),
            }));
          }
          this.graceQuestionsLoading = false;
        },
        error: (err) => {
          this.graceQuestionsLoading = false;
          console.error('Error loading questions:', err);
        },
      });
  }
  getFilteredGraceQuestions() {
    const selected = this.graceForm.get('subjectId')?.value;
    if (
      !selected ||
      selected === '' ||
      selected === 'null' ||
      selected === 'undefined'
    ) {
      return this.graceQuestions;
    }
    const targetId = String(selected).trim();
    return this.graceQuestions.filter((q) => {
      const qSubId = q.subjectId?._id || q.subjectId;
      if (!qSubId) return false;
      return String(qSubId).trim() === targetId;
    });
  }
  getAvailableSections() {
    return this.graceRow?.sections || [];
  }
  applyGrace() {
    if (this.graceForm.invalid) {
      this.graceForm.markAllAsTouched();
      return;
    }
    const formValue = this.graceForm.value;
    const selectedQ = this.graceQuestions.find(
      (q: any) => (q.questionId || q._id) === formValue.questionId,
    );
    const sectionId =
      selectedQ?.sectionId || this.graceRow?.sections?.[0]?.sectionId;
    const payload = {
      entiId: this.tenantId,
      userId: localStorage.getItem('userId'),
      examId: this.graceRow.examId,
      questionId: formValue.questionId,
      sectionId: sectionId,
      graceMarks: formValue.graceMarks,
      note: formValue.note,
    };
    this.graceApplying = true;
    this.commonApi.fetchData(payload, 'exam/grace', 'add').subscribe({
      next: (res: any) => {
        this.graceApplying = false;
        if (res?.status) {
          this.alert.success('Grace marks applied successfully');
          this.closeGraceModal();
          this.loadExamData();
        } else {
          this.alert.error(res?.message || 'Failed to apply grace marks');
        }
      },
      error: (err) => {
        this.graceApplying = false;
        this.alert.error(err?.error?.message || 'Error applying grace marks');
      },
    });
  }
  removeGrace(graceId: string) {
    if (!confirm('Are you sure you want to remove this grace mark?')) return;
    const payload = {
      entiId: this.tenantId,
      examId: this.graceRow.examId,
      graceId: graceId,
      userId: localStorage.getItem('userId'),
    };
    this.graceRemovingGraceId = graceId;
    this.commonApi.fetchData(payload, 'exam/grace', 'remove').subscribe({
      next: (res: any) => {
        this.graceRemovingGraceId = null;
        if (res?.status) {
          this.alert.success('Grace mark removed successfully');
          this.graceRow.graces = this.graceRow.graces.filter(
            (g: any) => g.graceId !== graceId,
          );
          this.loadExamData();
        } else {
          this.alert.error(res?.message || 'Failed to remove grace mark');
        }
      },
      error: (err) => {
        this.graceRemovingGraceId = null;
        this.alert.error(err?.error?.message || 'Error removing grace mark');
      },
    });
  }

  /* ================= GRACE QUESTION SELECTOR ================= */
  showGraceQuestionSelector = false;

  openGraceQuestionSelector() {
    this.showGraceQuestionSelector = true;
  }

  closeGraceQuestionSelector() {
    this.showGraceQuestionSelector = false;
  }

  selectGraceQuestion(q: any) {
    this.graceForm.patchValue({ questionId: q.questionId || q._id });
    this.showGraceQuestionSelector = false;
  }

  private decodeHtmlEntities(text: string): string {
    const txt = document.createElement('textarea');
    txt.innerHTML = text;
    return txt.value;
  }

  private renderLatexInHtml(html: string): string {
    if (!html) return html;
    let result = html.replace(/\\\[([\s\S]+?)\\\]/g, (match, tex) => {
      try {
        return katex.renderToString(this.decodeHtmlEntities(tex.trim()), {
          throwOnError: false,
          displayMode: true,
        });
      } catch (e) {
        return match;
      }
    });
    result = result.replace(/\$\$([\s\S]+?)\$\$/g, (match, tex) => {
      try {
        return katex.renderToString(this.decodeHtmlEntities(tex.trim()), {
          throwOnError: false,
          displayMode: true,
        });
      } catch (e) {
        return match;
      }
    });
    result = result.replace(/\\\(([\s\S]+?)\\\)/g, (match, tex) => {
      try {
        return katex.renderToString(this.decodeHtmlEntities(tex.trim()), {
          throwOnError: false,
          displayMode: false,
        });
      } catch (e) {
        return match;
      }
    });
    result = result.replace(/\$([^$]+?)\$/g, (match, tex) => {
      try {
        return katex.renderToString(this.decodeHtmlEntities(tex.trim()), {
          throwOnError: false,
          displayMode: false,
        });
      } catch (e) {
        return match;
      }
    });
    return result;
  }

  getSelectedQuestionText(): string {
    const qId = this.graceForm.get('questionId')?.value;
    if (!qId) return '';
    const idx = this.graceQuestions.findIndex(
      (q: any) => (q.questionId || q._id) === qId,
    );
    if (idx !== -1) return `Question ${idx + 1}`;
    return qId;
  }

  /* ================= TAB ================= */

  switchTab(tab: 'details' | 'results' | 'question-wise' | 'participants') {
    this.activeTab = tab;
    if (tab === 'question-wise' && this.questionWiseData.length === 0) {
      this.fetchQuestionWiseReport();
    } else if (tab === 'participants' && this.participantsData.length === 0) {
      this.fetchParticipantsReport();
    }
  }

  /* ================= REPORTS ================= */

  fetchQuestionWiseReport() {
    this.questionWiseLoading = true;
    const payload: any = {
      entiId: this.tenantId,
      examId: this.examData.examId,
    };
    if (this.selectedBatchId) {
      payload.batchId = this.selectedBatchId;
    }

    this.commonApi
      .fetchData(payload, 'exam/result/analytics', 'question-wise')
      .subscribe({
        next: (res: any) => {
          if (res?.status) {
            this.questionWiseData = res.data || [];
            this.buildQuestionWiseChart();
          }
          this.questionWiseLoading = false;
        },
        error: () => {
          this.questionWiseLoading = false;
          this.alert.error('Error loading question wise report');
        },
      });
  }

  buildQuestionWiseChart() {
    const labels = this.questionWiseData.map((q) => `Q${q.qNo}`);
    const correctData = this.questionWiseData.map((q) => q.correctedBy);
    const incorrectData = this.questionWiseData.map((q) => q.incorrectedBy);
    const unattemptedData = this.questionWiseData.map((q) => q.unattemptedBy);

    this.questionWiseChartData = {
      labels,
      datasets: [
        {
          label: 'Correct',
          data: correctData,
          backgroundColor: '#22C55E', // success
          borderRadius: 4,
        },
        {
          label: 'Incorrect',
          data: incorrectData,
          backgroundColor: '#EF4444', // danger
          borderRadius: 4,
        },
        {
          label: 'Unattempted',
          data: unattemptedData,
          backgroundColor: '#F59E0B', // warning
          borderRadius: 4,
        },
      ],
    };
  }

  fetchParticipantsReport() {
    this.participantsLoading = true;
    const payload: any = {
      entiId: this.tenantId,
      examId: this.examData.examId,
    };
    if (this.selectedBatchId) {
      payload.batchId = this.selectedBatchId;
    }

    this.commonApi
      .fetchData(payload, 'exam/result/analytics', 'participants')
      .subscribe({
        next: (res: any) => {
          if (res?.status) {
            this.participantsData = res.data || [];
          }
          this.participantsLoading = false;
        },
        error: () => {
          this.participantsLoading = false;
          this.alert.error('Error loading participants report');
        },
      });
  }

  switchResultSubTab(tab: 'batches' | 'leaderboard' | 'attempts' | 'timing') {
    this.resultSubTab = tab;
    if (tab === 'leaderboard' && this.leaderboardData.length === 0) {
      this.fetchLeaderboard();
    }
  }

  /* ================= BATCH LIST ================= */

  private fetchBatches() {
    this.batchLoading = true;
    const payload = {
      entiId: this.tenantId,
      examId: this.examData.examId,
    };

    this.commonApi.fetchData(payload, 'exam/batch', 'list-by-exam').subscribe({
      next: (res: any) => {
        if (res?.status) {
          this.batchData = res.data || [];
          this.totalBatchRecords = res.count || 0;
          this.batchTableData = this.batchData.map((item: any) => ({
            ...item,
            statusDisplay: item.status === 'enabled' ? 'Enabled' : 'Disabled',
          }));
          this.allBatches = this.batchData.map((b: any) => ({
            batchId: b.batchId,
            label: b.batchName && b.batchCode
              ? `${b.batchName} (${b.batchCode})`
              : b.batchName || b.batchCode || b.batchId,
          }));
        }
        this.batchLoading = false;
      },
      error: () => {
        this.batchLoading = false;
        this.alert.error('Error loading batches');
      },
    });
  }

  viewBatchResult(row: any) {
    this.router.navigate(['/app/exams/exams/result-view'], {
      state: { batch: row, exam: this.examData },
    });
  }

  /* ================= SUBJECTS ================= */

  private fetchSubjects() {
    const payload: any = {
      entiId: this.tenantId,
    };
    this.commonApi
      .fetchData(payload, 'ims/subject', 'list?list=full')
      .subscribe({
        next: (res: any) => {
          if (res?.status && res.data) {
            this.subjectMap = res.data.reduce((acc: any, cur: any) => {
              acc[cur._id] = cur.subjectName;
              return acc;
            }, {});
            // Rebuild charts if they were already built with IDs
            if (this.analyticsData.length > 0) this.buildAttemptsChart();
            if (this.timingData.length > 0) this.buildTimingChart();
          }
        },
        error: (err) => {
          console.error('Error fetching subjects:', err);
        },
      });
  }

  /* ================= ANALYTICS ================= */

  fetchAnalytics() {
    this.analyticsLoading = true;
    const payload: any = {
      entiId: this.tenantId,
      examId: this.examData.examId,
    };
    if (this.selectedBatchId) {
      payload.batchId = this.selectedBatchId;
    }

    this.commonApi
      .fetchData(payload, 'exam/result/analytics', 'attempts')
      .subscribe({
        next: (res: any) => {
          if (res?.status) {
            this.analyticsData = res.data || [];
            this.buildSectionAnalytics();
          }
          this.analyticsLoading = false;
        },
        error: () => {
          this.analyticsLoading = false;
          this.alert.error('Error loading analytics');
        },
      });
  }

  fetchTimingAnalytics() {
    this.timingLoading = true;
    const payload: any = {
      entiId: this.tenantId,
      examId: this.examData.examId,
    };
    if (this.selectedBatchId) {
      payload.batchId = this.selectedBatchId;
    }

    this.commonApi
      .fetchData(payload, 'exam/result/analytics', 'timing')
      .subscribe({
        next: (res: any) => {
          if (res?.status) {
            this.timingData = res.data || [];
            this.buildSectionTiming();
          }
          this.timingLoading = false;
        },
        error: () => {
          this.timingLoading = false;
          this.alert.error('Error loading timing analytics');
        },
      });
  }

  /* ================= LEADERBOARD ================= */

  fetchLeaderboard() {
    this.leaderboardLoading = true;
    const payload: any = {
      entiId: this.tenantId,
      examId: this.examData.examId,
    };
    if (this.leaderboardBatchId) {
      payload.batchId = this.leaderboardBatchId;
    }

    const query = `page=${this.leaderboardPage}&limit=${this.leaderboardLimit}`;

    this.commonApi
      .fetchData(payload, 'exam/result', `leaderboard?${query}`)
      .subscribe({
        next: (res: any) => {
          if (res?.status) {
            this.leaderboardData = res.data || [];
            this.totalLeaderboardRecords = res.count || 0;
          }
          this.leaderboardLoading = false;
        },
        error: () => {
          this.leaderboardLoading = false;
          this.alert.error('Error loading leaderboard');
        },
      });
  }

  onLeaderboardBatchChange() {
    this.leaderboardPage = 1;
    this.fetchLeaderboard();
  }

  onLeaderboardPageChange(page: number) {
    if (page < 1 || page > this.leaderboardTotalPages) return;
    this.leaderboardPage = page;
    this.fetchLeaderboard();
  }

  get leaderboardTotalPages(): number {
    return Math.ceil(this.totalLeaderboardRecords / this.leaderboardLimit) || 1;
  }

  get leaderboardPageNumbers(): number[] {
    const total = this.leaderboardTotalPages;
    const current = this.leaderboardPage;
    const pages: number[] = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(total, current + 2);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  }

  getPercentage(obtained: number, total: number): string {
    if (!total) return '0%';
    return ((obtained / total) * 100).toFixed(1) + '%';
  }

  getSectionResultFromLeaderboard(result: any, sectionId: string): any {
    return (
      (result.sectionResults || []).find(
        (sr: any) => sr.sectionId === sectionId,
      ) || null
    );
  }

  onBatchFilterChange() {
    this.fetchAnalytics();
    this.fetchTimingAnalytics();
  }

  private buildSectionAnalytics() {
    this.sectionAnalyticsMap = {};
    this.analyticsData.forEach((a: any) => {
      if (!this.sectionAnalyticsMap[a.sectionId]) {
        this.sectionAnalyticsMap[a.sectionId] = [];
      }
      this.sectionAnalyticsMap[a.sectionId].push(a);
    });
    this.buildAttemptsChart();
  }

  private buildAttemptsChart() {
    const sectionIds = this.getSectionKeys();
    const labels = sectionIds.map((id) => this.getSectionName(id));
    const correctData = sectionIds.map((id) => {
      const items = this.sectionAnalyticsMap[id] || [];
      return items.reduce((s: number, i: any) => s + (i.correctCount || 0), 0);
    });
    const wrongData = sectionIds.map((id) => {
      const items = this.sectionAnalyticsMap[id] || [];
      return items.reduce((s: number, i: any) => s + (i.wrongCount || 0), 0);
    });
    const skippedData = sectionIds.map((id) => {
      const items = this.sectionAnalyticsMap[id] || [];
      return items.reduce((s: number, i: any) => s + (i.skippedCount || 0), 0);
    });

    this.attemptsChartData = {
      labels,
      datasets: [
        {
          label: 'Correct',
          data: correctData,
          backgroundColor: '#22c55e',
          borderRadius: 4,
        },
        {
          label: 'Wrong',
          data: wrongData,
          backgroundColor: '#ef4444',
          borderRadius: 4,
        },
        {
          label: 'Skipped',
          data: skippedData,
          backgroundColor: '#f59e0b',
          borderRadius: 4,
        },
      ],
    };
  }

  private buildSectionTiming() {
    this.sectionTimingMap = {};
    this.timingData.forEach((t: any) => {
      if (!this.sectionTimingMap[t.sectionId]) {
        this.sectionTimingMap[t.sectionId] = [];
      }
      this.sectionTimingMap[t.sectionId].push(t);
    });
    this.buildTimingChart();
  }

  private buildTimingChart() {
    const sectionIds = this.getTimingSectionKeys();
    const labels = sectionIds.map((id) => this.getSectionName(id));
    const avgData = sectionIds.map((id) => {
      const items = this.sectionTimingMap[id] || [];
      if (!items.length) return 0;
      const total = items.reduce(
        (s: number, i: any) => s + (i.avgTimeTaken || 0),
        0,
      );
      return Math.round(total / items.length);
    });
    const minData = sectionIds.map((id) => {
      const items = this.sectionTimingMap[id] || [];
      if (!items.length) return 0;
      return Math.round(
        Math.min(...items.map((i: any) => i.minTimeTaken || 0)),
      );
    });
    const maxData = sectionIds.map((id) => {
      const items = this.sectionTimingMap[id] || [];
      if (!items.length) return 0;
      return Math.round(
        Math.max(...items.map((i: any) => i.maxTimeTaken || 0)),
      );
    });

    this.timingChartData = {
      labels,
      datasets: [
        {
          label: 'Avg Time',
          data: avgData,
          backgroundColor: '#3b82f6',
          borderRadius: 4,
        },
        {
          label: 'Min Time',
          data: minData,
          backgroundColor: '#22c55e',
          borderRadius: 4,
        },
        {
          label: 'Max Time',
          data: maxData,
          backgroundColor: '#ef4444',
          borderRadius: 4,
        },
      ],
    };
  }

  getTimingSectionKeys(): string[] {
    return Object.keys(this.sectionTimingMap);
  }

  formatTime(ms: number): string {
    if (!ms) return '-';
    const totalSec = Math.floor(ms / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }

  formatSeconds(sec: number): string {
    if (!sec) return '-';
    sec = Math.round(sec);
    if (sec >= 3600) {
      const hrs = Math.floor(sec / 3600);
      const mins = Math.floor((sec % 3600) / 60);
      return `${hrs}h ${mins}m`;
    }
    if (sec >= 60) {
      const mins = Math.floor(sec / 60);
      const s = sec % 60;
      return `${mins}m ${s}s`;
    }
    return `${sec}s`;
  }

  getSectionKeys(): string[] {
    return Object.keys(this.sectionAnalyticsMap);
  }

  getSectionName(sectionId: string): string {
    const section = (this.examData.sections || []).find(
      (s: any) => s.sectionId === sectionId,
    );
    if (section?.sectionName) return section.sectionName;
    return this.subjectMap[sectionId] || sectionId;
  }

  getSectionSummary(sectionId: string): {
    totalStudents: number;
    avgAccuracy: number;
    totalCorrect: number;
    totalWrong: number;
    totalSkipped: number;
  } {
    const items = this.sectionAnalyticsMap[sectionId] || [];
    if (!items.length)
      return {
        totalStudents: 0,
        avgAccuracy: 0,
        totalCorrect: 0,
        totalWrong: 0,
        totalSkipped: 0,
      };

    const totalCorrect = items.reduce(
      (s: number, i: any) => s + (i.correctCount || 0),
      0,
    );
    const totalWrong = items.reduce(
      (s: number, i: any) => s + (i.wrongCount || 0),
      0,
    );
    const totalSkipped = items.reduce(
      (s: number, i: any) => s + (i.skippedCount || 0),
      0,
    );
    const avgAccuracy =
      items.reduce((s: number, i: any) => s + (i.accuracyPct || 0), 0) /
      items.length;
    const totalStudents = items.length > 0 ? items[0].totalStudents : 0;

    return {
      totalStudents,
      avgAccuracy: Math.round(avgAccuracy),
      totalCorrect,
      totalWrong,
      totalSkipped,
    };
  }

  /* ================= STUDENT RESULT ================= */

  viewStudentResult(row: any) {
    this.router.navigate(['/app/exams/exams/student-result'], {
      state: {
        exam: this.examData,
        student: row,
      },
    });
  }

  /* ================= HELPERS ================= */

  formatStatus(status: string): string {
    switch (status) {
      case 'draft':
        return 'Draft';
      case 'published':
        return 'Published';
      case 'result_published':
        return 'Result Published';
      case 'completed':
        return 'Completed';
      default:
        return status || '-';
    }
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'draft':
        return 'bg-secondary';
      case 'published':
        return 'bg-success';
      case 'result_published':
        return 'bg-info';
      case 'completed':
        return 'bg-primary';
      default:
        return 'bg-secondary';
    }
  }

  formatTestType(type: string): string {
    switch (type) {
      case 'practice':
        return 'Practice';
      case 'live':
        return 'Live';
      case 'mock':
        return 'Mock';
      default:
        return type || '-';
    }
  }

  formatMedium(medium: string): string {
    switch (medium) {
      case 'en':
        return 'English';
      case 'hi':
        return 'Hindi';
      case 'ta':
        return 'Tamil';
      default:
        return medium || '-';
    }
  }

  formatCalculator(type: string): string {
    switch (type) {
      case 'none':
        return 'None';
      case 'normal':
        return 'Normal';
      case 'scientific':
        return 'Scientific';
      default:
        return type || 'None';
    }
  }

  formatClass(classNo: number): string {
    if (!classNo) return '-';
    if (classNo === 13) return '12th Pass';
    return `Class ${classNo}`;
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  formatDateOnly(dateVal: any): string {
    if (!dateVal) return '-';
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  /* ================= NAVIGATION ================= */

  viewQuestions() {
    this.router.navigate(['/app/exams/exams/question-view'], {
      state: { questions: this.examData, source: 'exam-view' },
    });
  }

  // editExam() {
  //   this.router.navigate(['/app/exams/exams/create'], {
  //     state: { test: this.examData },
  //   });
  // }

  editExam() {
    const examToEdit = {
      ...this.examData,
      instructionId:
        this.examData.instructionId?._id || this.examData.instructionId || null,
      sections: (this.examData.sections || []).map((s: any) => ({
        ...s,
        subjectId: s.subjectId?._id || s.subjectId || null,
      })),
    };
    this.router.navigate(['/app/exams/exams/create'], {
      state: { test: examToEdit },
    });
  }

  loadExamData() {
    this.commonApi
      .fetchData(
        { entiId: this.tenantId, examId: this.examData.examId },
        'exam',
        'get',
      )
      .subscribe({
        next: (res: any) => {
          if (res?.status && res?.data) {
            this.examData = res.data;
            this.isDraft = this.examData.status === 'draft';
            sessionStorage.setItem('examViewData', JSON.stringify(this.examData));
          }
        },
        error: (err) => console.error('Error reloading exam data:', err),
      });
  }

  getGraceQuestionDisplay(questionId: string): string {
    if (!questionId) return 'Unknown Question';
    const idx = this.graceQuestions.findIndex(
      (q: any) => (q.questionId || q._id) === questionId,
    );
    if (idx === -1) return `Question ID: ${questionId}`;
    const q = this.graceQuestions[idx];
    const text =
      q.questionText ||
      (typeof q.questionHtml === 'string'
        ? q.questionHtml.replace(/<[^>]*>/g, '').substring(0, 60)
        : '');
    return `Q${idx + 1} - ${q.questionNo} ${text ? ' — ' + text + (text.length >= 60 ? '...' : '') : ''}`;
  }

  getGraceSectionDisplay(sectionId: string): string {
    if (!sectionId) return '';
    const section = (this.examData?.sections || []).find(
      (s: any) => s.sectionId === sectionId,
    );
    return section ? section.sectionName : sectionId;
  }

  hasActiveGrace(questionId: string): boolean {
    return (this.graceRow?.graces || []).some(
      (g: any) => g.questionId === questionId && g.isActive !== false,
    );
  }

  async exportParticipantReport(): Promise<void> {
    this.exportingReport = true;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          { entiId: this.tenantId, examId: this.examData.examId },
          'exam/result',
          'participant-report',
        ),
      );
      if (!res?.status) {
        this.alert.error(res?.message || 'Failed to fetch report');
        return;
      }
      const sections: string[] = res.sections || [];
      const rows: any[] = res.data || [];
      if (!rows.length) {
        this.alert.error('No participant data found');
        return;
      }

      // Absentees list is the authoritative source of who was absent — a
      // row's own `sections` data may be entirely missing (not just flagged
      // isAbsent per section) for a student who never attempted the exam,
      // so per-section isAbsent checks alone would silently show 0 instead
      // of AB for them. Merge in any absentee not already present in `data`.
      const absentees: any[] = res.data?.absentees || res.absentees || [];
      const absentAdmissionNos = new Set(
        absentees.map((a: any) => a.admissionNo).filter(Boolean),
      );
      const knownAdmissionNos = new Set(rows.map((r: any) => r.admissionNo));
      absentees.forEach((a: any) => {
        if (!knownAdmissionNos.has(a.admissionNo)) {
          rows.push({ ...a, sections: {}, obtainedMarks: 0, rank: null });
        }
      });

      // Per-section max marks (constant across students — take the max seen
      // so a missing/zero value on one row doesn't shrink the column header).
      const sectionMax: Record<string, number> = {};
      for (const sec of sections) {
        sectionMax[sec] = Math.max(
          0,
          ...rows.map((r) => Number(r.sections?.[sec]?.totalMarks) || 0),
        );
      }
      const totalMax =
        Number(this.examData?.totalMarks) ||
        Object.values(sectionMax).reduce((s, m) => s + m, 0);

      // Group by batch (Class column) once backend supplies batchCode/batchName
      // on each row; falls back to a single ungrouped block until then.
      const groupKey = (r: any) => r.batchCode || r.batchName || '';
      const groupLabel = (r: any) => r.batchName || r.batchCode || '—';
      const batchOrder = Array.from(new Set(rows.map(groupKey))).sort((a, b) =>
        groupLabel(rows.find((r) => groupKey(r) === a)).localeCompare(
          groupLabel(rows.find((r) => groupKey(r) === b)),
        ),
      );
      const sortedRows = [...rows].sort((a, b) => {
        const g = batchOrder.indexOf(groupKey(a)) - batchOrder.indexOf(groupKey(b));
        if (g !== 0) return g;
        return (a.studentName || '').localeCompare(b.studentName || '');
      });

      const headers = [
        'S No',
        'Class',
        'Batch',
        'Enrl. No',
        'Name',
        ...sections.map((sec) => `${sec.toUpperCase()} (${sectionMax[sec]})`),
        `Total Marks (${totalMax})`,
        'Rank',
      ];

      const sheetData: any[][] = [
        [`${this.examData?.examName || 'Exam'} - ${this.formatDate(this.examData?.startTime)}`],
        headers,
      ];

      const rowIsFullyAbsent = (r: any) =>
        absentAdmissionNos.has(r.admissionNo) ||
        (sections.length > 0 && sections.every((sec) => r.sections?.[sec]?.isAbsent));

      sortedRows.forEach((r, i) => {
        const absentRow = rowIsFullyAbsent(r);
        const row: any[] = [
          i + 1,
          r.classNo ?? '-',
          groupLabel(r),
          r.admissionNo,
          r.studentName,
        ];
        sections.forEach((sec) => {
          const sd = r.sections?.[sec];
          row.push(absentRow || sd?.isAbsent ? 'AB' : (sd?.obtainedMarks ?? 0));
        });
        row.push(absentRow ? 'AB' : (r.obtainedMarks ?? 0));
        row.push(absentRow ? '—' : (r.rank ?? '—'));
        sheetData.push(row);
      });

      // Highest / Average summary rows — excludes absentees from each column.
      const numericValues = (
        rows: any[],
        getter: (r: any) => number | 'AB',
      ): number[] => rows.map(getter).filter((v): v is number => typeof v === 'number');
      const highestRow: any[] = ['', '', '', '', 'Highest'];
      const averageRow: any[] = ['', '', '', '', 'Average'];
      sections.forEach((sec) => {
        const vals = numericValues(sortedRows, (r) =>
          rowIsFullyAbsent(r) || r.sections?.[sec]?.isAbsent
            ? 'AB'
            : Number(r.sections?.[sec]?.obtainedMarks) || 0,
        );
        highestRow.push(vals.length ? Math.max(...vals) : '—');
        averageRow.push(
          vals.length
            ? (vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2)
            : '—',
        );
      });
      const totalVals = numericValues(sortedRows, (r) =>
        rowIsFullyAbsent(r) ? 'AB' : Number(r.obtainedMarks) || 0,
      );
      highestRow.push(totalVals.length ? Math.max(...totalVals) : '—');
      averageRow.push(
        totalVals.length
          ? (totalVals.reduce((s, v) => s + v, 0) / totalVals.length).toFixed(2)
          : '—',
      );
      highestRow.push('');
      averageRow.push('');
      sheetData.push(highestRow, averageRow);

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(sheetData);
      const colCount = headers.length;
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
      ];
      ws['!cols'] = headers.map((h, i) => ({
        wch:
          Math.max(
            h.length,
            ...sheetData.slice(2, -2).map((r) => String(r[i] ?? '').length),
          ) + 2,
      }));
      const titleRef = XLSX.utils.encode_cell({ r: 0, c: 0 });
      if (ws[titleRef])
        ws[titleRef].s = {
          font: { bold: true, sz: 14 },
          alignment: { horizontal: 'center' },
        };
      // Highlight every "AB" (absent) cell in red, bold.
      for (let r = 2; r < sheetData.length - 2; r++) {
        for (let c = 0; c < colCount; c++) {
          if (sheetData[r][c] === 'AB') {
            const ref = XLSX.utils.encode_cell({ r, c });
            if (ws[ref]) {
              ws[ref].s = {
                font: { bold: true, color: { rgb: 'FF0000' } },
                alignment: { horizontal: 'center' },
              };
            }
          }
        }
      }
      for (let c = 0; c < colCount; c++) {
        const hRef = XLSX.utils.encode_cell({ r: 1, c });
        if (ws[hRef]) ws[hRef].s = { font: { bold: true } };
        const hiRef = XLSX.utils.encode_cell({ r: sheetData.length - 2, c });
        const avgRef = XLSX.utils.encode_cell({ r: sheetData.length - 1, c });
        const summaryStyle = { font: { bold: true }, fill: { fgColor: { rgb: 'FFFF00' } } };
        if (ws[hiRef]) ws[hiRef].s = summaryStyle;
        if (ws[avgRef]) ws[avgRef].s = summaryStyle;
      }
      XLSX.utils.book_append_sheet(wb, ws, 'Participant Report');
      XLSX.writeFile(
        wb,
        `${this.examData?.examCode || 'exam'}_participant_report.xlsx`,
      );
      this.alert.success('Report exported successfully');
    } catch (err) {
      this.alert.error('Failed to export report');
    } finally {
      this.exportingReport = false;
    }
  }

  async exportAbsenteesReport(): Promise<void> {
    if (!this.canShowAbsenteesReport) {
      this.alert.error(
        'Absentees report is available only after the exam window has closed or results are published',
      );
      return;
    }
    this.exportingAbsenteesReport = true;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          { tenantId: this.tenantId, examId: this.examData.examId },
          'exam/result',
          'absentees-report',
        ),
      );
      if (!res?.status) {
        this.alert.error(res?.message || 'Failed to fetch absentees report');
        return;
      }
      const data = res.data || {};
      const batches: any[] = data.batches || [];
      if (!batches.length) {
        this.alert.error('No batches are enabled for this exam');
        return;
      }

      const summaryHeaders = [
        'Batch Code',
        'Batch Name',
        'Total Assigned',
        'Absent Count',
        'Attendance %',
      ];
      const summaryRows: any[][] = batches.map((b: any) => {
        const pct = b.totalAssigned
          ? (((b.totalAssigned - b.absentCount) / b.totalAssigned) * 100).toFixed(2)
          : '0.00';
        return [
          b.batchCode,
          b.batchName,
          b.totalAssigned,
          b.absentCount,
          pct + '%',
        ];
      });
      summaryRows.push([
        'TOTAL',
        '',
        data.summary?.totalAssigned ?? 0,
        data.summary?.absentCount ?? 0,
        (data.summary?.attendancePct ?? 0) + '%',
      ]);
      const summarySheetData = [summaryHeaders, ...summaryRows];

      const absenteeHeaders = [
        'Batch Code',
        'Batch Name',
        'Admission No',
        'Student Name',
        'Phone',
        'Assigned At',
        'Status',
      ];
      const absenteeRows: any[][] = [];
      batches.forEach((b: any) => {
        (b.absentees || []).forEach((s: any) => {
          absenteeRows.push([
            b.batchCode,
            b.batchName,
            s.admissionNo,
            s.studentName || '—',
            s.studentPhone || '—',
            s.assignedAt ? new Date(s.assignedAt).toLocaleDateString('en-IN') : '—',
            s.assignStatus || '—',
          ]);
        });
      });
      const absenteeSheetData = [absenteeHeaders, ...absenteeRows];

      const wb = XLSX.utils.book_new();
      const summaryWs = XLSX.utils.aoa_to_sheet(summarySheetData);
      summaryWs['!cols'] = summaryHeaders.map((h, i) => ({
        wch:
          Math.max(
            h.length,
            ...summaryRows.map((r) => String(r[i] ?? '').length),
          ) + 2,
      }));
      XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

      const absenteeWs = XLSX.utils.aoa_to_sheet(absenteeSheetData);
      absenteeWs['!cols'] = absenteeHeaders.map((h, i) => ({
        wch:
          Math.max(
            h.length,
            ...absenteeRows.map((r) => String(r[i] ?? '').length),
          ) + 2,
      }));
      XLSX.utils.book_append_sheet(wb, absenteeWs, 'Absentees');

      XLSX.writeFile(
        wb,
        `${this.examData?.examCode || 'exam'}_absentees_report.xlsx`,
      );
      this.alert.success('Absentees report exported successfully');
    } catch (err: any) {
      this.alert.error(
        err?.error?.message || 'Failed to export absentees report',
      );
    } finally {
      this.exportingAbsenteesReport = false;
    }
  }

  async exportQuestionWiseMarks(): Promise<void> {
    this.exportingQuestionWiseMarks = true;
    try {
      const payload: any = {
        entiId: this.tenantId,
        examId: this.examData.examId,
      };
      if (this.selectedBatchId) payload.batchId = this.selectedBatchId;

      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          payload,
          'exam/result',
          'question-wise-marks-export',
        ),
      );
      if (!res?.status) {
        this.alert.error(res?.message || 'Failed to fetch question-wise marks');
        return;
      }
      const questions: any[] = res.questions || [];
      const rows: any[] = res.data || [];
      if (!rows.length) {
        this.alert.error('No data found for this exam');
        return;
      }

      const headers = [
        'S No',
        'Class',
        'Batch',
        'Enrl. No',
        'Name',
        ...questions.map((q: any) => q.label),
      ];

      const examTitle = `${res.exam?.examName || this.examData?.examName || 'Exam'} - ${this.formatDate(
        res.exam?.startTime || this.examData?.startTime,
      )}`;

      const sheetData: any[][] = [[examTitle], headers];
      rows.forEach((row: any) => {
        sheetData.push([
          row.sNo,
          row.classNo,
          row.batchName,
          row.admissionNo,
          row.studentName,
          ...(row.marks || []),
        ]);
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(sheetData);
      const colCount = headers.length;
      ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } }];
      ws['!cols'] = headers.map((h, i) => ({
        wch:
          Math.max(
            h.length,
            ...sheetData.slice(2).map((r) => String(r[i] ?? '').length),
          ) + 2,
      }));
      const titleRef = XLSX.utils.encode_cell({ r: 0, c: 0 });
      if (ws[titleRef]) ws[titleRef].s = { font: { bold: true, sz: 14 } };
      for (let c = 0; c < colCount; c++) {
        const hRef = XLSX.utils.encode_cell({ r: 1, c });
        if (ws[hRef]) ws[hRef].s = { font: { bold: true } };
      }
      XLSX.utils.book_append_sheet(wb, ws, 'Question-wise Marks');
      XLSX.writeFile(
        wb,
        `${res.exam?.examCode || this.examData?.examCode || 'exam'}_question_wise_marks.xlsx`,
      );
      this.alert.success('Question-wise marks exported successfully');
    } catch (err: any) {
      this.alert.error(
        err?.error?.message || 'Failed to export question-wise marks',
      );
    } finally {
      this.exportingQuestionWiseMarks = false;
    }
  }
}
