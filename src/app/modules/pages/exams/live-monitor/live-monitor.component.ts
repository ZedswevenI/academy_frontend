import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CommonapiService } from '../../../../service/commonapi/commonapi.service';
import { AlertService } from '../../../../service/alert/alert.service';

interface SessionCounts {
  total: number;
  writing: number;
  paused: number;
  completed: number;
}

interface BatchGroup {
  key: string;
  batchCode: string;
  batchName: string;
  counts: SessionCounts;
  students: any[];
}

interface ExamGroup {
  examId: string;
  examCode: string;
  examName: string;
  counts: SessionCounts;
  batches: BatchGroup[];
}

@Component({
  selector: 'app-live-monitor',
  standalone: false,
  template: `
    <div class="ms-3 me-3 pt-1 pb-1">
      <div class="bg-white rounded-4 shadow-sm p-4 mb-4">
        <!-- Header -->
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
          <div>
            <h2 class="fw-bold mb-1">
              <i class="fa-solid fa-tower-broadcast text-danger me-2"></i>
              Live Exam Monitor
            </h2>
            <p class="text-muted small mb-0">
              Select an exam to view its batches, then select a batch to manage live student sessions.
            </p>
          </div>
          <div class="d-flex align-items-center gap-2">
            <button
              *ngIf="selectedExamId && !selectedBatchCode"
              class="btn btn-outline-secondary btn-sm"
              (click)="backToExams()"
            >
              <i class="fa-solid fa-arrow-left me-1"></i> Back to Exams
            </button>
            <button
              *ngIf="selectedExamId && selectedBatchCode"
              class="btn btn-outline-secondary btn-sm"
              (click)="backToBatches()"
            >
              <i class="fa-solid fa-arrow-left me-1"></i> Back to Batches
            </button>
            <button class="btn btn-outline-secondary btn-sm" (click)="goBack()">
              <i class="fa-solid fa-list me-1"></i> Exams List
            </button>
            <button class="btn btn-primary btn-sm" (click)="loadSessions()" [disabled]="loading">
              <i class="fa-solid fa-arrows-rotate me-1" [class.fa-spin]="loading"></i> Refresh
            </button>
          </div>
        </div>

        <!-- Summary Cards -->
        <div class="row g-3 mb-4">
          <div class="col-6 col-md-3">
            <div class="p-3 rounded-3 border bg-light text-center">
              <div class="fs-3 fw-bold text-primary">{{ activeSummary.total }}</div>
              <div class="small text-muted">Total Sessions</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="p-3 rounded-3 border text-center" style="background-color: #ecfdf5;">
              <div class="fs-3 fw-bold text-success">{{ activeSummary.writing }}</div>
              <div class="small text-muted">Currently Writing</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="p-3 rounded-3 border text-center" style="background-color: #fef2f2;">
              <div class="fs-3 fw-bold text-danger">{{ activeSummary.paused }}</div>
              <div class="small text-muted">Paused (Malpractice / Staff)</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="p-3 rounded-3 border text-center" style="background-color: #eff6ff;">
              <div class="fs-3 fw-bold text-info">{{ activeSummary.completed }}</div>
              <div class="small text-muted">Completed</div>
            </div>
          </div>
        </div>

        <!-- Breadcrumb + Search Bar -->
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 border-bottom">
          <nav aria-label="breadcrumb">
            <ol class="breadcrumb mb-0 small fw-semibold">
              <li class="breadcrumb-item">
                <a
                  href="javascript:void(0)"
                  class="text-decoration-none"
                  [class.text-dark]="!selectedExamId"
                  (click)="backToExams()"
                >
                  Exams ({{ examGroups.length }})
                </a>
              </li>
              <li *ngIf="activeExam" class="breadcrumb-item">
                <a
                  *ngIf="selectedBatchCode; else activeExamLabel"
                  href="javascript:void(0)"
                  class="text-decoration-none"
                  (click)="backToBatches()"
                >
                  {{ activeExam.examName || activeExam.examId }}
                </a>
                <ng-template #activeExamLabel>
                  <span class="text-dark">{{ activeExam.examName || activeExam.examId }}</span>
                </ng-template>
              </li>
              <li *ngIf="activeBatch" class="breadcrumb-item active text-dark">
                Batch: {{ activeBatch.batchCode }}
              </li>
            </ol>
          </nav>

          <div class="d-flex align-items-center gap-2">
            <input
              type="text"
              class="form-control form-control-sm"
              style="width: 240px;"
              [(ngModel)]="searchTerm"
              (ngModelChange)="rebuildGroups()"
              [placeholder]="searchPlaceholder"
            />
            <span class="small text-muted text-nowrap">Auto-refresh: 5s</span>
          </div>
        </div>

        <!-- STEP 1: EXAMS GRID -->
        <ng-container *ngIf="!selectedExamId">
          <div *ngIf="examGroups.length === 0" class="text-center text-muted py-5 border rounded-3 bg-light">
            No active or recent live exam sessions found.
          </div>

          <div class="row g-3" *ngIf="examGroups.length > 0">
            <div class="col-12 col-md-6 col-xl-4" *ngFor="let exam of examGroups">
              <div
                class="card h-100 border rounded-4 shadow-sm monitor-card"
                style="cursor: pointer;"
                (click)="openExam(exam)"
              >
                <div class="card-body d-flex flex-column p-3">
                  <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
                    <div>
                      <span *ngIf="exam.examCode" class="badge bg-primary-subtle text-primary border mb-1">
                        {{ exam.examCode }}
                      </span>
                      <h5 class="fw-bold mb-1 text-dark">{{ exam.examName || exam.examId }}</h5>
                      <div class="small text-muted font-monospace">{{ exam.examId }}</div>
                    </div>
                    <span
                      *ngIf="exam.counts.paused > 0"
                      class="badge bg-danger rounded-pill"
                      title="Paused students requiring attention"
                    >
                      {{ exam.counts.paused }} Paused
                    </span>
                  </div>

                  <div class="row g-2 text-center my-2">
                    <div class="col-3">
                      <div class="p-2 rounded-3 bg-light border">
                        <div class="fw-bold text-dark">{{ exam.batches.length }}</div>
                        <div class="text-muted" style="font-size: 11px;">Batches</div>
                      </div>
                    </div>
                    <div class="col-3">
                      <div class="p-2 rounded-3 bg-light border">
                        <div class="fw-bold text-primary">{{ exam.counts.total }}</div>
                        <div class="text-muted" style="font-size: 11px;">Total</div>
                      </div>
                    </div>
                    <div class="col-3">
                      <div class="p-2 rounded-3 border" style="background-color: #ecfdf5;">
                        <div class="fw-bold text-success">{{ exam.counts.writing }}</div>
                        <div class="text-muted" style="font-size: 11px;">Writing</div>
                      </div>
                    </div>
                    <div class="col-3">
                      <div class="p-2 rounded-3 border" style="background-color: #eff6ff;">
                        <div class="fw-bold text-info">{{ exam.counts.completed }}</div>
                        <div class="text-muted" style="font-size: 11px;">Done</div>
                      </div>
                    </div>
                  </div>

                  <div class="mt-auto pt-2 border-top d-flex align-items-center justify-content-between small fw-semibold text-primary">
                    <span>View Batches</span>
                    <i class="fa-solid fa-arrow-right"></i>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ng-container>

        <!-- STEP 2: BATCHES GRID (inside selected exam) -->
        <ng-container *ngIf="selectedExamId && !selectedBatchCode">
          <div *ngIf="!activeExam || activeExam.batches.length === 0" class="text-center text-muted py-5 border rounded-3 bg-light">
            No batches found for this exam.
          </div>

          <div class="row g-3" *ngIf="activeExam && activeExam.batches.length > 0">
            <div class="col-12 col-md-6 col-xl-4" *ngFor="let batch of activeExam.batches">
              <div
                class="card h-100 border rounded-4 shadow-sm monitor-card"
                style="cursor: pointer;"
                (click)="openBatch(batch)"
              >
                <div class="card-body d-flex flex-column p-3">
                  <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
                    <div>
                      <span class="badge bg-info-subtle text-info-emphasis border mb-1">
                        <i class="fa-solid fa-users me-1"></i> Batch
                      </span>
                      <h5 class="fw-bold mb-1 text-dark">{{ batch.batchCode }}</h5>
                      <div class="small text-muted">{{ batch.batchName || 'Batch Students' }}</div>
                    </div>
                    <span *ngIf="batch.counts.paused > 0" class="badge bg-danger rounded-pill">
                      {{ batch.counts.paused }} Paused
                    </span>
                  </div>

                  <div class="row g-2 text-center my-2">
                    <div class="col-3">
                      <div class="p-2 rounded-3 bg-light border">
                        <div class="fw-bold text-primary">{{ batch.counts.total }}</div>
                        <div class="text-muted" style="font-size: 11px;">Students</div>
                      </div>
                    </div>
                    <div class="col-3">
                      <div class="p-2 rounded-3 border" style="background-color: #ecfdf5;">
                        <div class="fw-bold text-success">{{ batch.counts.writing }}</div>
                        <div class="text-muted" style="font-size: 11px;">Writing</div>
                      </div>
                    </div>
                    <div class="col-3">
                      <div class="p-2 rounded-3 border" style="background-color: #fef2f2;">
                        <div class="fw-bold text-danger">{{ batch.counts.paused }}</div>
                        <div class="text-muted" style="font-size: 11px;">Paused</div>
                      </div>
                    </div>
                    <div class="col-3">
                      <div class="p-2 rounded-3 border" style="background-color: #eff6ff;">
                        <div class="fw-bold text-info">{{ batch.counts.completed }}</div>
                        <div class="text-muted" style="font-size: 11px;">Done</div>
                      </div>
                    </div>
                  </div>

                  <div class="mt-auto pt-2 border-top d-flex align-items-center justify-content-between small fw-semibold text-primary">
                    <span>View Student List</span>
                    <i class="fa-solid fa-arrow-right"></i>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ng-container>

        <!-- STEP 3: STUDENT LIST (inside selected batch) -->
        <ng-container *ngIf="selectedExamId && selectedBatchCode">
          <div class="table-responsive border rounded-3">
            <table class="table table-hover align-middle mb-0">
              <thead class="table-light">
                <tr>
                  <th>Admission No</th>
                  <th>Student Name</th>
                  <th>Status</th>
                  <th>Warnings</th>
                  <th>Answered</th>
                  <th>Time Left</th>
                  <th>Last Seen</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let s of activeStudents" [class.table-danger]="s.status === 'paused'">
                  <td class="fw-semibold">{{ s.admissionNo }}</td>
                  <td>{{ s.studentName || '-' }}</td>
                  <td>
                    <span class="badge" [ngClass]="statusBadgeClass(s.status)">
                      {{ s.status | uppercase }}
                    </span>
                    <div *ngIf="s.pauseReason" class="small text-danger mt-1">{{ s.pauseReason }}</div>
                  </td>
                  <td>
                    <span class="badge" [ngClass]="s.malpracticeCount > 0 ? 'bg-danger' : 'bg-secondary'">
                      {{ s.malpracticeCount || 0 }}
                    </span>
                  </td>
                  <td>{{ s.answeredCount ?? 0 }} / {{ s.totalQuestions ?? 0 }}</td>
                  <td class="font-monospace">{{ formatSeconds(s.remainingSeconds) }}</td>
                  <td class="small text-muted">
                    <div>{{ formatLastSeen(s.lastHeartbeatAt) }}</div>
                    <span *ngIf="s.status !== 'completed' && isStaleSession(s.lastHeartbeatAt)" class="badge bg-secondary-subtle text-secondary border mt-1">
                      Tab Offline
                    </span>
                  </td>
                  <td class="text-end">
                    <div class="d-inline-flex gap-1" *ngIf="s.status === 'writing' || s.status === 'paused'">
                      <button
                        *ngIf="s.status === 'writing'"
                        class="btn btn-warning btn-sm"
                        [disabled]="busyKey === keyOf(s)"
                        (click)="control(s, 'pause')"
                      >
                        <i class="fa-solid fa-pause me-1"></i> Pause
                      </button>
                      <button
                        *ngIf="s.status === 'paused'"
                        class="btn btn-success btn-sm"
                        [disabled]="busyKey === keyOf(s)"
                        (click)="control(s, 'resume')"
                      >
                        <i class="fa-solid fa-play me-1"></i> Resume
                      </button>
                      <button
                        class="btn btn-danger btn-sm"
                        [disabled]="busyKey === keyOf(s)"
                        (click)="control(s, 'force_submit')"
                      >
                        <i class="fa-solid fa-paper-plane me-1"></i> Submit
                      </button>
                    </div>
                    <span *ngIf="s.status === 'force_submit'" class="badge bg-warning-subtle text-warning-emphasis border">
                      Force Submit Sent
                    </span>
                    <span *ngIf="s.status === 'completed'" class="text-muted small">Submitted</span>
                  </td>
                </tr>
                <tr *ngIf="activeStudents.length === 0">
                  <td colspan="8" class="text-center text-muted py-4">
                    No students found in this batch.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </ng-container>
      </div>
    </div>
  `,
  styles: [`
    .monitor-card {
      transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
    }
    .monitor-card:hover {
      transform: translateY(-2px);
      border-color: #2563eb !important;
      box-shadow: 0 8px 20px rgba(37, 99, 235, 0.1) !important;
    }
  `],
})
export class LiveMonitorComponent implements OnInit, OnDestroy {
  loading = false;
  examIdFilter = '';
  searchTerm = '';
  sessions: any[] = [];
  examGroups: ExamGroup[] = [];
  selectedExamId = '';
  selectedBatchCode = '';
  summary = { total: 0, writing: 0, paused: 0, forceSubmit: 0, completed: 0 };
  busyKey = '';
  private pollHandle: any = null;

  constructor(
    private commonApi: CommonapiService,
    private alert: AlertService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.examIdFilter = this.route.snapshot.queryParamMap.get('examId') || '';
    if (this.examIdFilter) {
      this.selectedExamId = this.examIdFilter;
    }
    this.loadSessions();
    this.pollHandle = setInterval(() => this.loadSessions(true), 5000);
  }

  ngOnDestroy(): void {
    if (this.pollHandle) {
      clearInterval(this.pollHandle);
      this.pollHandle = null;
    }
  }

  get activeExam(): ExamGroup | null {
    if (!this.selectedExamId) return null;
    return this.examGroups.find((e) => e.examId === this.selectedExamId) || null;
  }

  get activeBatch(): BatchGroup | null {
    if (!this.activeExam || !this.selectedBatchCode) return null;
    return this.activeExam.batches.find((b) => b.batchCode === this.selectedBatchCode) || null;
  }

  get activeSummary(): SessionCounts {
    if (this.activeBatch) return this.activeBatch.counts;
    if (this.activeExam) return this.activeExam.counts;
    return this.summary;
  }

  get activeStudents(): any[] {
    const list = this.activeBatch?.students || [];
    const q = this.searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) =>
      `${s.admissionNo || ''} ${s.studentName || ''}`.toLowerCase().includes(q)
    );
  }

  get searchPlaceholder(): string {
    if (this.selectedBatchCode) return 'Search student name or admission no';
    if (this.selectedExamId) return 'Search batch code or name';
    return 'Search exam name, code, or ID';
  }

  openExam(exam: ExamGroup): void {
    this.selectedExamId = exam.examId;
    this.selectedBatchCode = '';
    this.searchTerm = '';
    this.rebuildGroups();
  }

  openBatch(batch: BatchGroup): void {
    this.selectedBatchCode = batch.batchCode;
    this.searchTerm = '';
  }

  backToExams(): void {
    this.selectedExamId = '';
    this.selectedBatchCode = '';
    this.searchTerm = '';
    this.rebuildGroups();
  }

  backToBatches(): void {
    this.selectedBatchCode = '';
    this.searchTerm = '';
    this.rebuildGroups();
  }

  async loadSessions(silent = false): Promise<void> {
    if (!silent) this.loading = true;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          { examId: this.examIdFilter.trim() || undefined },
          'exam',
          'live/list'
        )
      );
      if (res?.status) {
        this.sessions = res.data?.sessions || [];
        this.summary = res.data?.summary || this.summary;
        this.rebuildGroups();
      }
    } catch {
      if (!silent) this.alert.error('Failed to load live sessions');
    } finally {
      if (!silent) this.loading = false;
    }
  }

  rebuildGroups(): void {
    const q = this.searchTerm.trim().toLowerCase();
    const examMap = new Map<
      string,
      {
        examId: string;
        examCode: string;
        examName: string;
        batchesMap: Map<string, { batchCode: string; batchName: string; students: any[] }>;
      }
    >();

    for (const s of this.sessions) {
      const examId = String(s.examId || 'Unknown Exam').trim();
      const examCode = String(s.examCode || '').trim();
      const examName = String(s.examName || '').trim();
      const batchCode = String(s.batchCode || 'Unassigned').trim();
      const batchName = String(s.batchName || '').trim();

      if (!this.selectedExamId && q) {
        const hay = `${examId} ${examCode} ${examName}`.toLowerCase();
        if (!hay.includes(q)) continue;
      } else if (this.selectedExamId && !this.selectedBatchCode && q) {
        if (examId === this.selectedExamId) {
          const hay = `${batchCode} ${batchName}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
      }

      let examEntry = examMap.get(examId);
      if (!examEntry) {
        examEntry = { examId, examCode, examName, batchesMap: new Map() };
        examMap.set(examId, examEntry);
      }
      let batchEntry = examEntry.batchesMap.get(batchCode);
      if (!batchEntry) {
        batchEntry = { batchCode, batchName, students: [] };
        examEntry.batchesMap.set(batchCode, batchEntry);
      }
      batchEntry.students.push(s);
    }

    const computeCounts = (list: any[]): SessionCounts => ({
      total: list.length,
      writing: list.filter((x) => x.status === 'writing').length,
      paused: list.filter((x) => x.status === 'paused').length,
      completed: list.filter((x) => x.status === 'completed').length,
    });

    this.examGroups = Array.from(examMap.values()).map((e) => {
      const batches: BatchGroup[] = Array.from(e.batchesMap.values())
        .sort((a, b) => a.batchCode.localeCompare(b.batchCode))
        .map((b) => ({
          key: `${e.examId}__${b.batchCode}`,
          batchCode: b.batchCode,
          batchName: b.batchName,
          counts: computeCounts(b.students),
          students: b.students,
        }));
      const allStudents = batches.flatMap((b) => b.students);
      return {
        examId: e.examId,
        examCode: e.examCode,
        examName: e.examName,
        counts: computeCounts(allStudents),
        batches,
      };
    });
  }

  keyOf(s: any): string {
    return `${s.examId}_${s.admissionNo}`;
  }

  async control(s: any, action: 'pause' | 'resume' | 'force_submit'): Promise<void> {
    this.busyKey = this.keyOf(s);
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          {
            examId: s.examId,
            admissionNo: s.admissionNo,
            action,
            reason: action === 'pause' ? 'Paused by invigilator' : '',
          },
          'exam',
          'live/control'
        )
      );
      if (res?.status) {
        this.alert.success(`Student ${s.admissionNo} updated (${action})`);
        await this.loadSessions(true);
      } else {
        this.alert.error(res?.message || 'Action failed');
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Action failed');
    } finally {
      this.busyKey = '';
    }
  }

  statusBadgeClass(status: string): string {
    if (status === 'writing') return 'bg-success';
    if (status === 'paused') return 'bg-danger';
    if (status === 'force_submit') return 'bg-warning text-dark';
    return 'bg-primary';
  }

  formatSeconds(sec: number): string {
    const s = Math.max(0, Number(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  formatLastSeen(ts: number): string {
    if (!ts) return '-';
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  }

  isStaleSession(ts: number): boolean {
    if (!ts) return true;
    return Date.now() - ts > 30000;
  }

  goBack(): void {
    this.router.navigate(['/app/exams/exams']);
  }
}
