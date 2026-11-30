import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonapiService } from '../../../../service/commonapi/commonapi.service';
import { AlertService } from '../../../../service/alert/alert.service';
import { BredcrumpService } from '../../../../service/bredcrump/bredcrump.service';
import { AuthService } from '../../../../service/auth/auth.service';
import { BackNavigationService } from '../../../../service/navigation/back-navigation.service';
import { PermissionService } from '../../../../shared/permission.service';
import { environment } from '../../../../../environments/environments';
import {
  buildSchoolPrintHtml,
  PrintStudent,
  exportToPdf,
} from '../print.helper';

@Component({
  selector: 'app-studentperformance',
  standalone: false,
  templateUrl: './studentperformance.component.html',
  styleUrl: './studentperformance.component.scss',
})
export class StudentperformanceComponent implements OnInit {
  tenantId = localStorage.getItem('tenantId') || '';
  roleLevel = '';
  canAddRemark = false;
  canDeleteRemark = false;
  studentId = '';
  academicYear = '';
  batchId = '';
  loading = false;
  syncing = false;
  student: any = null;
  assignments: any[] = [];
  staffFeedback: any[] = [];
  activeTab = 'assignment';
  mockExams: any[] = [];
  mockPage = 1;
  mockPageSize = 20;
  mockTotal = 0;
  mockLoading = false;
  expandedMockId = '';
  mockFromDate = '';
  mockToDate = '';
  mockExamFilter = '';
  schoolExams: any[] = [];
  schoolPage = 1;
  schoolPageSize = 20;
  schoolTotal = 0;
  schoolLoading = false;
  expandedSchoolId = '';
  schoolFromDate = '';
  schoolToDate = '';
  schoolExamFilter = '';
  remarkText = '';
  remarkSaving = false;
  studentProfile: any = null;
  exportingCPT = false;
  exportingSchool = false;
  batchSection = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient,
    private commonApi: CommonapiService,
    private alert: AlertService,
    private breadcrump: BredcrumpService,
    private auth: AuthService,
    private backNav: BackNavigationService,
    private permissionService: PermissionService,
  ) {}

  ngOnInit(): void {
    this.roleLevel = this.auth.getRole();
    this.canAddRemark = this.permissionService.hasPermission('performance:override');
    this.canDeleteRemark = this.permissionService.hasPermission('performance:override');
    this.studentId = this.route.snapshot.paramMap.get('id') || '';
    const state = history.state;
    this.batchId = state?.batchId || '';
    this.academicYear = state?.academicYear || '';
    if (!this.studentId) {
      this.router.navigate(['/app/performance']);
      return;
    }
    this.breadcrump.set([
      { label: 'Performance', link: '/app/performance' },
      { label: 'Student Detail' },
    ]);
    this.loadFull();
  }

  loadFull(): void {
    if (!this.permissionService.hasPermission('performance:view')) return;
    if (!this.academicYear) return;
    this.loading = true;
    this.loadStudentProfile();
    this.commonApi
      .fetchData(
        {
          entiId: this.tenantId,
          studentId: this.studentId,
          academicYear: this.academicYear,
        },
        'performance',
        'student/full',
      )
      .subscribe({
        next: (res: any) => {
          this.loading = false;
          if (res?.status) {
            const d = res.data;
            this.student = d.summary;
            this.assignments = d.assignments || [];
            this.staffFeedback = d.summary?.staffFeedback || [];
          }
        },
        error: () => {
          this.loading = false;
        },
      });
  }

  setTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'mock' && !this.mockExams.length) this.loadMockExams();
    if (tab === 'school' && !this.schoolExams.length) this.loadSchoolExams();
  }

  loadMockExams(): void {
    this.mockLoading = true;
    this.commonApi
      .fetchData(
        {
          entiId: this.tenantId,
          studentId: this.studentId,
          academicYear: this.academicYear,
          page: this.mockPage,
          limit: this.mockPageSize,
        },
        'performance',
        'student/mock-list',
      )
      .subscribe({
        next: (res: any) => {
          this.mockLoading = false;
          this.mockExams = res?.data || [];
          this.mockTotal = res?.count || 0;
        },
        error: () => {
          this.mockLoading = false;
        },
      });
  }

  onMockPageChange(page: number): void {
    this.mockPage = page;
    this.loadMockExams();
  }

  toggleMockExpand(examId: string): void {
    this.expandedMockId = this.expandedMockId === examId ? '' : examId;
  }

  loadSchoolExams(): void {
    this.schoolLoading = true;
    this.commonApi
      .fetchData(
        {
          entiId: this.tenantId,
          studentId: this.studentId,
          academicYear: this.academicYear,
          page: this.schoolPage,
          limit: this.schoolPageSize,
        },
        'performance',
        'student/school-list',
      )
      .subscribe({
        next: (res: any) => {
          this.schoolLoading = false;
          this.schoolExams = res?.data || [];
          this.schoolTotal = res?.count || 0;
        },
        error: () => {
          this.schoolLoading = false;
        },
      });
  }

  onSchoolPageChange(page: number): void {
    this.schoolPage = page;
    this.loadSchoolExams();
  }

  toggleSchoolExpand(examId: string): void {
    this.expandedSchoolId = this.expandedSchoolId === examId ? '' : examId;
  }

  syncStudent(): void {
    if (!this.permissionService.hasPermission('performance:sync')) return;
    this.syncing = true;
    this.commonApi
      .fetchData(
        {
          entiId: this.tenantId,
          studentId: this.studentId,
          academicYear: this.academicYear,
        },
        'performance',
        'sync/all',
      )
      .subscribe({
        next: (res: any) => {
          this.syncing = false;
          if (res?.status) {
            this.alert.success('Performance synced');
            this.mockExams = [];
            this.schoolExams = [];
            this.loadFull();
          } else {
            this.alert.error(res?.message || 'Sync failed');
          }
        },
        error: () => {
          this.syncing = false;
          this.alert.error('Sync failed');
        },
      });
  }

  addRemark(): void {
    if (!this.permissionService.hasPermission('performance:override')) return;
    if (!this.remarkText.trim()) {
      this.alert.error('Remarks cannot be empty');
      return;
    }
    this.remarkSaving = true;
    this.commonApi
      .fetchData(
        {
          entiId: this.tenantId,
          studentId: this.studentId,
          academicYear: this.academicYear,
          staffId: localStorage.getItem('userId'),
          remarks: this.remarkText.trim(),
        },
        'performance',
        'student/feedback/add',
      )
      .subscribe({
        next: (res: any) => {
          this.remarkSaving = false;
          if (res?.status) {
            this.alert.success('Remark added');
            this.remarkText = '';
            this.staffFeedback = res.data?.staffFeedback || [];
          } else {
            this.alert.error(res?.message || 'Failed to add remark');
          }
        },
        error: () => {
          this.remarkSaving = false;
          this.alert.error('Failed to add remark');
        },
      });
  }

  deleteRemark(feedbackId: string): void {
    if (!this.permissionService.hasPermission('performance:override')) return;
    if (!confirm('Delete this remark?')) return;
    this.commonApi
      .fetchData(
        {
          entiId: this.tenantId,
          performanceId: this.student?.performanceId,
          feedbackId,
        },
        'performance',
        'student/feedback/delete',
      )
      .subscribe({
        next: (res: any) => {
          if (res?.status) {
            this.alert.success('Remark removed');
            this.staffFeedback = res.data?.staffFeedback || [];
          }
        },
        error: () => {},
      });
  }

  goBack(): void {
    this.backNav.goBack({ route: '/app/performance' });
  }

  formatDate(ts: number): string {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  formatDateTime(ts: number): string {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  getInitials(name: string): string {
    if (!name) return '?';
    return name
      .split(' ')
      .slice(0, 2)
      .map((w: string) => w[0]?.toUpperCase() || '')
      .join('');
  }

  pct(val: any): string {
    return val != null ? Number(val).toFixed(1) + '%' : '—';
  }

  num(val: any, dec = 2): string {
    return val != null ? Number(val).toFixed(dec) : '—';
  }

  get mockPages(): number {
    return Math.ceil(this.mockTotal / this.mockPageSize) || 0;
  }
  get schoolPages(): number {
    return Math.ceil(this.schoolTotal / this.schoolPageSize) || 0;
  }
  get mockPageRange(): number[] {
    return Array.from({ length: this.mockPages }, (_, i) => i + 1);
  }
  get schoolPageRange(): number[] {
    return Array.from({ length: this.schoolPages }, (_, i) => i + 1);
  }

  private loadStudentProfile(): Promise<void> {
    return new Promise((resolve) => {
      this.commonApi
        .fetchData(
          { entiId: this.tenantId, studentId: this.studentId },
          'student',
          'view',
        )
        .subscribe({
          next: (res: any) => {
            if (res?.status) this.studentProfile = res.data;
            resolve();
          },
          error: () => resolve(),
        });
    });
  }

  private getPrintStudent(): PrintStudent {
    return {
      studentName:
        this.studentProfile?.basic?.name || this.student?.admissionNo || '—',
      admissionNo:
        this.studentProfile?.basic?.admissionNo ||
        this.student?.admissionNo ||
        '—',
      classNo: this.studentProfile?.basic?.classNo || null,
      programName: this.studentProfile?.program?.programName || '—',
      batchCode: this.studentProfile?.program?.batchName || this.batchId || '—',
      academicYear: this.academicYear,
      section: this.batchSection,
    };
  }

  private fetchBatchSection(): Promise<void> {
    if (!this.batchId) return Promise.resolve();
    return new Promise((resolve) => {
      this.commonApi
        .fetchData({ entiId: this.tenantId, batchId: this.batchId }, 'batch', 'view')
        .subscribe({
          next: (res: any) => {
            this.batchSection = res?.data?.section || '';
            resolve();
          },
          error: () => resolve(),
        });
    });
  }

  get mockExamsInDateRange(): any[] {
    const fromTs = this.mockFromDate ? new Date(this.mockFromDate).setHours(0, 0, 0, 0) : null;
    const toTs = this.mockToDate ? new Date(this.mockToDate).setHours(23, 59, 59, 999) : null;
    return (this.mockExams || []).filter((m) => {
      const dt = m.syncedAt ? Number(m.syncedAt) : null;
      if (fromTs !== null && (dt === null || dt < fromTs)) return false;
      if (toTs !== null && (dt === null || dt > toTs)) return false;
      return true;
    });
  }

  get filteredMockExams(): any[] {
    const inRange = this.mockExamsInDateRange;
    if (!this.mockExamFilter) return inRange;
    return inRange.filter((m) => (m.examId || m.examName) === this.mockExamFilter);
  }

  onMockDateFilterChange(): void {
    if (
      this.mockExamFilter &&
      !this.mockExamsInDateRange.some((m) => (m.examId || m.examName) === this.mockExamFilter)
    ) {
      this.mockExamFilter = '';
    }
  }

  clearMockFilters(): void {
    this.mockFromDate = '';
    this.mockToDate = '';
    this.mockExamFilter = '';
  }

  async printCPT(): Promise<void> {
    if (!this.permissionService.hasPermission('performance:view')) return;
    if (!this.studentProfile) await this.loadStudentProfile();
    this.exportingCPT = true;
    const token = localStorage.getItem('token') || '';
    const admissionNo = this.studentProfile?.basic?.admissionNo || this.student?.admissionNo || undefined;
    const safeStuName = (this.studentProfile?.basic?.name || admissionNo || this.studentId || 'Student').replace(/[^A-Za-z0-9_-]/g, '_');
    const enrNo = (admissionNo || this.studentId || '').replace(/[^A-Za-z0-9_-]/g, '_');

    this.http
      .post(
        `${environment.baseURL}/communication/student-performance/report-pdf`,
        {
          entiId: this.tenantId,
          studentId: this.studentId || undefined,
          admissionNo,
          academicYear: this.academicYear || undefined,
          reportType: 'z7i',
          examIds: this.mockExamFilter ? [this.mockExamFilter] : undefined,
          fromDate: this.mockFromDate || undefined,
          toDate: this.mockToDate || undefined,
        },
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          responseType: 'blob',
        },
      )
      .subscribe({
        next: (blob: Blob) => {
          this.exportingCPT = false;
          if (!blob || !blob.type?.includes('pdf')) {
            this.alert.error('Failed to export PDF');
            return;
          }
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${safeStuName}_${enrNo}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
        },
        error: (err: any) => {
          this.exportingCPT = false;
          if (err?.status === 404) {
            this.alert.error('No exam data to print');
          } else {
            this.alert.error('Failed to export PDF');
          }
        },
      });
  }

  get schoolExamsInDateRange(): any[] {
    const fromTs = this.schoolFromDate ? new Date(this.schoolFromDate).setHours(0, 0, 0, 0) : null;
    const toTs = this.schoolToDate ? new Date(this.schoolToDate).setHours(23, 59, 59, 999) : null;
    return (this.schoolExams || []).filter((e) => {
      const dt = e.examDate ? Number(e.examDate) : null;
      if (fromTs !== null && (dt === null || dt < fromTs)) return false;
      if (toTs !== null && (dt === null || dt > toTs)) return false;
      return true;
    });
  }

  get filteredSchoolExams(): any[] {
    const inRange = this.schoolExamsInDateRange;
    if (!this.schoolExamFilter) return inRange;
    return inRange.filter((e) => (e.examId || e.examName) === this.schoolExamFilter);
  }

  onSchoolDateFilterChange(): void {
    if (
      this.schoolExamFilter &&
      !this.schoolExamsInDateRange.some((e) => (e.examId || e.examName) === this.schoolExamFilter)
    ) {
      this.schoolExamFilter = '';
    }
  }

  clearSchoolFilters(): void {
    this.schoolFromDate = '';
    this.schoolToDate = '';
    this.schoolExamFilter = '';
  }

  async printSchool(): Promise<void> {
    if (!this.permissionService.hasPermission('performance:view')) return;
    this.exportingSchool = true;
    try {
      if (!this.studentProfile) await this.loadStudentProfile();
      if (!this.batchSection) await this.fetchBatchSection();
      let exams = this.schoolExams.length ? this.filteredSchoolExams : await this.fetchAllSchoolExams();
      if (!exams.length) {
        this.alert.error('No school exam data to print');
        return;
      }
      const html = await buildSchoolPrintHtml(this.getPrintStudent(), exams);
      const safeStuName = (this.studentProfile?.basic?.name || this.student?.admissionNo || this.studentId || 'Student').replace(/[^A-Za-z0-9_-]/g, '_');
      const enrNo = (this.studentProfile?.basic?.admissionNo || this.studentId || '').replace(/[^A-Za-z0-9_-]/g, '_');
      const name = `${safeStuName}_${enrNo}.pdf`;
      await exportToPdf(html, name);
    } catch (err) {
      this.alert.error('Failed to export PDF');
    } finally {
      this.exportingSchool = false;
    }
  }

  private fetchAllMockExams(): Promise<any[]> {
    return new Promise((resolve) => {
      this.commonApi
        .fetchData(
          {
            entiId: this.tenantId,
            studentId: this.studentId,
            academicYear: this.academicYear,
            page: 1,
            limit: 100,
          },
          'performance',
          'student/mock-list',
        )
        .subscribe({
          next: (res: any) => resolve(res?.data || []),
          error: () => resolve([]),
        });
    });
  }

  private fetchAllSchoolExams(): Promise<any[]> {
    return new Promise((resolve) => {
      this.commonApi
        .fetchData(
          {
            entiId: this.tenantId,
            studentId: this.studentId,
            academicYear: this.academicYear,
            page: 1,
            limit: 100,
          },
          'performance',
          'student/school-list',
        )
        .subscribe({
          next: (res: any) => resolve(res?.data || []),
          error: () => resolve([]),
        });
    });
  }
}
