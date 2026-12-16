import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { EdpFileManagerComponent } from './edp-file-manager/edp-file-manager.component';
import { PermissionGuard } from '../../../shared/permission.guard';

const routes: Routes = [
  {
    path: 'question-paper',
    component: EdpFileManagerComponent,
    title: 'EDP - Question Paper',
    canActivate: [PermissionGuard],
    data: { permission: 'edpQuestionPaper:list', category: 'question_paper', label: 'Question paper' },
  },
  {
    path: 'assignment',
    component: EdpFileManagerComponent,
    title: 'EDP - Assignment',
    canActivate: [PermissionGuard],
    data: { permission: 'edpAssignment:list', category: 'assignment', label: 'Assignment' },
  },
  {
    path: 'books',
    component: EdpFileManagerComponent,
    title: 'EDP - Books',
    canActivate: [PermissionGuard],
    data: { permission: 'edpBooks:list', category: 'books', label: 'Books' },
  },
  {
    path: 'front-page',
    component: EdpFileManagerComponent,
    title: 'EDP - Front Page',
    canActivate: [PermissionGuard],
    data: { permission: 'edpFrontPage:list', category: 'front_page', label: 'Front Page' },
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class EdpRoutingModule {}
