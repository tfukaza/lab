/**
 * The UI system.
 *
 * candidate-x-ui-review.md §8: "The candidate does not need a large design-system project. It needs
 * a small semantic vocabulary." This is that vocabulary, and its size is the point — every control
 * in the product maps to one of these, which is what makes the one-primary-action rule and the
 * surface taxonomy checkable rather than aspirational.
 *
 * The taxonomy, in one place:
 *
 *   Button          submits or mutates. Never navigates — navigation is a plain <a>.
 *   Badge           static status. Never interactive, never focusable.
 *   Field           label · optional · help · control · unit · error, wired to the control.
 *   Record          heading · essential · status · metadata · actions. The canonical data shape.
 *   Disclosure      short read-only facts, in place. Never a multi-field edit.
 *   TaskSheet       every multi-field edit, with impact preview as its final section.
 *   Notice          persistent visible state, in flow, with anchors to affected records.
 *   LiveStatus      the two live regions. Rendered ONCE, in the shell.
 *   UndoNotice      the single persistent Undo. Never a timed toast.
 *
 * Surfaces deliberately absent so far: Menu and Chip arrive with the modes that need them, rather
 * than being built speculatively against a guess at their contract.
 */

export { default as Badge } from './Badge.svelte';
export { default as Button } from './Button.svelte';
export { default as Disclosure } from './Disclosure.svelte';
export { default as Field } from './Field.svelte';
export { default as LiveStatus } from './LiveStatus.svelte';
export { default as Notice } from './Notice.svelte';
export { default as Prerequisite } from './Prerequisite.svelte';
export { default as Record } from './Record.svelte';
export { default as TaskSheet } from './TaskSheet.svelte';
export { default as UndoNotice } from './UndoNotice.svelte';
export { announce, clearAssertive, politeStatus, assertiveStatus } from './feedback.svelte';
