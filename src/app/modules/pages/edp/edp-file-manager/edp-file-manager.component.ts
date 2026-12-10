import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CommonapiService } from '../../../../service/commonapi/commonapi.service';
import { AlertService } from '../../../../service/alert/alert.service';
import { BredcrumpService } from '../../../../service/bredcrump/bredcrump.service';
import { AuthService } from '../../../../service/auth/auth.service';
import { environment } from '../../../../../environments/environments';

@Component({
  selector: 'app-edp-file-manager',
  standalone: false,
  templateUrl: './edp-file-manager.component.html',
  styleUrls: ['./edp-file-manager.component.scss'],
})
export class EdpFileManagerComponent implements OnInit {
  category: 'question_paper' | 'assignment' | 'books' | 'front_page' = 'question_paper';
  categoryLabel = 'Question paper';
  tenantId = '';

  parentId: string | null = null;
  breadcrumbs: Array<{ nodeId: string; name: string }> = [];
  nodes: any[] = [];
  loading = false;
  searchQuery = '';

  // Modals / inline creation
  showNewFolderModal = false;
  newFolderName = '';
  showRenameModal = false;
  renameTarget: any = null;
  renameValue = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient,
    private commonApi: CommonapiService,
    private alert: AlertService,
    private breadcrumb: BredcrumpService,
    private authService: AuthService,
  ) {}

  ngOnInit(): void {
    this.tenantId = this.authService.getTenantId() || '';
    this.route.data.subscribe((d) => {
      this.category = d['category'] || 'question_paper';
      this.categoryLabel = d['label'] || 'Question paper';
      this.parentId = this.route.snapshot.queryParamMap.get('parentId') || null;
      this.breadcrumb.set([{ label: 'EDP' }, { label: this.categoryLabel }]);
      this.loadNodes();
    });
  }

  async loadNodes(): Promise<void> {
    this.loading = true;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          {
            tenantId: this.tenantId,
            category: this.category,
            parentId: this.parentId,
            search: this.searchQuery.trim(),
          },
          'edp',
          'nodes/list'
        )
      );
      if (res?.status) {
        this.nodes = res.data?.nodes || [];
        this.breadcrumbs = res.data?.breadcrumbs || [];
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Failed to load files.');
    } finally {
      this.loading = false;
    }
  }

  openNode(node: any): void {
    if (node.type === 'folder') {
      this.searchQuery = '';
      this.parentId = node.nodeId;
      this.loadNodes();
    } else {
      this.router.navigate(['/app/edp/editor'], {
        queryParams: {
          category: this.category,
          parentId: node.parentId || '',
          nodeId: node.nodeId,
        },
      });
    }
  }

  navigateToCrumb(nodeId: string | null): void {
    this.searchQuery = '';
    this.parentId = nodeId;
    this.loadNodes();
  }

  goCreateDocument(): void {
    this.router.navigate(['/app/edp/editor'], {
      queryParams: {
        category: this.category,
        parentId: this.parentId || '',
      },
    });
  }

  openNewFolder(): void {
    this.newFolderName = '';
    this.showNewFolderModal = true;
  }

  async createFolder(): Promise<void> {
    const name = this.newFolderName.trim();
    if (!name) return;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          {
            tenantId: this.tenantId,
            category: this.category,
            parentId: this.parentId,
            name,
          },
          'edp',
          'folder/create'
        )
      );
      if (res?.status) {
        this.showNewFolderModal = false;
        this.alert.success('Folder created.');
        await this.loadNodes();
      } else {
        this.alert.error(res?.message || 'Could not create folder.');
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Could not create folder.');
    }
  }

  openRename(node: any, event: Event): void {
    event.stopPropagation();
    this.renameTarget = node;
    this.renameValue = node.name;
    this.showRenameModal = true;
  }

  async confirmRename(): Promise<void> {
    const name = this.renameValue.trim();
    if (!name || !this.renameTarget) return;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          { tenantId: this.tenantId, nodeId: this.renameTarget.nodeId, name },
          'edp',
          'node/rename'
        )
      );
      if (res?.status) {
        this.showRenameModal = false;
        this.alert.success('Renamed.');
        await this.loadNodes();
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Rename failed.');
    }
  }

  async deleteNode(node: any, event: Event): Promise<void> {
    event.stopPropagation();
    const label = node.type === 'folder' ? `folder "${node.name}" and its contents` : `"${node.name}"`;
    if (!confirm(`Delete ${label}?`)) return;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData({ tenantId: this.tenantId, nodeId: node.nodeId }, 'edp', 'node/delete')
      );
      if (res?.status) {
        this.alert.success('Deleted.');
        await this.loadNodes();
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Delete failed.');
    }
  }

  async onImportFile(event: any): Promise<void> {
    const file: File | null = event?.target?.files?.[0] || null;
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (this.tenantId) fd.append('tenantId', this.tenantId);

      const res: any = await firstValueFrom(this.commonApi.uploadImage(fd, 'edp', 'document/import'));
      if (!res?.status) {
        this.alert.error(res?.message || 'Import failed.');
        return;
      }

      // Create the document right in the current folder and open in Editor
      const createRes: any = await firstValueFrom(
        this.commonApi.fetchData(
          {
            tenantId: this.tenantId,
            category: this.category,
            parentId: this.parentId,
            name: res.data.name,
            contentHtml: res.data.contentHtml,
          },
          'edp',
          'document/create'
        )
      );
      if (createRes?.status) {
        this.alert.success('Imported & encrypted!');
        this.router.navigate(['/app/edp/editor'], {
          queryParams: {
            category: this.category,
            parentId: this.parentId || '',
            nodeId: createRes.data.nodeId,
          },
        });
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Import failed.');
    } finally {
      event.target.value = '';
    }
  }

  async downloadEncryptedBackup(node: any, event: Event): Promise<void> {
    event.stopPropagation();
    const url = `${environment.baseURL}/edp/document/backup/${encodeURIComponent(node.nodeId)}`;
    try {
      const blob = await firstValueFrom(this.http.get(url, { responseType: 'blob' }));
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${node.name.replace(/[^a-z0-9_\-\s]/gi, '_')}_v${node.version || 1}.enc.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      this.alert.error('Failed to download encrypted backup.');
    }
  }
}
