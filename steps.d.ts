/// <reference types='codeceptjs' />
type steps_file = typeof import('./tests/steps_file');
type appHeaderPage = typeof import('./tests/e2e/pages/app-header.page');
type leaveApprovalPage = typeof import('./tests/e2e/pages/leave-approval.page');
type leaveRequestFormPage = typeof import('./tests/e2e/pages/leave-request-form.page');
type leaveRequestsPage = typeof import('./tests/e2e/pages/leave-requests.page');
type loginPage = typeof import('./tests/e2e/pages/login.page');
type ChaiWrapper = import('codeceptjs-chai');
type APIHelper = import('./tests/helpers/api.helper');
type TestDataSeedHelper = import('./tests/helpers/test-data-seed.helper');
type CommonHelper = import('./tests/helpers/common.helper');
type AuthHelper = import('./tests/helpers/auth.helper');
type VisualHelper = import('./tests/helpers/visual.helper');

declare namespace CodeceptJS {
  interface SupportObject { I: I, current: any, appHeaderPage: appHeaderPage, leaveApprovalPage: leaveApprovalPage, leaveRequestFormPage: leaveRequestFormPage, leaveRequestsPage: leaveRequestsPage, loginPage: loginPage }
  interface Methods extends Playwright, REST, JSONResponse, ChaiWrapper, APIHelper, TestDataSeedHelper, CommonHelper, AuthHelper, VisualHelper {}
  interface I extends ReturnType<steps_file>, WithTranslation<Methods> {}
  namespace Translation {
    interface Actions {}
  }
}
