import { BasePage } from './base.page';

/** /requests/new — create a leave request. */
class LeaveRequestFormPage extends BasePage {
  private fromDateInput = '#from-date';
  private toDateInput = '#to-date';
  private reasonInput = '#reason';
  private submitButton = '[data-testid="submit-request"]';
  private formError = '[data-testid="form-error"]';

  constructor(I: CodeceptJS.I) {
    super(I, '/requests/new');
  }

  submitRequest(fromDate: string, toDate: string, reason: string) {
    this.I.waitForElement(this.fromDateInput, 5);
    this.I.fillField(this.fromDateInput, fromDate);
    this.I.fillField(this.toDateInput, toDate);
    this.I.fillField(this.reasonInput, reason);
    this.I.click(this.submitButton);
  }

  seeFormError(text: string) {
    this.I.see(text, this.formError);
  }
}

export default LeaveRequestFormPage;
