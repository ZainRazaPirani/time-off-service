import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class HCMService {
  // Simple HTTP client wrapper to talk to mock HCM (hosted on localhost:3001)
  private host = 'http://localhost:3001';

  async fetchBalance(employeeId: string, locationId: string, leaveType: string): Promise<any> {
    const url = `${this.host}/employee/${employeeId}/balance?locationId=${encodeURIComponent(
      locationId,
    )}&leaveType=${encodeURIComponent(leaveType)}`;
    try {
      const res = await axios.get(url);
      return res?.data;
    } catch (e) {
      // degrade gracefully
      return { balance: 0, asOfDate: new Date().toISOString(), dimensions: {} };
    }
  }

  async confirmRequest(requestId: string, result: string): Promise<any> {
    const url = `http://localhost:3001/admin/confirm-hcm`;
    const payload = { requestId, result };
    try {
      const res = await axios.post(url, payload);
      return res?.data;
    } catch (e) {
      // Non-fatal: the local DB can still reflect the status based on input
      return { requestId, result };
    }
  }
}
