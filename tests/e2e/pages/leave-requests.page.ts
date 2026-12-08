import { BasePage } from './base.page';

/** /requests — the employee's own leave requests. */
class LeaveRequestsPage extends BasePage {
  private statusFilter = '#status-filter';
  private filterButton = '[data-testid="filter-submit"]';
  private requestTable = '[data-testid="request-table"]';
  private requestRow = '[data-testid="request-row"]';
  private requestStatus = '[data-testid="request-status"]';
  private flashMessage = '[data-testid="flash-message"]';

  constructor(I: CodeceptJS.I) {
    super(I, '/requests');
  }

  waitForList() {
    this.I.waitForElement(this.requestTable, 5);
  }

  filterByStatus(statusLabel: string) {
    this.I.waitForElement(this.statusFilter, 5);
    this.I.selectOption(this.statusFilter, statusLabel);
    this.I.click(this.filterButton);
  }

  async grabStatuses(): Promise<string[]> {
    return this.I.grabTextFromAll(`${this.requestRow} ${this.requestStatus}`);
  }

  private rowWithReason(reason: string) {
    return locate(this.requestRow).withDescendant(locate('[data-testid="request-reason"]').withText(reason));
  }

  seeRequest(reason: string, statusLabel: string) {
    this.I.seeElement(this.rowWithReason(reason));
    this.I.see(statusLabel, this.rowWithReason(reason).find(this.requestStatus));
  }

  dontSeeRequest(reason: string) {
    this.I.dontSeeElement(this.rowWithReason(reason));
  }

  seeFlashMessage(text: string) {
    // Server-rendered with the page — no wait needed after the redirect.
    this.I.see(text, this.flashMessage);
  }
}

export default LeaveRequestsPage;
