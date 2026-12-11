import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CoreUnavailableNotice } from './layout/core-unavailable-notice/core-unavailable-notice';
import { TopBar } from './layout/top-bar/top-bar';

@Component({
  selector: 'em-root',
  imports: [RouterOutlet, TopBar, CoreUnavailableNotice],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
