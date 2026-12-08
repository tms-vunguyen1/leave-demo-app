// Feature string must match `## Feature:` in docs/scenarios/employee-leave-requests.md
Feature('Role: employee · Leave — My requests');

import LeaveRequestFormPage from '../../pages/leave-request-form.page';
import LeaveRequestsPage from '../../pages/leave-requests.page';

let listPage: LeaveRequestsPage;
let formPage: LeaveRequestFormPage;

Before(async ({ I }) => {
  await I.ensureRoleSession('employee');
  listPage = new LeaveRequestsPage(I);
  formPage = new LeaveRequestFormPage(I);
});

/** Seeds one pending and one approved request (deleted after the scenario by autoCleanup). */
async function seedPendingAndApproved(I: CodeceptJS.I) {
  const stamp = Date.now();
  const pendingReason = `E2E chờ duyệt ${stamp}`;
  const approvedReason = `E2E đã duyệt ${stamp}`;
  await I.seedTestData('leaveRequest', { reason: pendingReason });
  await I.seedTestData('leaveRequest', { reason: approvedReason, status: 'approved' });
  return { pendingReason, approvedReason };
}

Scenario('TC-LEAVE-102-001: Lọc danh sách theo trạng thái Chờ duyệt', async ({ I }) => {
  const { pendingReason, approvedReason } = await seedPendingAndApproved(I);

  listPage.goto();
  listPage.filterByStatus('Chờ duyệt');

  I.waitInUrl('status=pending', 5);
  const statuses = await listPage.grabStatuses();
  I.assertLengthAboveThan(statuses, 0);
  statuses.forEach((status) => I.assertEqual(status, 'Chờ duyệt'));
  listPage.seeRequest(pendingReason, 'Chờ duyệt');
  listPage.dontSeeRequest(approvedReason);
})
  .tag('@employee-leave-requests')
  .tag('@role-employee')
  .tag('@TC-LEAVE-102-001')
  .tag('@smoke');

Scenario('TC-LEAVE-102-002: Lọc danh sách theo trạng thái Đã duyệt', async ({ I }) => {
  const { pendingReason, approvedReason } = await seedPendingAndApproved(I);

  listPage.goto();
  listPage.filterByStatus('Đã duyệt');

  I.waitInUrl('status=approved', 5);
  const statuses = await listPage.grabStatuses();
  I.assertLengthAboveThan(statuses, 0);
  statuses.forEach((status) => I.assertEqual(status, 'Đã duyệt'));
  listPage.seeRequest(approvedReason, 'Đã duyệt');
  listPage.dontSeeRequest(pendingReason);
})
  .tag('@employee-leave-requests')
  .tag('@role-employee')
  .tag('@TC-LEAVE-102-002');

Scenario('TC-LEAVE-102-003: Tạo đơn nghỉ phép thành công', ({ I }) => {
  const reason = `E2E tạo đơn ${Date.now()}`;

  formPage.goto();
  formPage.submitRequest('2027-02-01', '2027-02-02', reason);

  I.waitInUrl('/requests?created=1', 5);
  listPage.waitForList();
  listPage.seeFlashMessage('Đã gửi đơn thành công');
  listPage.seeRequest(reason, 'Chờ duyệt');
})
  .tag('@employee-leave-requests')
  .tag('@role-employee')
  .tag('@TC-LEAVE-102-003')
  .tag('@smoke');

Scenario('TC-LEAVE-102-004: Không tạo được đơn khi Đến ngày trước Từ ngày', () => {
  formPage.goto();
  formPage.submitRequest('2027-02-05', '2027-02-01', 'Kiểm tra ngày');

  formPage.seeFormError('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu');
})
  .tag('@employee-leave-requests')
  .tag('@role-employee')
  .tag('@TC-LEAVE-102-004');

// The print preview is an OS dialog Playwright cannot drive — checked by hand.
Scenario('TC-LEAVE-102-005: In đơn nghỉ phép', () => {
  // Manual: open a request detail → "In đơn" → check the print preview (see scenario).
})
  .tag('@employee-leave-requests')
  .tag('@role-employee')
  .tag('@TC-LEAVE-102-005')
  .tag('@manual');
