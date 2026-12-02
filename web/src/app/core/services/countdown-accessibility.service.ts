import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class CountdownAccessibilityService {
  readonly active = signal(false);
}
