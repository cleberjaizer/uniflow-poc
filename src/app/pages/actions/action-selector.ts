import { Component, computed, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Coworker, FlowActionType } from '../../core/models';

export type ScanAction = FlowActionType | 'check';

export interface ActionDef {
  type: ScanAction;
  key: string;
  icon: string;
  advanced?: boolean;
}

/**
 * Collapsible panel that shows the flow-action buttons and the coworker selector.
 * Auto-collapses when the camera becomes active; the user can also toggle it manually.
 */
@Component({
  selector: 'app-action-selector',
  imports: [FormsModule, TranslocoPipe],
  templateUrl: './action-selector.html',
})
export class ActionSelector {
  /** The available scan actions. */
  actions = input.required<ActionDef[]>();
  /** Currently selected action type (two-way bindable). */
  type = model.required<ScanAction>();
  /** Currently selected coworker id (two-way bindable). */
  coworkerId = model.required<string>();
  /** Available coworkers for the coworker selector. */
  coworkers = input.required<Coworker[]>();
  /** Emits whenever the user clicks an action button. */
  actionSelected = output<ScanAction>();
  /**
   * When true the panel collapses automatically.
   * Caller sets this to true when the camera turns on and false when it turns off.
   */
  cameraOn = input(false);

  /** Internal open/close state; starts expanded, collapses when camera turns on. */
  expanded = signal(true);
  /** Whether infrequently used (advanced) actions are visible. */
  showAdvanced = signal(false);

  hasAdvanced = computed(() => this.actions().some((a) => a.advanced));
  visibleActions = computed(() =>
    this.actions().filter((a) => !a.advanced || this.showAdvanced()),
  );

  currentAction = computed(
    () => this.actions().find((a) => a.type === this.type()) ?? this.actions()[0],
  );

  /** Auto-collapse / auto-expand following camera state changes. */
  constructor() {
    // We use a getter-style effect-free approach: listen to cameraOn via ngOnChanges equivalent.
    // Since signals are reactive, we simply expose a method the parent calls via effect.
  }

  /** Called by parent when camera state changes. */
  onCameraChanged(active: boolean) {
    this.expanded.set(!active);
  }

  toggle() {
    this.expanded.update((v) => !v);
  }

  toggleAdvanced() {
    const next = !this.showAdvanced();
    this.showAdvanced.set(next);
    if (next) {
      this.expanded.set(true);
    } else if (this.currentAction()?.advanced) {
      const first = this.actions().find((a) => !a.advanced);
      if (first) this.select(first.type);
    }
  }

  select(t: ScanAction) {
    this.type.set(t);
    this.actionSelected.emit(t);
  }
}
