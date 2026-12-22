import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CommonapiService } from '../../../../service/commonapi/commonapi.service';
import { AlertService } from '../../../../service/alert/alert.service';

@Component({
  selector: 'app-live-monitor',
  standalone: false,
  template: `
    <div class="ms-3 me-3 pt-1 pb-1">
      <div class="bg-white rounded-4 shadow-sm p-4 mb-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
          <div>
            <h2 class="fw-bold mb-1">
              <i class="fa-solid fa-tower-broadcast text-danger me-2"></i>
              Live Exam Monitor
            </h2>
            <p class="text-muted small mb-0">
              Monitor students writing exams in real time, view malpractice warnings, and Pause, Resume, or Force Submit.
            </p>
          </div>
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-outline-secondary btn-sm" (click)="goBack()">
              <i class="fa-solid fa-arrow-left me-1"></i> Back to Exams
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
              <div class="fs-3 fw-bold text-primary">{{ summary.total }}</div>
              <div class="small text-muted">Total Sessions</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="p-3 rounded-3 border text-center" style="background-color: #ecfdf5;">
              <div class="fs-3 fw-bold text-success">{{ summary.writing }}</div>
              <div class="small text-muted">Currently Writing</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="p-3 rounded-3 border text-center" style="background-color: #fef2f2;">
              <div class="fs-3 fw-bold text-danger">{{ summary.paused }}</div>
              <div class="small text-muted">Paused (Malpractice / Staff)</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="p-3 rounded-3 border text-center" style="background-color: #eff6ff;">
              <div class="fs-3 fw-bold text-info">{{ summary.completed }}</div>
              <div class="small text-muted">Completed</div>
            </div>
          </div>
        </div>

        <!-- Filter by Exam ID -->
        <div class="d-flex flex-wrap gap-2 mb-3 align-items-center">
          <input
            type="text"
            class="form-control form-control-sm"
            style="max-width: 260px;"
            [(ngModel)]="examIdFilter"
            placeholder="Filter by Exam ID (optional)"
          />
          <button class="btn btn-sm btn-outline-primary" (click)="loadSessions()">Apply</button>
          <span class="small text-muted ms-auto">Auto-refreshing every 5s</span>
        </div>

        <!-- Live Sessions Table -->
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Admission No</th>
                <th>Student Name</th>
                <th>Batch</th>
                <th>Exam ID</th>
                <th>Status</th>
                <th>Warnings</th>
                <th>Answered</th>
                <th>Time Left</th>
                <th>Last Seen</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let s of sessions" [class.table-danger]="s.status === 'paused'">
                <td class="fw-semibold">{{ s.admissionNo }}</td>
                <td>{{ s.studentName || '-' }}</td>
                <td><span class="badge bg-light text-dark border">{{ s.batchCode || '-' }}</span></td>
                <td class="small text-muted">{{ s.examId }}</td>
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
                <td class="small text-muted">{{ formatLastSeen(s.lastHeartbeatAt) }}</td>
                <td class="text-end">
                  <div class="d-inline-flex gap-1" *ngIf="s.status !== 'completed'">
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
                  <span *ngIf="s.status === 'completed'" class="text-muted small">Submitted</span>
                </td>
              </tr>
              <tr *ngIf="sessions.length === 0">
                <td colspan="10" class="text-center text-muted py-4">
                  No active or recent live exam sessions found.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class LiveMonitorComponent implements OnInit, OnDestroy {
  loading = false;
  examIdFilter = '';
  sessions: any[] = [];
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
    this.loadSessions();
    this.pollHandle = setInterval(() => this.loadSessions(true), 5000);
  }

  ngOnDestroy(): void {
    if (this.pollHandle) {
      clearInterval(this.pollHandle);
      this.pollHandle = null;
    }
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
      }
    } catch {
      if (!silent) this.alert.error('Failed to load live sessions');
    } finally {
      if (!silent) this.loading = false;
    }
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
    return `${Math.floor(diff / 60)}m ago`;
  }

  goBack(): void {
    this.router.navigate(['/app/exams/exams']);
  }
}
