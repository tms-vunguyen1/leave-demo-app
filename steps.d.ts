/// <reference types='codeceptjs' />
type steps_file = typeof import('./tests/steps_file');
type ChaiWrapper = import('codeceptjs-chai');
type APIHelper = import('./tests/helpers/api.helper');
type TestDataSeedHelper = import('./tests/helpers/test-data-seed.helper');
type CommonHelper = import('./tests/helpers/common.helper');
type AuthHelper = import('./tests/helpers/auth.helper');
type VisualHelper = import('./tests/helpers/visual.helper');

declare namespace CodeceptJS {
  interface SupportObject { I: I, current: any }
  interface Methods extends Playwright, REST, JSONResponse, ChaiWrapper, APIHelper, TestDataSeedHelper, CommonHelper, AuthHelper, VisualHelper {}
  interface I extends ReturnType<steps_file>, WithTranslation<Methods> {}
  namespace Translation {
    interface Actions {}
  }
}
