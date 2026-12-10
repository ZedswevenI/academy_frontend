import { NgModule, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EdpRoutingModule } from './edp-routing.module';
import { EdpFileManagerComponent } from './edp-file-manager/edp-file-manager.component';
import { EdpEditorComponent } from './edp-editor/edp-editor.component';

@NgModule({
  declarations: [EdpFileManagerComponent, EdpEditorComponent],
  imports: [CommonModule, FormsModule, EdpRoutingModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class EdpModule {}
