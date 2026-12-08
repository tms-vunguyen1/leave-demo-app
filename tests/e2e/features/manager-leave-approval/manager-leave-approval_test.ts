// Feature string must match `## Feature:` in docs/scenarios/manager-leave-approval.md
Feature('Role: manager · Leave — Approval');

import LeaveApprovalPage from '../../pages/leave-approval.page';

let approvalPage: LeaveApprovalPage;

Before(async ({ I }) => {
  await I.ensureRoleSession('manager');
  approvalPage = new LeaveApprovalPage(I);
});

Scenario('TC-LEAVE-103-001: Duyệt đơn nghỉ phép', async ({ I }) => {
  // Pre-condition: a pending request owned by the employee (seed logs in as employee — entity authRole).
  const { id } = await I.seedTestData('leaveRequest', { reason: `E2E cần duyệt ${Date.now()}` });

  approvalPage.goto();
  approvalPage.approve(id);

  approvalPage.seeToast('Đã duyệt đơn');
  approvalPage.dontSeePendingRequest(id);
})
  .tag('@manager-leave-approval')
  .tag('@role-manager')
  .tag('@TC-LEAVE-103-001')
  .tag('@smoke');

Scenario('TC-LEAVE-103-002: Từ chối đơn nghỉ phép', async ({ I }) => {
  const { id } = await I.seedTestData('leaveRequest', { reason: `E2E cần từ chối ${Date.now()}` });

  approvalPage.goto();
  approvalPage.reject(id);

  approvalPage.seeToast('Đã từ chối đơn');
  approvalPage.dontSeePendingRequest(id);
})
  .tag('@manager-leave-approval')
  .tag('@role-manager')
  .tag('@TC-LEAVE-103-002');
