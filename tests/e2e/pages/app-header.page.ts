import { BasePage } from './base.page';

/** Header shared by every logged-in screen (user name + logout). */
class AppHeaderPage extends BasePage {
  private currentUserName = '[data-testid="current-user"]';
  private logoutButton = '[data-testid="logout"]';

  constructor(I: CodeceptJS.I) {
    super(I, '/');
  }

  seeCurrentUserName(name: string) {
    this.I.see(name, this.currentUserName);
  }

  logout() {
    this.I.click(this.logoutButton);
  }
}

export default AppHeaderPage;
