import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EdpRoutingModule } from './edp-routing.module';
import { EdpFileManagerComponent } from './edp-file-manager/edp-file-manager.component';

@NgModule({
  declarations: [EdpFileManagerComponent],
  imports: [CommonModule, FormsModule, EdpRoutingModule],
})
export class EdpModule {}
