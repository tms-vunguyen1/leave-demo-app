import { Helper } from 'codeceptjs';

class APIHelper extends Helper {
  private token: string = '';

  /**
   * Set authentication token
   */
  setToken(token: string) {
    this.token = token;
  }

  /**
   * Get authentication token
   */
  getToken(): string {
    return this.token;
  }

  /**
   * Send GET request
   */
  async sendGet(url: string, headers = {}) {
    const { REST } = this.helpers;
    return await REST.sendGetRequest(url, this._getHeaders(headers));
  }

  /**
   * Send POST request
   */
  async sendPost(url: string, data = {}, headers = {}) {
    const { REST } = this.helpers;
    return await REST.sendPostRequest(url, data, this._getHeaders(headers));
  }

  /**
   * Send PUT request
   */
  async sendPut(url: string, data = {}, headers = {}) {
    const { REST } = this.helpers;
    return await REST.sendPutRequest(url, data, this._getHeaders(headers));
  }

  /**
   * Send PATCH request
   */
  async sendPatch(url: string, data = {}, headers = {}) {
    const { REST } = this.helpers;
    return await REST.sendPatchRequest(url, data, this._getHeaders(headers));
  }

  /**
   * Send DELETE request
   */
  async sendDelete(url: string, headers = {}) {
    const { REST } = this.helpers;
    return await REST.sendDeleteRequest(url, this._getHeaders(headers));
  }

  /**
   * Get headers with authentication token.
   * An explicit Authorization passed by the caller always wins over the helper-wide token,
   * so a per-request identity (e.g. test data seeding as another role) is never overwritten.
   */
  private _getHeaders(headers: object = {}): object {
    const hasExplicitAuth = Object.keys(headers).some((key) => key.toLowerCase() === 'authorization');
    if (this.token && !hasExplicitAuth) {
      return {
        ...headers,
        Authorization: `Bearer ${this.token}`,
      };
    }
    return headers;
  }
}

export = APIHelper;
