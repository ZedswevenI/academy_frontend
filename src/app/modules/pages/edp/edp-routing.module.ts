import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { EdpFileManagerComponent } from './edp-file-manager/edp-file-manager.component';
import { EdpEditorComponent } from './edp-editor/edp-editor.component';
import { PermissionGuard } from '../../../shared/permission.guard';

const routes: Routes = [
  {
    path: 'question-paper',
    component: EdpFileManagerComponent,
    title: 'EDP - Question Paper',
    canActivate: [PermissionGuard],
    data: { permission: 'edp:list', category: 'question_paper', label: 'Question paper' },
  },
  {
    path: 'assignment',
    component: EdpFileManagerComponent,
    title: 'EDP - Assignment',
    canActivate: [PermissionGuard],
    data: { permission: 'edp:list', category: 'assignment', label: 'Assignment' },
  },
  {
    path: 'books',
    component: EdpFileManagerComponent,
    title: 'EDP - Books',
    canActivate: [PermissionGuard],
    data: { permission: 'edp:list', category: 'books', label: 'Books' },
  },
  {
    path: 'front-page',
    component: EdpFileManagerComponent,
    title: 'EDP - Front Page',
    canActivate: [PermissionGuard],
    data: { permission: 'edp:list', category: 'front_page', label: 'Front Page' },
  },
  {
    path: 'editor',
    component: EdpEditorComponent,
    title: 'EDP - Document Editor',
    canActivate: [PermissionGuard],
    data: { permission: 'edp:view' },
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class EdpRoutingModule {}
