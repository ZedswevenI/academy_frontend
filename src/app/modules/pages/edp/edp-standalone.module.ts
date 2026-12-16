import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { EdpEditorComponent } from './edp-editor/edp-editor.component';
import { EdpEditorSharedModule } from './edp-editor-shared.module';
import { PermissionGuard } from '../../../shared/permission.guard';

const routes: Routes = [
  {
    path: '',
    component: EdpEditorComponent,
    title: 'EDP - Document Editor',
    canActivate: [PermissionGuard],
    data: { permission: 'edp:view' },
  },
];

@NgModule({
  imports: [EdpEditorSharedModule, RouterModule.forChild(routes)],
})
export class EdpStandaloneModule {}
