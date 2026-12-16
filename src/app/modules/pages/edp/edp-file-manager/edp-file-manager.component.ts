import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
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
  uploading = false;
  searchQuery = '';

  // Modals
  showNewFolderModal = false;
  newFolderName = '';
  showRenameModal = false;
  renameTarget: any = null;
  renameValue = '';
  showMoveModal = false;
  moveTarget: any = null;
  moveTargetParentId = '';
  foldersList: Array<{ nodeId: string; name: string; parentId: string | null; path: string }> = [];
  moving = false;

  // File Preview Modal (PDF / Image)
  showPreviewModal = false;
  previewNode: any = null;
  previewBlobUrl = '';
  previewSafeUrl: SafeResourceUrl | null = null;
  loadingPreview = false;

  constructor(
    private route: ActivatedRoute,
    private http: HttpClient,
    private sanitizer: DomSanitizer,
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
    } else if (node.type === 'pdf' || node.type === 'image') {
      this.openPreviewModal(node);
    } else if (node.type === 'word') {
      this.downloadOriginalFile(node);
    }
  }

  navigateToCrumb(nodeId: string | null): void {
    this.searchQuery = '';
    this.parentId = nodeId;
    this.loadNodes();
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

  async openMove(node: any, event: Event): Promise<void> {
    event.stopPropagation();
    this.moveTarget = node;
    this.moveTargetParentId = node.parentId || '';
    this.showMoveModal = true;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData({ tenantId: this.tenantId, category: this.category }, 'edp', 'folders/list')
      );
      const all: Array<{ nodeId: string; name: string; parentId: string | null; path: string }> = res?.data?.folders || [];
      this.foldersList = node.type === 'folder' ? all.filter((f) => f.nodeId !== node.nodeId) : all;
    } catch {
      this.foldersList = [];
    }
  }

  async confirmMove(): Promise<void> {
    if (!this.moveTarget || this.moving) return;
    this.moving = true;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          {
            tenantId: this.tenantId,
            nodeId: this.moveTarget.nodeId,
            targetParentId: this.moveTargetParentId || null,
          },
          'edp',
          'node/move'
        )
      );
      if (res?.status) {
        this.showMoveModal = false;
        this.alert.success('Moved to folder.');
        await this.loadNodes();
      } else {
        this.alert.error(res?.message || 'Move failed.');
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Move failed.');
    } finally {
      this.moving = false;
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

  async onUploadFiles(event: any): Promise<void> {
    const fileList: FileList | null = event?.target?.files || null;
    if (!fileList || !fileList.length) return;
    this.uploading = true;
    try {
      const fd = new FormData();
      for (let i = 0; i < fileList.length; i++) {
        fd.append('files', fileList[i]);
      }
      if (this.tenantId) fd.append('tenantId', this.tenantId);
      fd.append('category', this.category);
      if (this.parentId) fd.append('parentId', this.parentId);

      const res: any = await firstValueFrom(this.commonApi.uploadImage(fd, 'edp', 'file/upload'));
      if (res?.status) {
        this.alert.success(res.message || 'File(s) uploaded & encrypted!');
        await this.loadNodes();
      } else {
        this.alert.error(res?.message || 'Upload failed.');
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Upload failed.');
    } finally {
      this.uploading = false;
      event.target.value = '';
    }
  }

  async downloadOriginalFile(node: any, event?: Event): Promise<void> {
    if (event) event.stopPropagation();
    const url = `${environment.baseURL}/edp/file/view/${encodeURIComponent(node.nodeId)}?download=1`;
    try {
      const blob = await firstValueFrom(this.http.get(url, { responseType: 'blob' }));
      const blobUrl = window.URL.createObjectURL(blob);
      const ext = node.originalExt || (node.type === 'pdf' ? '.pdf' : node.type === 'word' ? '.docx' : '.png');
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${node.name.replace(/[^a-z0-9_\-\s.]/gi, '_')}${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      this.alert.error('Failed to download original file.');
    }
  }

  async openPreviewModal(node: any): Promise<void> {
    this.closePreviewModal();
    this.previewNode = node;
    this.showPreviewModal = true;
    this.loadingPreview = true;
    const url = `${environment.baseURL}/edp/file/view/${encodeURIComponent(node.nodeId)}`;
    try {
      const blob = await firstValueFrom(this.http.get(url, { responseType: 'blob' }));
      this.previewBlobUrl = window.URL.createObjectURL(blob);
      this.previewSafeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.previewBlobUrl);
    } catch {
      this.alert.error('Failed to load file preview.');
      this.showPreviewModal = false;
    } finally {
      this.loadingPreview = false;
    }
  }

  downloadPreviewFile(): void {
    if (!this.previewBlobUrl || !this.previewNode) return;
    const ext = this.previewNode.originalExt || (this.previewNode.type === 'pdf' ? '.pdf' : '.png');
    const a = document.createElement('a');
    a.href = this.previewBlobUrl;
    a.download = `${this.previewNode.name.replace(/[^a-z0-9_\-\s.]/gi, '_')}${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  closePreviewModal(): void {
    this.showPreviewModal = false;
    this.previewNode = null;
    this.previewSafeUrl = null;
    if (this.previewBlobUrl) {
      window.URL.revokeObjectURL(this.previewBlobUrl);
      this.previewBlobUrl = '';
    }
  }

  formatSize(bytes: number): string {
    if (!bytes) return '-';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
