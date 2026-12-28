import { Directive, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges } from '@angular/core';
import StateGuard from './StateGuard';
import type { AttributeList, Guard, StateGuardStatic, ViolationDetail } from './StateGuard';

/** Payload emitted by the `(violation)` output. */
export interface StateGuardViolation extends ViolationDetail {
    element: HTMLElement;
    count: number;
}

function resolveStateGuard(): StateGuardStatic {
    const sg = StateGuard || (globalThis as { StateGuard?: StateGuardStatic }).StateGuard;
    if (!sg || typeof sg.guard !== 'function') {
        throw new Error('[StateGuard] Unable to resolve StateGuard runtime.');
    }
    return sg;
}

/**
 * <button appStateGuard #g="stateGuard"
 *         [protectedAttributes]="['disabled']" [maxAttempts]="3"
 *         (violation)="onTamper($event)">Pay</button>
 *
 * g.update(el => el.removeAttribute('disabled'));
 */
@Directive({
    selector: '[appStateGuard]',
    exportAs: 'stateGuard',
    standalone: true
})
export class StateGuardDirective implements OnInit, OnChanges, OnDestroy {
    @Input() protectedAttributes: AttributeList = 'all';
    @Input() maxAttempts = 3;
    @Output() readonly violation = new EventEmitter<StateGuardViolation>();

    private guard: Guard<HTMLElement> | null = null;

    constructor(private readonly el: ElementRef<HTMLElement>) { }

    ngOnInit(): void {
        this.createGuard();
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (!this.guard) return;
        if (changes['protectedAttributes'] || changes['maxAttempts']) {
            this.createGuard();
        }
    }

    /** Authorized change. Returns fn's result, or undefined before init. */
    public update<T>(fn: (el: HTMLElement) => T): T | undefined {
        return this.guard ? this.guard.exec(fn) : undefined;
    }

    /** Reset the violation counter to 0. */
    public resetCount(): void {
        this.guard?.resetCount();
    }

    ngOnDestroy(): void {
        if (this.guard) this.guard.disconnect();
        this.guard = null;
    }

    private createGuard(): void {
        if (this.guard) this.guard.disconnect();
        this.guard = resolveStateGuard().guard(this.el.nativeElement, {
            attributes: this.protectedAttributes,
            maxAttempts: this.maxAttempts,
            onViolation: (element, count, detail) => this.violation.emit({ element, count, ...detail })
        });
    }
}
