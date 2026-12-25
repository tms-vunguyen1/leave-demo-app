import { BasePage } from './base.page';

/** /approvals — manager decides pending requests (AJAX, result shown in a toast). */
class LeaveApprovalPage extends BasePage {
  private toast = '[data-testid="toast"]';

  constructor(I: CodeceptJS.I) {
    super(I, '/approvals');
  }

  private row(requestId: string) {
    return `tr[data-id="${requestId}"]`;
  }

  approve(requestId: string) {
    this.I.waitForElement(`[data-testid="approve-${requestId}"]`, 5);
    this.I.click(`[data-testid="approve-${requestId}"]`);
  }

  reject(requestId: string) {
    this.I.waitForElement(`[data-testid="reject-${requestId}"]`, 5);
    this.I.click(`[data-testid="reject-${requestId}"]`);
  }

  seeToast(text: string) {
    // The decision is sent with fetch(), so the toast appears after the response.
    this.I.waitForText(text, 5, this.toast);
  }

  /** Long leave (4+ days) for a manager without the senior right: approve is locked. */
  seeApproveLocked(requestId: string) {
    this.I.waitForElement(`[data-testid="approve-${requestId}"][disabled]`, 5);
    this.I.see('Cần quản lý cấp cao duyệt', `[data-testid="need-senior-${requestId}"]`);
  }

  waitForPendingRequestGone(requestId: string) {
    this.I.waitForInvisible(this.row(requestId), 5);
  }

  dontSeePendingRequest(requestId: string) {
    this.I.dontSeeElement(this.row(requestId));
  }
}

export default LeaveApprovalPage;
