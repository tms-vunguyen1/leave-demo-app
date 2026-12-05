/**
 * Steps whose target the evidence cursor must visit first, so the viewer sees the pointer arrive
 * before the page reacts:
 * - field steps (`fillField`…): Playwright sets the value from code with no mouse event, so the
 *   pointer would stand still while the form fills itself — move to the field AND click it, as a
 *   person would;
 * - click steps: Playwright moves the mouse and clicks in the same instant, so the page reacts
 *   (a submit, a navigation) before the 280 ms glide of the pointer has finished — move first,
 *   wait, then let the step click;
 * - `selectOption` / `attachFile` / `checkOption`: move only. A click would open the native
 *   dropdown / file chooser, or toggle the box the step is about to set.
 *
 * `lookup` is the CodeceptJS Playwright helper method that resolves the step's locator.
 */
export type TargetLookup = '_locateFields' | '_locateCheckable' | '_locateClickable' | '_locate';

export interface PointerPlan {
  lookup: TargetLookup;
  /** Click the element ourselves before the step runs (text fields only). */
  clickFirst: boolean;
  /** Steps that take a context element as their second argument (`I.click(locator, context)`). */
  hasContext: boolean;
}

const field = { lookup: '_locateFields', clickFirst: true, hasContext: false } as const;
const moveOnly = (lookup: TargetLookup): PointerPlan => ({ lookup, clickFirst: false, hasContext: false });
const click: PointerPlan = { lookup: '_locateClickable', clickFirst: false, hasContext: true };

const PLANS: Record<string, PointerPlan> = {
  fillField: field,
  appendField: field,
  clearField: field,
  selectOption: moveOnly('_locateFields'),
  attachFile: moveOnly('_locateFields'),
  checkOption: moveOnly('_locateCheckable'),
  uncheckOption: moveOnly('_locateCheckable'),
  click,
  doubleClick: click,
  rightClick: click,
  moveCursorTo: moveOnly('_locate'),
};

export function pointerPlanFor(stepName: string): PointerPlan | undefined {
  return PLANS[stepName];
}
