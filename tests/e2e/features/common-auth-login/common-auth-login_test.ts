// Feature string must match `## Feature:` in docs/scenarios/common-auth-login.md
Feature('Common · Authentication — Login');

import { displayNameByEmail } from '../../../data/leave-users';
import { testUsers } from '../../../data/test.data';
import AppHeaderPage from '../../pages/app-header.page';
import LoginPage from '../../pages/login.page';

let loginPage: LoginPage;
let header: AppHeaderPage;

// These cases test the login form itself, so they log in through the UI instead of ensureRoleSession.
Before(({ I }) => {
  loginPage = new LoginPage(I);
  header = new AppHeaderPage(I);
});

Scenario('TC-LEAVE-101-001: Nhân viên đăng nhập thành công', ({ I }) => {
  loginPage.goto();
  loginPage.login(testUsers.employee.email, testUsers.employee.password);
  I.waitInUrl('/requests', 5);
  I.seeCurrentUrlEquals('/requests');
  header.seeCurrentUserName(displayNameByEmail[testUsers.employee.email]);
})
  .tag('@common-auth-login')
  .tag('@TC-LEAVE-101-001')
  .tag('@smoke');

Scenario('TC-LEAVE-101-002: Quản lý đăng nhập thành công', ({ I }) => {
  loginPage.goto();
  loginPage.login(testUsers.manager.email, testUsers.manager.password);
  I.waitInUrl('/approvals', 5);
  I.seeCurrentUrlEquals('/approvals');
})
  .tag('@common-auth-login')
  .tag('@role-manager')
  .tag('@TC-LEAVE-101-002');

Scenario('TC-LEAVE-101-003: Đăng nhập sai mật khẩu', ({ I }) => {
  loginPage.goto();
  loginPage.login(testUsers.employee.email, 'wrong-password');
  I.seeCurrentUrlEquals('/login');
  loginPage.seeErrorMessage('Email hoặc mật khẩu không đúng');
})
  .tag('@common-auth-login')
  .tag('@TC-LEAVE-101-003');

Scenario('TC-LEAVE-101-004: Đăng xuất', ({ I }) => {
  loginPage.goto();
  loginPage.login(testUsers.employee.email, testUsers.employee.password);
  I.waitInUrl('/requests', 5);
  header.logout();
  I.waitInUrl('/login', 5);
  I.seeCurrentUrlEquals('/login');
  I.amOnPage('/requests');
  I.waitInUrl('/login', 5);
  I.seeCurrentUrlEquals('/login');
})
  .tag('@common-auth-login')
  .tag('@TC-LEAVE-101-004');
