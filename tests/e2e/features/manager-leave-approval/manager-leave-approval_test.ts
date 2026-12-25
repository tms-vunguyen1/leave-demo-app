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

// Đơn 5 ngày: chỉ quản lý cấp cao duyệt được (LEAVE-103 AC5). Tài khoản được ghim trong auth.accountRules.
const longLeave = (reason: string) => ({
  fromDate: '2027-02-01',
  toDate: '2027-02-05',
  reason: `${reason} ${Date.now()}`,
});

Scenario('TC-LEAVE-103-003: Quản lý cấp cao duyệt đơn 5 ngày', async ({ I }) => {
  const { id } = await I.seedTestData('leaveRequest', longLeave('E2E đơn dài cấp cao'));

  approvalPage.goto();
  approvalPage.approve(id);

  approvalPage.waitForPendingRequestGone(id);
})
  .tag('@manager-leave-approval')
  .tag('@role-manager')
  .tag('@TC-LEAVE-103-003');

Scenario('TC-LEAVE-103-004: Quản lý thường không duyệt được đơn 5 ngày', async ({ I }) => {
  const { id } = await I.seedTestData('leaveRequest', longLeave('E2E đơn dài thường'));

  approvalPage.goto();

  approvalPage.seeApproveLocked(id);
})
  .tag('@manager-leave-approval')
  .tag('@role-manager')
  .tag('@TC-LEAVE-103-004');
